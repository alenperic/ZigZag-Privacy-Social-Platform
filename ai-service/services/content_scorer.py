import asyncio
import time
import logging
from typing import Dict, Any
from .ollama_client import OllamaClient

logger = logging.getLogger(__name__)

class ContentScorer:
    def __init__(self, ollama_client: OllamaClient):
        self.ollama_client = ollama_client
    
    async def score_content(self, content: str) -> Dict[str, Any]:
        """Score content across all dimensions"""
        start_time = time.time()
        
        try:
            # Run all scoring tasks concurrently
            tasks = [
                self.ollama_client.score_credibility(content),
                self.ollama_client.score_empathy(content),
                self.ollama_client.score_logic(content),
                self.ollama_client.score_conciseness(content)
            ]
            
            credibility, empathy, logic, conciseness = await asyncio.gather(*tasks)
            
            # Calculate overall score (weighted average)
            overall = (
                credibility * 0.3 +  # 30% weight on credibility
                empathy * 0.25 +     # 25% weight on empathy
                logic * 0.25 +       # 25% weight on logic
                conciseness * 0.2    # 20% weight on conciseness
            )
            
            processing_time = time.time() - start_time
            
            return {
                "credibility": round(credibility, 1),
                "empathy": round(empathy, 1),
                "logic": round(logic, 1),
                "conciseness": round(conciseness, 1),
                "overall": round(overall, 1),
                "processing_time": round(processing_time, 2)
            }
            
        except Exception as e:
            logger.error(f"Error scoring content: {e}")
            # Return neutral scores on error
            return {
                "credibility": 5.0,
                "empathy": 5.0,
                "logic": 5.0,
                "conciseness": 5.0,
                "overall": 5.0,
                "processing_time": round(time.time() - start_time, 2)
            }
    
    async def update_post_scores(self, post_id: str, scores: Dict[str, Any]):
        """Update post scores in database"""
        try:
            # This would typically update the database
            # For now, we'll just log the update
            logger.info(f"Updating scores for post {post_id}: {scores}")
            
            # In a real implementation, you'd update the database here
            # await db.execute(
            #     "UPDATE posts SET credibility_score = $1, empathy_score = $2, "
            #     "logic_score = $3, conciseness_score = $4, overall_score = $5, "
            #     "processing_status = 'completed' WHERE id = $6",
            #     scores['credibility'], scores['empathy'], scores['logic'],
            #     scores['conciseness'], scores['overall'], post_id
            # )
            
        except Exception as e:
            logger.error(f"Error updating post scores: {e}")
            raise