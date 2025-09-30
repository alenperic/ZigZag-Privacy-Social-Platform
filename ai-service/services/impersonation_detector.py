import asyncio
import logging
import hashlib
import httpx
from typing import Dict, List, Any, Optional
from PIL import Image
import imagehash
import numpy as np
from io import BytesIO

logger = logging.getLogger(__name__)

class ImpersonationDetector:
    def __init__(self):
        self.http_client = httpx.AsyncClient(timeout=30.0)
        
        # In a real implementation, you'd load CLIP model here
        # import clip
        # self.clip_model, self.clip_preprocess = clip.load("ViT-B/32")
        
    async def analyze_user(
        self, 
        user_id: str, 
        username: str, 
        profile_image_url: Optional[str] = None,
        comparison_user_id: Optional[str] = None
    ) -> Dict[str, Any]:
        """Analyze user for potential impersonation"""
        try:
            analysis = {
                "is_impersonation": False,
                "similarity_score": 0.0,
                "similar_users": [],
                "detection_method": "none"
            }
            
            # Generate identity fingerprint
            image_hash = None
            if profile_image_url:
                image_hash = await self._get_image_hash(profile_image_url)
            
            identity_fingerprint = self._generate_identity_fingerprint(username, image_hash)
            
            # Check for exact fingerprint matches
            exact_matches = await self._check_exact_fingerprint_matches(
                identity_fingerprint, user_id
            )
            
            if exact_matches:
                analysis.update({
                    "is_impersonation": True,
                    "similarity_score": 1.0,
                    "similar_users": exact_matches,
                    "detection_method": "exact_fingerprint"
                })
                return analysis
            
            # Check for similar usernames
            similar_usernames = await self._check_similar_usernames(username, user_id)
            
            # Check for similar images using CLIP embeddings
            similar_images = []
            if profile_image_url:
                similar_images = await self._check_similar_images(
                    profile_image_url, user_id
                )
            
            # Calculate overall similarity
            max_similarity = 0.0
            detection_method = "none"
            all_similar_users = []
            
            # Username similarity
            if similar_usernames:
                username_similarity = max(user["similarity"] for user in similar_usernames)
                if username_similarity > max_similarity:
                    max_similarity = username_similarity
                    detection_method = "username_similarity"
                all_similar_users.extend(similar_usernames)
            
            # Image similarity
            if similar_images:
                image_similarity = max(user["similarity"] for user in similar_images)
                if image_similarity > max_similarity:
                    max_similarity = image_similarity
                    detection_method = "image_similarity"
                all_similar_users.extend(similar_images)
            
            # Determine if it's likely impersonation
            is_impersonation = max_similarity > 0.8
            
            analysis.update({
                "is_impersonation": is_impersonation,
                "similarity_score": round(max_similarity, 3),
                "similar_users": all_similar_users[:10],  # Limit to top 10
                "detection_method": detection_method
            })
            
            return analysis
            
        except Exception as e:
            logger.error(f"Error analyzing user for impersonation: {e}")
            return {
                "is_impersonation": False,
                "similarity_score": 0.0,
                "similar_users": [],
                "detection_method": "error"
            }
    
    def _generate_identity_fingerprint(self, username: str, image_hash: Optional[str]) -> str:
        """Generate identity fingerprint from username and image hash"""
        combined = username.lower() + (image_hash or "")
        return hashlib.sha256(combined.encode()).hexdigest()
    
    async def _get_image_hash(self, image_url: str) -> Optional[str]:
        """Download image and generate perceptual hash"""
        try:
            response = await self.http_client.get(image_url)
            if response.status_code != 200:
                return None
            
            # Generate perceptual hash
            image = Image.open(BytesIO(response.content))
            
            # Use average hash (aHash) for better performance
            ahash = imagehash.average_hash(image)
            
            return str(ahash)
            
        except Exception as e:
            logger.error(f"Error generating image hash for {image_url}: {e}")
            return None
    
    async def _check_exact_fingerprint_matches(
        self, 
        fingerprint: str, 
        exclude_user_id: str
    ) -> List[Dict[str, Any]]:
        """Check for exact identity fingerprint matches in database"""
        try:
            # In a real implementation, this would query the database
            # matches = await db.fetch(
            #     "SELECT id, username, display_name, profile_image_url, created_at "
            #     "FROM users WHERE identity_fingerprint = $1 AND id != $2",
            #     fingerprint, exclude_user_id
            # )
            
            # For demo purposes, return empty list
            matches = []
            
            return [
                {
                    "user_id": match["id"],
                    "username": match["username"],
                    "display_name": match["display_name"],
                    "profile_image_url": match["profile_image_url"],
                    "similarity": 1.0,
                    "created_at": match["created_at"]
                }
                for match in matches
            ]
            
        except Exception as e:
            logger.error(f"Error checking fingerprint matches: {e}")
            return []
    
    async def _check_similar_usernames(
        self, 
        username: str, 
        exclude_user_id: str
    ) -> List[Dict[str, Any]]:
        """Check for similar usernames using Levenshtein distance"""
        try:
            # In a real implementation, this would query the database
            # similar_users = await db.fetch(
            #     "SELECT id, username, display_name, profile_image_url, "
            #     "levenshtein(LOWER(username), LOWER($1)) as distance "
            #     "FROM users WHERE id != $2 AND levenshtein(LOWER(username), LOWER($1)) <= 2 "
            #     "ORDER BY distance LIMIT 20",
            #     username, exclude_user_id
            # )
            
            # For demo purposes, return empty list
            similar_users = []
            
            results = []
            for user in similar_users:
                distance = user["distance"]
                similarity = 1 - (distance / max(len(username), len(user["username"])))
                
                if similarity > 0.6:  # Only include sufficiently similar usernames
                    results.append({
                        "user_id": user["id"],
                        "username": user["username"],
                        "display_name": user["display_name"],
                        "profile_image_url": user["profile_image_url"],
                        "similarity": round(similarity, 3),
                        "method": "username"
                    })
            
            return results
            
        except Exception as e:
            logger.error(f"Error checking similar usernames: {e}")
            return []
    
    async def _check_similar_images(
        self, 
        image_url: str, 
        exclude_user_id: str
    ) -> List[Dict[str, Any]]:
        """Check for similar images using CLIP embeddings"""
        try:
            # In a real implementation with CLIP:
            # 1. Download and preprocess the image
            # 2. Generate CLIP embedding
            # 3. Compare with stored embeddings in vector database
            # 4. Return similar images with similarity scores
            
            # For demo purposes, return empty list
            # This would involve:
            # - Loading the image
            # - Generating CLIP embedding
            # - Querying vector database (e.g., Pinecone, Weaviate)
            # - Calculating cosine similarity
            
            similar_images = []
            
            return [
                {
                    "user_id": img["user_id"],
                    "username": img["username"],
                    "display_name": img["display_name"],
                    "profile_image_url": img["profile_image_url"],
                    "similarity": img["similarity"],
                    "method": "image"
                }
                for img in similar_images
                if img["similarity"] > 0.7  # Threshold for image similarity
            ]
            
        except Exception as e:
            logger.error(f"Error checking similar images: {e}")
            return []
    
    def _calculate_levenshtein_distance(self, s1: str, s2: str) -> int:
        """Calculate Levenshtein distance between two strings"""
        if len(s1) < len(s2):
            return self._calculate_levenshtein_distance(s2, s1)
        
        if len(s2) == 0:
            return len(s1)
        
        previous_row = list(range(len(s2) + 1))
        for i, c1 in enumerate(s1):
            current_row = [i + 1]
            for j, c2 in enumerate(s2):
                insertions = previous_row[j + 1] + 1
                deletions = current_row[j] + 1
                substitutions = previous_row[j] + (c1 != c2)
                current_row.append(min(insertions, deletions, substitutions))
            previous_row = current_row
        
        return previous_row[-1]
    
    async def close(self):
        """Clean up resources"""
        await self.http_client.aclose()