from fastapi import FastAPI, HTTPException, Depends, BackgroundTasks
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import List, Optional, Dict, Any
import logging
import os
from dotenv import load_dotenv

from services.ollama_client import OllamaClient
from services.content_scorer import ContentScorer
from services.scam_detector import ScamDetector
from services.impersonation_detector import ImpersonationDetector
from services.redis_cache import RedisCache
from workers.queue_consumer import QueueConsumer

load_dotenv()

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

app = FastAPI(
    title="Privacy Social Platform AI Service",
    description="AI-driven content scoring, scam detection, and impersonation detection",
    version="1.0.0"
)

# CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # Configure appropriately for production
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Initialize services
ollama_client = OllamaClient()
content_scorer = ContentScorer(ollama_client)
scam_detector = ScamDetector(ollama_client)
impersonation_detector = ImpersonationDetector()
redis_cache = RedisCache()
queue_consumer = QueueConsumer()

# Pydantic models
class ScoreRequest(BaseModel):
    content: str
    post_id: Optional[str] = None
    user_id: Optional[str] = None

class ScoreResponse(BaseModel):
    credibility: float
    empathy: float
    logic: float
    conciseness: float
    overall: float
    processing_time: float

class ScamCheckRequest(BaseModel):
    content: str
    links: List[str] = []
    post_id: Optional[str] = None

class ScamCheckResponse(BaseModel):
    is_scam: bool
    scam_score: float
    scam_indicators: List[str]
    link_analysis: Dict[str, Any]

class ImpersonationRequest(BaseModel):
    user_id: str
    username: str
    profile_image_url: Optional[str] = None
    comparison_user_id: Optional[str] = None

class ImpersonationResponse(BaseModel):
    is_impersonation: bool
    similarity_score: float
    similar_users: List[Dict[str, Any]]
    detection_method: str

@app.on_event("startup")
async def startup_event():
    """Initialize services on startup"""
    try:
        # Initialize Redis connection
        await redis_cache.connect()
        
        # Start queue consumer in background
        await queue_consumer.start()
        
        # Ensure required Ollama models are available
        await ollama_client.ensure_models()
        
        logger.info("🤖 AI Service started successfully")
    except Exception as e:
        logger.error(f"Failed to start AI service: {e}")
        raise

@app.on_event("shutdown")
async def shutdown_event():
    """Cleanup on shutdown"""
    try:
        await redis_cache.disconnect()
        await queue_consumer.stop()
        logger.info("AI Service shutdown complete")
    except Exception as e:
        logger.error(f"Error during shutdown: {e}")

@app.get("/health")
async def health_check():
    """Health check endpoint"""
    try:
        # Check Ollama connection
        ollama_status = await ollama_client.health_check()
        
        # Check Redis connection
        redis_status = await redis_cache.ping()
        
        return {
            "status": "healthy",
            "services": {
                "ollama": ollama_status,
                "redis": redis_status
            }
        }
    except Exception as e:
        raise HTTPException(status_code=503, detail=f"Service unhealthy: {str(e)}")

@app.post("/ai/score", response_model=ScoreResponse)
async def score_content(
    request: ScoreRequest,
    background_tasks: BackgroundTasks
):
    """Score content for credibility, empathy, logic, and conciseness"""
    try:
        # Check cache first
        cache_key = f"score:{hash(request.content)}"
        cached_result = await redis_cache.get(cache_key)
        
        if cached_result:
            logger.info(f"Returning cached score for content hash")
            return ScoreResponse(**cached_result)
        
        # Score content using AI
        scores = await content_scorer.score_content(request.content)
        
        response = ScoreResponse(**scores)
        
        # Cache result for 1 hour
        background_tasks.add_task(
            redis_cache.set,
            cache_key,
            response.dict(),
            3600
        )
        
        # Update database if post_id provided
        if request.post_id:
            background_tasks.add_task(
                content_scorer.update_post_scores,
                request.post_id,
                scores
            )
        
        return response
        
    except Exception as e:
        logger.error(f"Error scoring content: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/ai/scam-check", response_model=ScamCheckResponse)
async def check_scam(
    request: ScamCheckRequest,
    background_tasks: BackgroundTasks
):
    """Check content for scam indicators"""
    try:
        # Check cache first
        cache_key = f"scam:{hash(request.content + str(request.links))}"
        cached_result = await redis_cache.get(cache_key)
        
        if cached_result:
            logger.info(f"Returning cached scam check")
            return ScamCheckResponse(**cached_result)
        
        # Analyze content for scam indicators
        scam_analysis = await scam_detector.analyze_content(
            request.content,
            request.links
        )
        
        response = ScamCheckResponse(**scam_analysis)
        
        # Cache result for 30 minutes
        background_tasks.add_task(
            redis_cache.set,
            cache_key,
            response.dict(),
            1800
        )
        
        # Update database if post_id provided
        if request.post_id:
            background_tasks.add_task(
                scam_detector.update_post_scam_status,
                request.post_id,
                scam_analysis
            )
        
        return response
        
    except Exception as e:
        logger.error(f"Error checking for scam: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/ai/impersonation", response_model=ImpersonationResponse)
async def check_impersonation(
    request: ImpersonationRequest,
    background_tasks: BackgroundTasks
):
    """Check for potential impersonation"""
    try:
        # Check cache first
        cache_key = f"impersonation:{request.user_id}:{request.username}"
        cached_result = await redis_cache.get(cache_key)
        
        if cached_result:
            logger.info(f"Returning cached impersonation check")
            return ImpersonationResponse(**cached_result)
        
        # Analyze for impersonation
        impersonation_analysis = await impersonation_detector.analyze_user(
            request.user_id,
            request.username,
            request.profile_image_url,
            request.comparison_user_id
        )
        
        response = ImpersonationResponse(**impersonation_analysis)
        
        # Cache result for 15 minutes
        background_tasks.add_task(
            redis_cache.set,
            cache_key,
            response.dict(),
            900
        )
        
        return response
        
    except Exception as e:
        logger.error(f"Error checking impersonation: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/ai/models")
async def list_models():
    """List available Ollama models"""
    try:
        models = await ollama_client.list_models()
        return {"models": models}
    except Exception as e:
        logger.error(f"Error listing models: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/ai/models/{model_name}/pull")
async def pull_model(model_name: str, background_tasks: BackgroundTasks):
    """Pull a new Ollama model"""
    try:
        background_tasks.add_task(ollama_client.pull_model, model_name)
        return {"message": f"Model {model_name} is being pulled in the background"}
    except Exception as e:
        logger.error(f"Error pulling model: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/ai/stats")
async def get_stats():
    """Get AI service statistics"""
    try:
        stats = await redis_cache.get_stats()
        return {
            "cache_stats": stats,
            "queue_stats": await queue_consumer.get_stats(),
            "model_stats": await ollama_client.get_stats()
        }
    except Exception as e:
        logger.error(f"Error getting stats: {e}")
        raise HTTPException(status_code=500, detail=str(e))

# Internal endpoints for queue processing
@app.post("/internal/process-score")
async def process_score_job(data: dict):
    """Internal endpoint for processing score jobs from queue"""
    try:
        scores = await content_scorer.score_content(data["content"])
        await content_scorer.update_post_scores(data["post_id"], scores)
        return {"status": "completed", "scores": scores}
    except Exception as e:
        logger.error(f"Error processing score job: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/internal/process-scam-check")
async def process_scam_job(data: dict):
    """Internal endpoint for processing scam detection jobs from queue"""
    try:
        result = await scam_detector.analyze_content(
            data["content"],
            data.get("links", [])
        )
        await scam_detector.update_post_scam_status(data["post_id"], result)
        return {"status": "completed", "result": result}
    except Exception as e:
        logger.error(f"Error processing scam job: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/internal/process-impersonation")
async def process_impersonation_job(data: dict):
    """Internal endpoint for processing impersonation detection jobs from queue"""
    try:
        result = await impersonation_detector.analyze_user(
            data["user_id"],
            data["username"],
            data.get("profile_image_url")
        )
        return {"status": "completed", "result": result}
    except Exception as e:
        logger.error(f"Error processing impersonation job: {e}")
        raise HTTPException(status_code=500, detail=str(e))

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)