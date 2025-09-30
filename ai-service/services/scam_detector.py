import asyncio
import logging
import re
import httpx
from typing import Dict, List, Any
from urllib.parse import urlparse
from .ollama_client import OllamaClient

logger = logging.getLogger(__name__)

class ScamDetector:
    def __init__(self, ollama_client: OllamaClient):
        self.ollama_client = ollama_client
        self.http_client = httpx.AsyncClient(timeout=10.0)
        
        # Common scam indicators
        self.scam_keywords = [
            "urgent", "limited time", "act now", "guaranteed", "risk-free",
            "make money fast", "click here", "verify account", "suspended",
            "bitcoin", "crypto investment", "double your money", "winner",
            "congratulations", "claim your prize", "inheritance", "lottery",
            "prince", "beneficiary", "transfer funds", "wire money"
        ]
        
        # Suspicious URL patterns
        self.suspicious_patterns = [
            r'bit\.ly', r'tinyurl', r'goo\.gl', r't\.co',  # URL shorteners
            r'\d+\.\d+\.\d+\.\d+',  # IP addresses
            r'[a-z0-9]+-[a-z0-9]+-[a-z0-9]+\.',  # Random subdomains
            r'secure.*\.com', r'verify.*\.com', r'update.*\.com'  # Phishing patterns
        ]
    
    async def analyze_content(self, content: str, links: List[str] = None) -> Dict[str, Any]:
        """Analyze content for scam indicators"""
        try:
            # Initialize analysis result
            analysis = {
                "is_scam": False,
                "scam_score": 0.0,
                "scam_indicators": [],
                "link_analysis": {}
            }
            
            # Analyze text content
            text_analysis = await self._analyze_text_content(content)
            analysis.update(text_analysis)
            
            # Analyze links if provided
            if links:
                link_analysis = await self._analyze_links(links)
                analysis["link_analysis"] = link_analysis
                
                # Increase scam score based on suspicious links
                if link_analysis.get("suspicious_domains"):
                    analysis["scam_score"] = min(analysis["scam_score"] + 0.3, 1.0)
                    analysis["scam_indicators"].append("suspicious_links")
            
            # Final determination
            analysis["is_scam"] = analysis["scam_score"] > 0.7
            
            return analysis
            
        except Exception as e:
            logger.error(f"Error analyzing content for scams: {e}")
            return {
                "is_scam": False,
                "scam_score": 0.0,
                "scam_indicators": [],
                "link_analysis": {}
            }
    
    async def _analyze_text_content(self, content: str) -> Dict[str, Any]:
        """Analyze text content for scam patterns"""
        content_lower = content.lower()
        indicators = []
        scam_score = 0.0
        
        # Check for scam keywords
        found_keywords = [kw for kw in self.scam_keywords if kw in content_lower]
        if found_keywords:
            indicators.extend(found_keywords)
            scam_score += min(len(found_keywords) * 0.1, 0.4)
        
        # Check for urgent language patterns
        urgent_patterns = [
            r'urgent', r'immediate', r'expires? (today|soon)',
            r'limited time', r'act now', r'hurry'
        ]
        
        for pattern in urgent_patterns:
            if re.search(pattern, content_lower):
                indicators.append("urgent_language")
                scam_score += 0.2
                break
        
        # Check for money/financial patterns
        money_patterns = [
            r'\$\d+,?\d*', r'€\d+,?\d*', r'£\d+,?\d*',
            r'bitcoin', r'crypto', r'investment opportunity',
            r'guaranteed (return|profit)', r'make money'
        ]
        
        for pattern in money_patterns:
            if re.search(pattern, content_lower):
                indicators.append("financial_offers")
                scam_score += 0.15
                break
        
        # Use AI for advanced pattern detection
        try:
            ai_analysis = await self.ollama_client.detect_scam_patterns(content)
            if ai_analysis.get("is_scam"):
                scam_score = max(scam_score, ai_analysis.get("confidence", 0))
                indicators.extend(ai_analysis.get("indicators", []))
        except Exception as e:
            logger.warning(f"AI scam analysis failed: {e}")
        
        return {
            "scam_score": min(scam_score, 1.0),
            "scam_indicators": list(set(indicators))  # Remove duplicates
        }
    
    async def _analyze_links(self, links: List[str]) -> Dict[str, Any]:
        """Analyze links for suspicious patterns"""
        suspicious_domains = []
        shortened_urls = []
        ip_addresses = []
        
        for link in links:
            try:
                parsed = urlparse(link)
                domain = parsed.netloc.lower()
                
                # Check for suspicious patterns
                for pattern in self.suspicious_patterns:
                    if re.search(pattern, domain):
                        if pattern in [r'bit\.ly', r'tinyurl', r'goo\.gl', r't\.co']:
                            shortened_urls.append(domain)
                        elif pattern == r'\d+\.\d+\.\d+\.\d+':
                            ip_addresses.append(domain)
                        else:
                            suspicious_domains.append(domain)
                        break
                
                # Check against Google Safe Browsing API (if configured)
                # This would be implemented with actual API calls
                # if await self._check_safe_browsing(link):
                #     suspicious_domains.append(domain)
                
            except Exception as e:
                logger.warning(f"Error analyzing link {link}: {e}")
        
        return {
            "suspicious_domains": suspicious_domains,
            "shortened_urls": shortened_urls,
            "ip_addresses": ip_addresses,
            "total_links": len(links)
        }
    
    async def _check_safe_browsing(self, url: str) -> bool:
        """Check URL against Google Safe Browsing API"""
        # Placeholder for Google Safe Browsing API integration
        # This would require actual API key and implementation
        try:
            # Example API call structure
            # api_key = os.getenv("GOOGLE_SAFE_BROWSING_API_KEY")
            # if not api_key:
            #     return False
            
            # response = await self.http_client.post(
            #     f"https://safebrowsing.googleapis.com/v4/threatMatches:find?key={api_key}",
            #     json={
            #         "client": {"clientId": "zigzag", "clientVersion": "1.0"},
            #         "threatInfo": {
            #             "threatTypes": ["MALWARE", "SOCIAL_ENGINEERING", "UNWANTED_SOFTWARE"],
            #             "platformTypes": ["ANY_PLATFORM"],
            #             "threatEntryTypes": ["URL"],
            #             "threatEntries": [{"url": url}]
            #         }
            #     }
            # )
            
            # return len(response.json().get("matches", [])) > 0
            return False
        except Exception as e:
            logger.error(f"Error checking Safe Browsing API: {e}")
            return False
    
    async def update_post_scam_status(self, post_id: str, analysis: Dict[str, Any]):
        """Update post scam status in database"""
        try:
            logger.info(f"Updating scam status for post {post_id}: {analysis}")
            
            # In a real implementation, you'd update the database here
            # await db.execute(
            #     "UPDATE posts SET scam_score = $1, is_scam = $2, "
            #     "processing_status = 'completed' WHERE id = $3",
            #     analysis['scam_score'], analysis['is_scam'], post_id
            # )
            
        except Exception as e:
            logger.error(f"Error updating post scam status: {e}")
            raise
    
    async def close(self):
        """Clean up resources"""
        await self.http_client.aclose()