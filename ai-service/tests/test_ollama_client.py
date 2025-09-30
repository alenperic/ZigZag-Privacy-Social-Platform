import pytest
from unittest.mock import AsyncMock, patch, Mock
import json

from services.ollama_client import OllamaClient

class TestOllamaClient:
    
    @pytest.fixture
    def ollama_client(self):
        return OllamaClient()

    @pytest.mark.asyncio
    async def test_health_check_success(self, ollama_client):
        """Test successful health check"""
        with patch.object(ollama_client.client, 'get') as mock_get:
            mock_response = Mock()
            mock_response.status_code = 200
            mock_get.return_value = mock_response
            
            result = await ollama_client.health_check()
            assert result is True

    @pytest.mark.asyncio
    async def test_health_check_failure(self, ollama_client):
        """Test failed health check"""
        with patch.object(ollama_client.client, 'get') as mock_get:
            mock_get.side_effect = Exception("Connection failed")
            
            result = await ollama_client.health_check()
            assert result is False

    @pytest.mark.asyncio
    async def test_list_models(self, ollama_client):
        """Test listing available models"""
        with patch.object(ollama_client.client, 'get') as mock_get:
            mock_response = Mock()
            mock_response.status_code = 200
            mock_response.json.return_value = {
                "models": [
                    {"name": "llama2"},
                    {"name": "phi"},
                    {"name": "codellama:7b-instruct"}
                ]
            }
            mock_get.return_value = mock_response
            
            result = await ollama_client.list_models()
            assert result == ["llama2", "phi", "codellama:7b-instruct"]

    @pytest.mark.asyncio
    async def test_generate_text(self, ollama_client):
        """Test text generation"""
        with patch.object(ollama_client.client, 'post') as mock_post:
            mock_response = Mock()
            mock_response.status_code = 200
            mock_response.json.return_value = {
                "response": "This is a generated response."
            }
            mock_post.return_value = mock_response
            
            result = await ollama_client.generate(
                model="llama2",
                prompt="Test prompt",
                system="Test system message"
            )
            assert result == "This is a generated response."

    @pytest.mark.asyncio
    async def test_score_credibility(self, ollama_client):
        """Test credibility scoring"""
        with patch.object(ollama_client, 'generate') as mock_generate:
            mock_generate.return_value = "8.5"
            
            result = await ollama_client.score_credibility("This is a factual statement.")
            assert result == 8.5

    @pytest.mark.asyncio
    async def test_score_empathy(self, ollama_client):
        """Test empathy scoring"""
        with patch.object(ollama_client, 'generate') as mock_generate:
            mock_generate.return_value = "7.2"
            
            result = await ollama_client.score_empathy("I understand how you feel.")
            assert result == 7.2

    @pytest.mark.asyncio
    async def test_score_logic(self, ollama_client):
        """Test logic scoring"""
        with patch.object(ollama_client, 'generate') as mock_generate:
            mock_generate.return_value = "9.0"
            
            result = await ollama_client.score_logic("If A equals B and B equals C, then A equals C.")
            assert result == 9.0

    @pytest.mark.asyncio
    async def test_score_conciseness(self, ollama_client):
        """Test conciseness scoring"""
        with patch.object(ollama_client, 'generate') as mock_generate:
            mock_generate.return_value = "6.8"
            
            result = await ollama_client.score_conciseness("Short message.")
            assert result == 6.8

    @pytest.mark.asyncio
    async def test_detect_scam_patterns(self, ollama_client):
        """Test scam pattern detection"""
        with patch.object(ollama_client, 'generate') as mock_generate:
            mock_generate.return_value = '''
            {
                "is_scam": true,
                "confidence": 0.85,
                "indicators": ["urgent_language", "suspicious_offer"],
                "risk_level": "high"
            }
            '''
            
            result = await ollama_client.detect_scam_patterns("URGENT! Limited time offer!")
            assert result["is_scam"] is True
            assert result["confidence"] == 0.85
            assert "urgent_language" in result["indicators"]

    @pytest.mark.asyncio
    async def test_invalid_score_response(self, ollama_client):
        """Test handling of invalid score responses"""
        with patch.object(ollama_client, 'generate') as mock_generate:
            mock_generate.return_value = "invalid_number"
            
            result = await ollama_client.score_credibility("Test content")
            assert result == 5.0  # Should return default score

    @pytest.mark.asyncio
    async def test_get_stats(self, ollama_client):
        """Test getting Ollama statistics"""
        with patch.object(ollama_client, 'list_models') as mock_list:
            with patch.object(ollama_client, 'health_check') as mock_health:
                mock_list.return_value = ["llama2", "phi"]
                mock_health.return_value = True
                
                result = await ollama_client.get_stats()
                assert result["healthy"] is True
                assert result["models_available"] == 2
                assert "llama2" in result["models"]