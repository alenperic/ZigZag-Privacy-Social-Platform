const jwt = require('jsonwebtoken');
const db = require('../database/connection');

const authenticate = async (request, reply) => {
  try {
    // Try to get token from Authorization header or cookie
    let token = request.headers.authorization?.replace('Bearer ', '');
    
    if (!token && request.cookies.token) {
      token = request.cookies.token;
    }
    
    if (!token) {
      reply.code(401);
      throw new Error('Access token required');
    }
    
    // Verify token
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    
    // Get user from database
    const result = await db.query(
      'SELECT id, email, username, display_name, is_verified, subscription_status FROM users WHERE id = $1',
      [decoded.userId]
    );
    
    if (result.rows.length === 0) {
      reply.code(401);
      throw new Error('Invalid token');
    }
    
    request.user = result.rows[0];
  } catch (error) {
    reply.code(401);
    throw new Error('Invalid or expired token');
  }
};

const requireSubscription = async (request, reply) => {
  if (!request.user) {
    reply.code(401);
    throw new Error('Authentication required');
  }
  
  if (request.user.subscription_status !== 'active') {
    reply.code(402);
    throw new Error('Active subscription required');
  }
};

const requireVerification = async (request, reply) => {
  if (!request.user) {
    reply.code(401);
    throw new Error('Authentication required');
  }
  
  if (!request.user.is_verified) {
    reply.code(403);
    throw new Error('Account verification required');
  }
};

module.exports = {
  authenticate,
  requireSubscription,
  requireVerification
};