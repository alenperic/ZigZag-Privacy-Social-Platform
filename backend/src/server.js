const fastify = require('fastify')({ logger: true });
const path = require('path');
require('dotenv').config();

// Security and CORS
fastify.register(require('@fastify/helmet'), {
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", "'unsafe-inline'", "js.stripe.com"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      imgSrc: ["'self'", "data:", "https:"],
      connectSrc: ["'self'", "wss:", "https:"],
      frameSrc: ["js.stripe.com"]
    }
  }
});

fastify.register(require('@fastify/cors'), {
  origin: process.env.NODE_ENV === 'production' 
    ? ['https://yourdomain.com'] 
    : ['http://localhost:3000'],
  credentials: true
});

// Rate limiting
fastify.register(require('@fastify/rate-limit'), {
  max: 100,
  timeWindow: '1 minute'
});

// Multipart file uploads
fastify.register(require('@fastify/multipart'), {
  limits: {
    fieldNameSize: 100,
    fieldSize: 100,
    fields: 10,
    fileSize: 10 * 1024 * 1024, // 10MB
    files: 5,
    headerPairs: 2000
  }
});

// JWT and cookies
fastify.register(require('@fastify/jwt'), {
  secret: process.env.JWT_SECRET || 'your-super-secret-jwt-key'
});

fastify.register(require('@fastify/cookie'), {
  secret: process.env.JWT_SECRET || 'your-super-secret-jwt-key',
  parseOptions: {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax'
  }
});

// Database and Redis connections
const db = require('./database/connection');
const redis = require('./services/redis');
const queue = require('./services/queue');

// Routes
fastify.register(require('./routes/auth'), { prefix: '/api/auth' });
fastify.register(require('./routes/users'), { prefix: '/api/users' });
fastify.register(require('./routes/posts'), { prefix: '/api/posts' });
fastify.register(require('./routes/feed'), { prefix: '/api/feed' });
fastify.register(require('./routes/reports'), { prefix: '/api/reports' });
fastify.register(require('./routes/subscription'), { prefix: '/api/subscription' });
fastify.register(require('./routes/identity'), { prefix: '/api/identity' });

// Health check endpoint
fastify.get('/health', async (request, reply) => {
  try {
    // Check database connection
    await db.query('SELECT 1');
    
    // Check Redis connection
    await redis.ping();
    
    return { status: 'healthy', timestamp: new Date().toISOString() };
  } catch (error) {
    reply.code(500);
    return { status: 'unhealthy', error: error.message };
  }
});

// Global error handler
fastify.setErrorHandler((error, request, reply) => {
  fastify.log.error(error);
  
  if (error.validation) {
    reply.code(400);
    return {
      error: 'Validation Error',
      message: error.message,
      details: error.validation
    };
  }
  
  if (error.statusCode) {
    reply.code(error.statusCode);
    return {
      error: error.name || 'Error',
      message: error.message
    };
  }
  
  reply.code(500);
  return {
    error: 'Internal Server Error',
    message: process.env.NODE_ENV === 'production' 
      ? 'Something went wrong' 
      : error.message
  };
});

// Graceful shutdown
const gracefulShutdown = async (signal) => {
  fastify.log.info(`Received ${signal}, shutting down gracefully`);
  
  try {
    await db.end();
    await redis.quit();
    await queue.close();
    await fastify.close();
    process.exit(0);
  } catch (error) {
    fastify.log.error('Error during shutdown:', error);
    process.exit(1);
  }
};

process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));

// Start server
const start = async () => {
  try {
    await fastify.listen({ 
      port: process.env.PORT || 4000, 
      host: '0.0.0.0' 
    });
    fastify.log.info('🚀 Privacy Social Platform Backend started successfully');
  } catch (error) {
    fastify.log.error(error);
    process.exit(1);
  }
};

start();