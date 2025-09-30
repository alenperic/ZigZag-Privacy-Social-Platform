# ZigZag - Privacy-First Social Media Platform

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![Docker](https://img.shields.io/badge/Docker-Ready-blue.svg)](https://www.docker.com/)
[![Node.js](https://img.shields.io/badge/Node.js-18+-green.svg)](https://nodejs.org/)
[![Python](https://img.shields.io/badge/Python-3.11+-blue.svg)](https://python.org/)
[![Next.js](https://img.shields.io/badge/Next.js-14.0-black.svg)](https://nextjs.org/)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.104-009688.svg)](https://fastapi.tiangolo.com/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-15-336791.svg)](https://www.postgresql.org/)

A privacy-first social media platform with AI-driven content scoring, scam detection, and impersonation protection. ZigZag supports multiple content types from quick thoughts to long-form videos, all while maintaining user privacy and promoting quality discourse through intelligent content analysis.

## Table of Contents

- [Features](#-features)
- [Screenshots](#-screenshots)
- [Tech Stack](#-tech-stack)
- [Architecture](#-architecture)
- [Prerequisites](#-prerequisites)
- [Quick Start](#-quick-start)
- [Service Ports & Endpoints](#-service-ports--endpoints)
- [AI Features](#-ai-features)
- [Privacy & Security](#-privacy--security)
- [Subscription & Pricing](#-subscription--pricing)
- [Development](#-development)
- [API Documentation](#-api-documentation)
- [Testing](#-testing)
- [Troubleshooting](#-troubleshooting)
- [Contributing](#-contributing)
- [License](#-license)

## Features

### Multiple Post Types
- **ZigZag Posts**: Quick thoughts and updates (240 characters max)
- **Image Posts**: Share photos and GIFs with 240-character captions
- **Video Posts**: Upload short-form videos up to 60 seconds
- **Blog Posts**: Long-form content up to 5,000 characters with rich formatting
- **Long Videos**: Extended video content up to 36 minutes

### AI-Powered Content Analysis
- **Intelligent Content Scoring**: Multi-dimensional analysis across credibility, empathy, logic, and conciseness
- **Advanced Scam Detection**: Real-time pattern recognition and suspicious link analysis using AI models
- **Impersonation Protection**: Identity fingerprinting with image hash comparison and CLIP embeddings
- **Smart Feed Ranking**: AI-enhanced content discovery based on quality metrics
- **Automated Moderation**: AI-assisted content moderation with human oversight

### Privacy & Security First
- **Zero Tracking**: No user tracking, no behavioral profiling, no data selling
- **End-to-End Security**: JWT-based authentication with bcrypt password hashing (12 rounds)
- **Rate Limiting**: Built-in protection against abuse, spam, and brute-force attacks
- **Data Minimization**: Only collect what's absolutely necessary
- **Community Moderation**: Privacy-respecting reporting system with AI assistance
- **GDPR Ready**: Designed with data protection regulations in mind

### Fair Monetization Model
- **Early Bird Pricing**: $1/month for the first 1,000 users (locked forever)
- **Standard Pricing**: $5/month for quality, sustainable platform development
- **Stripe Integration**: Secure payment processing with PCI compliance
- **No Ads Ever**: User-funded means user-focused
- **Creator Support**: Tip system for content creators (coming soon)

## Screenshots

> Screenshots will be added here showcasing the main feed, post creation, AI scoring, and user profiles.

```
[Main Feed]  [Post Creation]  [AI Scoring Dashboard]  [User Profile]
```

## Tech Stack

### Frontend
- **Next.js 14**: React framework with server-side rendering and optimal performance
- **TypeScript**: Type-safe development with enhanced IDE support
- **Tailwind CSS**: Utility-first CSS framework for responsive design
- **Headless UI**: Accessible component primitives
- **React Query**: Powerful data synchronization and caching
- **Zustand**: Lightweight state management
- **Framer Motion**: Smooth animations and transitions
- **React Hook Form**: Performant form validation
- **Stripe Elements**: Integrated payment components

### Backend
- **Fastify**: High-performance Node.js web framework
- **PostgreSQL 15**: Robust relational database with advanced features
- **Redis 7**: In-memory data structure store for caching and sessions
- **RabbitMQ 3**: Message broker for asynchronous task processing
- **JWT & bcrypt**: Secure authentication and password hashing
- **Sharp**: High-performance image processing
- **Winston**: Structured logging for debugging and monitoring

### AI Service
- **FastAPI**: Modern Python web framework for AI endpoints
- **Ollama**: Local AI model serving (LLaMA 2, Phi, CodeLLaMA)
- **CLIP**: Image and text embedding for impersonation detection
- **Python 3.11+**: Latest Python features and performance improvements

### Infrastructure
- **Docker & Docker Compose**: Containerization and orchestration
- **Nginx**: Reverse proxy and load balancing (production)
- **GitHub Actions**: CI/CD pipeline for automated testing and deployment

## Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                        Client Layer                              │
│  ┌────────────┐  ┌────────────┐  ┌────────────┐                │
│  │  Web App   │  │   Mobile   │  │   Tablet   │                │
│  │  (Next.js) │  │  Browser   │  │  Browser   │                │
│  └──────┬─────┘  └──────┬─────┘  └──────┬─────┘                │
└─────────┼────────────────┼────────────────┼──────────────────────┘
          │                │                │
          └────────────────┴────────────────┘
                           │
          ┌────────────────▼────────────────┐
          │    Nginx Reverse Proxy (Prod)   │
          │         Port: 7680/7643         │
          └────────────────┬────────────────┘
                           │
          ┌────────────────┴────────────────┐
          │                                  │
┌─────────▼─────────┐           ┌───────────▼────────────┐
│    Frontend       │           │      Backend           │
│    (Next.js)      │◄──────────┤      (Fastify)         │
│    Port: 7381     │   REST    │      Port: 7492        │
└───────────────────┘   API     └────────┬───────────────┘
                                         │
                    ┌────────────────────┼─────────────────────┐
                    │                    │                     │
          ┌─────────▼─────────┐  ┌──────▼──────┐  ┌──────────▼─────────┐
          │   PostgreSQL      │  │    Redis    │  │     RabbitMQ       │
          │   Port: 7264      │  │  Port: 7951 │  │  Port: 7483/7574   │
          │  (User Data,      │  │  (Cache,    │  │  (Task Queue,      │
          │   Posts, Media)   │  │  Sessions)  │  │   Async Jobs)      │
          └───────────────────┘  └─────────────┘  └────────────────────┘

                                         │
                              ┌──────────▼───────────┐
                              │    AI Service        │
                              │    (FastAPI)         │
                              │    Port: 7653        │
                              └──────────┬───────────┘
                                         │
                              ┌──────────▼───────────┐
                              │       Ollama         │
                              │    Port: 7829        │
                              │  (LLaMA 2, Phi,      │
                              │   CodeLLaMA Models)  │
                              └──────────────────────┘
```

### Data Flow

1. **User Request**: Client sends request to Frontend (Next.js)
2. **API Call**: Frontend communicates with Backend (Fastify) via REST API
3. **Authentication**: Backend validates JWT tokens and checks permissions
4. **Data Processing**: Backend queries PostgreSQL, caches in Redis
5. **AI Analysis**: Content sent to AI Service for scoring via RabbitMQ
6. **AI Scoring**: AI Service uses Ollama models for content analysis
7. **Response**: Results cached and returned through the stack
8. **Real-time Updates**: WebSocket connections for live notifications (planned)

## Prerequisites

Before you begin, ensure you have the following installed:

- **Docker**: Version 20.10+ ([Install Docker](https://docs.docker.com/get-docker/))
- **Docker Compose**: Version 2.0+ ([Install Docker Compose](https://docs.docker.com/compose/install/))
- **Git**: For cloning the repository ([Install Git](https://git-scm.com/downloads))
- **Node.js 18+**: For local development (optional) ([Install Node.js](https://nodejs.org/))
- **Python 3.11+**: For AI service development (optional) ([Install Python](https://www.python.org/downloads/))
- **8GB+ RAM**: Recommended for running all services including AI models
- **GPU (Optional)**: NVIDIA GPU for faster AI inference (CUDA support)

## Quick Start

### 1. Clone the Repository

```bash
git clone https://github.com/yourusername/privacy-social-platform.git
cd privacy-social-platform
```

### 2. Environment Configuration

```bash
# Copy environment template
cp .env.example .env

# Edit .env with your configuration
nano .env
```

**Required environment variables:**

```bash
# JWT Secret (generate a strong random string)
JWT_SECRET=your-super-secret-jwt-key-change-in-production-please

# Stripe Keys (get from https://dashboard.stripe.com/apikeys)
STRIPE_SECRET_KEY=sk_test_your_stripe_secret_key
STRIPE_PUBLISHABLE_KEY=pk_test_your_stripe_publishable_key
STRIPE_WEBHOOK_SECRET=whsec_your_webhook_secret

# Database Configuration (default works for Docker)
DATABASE_URL=postgresql://postgres:password@postgres:5432/privacy_social
REDIS_URL=redis://redis:6379

# Optional: Google Safe Browsing API for enhanced scam detection
GOOGLE_SAFE_BROWSING_API_KEY=your_google_safe_browsing_api_key
```

### 3. Start All Services

```bash
# Start all services with Docker Compose
docker-compose up -d

# View logs from all services
docker-compose logs -f

# Or view logs from specific service
docker-compose logs -f backend
docker-compose logs -f ai-service
```

### 4. Initialize Database

```bash
# Run database migrations
docker-compose exec backend npm run migrate

# Optional: Seed with sample data for development
docker-compose exec backend npm run seed
```

### 5. Download AI Models

```bash
# Pull required AI models (this may take 10-20 minutes)
docker-compose exec ollama ollama pull llama2
docker-compose exec ollama ollama pull phi
docker-compose exec ollama ollama pull codellama:7b-instruct

# Verify models are installed
docker-compose exec ollama ollama list
```

### 6. Access the Platform

**Local Access:**
- Frontend: http://localhost:7381
- Backend API: http://localhost:7492/health
- AI Service: http://localhost:7653/docs
- RabbitMQ Management: http://localhost:7574 (guest/guest)

**Network Access (from other devices on your network):**
- Replace `localhost` with your machine's IP address (e.g., `http://192.168.0.185:7381`)
- Run `hostname -I` (Linux) or `ipconfig` (Windows) to find your IP address

### 7. Create Your First Account

1. Navigate to http://localhost:7381
2. Click "Sign Up"
3. Enter your details
4. Verify email (if enabled)
5. Start posting!

## Service Ports & Endpoints

### External Ports (Host Machine)

| Service | External Port | Internal Port | Purpose |
|---------|--------------|---------------|---------|
| **Frontend** | 7381 | 3000 | ZigZag Web Application |
| **Backend API** | 7492 | 4000 | REST API Server |
| **AI Service** | 7653 | 8000 | AI Content Scoring & Analysis |
| **Ollama** | 7829 | 11434 | Local AI Model Serving |
| **PostgreSQL** | 7264 | 5432 | Database Server |
| **Redis** | 7951 | 6379 | Cache & Session Store |
| **RabbitMQ** | 7483 | 5672 | Message Queue |
| **RabbitMQ UI** | 7574 | 15672 | Queue Management Interface |
| **Nginx (Prod)** | 7680/7643 | 80/443 | Reverse Proxy & SSL |

### Key API Endpoints

#### Health Checks
```bash
GET  /health              # Backend health status
GET  /ai/health          # AI service health status
```

#### Authentication
```bash
POST /api/auth/signup     # Create new user account
POST /api/auth/login      # User login with credentials
POST /api/auth/logout     # User logout (clear session)
GET  /api/auth/me         # Get current authenticated user
POST /api/auth/refresh    # Refresh JWT access token
```

#### Posts
```bash
POST /api/posts/zigzag      # Create quick ZigZag post (240 chars)
POST /api/posts/image       # Create image post with caption
POST /api/posts/video       # Create video post (up to 60s)
POST /api/posts/blog        # Create long-form blog post (5000 chars)
POST /api/posts/long-video  # Create long video (up to 36 min)
GET  /api/posts            # Get posts feed (with pagination)
GET  /api/posts/:id        # Get specific post by ID
PUT  /api/posts/:id        # Update post (owner only)
DELETE /api/posts/:id      # Delete post (owner only)
```

#### Social Interactions
```bash
POST /api/posts/:id/like    # Like a post
POST /api/posts/:id/unlike  # Unlike a post
POST /api/posts/:id/comment # Comment on a post
GET  /api/posts/:id/comments # Get post comments
POST /api/users/:id/follow   # Follow a user
POST /api/users/:id/unfollow # Unfollow a user
```

#### AI Services
```bash
POST /ai/score              # Score content (credibility, empathy, logic)
POST /ai/scam-check         # Check content for scam indicators
POST /ai/impersonation      # Check for impersonation attempts
GET  /ai/models             # List available AI models
GET  /ai/health             # AI service health & model status
```

#### Subscription & Payments
```bash
GET  /api/subscription/status     # Get user subscription status
POST /api/subscription/create     # Create new subscription
POST /api/subscription/cancel     # Cancel subscription
POST /api/subscription/webhook    # Stripe webhook handler
GET  /api/subscription/pricing    # Get current pricing tiers
```

## AI Features

ZigZag leverages state-of-the-art AI models running locally via Ollama to provide intelligent content analysis without compromising user privacy.

### Content Scoring System

Every post is automatically analyzed across four dimensions:

#### 1. Credibility Score (0-10)
- **Purpose**: Evaluate factual accuracy and trustworthiness
- **Analysis**: Claims verification, source credibility, factual consistency
- **Use Case**: Helps users identify reliable information
- **Model**: LLaMA 2 with custom prompting

#### 2. Empathy Score (0-10)
- **Purpose**: Measure emotional intelligence and compassion
- **Analysis**: Tone detection, emotional awareness, respectful language
- **Use Case**: Promotes constructive dialogue and reduces toxicity
- **Model**: Phi with emotion classification

#### 3. Logic Score (0-10)
- **Purpose**: Assess reasoning quality and argumentation
- **Analysis**: Logical consistency, argument structure, fallacy detection
- **Use Case**: Encourages critical thinking and rational discourse
- **Model**: CodeLLaMA for structured reasoning analysis

#### 4. Conciseness Score (0-10)
- **Purpose**: Evaluate clarity and efficiency of communication
- **Analysis**: Wordiness, redundancy, information density
- **Use Case**: Rewards clear, efficient communication
- **Model**: LLaMA 2 with length-aware scoring

### Scam Detection Engine

Real-time protection against various scam types:

- **Phishing Detection**: Identifies suspicious links and impersonation attempts
- **Financial Scams**: Flags get-rich-quick schemes and pyramid schemes
- **Pattern Recognition**: Machine learning-based scam pattern matching
- **URL Analysis**: Integration with Google Safe Browsing API (optional)
- **Risk Scoring**: 0-100 scale with automatic flagging above threshold
- **Community Reporting**: User reports enhance AI detection accuracy

**Scam Categories Detected:**
- Cryptocurrency scams
- Investment fraud
- Romance scams
- Tech support scams
- Prize/lottery scams
- Impersonation attempts

### Impersonation Protection

Multi-layer identity verification system:

#### Identity Fingerprinting
- **Username Normalization**: Case-insensitive, special character handling
- **Image Hash Comparison**: Perceptual hashing for profile picture similarity
- **CLIP Embeddings**: Deep learning-based visual similarity detection
- **Duplicate Detection**: Automatic flagging of suspicious accounts

#### Verification System
- **Manual Review**: Flagged accounts reviewed by moderators
- **Verification Badges**: Trusted accounts get verification status
- **Historical Analysis**: Account behavior patterns over time
- **Community Validation**: User reports for suspicious profiles

### AI Model Management

```bash
# View loaded models
curl http://localhost:7653/ai/models

# Example response:
{
  "models": [
    {
      "name": "llama2",
      "size": "3.8GB",
      "status": "loaded",
      "purpose": "Content scoring"
    },
    {
      "name": "phi",
      "size": "1.6GB",
      "status": "loaded",
      "purpose": "Empathy analysis"
    }
  ],
  "gpu_available": true,
  "memory_usage": "5.4GB"
}
```

### Privacy-Preserving AI

All AI processing happens locally on your infrastructure:
- **No External API Calls**: Models run on your hardware via Ollama
- **Data Stays Local**: Content never leaves your servers
- **No Training on User Data**: Models are pre-trained, user data never used for training
- **Transparent Scoring**: Users can see how their content is evaluated
- **Opt-Out Available**: Users can disable AI scoring on their content

## Privacy & Security

### Privacy-First Design Principles

1. **No Tracking**: We don't track user behavior, clicks, or browsing patterns
2. **No Data Selling**: User data is never sold or shared with third parties
3. **Data Minimization**: Only collect essential information needed for core functionality
4. **Transparency**: Users know exactly what data we store and why
5. **User Control**: Easy data export and account deletion
6. **Local AI**: All content analysis happens on our infrastructure, not external APIs

### Authentication & Authorization

- **JWT Tokens**: Secure HTTP-only cookies for session management
- **bcrypt Hashing**: Password hashing with 12 rounds (industry standard)
- **Rate Limiting**:
  - Login attempts: 5 per 15 minutes
  - API requests: 100 per minute per user
  - Post creation: 10 per hour
- **CORS Protection**: Strict origin policies
- **CSRF Protection**: Token-based protection for state-changing operations

### Data Security

- **Encryption at Rest**: Database encryption for sensitive data
- **Encryption in Transit**: TLS/SSL for all network communication
- **Input Validation**: Joi schema validation for all API inputs
- **SQL Injection Prevention**: Parameterized queries only
- **XSS Protection**: Content sanitization and CSP headers
- **File Upload Security**:
  - Type validation (magic number checking)
  - Size limits (images: 10MB, videos: 500MB)
  - Virus scanning (optional with ClamAV)

### Content Moderation

- **AI-Assisted**: Automatic flagging of problematic content
- **Human Review**: Moderator review for flagged content
- **Community Reports**: User reporting system with abuse prevention
- **Appeals Process**: Users can appeal moderation decisions
- **Transparent Rules**: Clear community guidelines
- **Audit Logs**: All moderation actions logged for accountability

### GDPR Compliance

- **Right to Access**: Users can download all their data
- **Right to Deletion**: Complete account and data deletion
- **Right to Rectification**: Users can edit their information
- **Data Portability**: Export data in JSON format
- **Privacy by Design**: Privacy considerations in every feature
- **DPO Contact**: Designated data protection officer (for production)

## Subscription & Pricing

### Pricing Tiers

#### Early Bird Special - $1/month
- **Limited to first 1,000 users**
- **Permanent pricing** - locked at $1/month forever
- All premium features included
- Early access to new features
- Priority support
- Special "Early Supporter" badge

#### Standard Pricing - $5/month
- **After first 1,000 users**
- All premium features
- AI-powered content scoring
- Scam and impersonation protection
- No ads, ever
- Support sustainable development
- Priority support

### What's Included

All subscribers get access to:
- Unlimited posts (all types)
- AI content scoring and analysis
- Scam detection protection
- Impersonation protection
- Full privacy features
- High-quality video uploads
- Advanced search and discovery
- Creator tools and analytics
- No advertisements
- Priority customer support

### Payment Processing

- **Powered by Stripe**: PCI-compliant payment processing
- **Secure**: Industry-standard encryption and security
- **Flexible**: Credit/debit cards, various payment methods
- **Easy Management**: Cancel or modify subscription anytime
- **Transparent**: No hidden fees or surprise charges
- **Invoices**: Automatic email receipts

### Subscription Management

```bash
# Check your subscription status
GET /api/subscription/status

# Response:
{
  "status": "active",
  "tier": "early_bird",
  "price": 100,  # in cents
  "billing_cycle": "monthly",
  "next_billing_date": "2025-11-01",
  "early_bird_user": true
}
```

### Free Trial

- **7-day free trial** for new users
- Full access to all features
- No credit card required initially
- Cancel anytime during trial period

### Non-Profit & Educational Discounts

- **Students**: 50% off with valid student email
- **Non-Profits**: Free access for registered organizations
- **Researchers**: Free API access for academic research
- Contact us for verification and approval

## Development

### Local Development Setup

#### Backend Development

```bash
cd backend

# Install dependencies
npm install

# Set up environment variables
cp ../.env.example .env

# Run database migrations
npm run migrate

# Start development server with hot reload
npm run dev

# Backend will be available at http://localhost:4000
```

**Backend Scripts:**
```bash
npm run dev          # Start development server with nodemon
npm start            # Start production server
npm test             # Run Jest test suite
npm run test:watch   # Run tests in watch mode
npm run lint         # Check code style with ESLint
npm run lint:fix     # Auto-fix linting issues
npm run typecheck    # Type checking with TypeScript
npm run migrate      # Run database migrations
npm run seed         # Seed database with sample data
```

#### Frontend Development

```bash
cd frontend

# Install dependencies
npm install

# Set up environment variables
echo "NEXT_PUBLIC_API_URL=http://localhost:4000" > .env.local
echo "NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=pk_test_..." >> .env.local

# Start development server
npm run dev

# Frontend will be available at http://localhost:3000
```

**Frontend Scripts:**
```bash
npm run dev          # Start Next.js dev server
npm run build        # Build for production
npm start            # Start production server
npm run lint         # Check code style
npm run type-check   # TypeScript type checking
```

#### AI Service Development

```bash
cd ai-service

# Create virtual environment
python -m venv venv
source venv/bin/activate  # On Windows: venv\Scripts\activate

# Install dependencies
pip install -r requirements.txt

# Start development server with auto-reload
uvicorn main:app --reload --host 0.0.0.0 --port 8000

# AI Service will be available at http://localhost:8000
# Interactive API docs at http://localhost:8000/docs
```

**AI Service Commands:**
```bash
uvicorn main:app --reload        # Dev server with auto-reload
pytest                           # Run test suite
pytest --cov                     # Run tests with coverage
pytest -v -s                     # Verbose test output
black .                          # Format code
flake8 .                         # Lint code
mypy .                           # Type checking
```

### Docker Development

```bash
# Build and start all services
docker-compose up --build

# Rebuild specific service
docker-compose up --build backend

# View logs
docker-compose logs -f
docker-compose logs -f backend

# Execute commands in container
docker-compose exec backend npm test
docker-compose exec backend npm run migrate

# Access container shell
docker-compose exec backend sh
docker-compose exec postgres psql -U postgres -d privacy_social

# Stop all services
docker-compose down

# Stop and remove volumes (WARNING: deletes data)
docker-compose down -v
```

### Database Management

```bash
# Access PostgreSQL
docker-compose exec postgres psql -U postgres -d privacy_social

# Common SQL commands
\dt                    # List all tables
\d users              # Describe users table
\q                    # Quit psql

# Backup database
docker-compose exec -T postgres pg_dump -U postgres privacy_social > backup.sql

# Restore database
docker-compose exec -T postgres psql -U postgres privacy_social < backup.sql

# Reset database (WARNING: deletes all data)
docker-compose down -v
docker-compose up -d postgres
docker-compose exec backend npm run migrate
```

### Code Style & Standards

#### TypeScript/JavaScript
- **Style Guide**: Airbnb JavaScript Style Guide
- **Linting**: ESLint with TypeScript support
- **Formatting**: Prettier with 2-space indentation
- **Type Safety**: Strict TypeScript configuration
- **Naming Conventions**:
  - camelCase for variables and functions
  - PascalCase for components and classes
  - UPPER_SNAKE_CASE for constants

#### Python
- **Style Guide**: PEP 8
- **Formatting**: Black (line length: 100)
- **Linting**: Flake8
- **Type Hints**: Required for all functions
- **Docstrings**: Google style

#### Git Commit Messages
Follow [Conventional Commits](https://www.conventionalcommits.org/):
```
feat: add user profile editing
fix: resolve login token expiration issue
docs: update API documentation
refactor: simplify post creation logic
test: add tests for scam detection
chore: update dependencies
```

## API Documentation

### Interactive Documentation

When running locally, visit:
- **Backend API**: http://localhost:7492/documentation (Swagger UI)
- **AI Service**: http://localhost:7653/docs (OpenAPI/Swagger)

### Authentication Flow

```javascript
// 1. Sign up
POST /api/auth/signup
{
  "username": "john_doe",
  "email": "john@example.com",
  "password": "SecureP@ssw0rd!",
  "displayName": "John Doe"
}

// 2. Login
POST /api/auth/login
{
  "email": "john@example.com",
  "password": "SecureP@ssw0rd!"
}
// Returns JWT token in HTTP-only cookie

// 3. Make authenticated requests
GET /api/auth/me
Headers: Cookie: token=<jwt_token>

// 4. Refresh token (before expiration)
POST /api/auth/refresh
Headers: Cookie: token=<jwt_token>

// 5. Logout
POST /api/auth/logout
```

### Creating Posts

```javascript
// ZigZag Post (240 characters)
POST /api/posts/zigzag
Content-Type: application/json
{
  "content": "This is my first ZigZag post! Excited to be on a privacy-first platform."
}

// Image Post
POST /api/posts/image
Content-Type: multipart/form-data
{
  "image": <file>,
  "caption": "Beautiful sunset today!",
  "altText": "Sunset over mountains"
}

// Blog Post
POST /api/posts/blog
Content-Type: application/json
{
  "title": "Why Privacy Matters in Social Media",
  "content": "Long-form content up to 5000 characters...",
  "tags": ["privacy", "social-media", "technology"]
}

// Video Post
POST /api/posts/video
Content-Type: multipart/form-data
{
  "video": <file>,
  "caption": "Check out this tutorial!",
  "duration": 45  // seconds
}
```

### AI Content Scoring

```javascript
// Score content before posting (optional)
POST /ai/score
Content-Type: application/json
{
  "content": "Your post content here..."
}

// Response:
{
  "scores": {
    "credibility": 8.5,
    "empathy": 7.2,
    "logic": 8.8,
    "conciseness": 9.1
  },
  "overall": 8.4,
  "analysis": "Content demonstrates strong logical reasoning...",
  "suggestions": [
    "Consider adding sources for factual claims",
    "Tone could be slightly more empathetic"
  ]
}
```

### Error Handling

All API errors follow this format:

```javascript
{
  "error": true,
  "statusCode": 400,
  "message": "Validation failed",
  "details": {
    "field": "email",
    "issue": "Invalid email format"
  }
}
```

**Common Status Codes:**
- `200`: Success
- `201`: Created
- `400`: Bad Request (validation error)
- `401`: Unauthorized (invalid/missing token)
- `403`: Forbidden (insufficient permissions)
- `404`: Not Found
- `429`: Too Many Requests (rate limit exceeded)
- `500`: Internal Server Error

## Testing

### Backend Tests

```bash
cd backend

# Run all tests
npm test

# Run tests in watch mode
npm run test:watch

# Run tests with coverage
npm test -- --coverage

# Run specific test file
npm test -- auth.test.js

# Run integration tests
npm test -- --testPathPattern=integration
```

**Test Structure:**
```
backend/
├── tests/
│   ├── unit/
│   │   ├── auth.test.js
│   │   ├── posts.test.js
│   │   └── users.test.js
│   ├── integration/
│   │   ├── api.test.js
│   │   └── database.test.js
│   └── e2e/
│       └── workflows.test.js
```

### Frontend Tests

```bash
cd frontend

# Run Jest tests
npm test

# Run tests with coverage
npm test -- --coverage

# Run E2E tests with Playwright
npm run test:e2e

# Run E2E tests in UI mode
npm run test:e2e:ui
```

### AI Service Tests

```bash
cd ai-service

# Run all tests
pytest

# Run with coverage
pytest --cov=. --cov-report=html

# Run specific test file
pytest tests/test_scoring.py

# Run with verbose output
pytest -v -s
```

### Load Testing

```bash
# Install Apache Bench (if not installed)
# Ubuntu/Debian: sudo apt-get install apache2-utils
# macOS: brew install ab

# Test backend API
ab -n 1000 -c 10 http://localhost:7492/health

# Test with authentication
ab -n 1000 -c 10 -H "Authorization: Bearer <token>" \
   http://localhost:7492/api/posts

# Use k6 for advanced load testing
k6 run tests/load/api-load-test.js
```

## Troubleshooting

### Common Issues

#### Services Won't Start

**Problem**: Docker containers fail to start

```bash
# Check service status
docker-compose ps

# View error logs
docker-compose logs backend
docker-compose logs ai-service

# Common fixes:
docker-compose down -v          # Remove volumes
docker-compose build --no-cache # Rebuild without cache
docker-compose up -d            # Start fresh
```

#### Database Connection Errors

**Problem**: Backend can't connect to PostgreSQL

```bash
# Verify PostgreSQL is running
docker-compose ps postgres

# Check PostgreSQL logs
docker-compose logs postgres

# Test connection
docker-compose exec postgres psql -U postgres -c "SELECT 1;"

# Reset database
docker-compose down -v
docker-compose up -d postgres
# Wait 10 seconds for PostgreSQL to initialize
docker-compose exec backend npm run migrate
```

#### AI Models Not Loading

**Problem**: Ollama models not found or not loading

```bash
# Check Ollama is running
docker-compose ps ollama

# List installed models
docker-compose exec ollama ollama list

# Pull models again
docker-compose exec ollama ollama pull llama2
docker-compose exec ollama ollama pull phi

# Check AI service logs
docker-compose logs ai-service

# Test Ollama directly
curl http://localhost:7829/api/tags
```

#### Port Already in Use

**Problem**: Port conflict with existing service

```bash
# Find what's using the port (Linux/Mac)
sudo lsof -i :7381

# Find what's using the port (Windows)
netstat -ano | findstr :7381

# Kill the process
kill -9 <PID>  # Linux/Mac
taskkill /PID <PID> /F  # Windows

# Or change port in docker-compose.yml
# Change "7381:3000" to "8888:3000" for example
```

#### Out of Memory Errors

**Problem**: Docker containers crashing due to memory

```bash
# Check memory usage
docker stats

# Increase Docker memory limit
# Docker Desktop: Settings → Resources → Memory → 8GB+

# Reduce AI model memory usage
# In docker-compose.yml, remove GPU settings
# Use smaller models: phi instead of llama2
```

#### Frontend Can't Connect to Backend

**Problem**: API requests failing from frontend

```bash
# Check backend is accessible
curl http://localhost:7492/health

# Check frontend environment variables
cat frontend/.env.local

# Should have:
NEXT_PUBLIC_API_URL=http://localhost:7492

# If accessing from network device:
NEXT_PUBLIC_API_URL=http://192.168.0.185:7492

# Restart frontend
docker-compose restart frontend
```

#### Stripe Webhook Errors

**Problem**: Payment webhooks not working

```bash
# For local testing, use Stripe CLI
stripe login
stripe listen --forward-to localhost:7492/api/subscription/webhook

# Update webhook secret in .env
STRIPE_WEBHOOK_SECRET=whsec_xxx

# Test webhook
stripe trigger payment_intent.succeeded
```

#### Permission Errors

**Problem**: Permission denied errors in containers

```bash
# Fix file permissions (Linux/Mac)
sudo chown -R $USER:$USER .

# Fix within container
docker-compose exec backend chmod -R 755 /app

# Run container as root (not recommended for production)
docker-compose exec -u root backend sh
```

### Performance Optimization

#### Database Performance

```sql
-- Check slow queries
SELECT pid, now() - pg_stat_activity.query_start AS duration, query
FROM pg_stat_activity
WHERE (now() - pg_stat_activity.query_start) > interval '5 seconds';

-- Add indexes for common queries
CREATE INDEX idx_posts_user_id ON posts(user_id);
CREATE INDEX idx_posts_created_at ON posts(created_at DESC);
CREATE INDEX idx_follows_follower_id ON follows(follower_id);
```

#### Redis Caching

```bash
# Check Redis memory usage
docker-compose exec redis redis-cli INFO memory

# Monitor cache hit rate
docker-compose exec redis redis-cli INFO stats | grep hits

# Clear cache if needed
docker-compose exec redis redis-cli FLUSHALL
```

#### AI Service Performance

```bash
# Use GPU if available (update docker-compose.yml)
deploy:
  resources:
    reservations:
      devices:
        - driver: nvidia
          count: 1
          capabilities: [gpu]

# Use smaller, faster models for development
# phi (1.6GB) instead of llama2 (3.8GB)

# Implement caching for repeated content
# AI Service already caches results in Redis
```

### Getting Help

If you're still experiencing issues:

1. **Check Logs**: Always check service logs first
   ```bash
   docker-compose logs -f
   ```

2. **Search Issues**: Check [GitHub Issues](https://github.com/yourusername/privacy-social-platform/issues)

3. **Create Issue**: If problem persists, create a detailed issue with:
   - Steps to reproduce
   - Error messages and logs
   - System information (OS, Docker version)
   - docker-compose.yml modifications (if any)

4. **Community Support**: Join our Discord for community help

## Contributing

We welcome contributions from the community! Here's how you can help:

### Ways to Contribute

- **Code**: Fix bugs, add features, improve performance
- **Documentation**: Improve docs, add examples, fix typos
- **Testing**: Write tests, report bugs, test new features
- **Design**: UI/UX improvements, icons, graphics
- **Translation**: Help translate the platform to other languages
- **Community**: Answer questions, help others, write tutorials

### Development Workflow

1. **Fork the Repository**
   ```bash
   # Click "Fork" on GitHub
   git clone https://github.com/yourusername/privacy-social-platform.git
   cd privacy-social-platform
   ```

2. **Create a Feature Branch**
   ```bash
   git checkout -b feature/amazing-new-feature
   # or
   git checkout -b fix/bug-description
   ```

3. **Make Your Changes**
   - Write clean, documented code
   - Follow existing code style
   - Add tests for new features
   - Update documentation as needed

4. **Test Your Changes**
   ```bash
   # Backend tests
   cd backend && npm test

   # Frontend tests
   cd frontend && npm test

   # AI service tests
   cd ai-service && pytest
   ```

5. **Commit Your Changes**
   ```bash
   git add .
   git commit -m "feat: add amazing new feature"
   # Follow Conventional Commits format
   ```

6. **Push to Your Fork**
   ```bash
   git push origin feature/amazing-new-feature
   ```

7. **Create Pull Request**
   - Go to GitHub and click "New Pull Request"
   - Fill out the PR template
   - Link related issues
   - Wait for review

### Pull Request Guidelines

- **Clear Description**: Explain what and why
- **Small Changes**: Keep PRs focused and manageable
- **Tests Required**: All new features must have tests
- **Documentation**: Update docs for user-facing changes
- **Code Style**: Follow existing patterns and style
- **Conventional Commits**: Use semantic commit messages

### Code Review Process

1. **Automated Checks**: CI/CD runs tests and linting
2. **Maintainer Review**: Core team reviews code and design
3. **Feedback**: Address review comments
4. **Approval**: Once approved, PR will be merged
5. **Deployment**: Changes deployed to staging, then production

### Development Guidelines

- **Privacy First**: Never compromise user privacy
- **Security**: Security issues get highest priority
- **Accessibility**: Ensure features are accessible (WCAG 2.1)
- **Performance**: Optimize for speed and efficiency
- **Testing**: Maintain high test coverage (>80%)
- **Documentation**: Document public APIs and complex logic

### Reporting Bugs

Use the bug report template and include:
- Clear description of the issue
- Steps to reproduce
- Expected vs actual behavior
- Screenshots/videos if applicable
- Environment details (OS, browser, Docker version)
- Error messages and logs

### Suggesting Features

Use the feature request template and include:
- Clear description of the feature
- Use case and benefits
- Possible implementation approach
- Mockups or examples (if applicable)
- Privacy and security considerations

### Security Vulnerabilities

**DO NOT** create public issues for security vulnerabilities.

Instead, email security@zigzag.app with:
- Description of the vulnerability
- Steps to reproduce
- Potential impact
- Suggested fix (if any)

We aim to respond within 48 hours and will credit you in our security acknowledgments.

## License

This project is licensed under the **MIT License** - see the [LICENSE](LICENSE) file for details.

### MIT License Summary

```
Copyright (c) 2025 Privacy Social Platform Team

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT.
```

### Third-Party Licenses

This project uses various open-source libraries. See [THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md) for details.

## Support & Community

### Documentation
- **Full Documentation**: [docs.zigzag.app](https://docs.zigzag.app) (coming soon)
- **API Reference**: [api.zigzag.app/docs](https://api.zigzag.app/docs) (coming soon)
- **Architecture Guide**: See [ARCHITECTURE.md](ARCHITECTURE.md) (coming soon)

### Community
- **Discord**: [Join our community](https://discord.gg/zigzag) (coming soon)
- **GitHub Discussions**: [Ask questions and share ideas](https://github.com/yourusername/privacy-social-platform/discussions)
- **Twitter**: [@ZigZagPlatform](https://twitter.com/ZigZagPlatform) (coming soon)
- **Blog**: [blog.zigzag.app](https://blog.zigzag.app) (coming soon)

### Support
- **GitHub Issues**: [Report bugs and request features](https://github.com/yourusername/privacy-social-platform/issues)
- **Email Support**: support@zigzag.app (coming soon)
- **Status Page**: [status.zigzag.app](https://status.zigzag.app) (coming soon)

### Acknowledgments

Special thanks to the open-source projects that make ZigZag possible:

- **[Ollama](https://ollama.ai/)** - Local AI model serving
- **[Fastify](https://www.fastify.io/)** - Fast and low overhead web framework
- **[Next.js](https://nextjs.org/)** - The React framework for production
- **[FastAPI](https://fastapi.tiangolo.com/)** - Modern Python web framework
- **[PostgreSQL](https://www.postgresql.org/)** - World's most advanced open source database
- **[Redis](https://redis.io/)** - In-memory data structure store
- **[RabbitMQ](https://www.rabbitmq.com/)** - Message broker
- **[Stripe](https://stripe.com/)** - Payment processing platform
- **[Docker](https://www.docker.com/)** - Containerization platform

And to all our contributors and early supporters who believe in a privacy-first future for social media!

---

**Built with privacy, powered by AI, driven by community.**

**Star this project if you believe in privacy-first social media!** ⭐
