import pytest
from fastapi.testclient import TestClient
from unittest.mock import AsyncMock, patch
import json

from main import app

client = TestClient(app)

class TestAIEndpoints:
    
    def test_health_check(self):
        """Test the health check endpoint"""
        response = client.get("/health")
        assert response.status_code == 200
        data = response.json()
        assert "status" in data
        assert "services" in data

    @patch('services.content_scorer.ContentScorer.score_content')
    def test_score_content(self, mock_score):
        """Test content scoring endpoint"""
        mock_score.return_value = {
            "credibility": 8.5,
            "empathy": 7.2,
            "logic": 9.0,
            "conciseness": 6.8,
            "overall": 7.9,
            "processing_time": 1.2
        }
        
        response = client.post("/ai/score", json={
            "content": "This is a test post about climate change.",
            "post_id": "test-post-id",
            "user_id": "test-user-id"
        })
        
        assert response.status_code == 200
        data = response.json()
        assert data["credibility"] == 8.5
        assert data["empathy"] == 7.2
        assert data["logic"] == 9.0
        assert data["conciseness"] == 6.8
        assert data["overall"] == 7.9

    @patch('services.scam_detector.ScamDetector.analyze_content')
    def test_scam_check(self, mock_analyze):
        """Test scam detection endpoint"""
        mock_analyze.return_value = {
            "is_scam": True,
            "scam_score": 0.85,
            "scam_indicators": ["urgent_language", "suspicious_link"],
            "link_analysis": {"suspicious_domains": ["scam-site.com"]}
        }
        
        response = client.post("/ai/scam-check", json={
            "content": "URGENT! Click here to claim your prize: http://scam-site.com",
            "links": ["http://scam-site.com"],
            "post_id": "test-post-id"
        })
        
        assert response.status_code == 200
        data = response.json()
        assert data["is_scam"] is True
        assert data["scam_score"] == 0.85
        assert "urgent_language" in data["scam_indicators"]

    @patch('services.impersonation_detector.ImpersonationDetector.analyze_user')
    def test_impersonation_check(self, mock_analyze):
        """Test impersonation detection endpoint"""
        mock_analyze.return_value = {
            "is_impersonation": False,
            "similarity_score": 0.3,
            "similar_users": [],
            "detection_method": "clip_similarity"
        }
        
        response = client.post("/ai/impersonation", json={
            "user_id": "test-user-id",
            "username": "testuser",
            "profile_image_url": "https://example.com/image.jpg"
        })
        
        assert response.status_code == 200
        data = response.json()
        assert data["is_impersonation"] is False
        assert data["similarity_score"] == 0.3
        assert data["detection_method"] == "clip_similarity"

    def test_list_models(self):
        """Test listing available models"""
        with patch('services.ollama_client.OllamaClient.list_models') as mock_list:
            mock_list.return_value = ["llama2", "phi", "codellama:7b-instruct"]
            
            response = client.get("/ai/models")
            assert response.status_code == 200
            data = response.json()
            assert "models" in data
            assert "llama2" in data["models"]

    def test_invalid_content_scoring(self):
        """Test content scoring with invalid input"""
        response = client.post("/ai/score", json={
            "content": "",  # Empty content
        })
        
        assert response.status_code == 422  # Validation error

    def test_missing_required_fields(self):
        """Test endpoints with missing required fields"""
        # Test scam check without content
        response = client.post("/ai/scam-check", json={
            "links": ["http://example.com"]
        })
        assert response.status_code == 422
        
        # Test impersonation check without user_id
        response = client.post("/ai/impersonation", json={
            "username": "testuser"
        })
        assert response.status_code == 422