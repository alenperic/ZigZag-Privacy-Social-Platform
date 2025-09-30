const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const Joi = require('joi');
const db = require('../database/connection');
const { authenticate } = require('../middleware/auth');

const signupSchema = Joi.object({
  email: Joi.string().email().required(),
  username: Joi.string().alphanum().min(3).max(30).required(),
  password: Joi.string().min(8).pattern(new RegExp('^(?=.*[a-z])(?=.*[A-Z])(?=.*[0-9])(?=.*[!@#\$%\^&\*])')).required(),
  displayName: Joi.string().min(1).max(100).required()
});

const loginSchema = Joi.object({
  email: Joi.string().email().required(),
  password: Joi.string().required()
});

async function routes(fastify, options) {
  // Signup endpoint
  fastify.post('/signup', {
    schema: {
      body: signupSchema
    }
  }, async (request, reply) => {
    const { email, username, password, displayName } = request.body;
    
    try {
      // Check if user already exists
      const existingUser = await db.query(
        'SELECT id FROM users WHERE email = $1 OR username = $2',
        [email, username]
      );
      
      if (existingUser.rows.length > 0) {
        reply.code(409);
        throw new Error('User with this email or username already exists');
      }
      
      // Hash password
      const saltRounds = 12;
      const passwordHash = await bcrypt.hash(password, saltRounds);
      
      // Check if early bird subscription is available
      const earlyBirdResult = await db.query('SELECT is_early_bird_available()');
      const isEarlyBirdAvailable = earlyBirdResult.rows[0].is_early_bird_available;
      
      // Create user
      const result = await db.query(
        `INSERT INTO users (email, username, password_hash, display_name, is_early_bird) 
         VALUES ($1, $2, $3, $4, $5) 
         RETURNING id, email, username, display_name, is_early_bird, created_at`,
        [email, username, passwordHash, displayName, isEarlyBirdAvailable]
      );
      
      const user = result.rows[0];
      
      // Generate JWT token
      const token = jwt.sign(
        { userId: user.id },
        process.env.JWT_SECRET,
        { expiresIn: '7d' }
      );
      
      // Set HTTP-only cookie
      reply.setCookie('token', token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        maxAge: 7 * 24 * 60 * 60 * 1000 // 7 days
      });
      
      reply.code(201);
      return {
        message: 'User created successfully',
        user: {
          id: user.id,
          email: user.email,
          username: user.username,
          displayName: user.display_name,
          isEarlyBird: user.is_early_bird
        },
        token
      };
    } catch (error) {
      if (error.code === '23505') {
        reply.code(409);
        throw new Error('User with this email or username already exists');
      }
      throw error;
    }
  });

  // Login endpoint
  fastify.post('/login', {
    schema: {
      body: loginSchema
    }
  }, async (request, reply) => {
    const { email, password } = request.body;
    
    try {
      // Get user
      const result = await db.query(
        'SELECT id, email, username, display_name, password_hash, is_verified, subscription_status, is_early_bird FROM users WHERE email = $1',
        [email]
      );
      
      if (result.rows.length === 0) {
        reply.code(401);
        throw new Error('Invalid email or password');
      }
      
      const user = result.rows[0];
      
      // Verify password
      const isValidPassword = await bcrypt.compare(password, user.password_hash);
      
      if (!isValidPassword) {
        reply.code(401);
        throw new Error('Invalid email or password');
      }
      
      // Generate JWT token
      const token = jwt.sign(
        { userId: user.id },
        process.env.JWT_SECRET,
        { expiresIn: '7d' }
      );
      
      // Set HTTP-only cookie
      reply.setCookie('token', token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        maxAge: 7 * 24 * 60 * 60 * 1000 // 7 days
      });
      
      return {
        message: 'Login successful',
        user: {
          id: user.id,
          email: user.email,
          username: user.username,
          displayName: user.display_name,
          isVerified: user.is_verified,
          subscriptionStatus: user.subscription_status,
          isEarlyBird: user.is_early_bird
        },
        token
      };
    } catch (error) {
      throw error;
    }
  });

  // Logout endpoint
  fastify.post('/logout', {
    preHandler: authenticate
  }, async (request, reply) => {
    reply.clearCookie('token');
    return { message: 'Logged out successfully' };
  });

  // Get current user endpoint
  fastify.get('/me', {
    preHandler: authenticate
  }, async (request, reply) => {
    const result = await db.query(
      `SELECT id, email, username, display_name, bio, profile_image_url, 
              is_verified, subscription_status, is_early_bird, created_at
       FROM users WHERE id = $1`,
      [request.user.id]
    );
    
    return {
      user: result.rows[0]
    };
  });

  // Refresh token endpoint
  fastify.post('/refresh', {
    preHandler: authenticate
  }, async (request, reply) => {
    // Generate new token
    const token = jwt.sign(
      { userId: request.user.id },
      process.env.JWT_SECRET,
      { expiresIn: '7d' }
    );
    
    // Set new HTTP-only cookie
    reply.setCookie('token', token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 7 * 24 * 60 * 60 * 1000 // 7 days
    });
    
    return {
      message: 'Token refreshed successfully',
      token
    };
  });
}

module.exports = routes;