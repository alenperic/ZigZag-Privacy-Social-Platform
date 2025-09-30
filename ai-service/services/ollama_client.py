import httpx
import asyncio
import logging
import os
from typing import Dict, List, Any, Optional
import json

logger = logging.getLogger(__name__)

class OllamaClient:
    def __init__(self):
        self.base_url = os.getenv("OLLAMA_BASE_URL", "http://localhost:11434")
        self.client = httpx.AsyncClient(timeout=60.0)
        self.required_models = [
            "llama2",  # For content scoring
            "phi",     # For scam detection (faster, smaller model)
            "codellama:7b-instruct"  # For logic scoring
        ]
    
    async def health_check(self) -> bool:
        """Check if Ollama is running and accessible"""
        try:
            response = await self.client.get(f"{self.base_url}/api/tags")
            return response.status_code == 200
        except Exception as e:
            logger.error(f"Ollama health check failed: {e}")
            return False
    
    async def list_models(self) -> List[str]:
        """List available models"""
        try:
            response = await self.client.get(f"{self.base_url}/api/tags")
            if response.status_code == 200:
                data = response.json()
                return [model["name"] for model in data.get("models", [])]
            return []
        except Exception as e:
            logger.error(f"Error listing models: {e}")
            return []
    
    async def pull_model(self, model_name: str) -> bool:
        """Pull a model from Ollama registry"""
        try:
            async with self.client.stream(
                "POST",
                f"{self.base_url}/api/pull",
                json={"name": model_name}
            ) as response:
                if response.status_code == 200:
                    async for chunk in response.aiter_text():
                        if chunk.strip():
                            data = json.loads(chunk)
                            logger.info(f"Pulling {model_name}: {data.get('status', '')}")
                    return True
                return False
        except Exception as e:
            logger.error(f"Error pulling model {model_name}: {e}")
            return False
    
    async def ensure_models(self):
        """Ensure required models are available"""
        available_models = await self.list_models()
        
        for model in self.required_models:
            if not any(model in available for available in available_models):
                logger.info(f"Pulling required model: {model}")
                await self.pull_model(model)
    
    async def generate(self, model: str, prompt: str, system: Optional[str] = None) -> str:
        """Generate text using Ollama"""
        try:
            payload = {
                "model": model,
                "prompt": prompt,
                "stream": False,
                "options": {
                    "temperature": 0.1,  # Low temperature for consistent scoring
                    "top_p": 0.9,
                    "num_predict": 500
                }
            }
            
            if system:
                payload["system"] = system
            
            response = await self.client.post(
                f"{self.base_url}/api/generate",
                json=payload
            )
            
            if response.status_code == 200:
                data = response.json()
                return data.get("response", "").strip()
            else:
                logger.error(f"Ollama generate failed with status {response.status_code}")
                return ""
                
        except Exception as e:
            logger.error(f"Error generating with Ollama: {e}")
            return ""
    
    async def score_credibility(self, content: str) -> float:
        """Score content credibility using Ollama"""
        system = """You are an expert content credibility analyzer. Analyze the given text and rate its credibility on a scale of 0-10 where:
        0-2: Highly unreliable, contains misinformation or obvious falsehoods
        3-4: Somewhat unreliable, questionable claims or poor sources
        5-6: Neutral reliability, mixed or unclear evidence
        7-8: Generally reliable, well-supported claims
        9-10: Highly credible, excellent sources and evidence
        
        Respond with only a number between 0 and 10."""
        
        prompt = f"Analyze this content for credibility:\n\n{content}"
        
        response = await self.generate("llama2", prompt, system)
        
        try:
            # Extract number from response
            score = float(''.join(filter(str.isdigit, response[:3])))
            return min(max(score, 0), 10)  # Clamp between 0-10
        except:
            return 5.0  # Default neutral score
    
    async def score_empathy(self, content: str) -> float:
        """Score content empathy using Ollama"""
        system = """You are an expert in emotional intelligence and empathy analysis. Analyze the given text and rate its empathy level on a scale of 0-10 where:
        0-2: Lacks empathy, dismissive, harmful, or cruel
        3-4: Low empathy, inconsiderate or insensitive
        5-6: Neutral empathy, neither particularly empathetic nor harmful
        7-8: Good empathy, shows understanding and care
        9-10: Excellent empathy, deeply compassionate and understanding
        
        Respond with only a number between 0 and 10."""
        
        prompt = f"Analyze this content for empathy and emotional intelligence:\n\n{content}"
        
        response = await self.generate("llama2", prompt, system)
        
        try:
            score = float(''.join(filter(str.isdigit, response[:3])))
            return min(max(score, 0), 10)
        except:
            return 5.0
    
    async def score_logic(self, content: str) -> float:
        """Score content logic using Ollama"""
        system = """You are an expert in logical reasoning and critical thinking. Analyze the given text and rate its logical coherence on a scale of 0-10 where:
        0-2: Highly illogical, contains fallacies, contradictory
        3-4: Poor logic, weak reasoning or flawed arguments
        5-6: Neutral logic, basic reasoning with some issues
        7-8: Good logic, well-reasoned and coherent
        9-10: Excellent logic, flawless reasoning and argumentation
        
        Respond with only a number between 0 and 10."""
        
        prompt = f"Analyze this content for logical reasoning and coherence:\n\n{content}"
        
        response = await self.generate("codellama:7b-instruct", prompt, system)
        
        try:
            score = float(''.join(filter(str.isdigit, response[:3])))
            return min(max(score, 0), 10)
        except:
            return 5.0
    
    async def score_conciseness(self, content: str) -> float:
        """Score content conciseness using Ollama"""
        # Basic heuristic combined with AI analysis
        word_count = len(content.split())
        
        # Base score on length
        if word_count <= 20:
            length_score = 10
        elif word_count <= 50:
            length_score = 8
        elif word_count <= 100:
            length_score = 6
        elif word_count <= 200:
            length_score = 4
        else:
            length_score = 2
        
        # AI analysis for clarity and unnecessary verbosity
        system = """You are an expert in clear, concise communication. Analyze the given text and rate how concise and clear it is on a scale of 0-10 where:
        0-2: Very verbose, repetitive, unclear
        3-4: Somewhat verbose, could be more concise
        5-6: Moderately concise, acceptable clarity
        7-8: Well-written, concise and clear
        9-10: Perfectly concise, every word adds value
        
        Respond with only a number between 0 and 10."""
        
        prompt = f"Analyze this content for conciseness and clarity:\n\n{content}"
        
        response = await self.generate("phi", prompt, system)
        
        try:
            ai_score = float(''.join(filter(str.isdigit, response[:3])))
            ai_score = min(max(ai_score, 0), 10)
            
            # Combine length-based score with AI analysis (70% AI, 30% length)
            final_score = (ai_score * 0.7) + (length_score * 0.3)
            return round(final_score, 1)
        except:
            return length_score * 0.1  # Fallback to length-based score
    
    async def detect_scam_patterns(self, content: str) -> Dict[str, Any]:
        """Detect scam patterns in content"""
        system = """You are an expert scam and fraud detector. Analyze the given text for scam indicators and respond in JSON format:
        {
            "is_scam": boolean,
            "confidence": float (0-1),
            "indicators": ["list", "of", "detected", "scam", "patterns"],
            "risk_level": "low|medium|high"
        }
        
        Look for: urgent language, too-good-to-be-true offers, requests for personal info, suspicious links, investment schemes, romance scams, phishing attempts."""
        
        prompt = f"Analyze this content for scam patterns:\n\n{content}"
        
        response = await self.generate("phi", prompt, system)
        
        try:
            # Try to extract JSON from response
            start = response.find('{')
            end = response.rfind('}') + 1
            if start != -1 and end != 0:
                json_str = response[start:end]
                return json.loads(json_str)
        except:
            pass
        
        # Fallback analysis
        scam_keywords = [
            "urgent", "limited time", "act now", "guaranteed", "risk-free",
            "make money fast", "click here", "verify account", "suspended",
            "bitcoin", "crypto investment", "double your money"
        ]
        
        content_lower = content.lower()
        detected_keywords = [kw for kw in scam_keywords if kw in content_lower]
        
        is_scam = len(detected_keywords) >= 2
        confidence = min(len(detected_keywords) * 0.3, 1.0)
        
        return {
            "is_scam": is_scam,
            "confidence": confidence,
            "indicators": detected_keywords,
            "risk_level": "high" if confidence > 0.7 else "medium" if confidence > 0.3 else "low"
        }
    
    async def get_stats(self) -> Dict[str, Any]:
        """Get Ollama statistics"""
        try:
            models = await self.list_models()
            health = await self.health_check()
            
            return {
                "healthy": health,
                "models_available": len(models),
                "models": models,
                "required_models_present": all(
                    any(req in model for model in models) 
                    for req in self.required_models
                )
            }
        except Exception as e:
            logger.error(f"Error getting Ollama stats: {e}")
            return {"healthy": False, "error": str(e)}