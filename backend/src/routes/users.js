const Joi = require('joi');
const crypto = require('crypto');
const sharp = require('sharp');
const imagehash = require('imagehash');
const db = require('../database/connection');
const queue = require('../services/queue');
const { authenticate } = require('../middleware/auth');

const updateProfileSchema = Joi.object({
  displayName: Joi.string().min(1).max(100).optional(),
  bio: Joi.string().max(500).optional(),
  username: Joi.string().alphanum().min(3).max(30).optional()
});

async function routes(fastify, options) {
  // Get user profile
  fastify.get('/:username', async (request, reply) => {
    const { username } = request.params;
    
    try {
      const result = await db.query(
        `SELECT id, username, display_name, bio, profile_image_url, 
                is_verified, created_at,
                (SELECT COUNT(*) FROM follows WHERE following_id = u.id) as followers_count,
                (SELECT COUNT(*) FROM follows WHERE follower_id = u.id) as following_count,
                (SELECT COUNT(*) FROM posts WHERE user_id = u.id AND visibility = 'public') as posts_count
         FROM users u WHERE username = $1`,
        [username]
      );
      
      if (result.rows.length === 0) {
        reply.code(404);
        throw new Error('User not found');
      }
      
      return { user: result.rows[0] };
    } catch (error) {
      throw error;
    }
  });

  // Update user profile
  fastify.put('/profile', {
    preHandler: authenticate,
    schema: {
      body: updateProfileSchema
    }
  }, async (request, reply) => {
    const userId = request.user.id;
    const updates = request.body;
    
    try {
      if (updates.username) {
        // Check if username is already taken
        const existingUser = await db.query(
          'SELECT id FROM users WHERE username = $1 AND id != $2',
          [updates.username, userId]
        );
        
        if (existingUser.rows.length > 0) {
          reply.code(409);
          throw new Error('Username already taken');
        }
      }
      
      // Build dynamic update query
      const setClause = [];
      const values = [];
      let paramIndex = 1;
      
      Object.entries(updates).forEach(([key, value]) => {
        if (value !== undefined) {
          const dbKey = key === 'displayName' ? 'display_name' : key;
          setClause.push(`${dbKey} = $${paramIndex}`);
          values.push(value);
          paramIndex++;
        }
      });
      
      if (setClause.length === 0) {
        reply.code(400);
        throw new Error('No valid updates provided');
      }
      
      setClause.push('updated_at = CURRENT_TIMESTAMP');
      values.push(userId);
      
      const result = await db.query(
        `UPDATE users SET ${setClause.join(', ')} 
         WHERE id = $${paramIndex} 
         RETURNING id, username, display_name, bio, profile_image_url, updated_at`,
        values
      );
      
      return {
        message: 'Profile updated successfully',
        user: result.rows[0]
      };
    } catch (error) {
      if (error.code === '23505') {
        reply.code(409);
        throw new Error('Username already taken');
      }
      throw error;
    }
  });

  // Upload profile image
  fastify.post('/profile/image', {
    preHandler: authenticate
  }, async (request, reply) => {
    const userId = request.user.id;
    
    try {
      const data = await request.file();
      
      if (!data) {
        reply.code(400);
        throw new Error('No file uploaded');
      }
      
      // Validate file type
      const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];
      if (!allowedTypes.includes(data.mimetype)) {
        reply.code(400);
        throw new Error('Invalid file type. Only JPEG, PNG, and WebP are allowed');
      }
      
      // Process image with Sharp
      const buffer = await data.file.toBuffer();
      const processedBuffer = await sharp(buffer)
        .resize(400, 400, { fit: 'cover' })
        .jpeg({ quality: 90 })
        .toBuffer();
      
      // Generate image hash for impersonation detection
      const hash = await new Promise((resolve, reject) => {
        imagehash.hash(processedBuffer, 16, 'hex', (error, hash) => {
          if (error) reject(error);
          else resolve(hash);
        });
      });
      
      // Save image (in a real app, you'd upload to S3/CloudStorage)
      const filename = `profile_${userId}_${Date.now()}.jpg`;
      const imagePath = `uploads/profiles/${filename}`;
      
      // Create directory if it doesn't exist
      const fs = require('fs');
      const path = require('path');
      const uploadsDir = path.join(process.cwd(), 'uploads', 'profiles');
      if (!fs.existsSync(uploadsDir)) {
        fs.mkdirSync(uploadsDir, { recursive: true });
      }
      
      // Write file
      fs.writeFileSync(path.join(uploadsDir, filename), processedBuffer);
      
      // Get current user data for fingerprint calculation
      const userResult = await db.query(
        'SELECT username FROM users WHERE id = $1',
        [userId]
      );
      const username = userResult.rows[0].username;
      
      // Calculate identity fingerprint
      const identityFingerprint = crypto
        .createHash('sha256')
        .update(username.toLowerCase() + hash)
        .digest('hex');
      
      // Update user record
      const result = await db.query(
        `UPDATE users 
         SET profile_image_url = $1, 
             profile_image_hash = $2,
             identity_fingerprint = $3,
             updated_at = CURRENT_TIMESTAMP
         WHERE id = $4
         RETURNING profile_image_url`,
        [imagePath, hash, identityFingerprint, userId]
      );
      
      // Queue impersonation check
      await queue.addForImpersonationCheck(userId, username, imagePath);
      
      return {
        message: 'Profile image updated successfully',
        profileImageUrl: result.rows[0].profile_image_url
      };
    } catch (error) {
      throw error;
    }
  });

  // Follow/unfollow user
  fastify.post('/:userId/follow', {
    preHandler: authenticate
  }, async (request, reply) => {
    const { userId: targetUserId } = request.params;
    const followerId = request.user.id;
    
    if (followerId === targetUserId) {
      reply.code(400);
      throw new Error('Cannot follow yourself');
    }
    
    try {
      // Check if already following
      const existingFollow = await db.query(
        'SELECT id FROM follows WHERE follower_id = $1 AND following_id = $2',
        [followerId, targetUserId]
      );
      
      if (existingFollow.rows.length > 0) {
        // Unfollow
        await db.query(
          'DELETE FROM follows WHERE follower_id = $1 AND following_id = $2',
          [followerId, targetUserId]
        );
        return { message: 'User unfollowed', following: false };
      } else {
        // Follow
        await db.query(
          'INSERT INTO follows (follower_id, following_id) VALUES ($1, $2)',
          [followerId, targetUserId]
        );
        return { message: 'User followed', following: true };
      }
    } catch (error) {
      if (error.code === '23503') {
        reply.code(404);
        throw new Error('User not found');
      }
      throw error;
    }
  });

  // Get user's posts
  fastify.get('/:username/posts', async (request, reply) => {
    const { username } = request.params;
    const page = parseInt(request.query.page) || 1;
    const limit = Math.min(parseInt(request.query.limit) || 20, 50);
    const offset = (page - 1) * limit;
    
    try {
      const result = await db.query(
        `SELECT p.id, p.content, p.credibility_score, p.empathy_score, 
                p.logic_score, p.conciseness_score, p.overall_score,
                p.is_scam, p.is_flagged, p.created_at,
                (SELECT COUNT(*) FROM likes l WHERE l.post_id = p.id) as like_count,
                (SELECT COUNT(*) FROM comments c WHERE c.post_id = p.id) as comment_count
         FROM posts p
         JOIN users u ON p.user_id = u.id
         WHERE u.username = $1 AND p.visibility = 'public' AND p.is_flagged = false
         ORDER BY p.created_at DESC
         LIMIT $2 OFFSET $3`,
        [username, limit, offset]
      );
      
      return {
        posts: result.rows,
        pagination: {
          page,
          limit,
          hasMore: result.rows.length === limit
        }
      };
    } catch (error) {
      throw error;
    }
  });

  // Get user's followers
  fastify.get('/:username/followers', async (request, reply) => {
    const { username } = request.params;
    const page = parseInt(request.query.page) || 1;
    const limit = Math.min(parseInt(request.query.limit) || 20, 50);
    const offset = (page - 1) * limit;
    
    try {
      const result = await db.query(
        `SELECT u.id, u.username, u.display_name, u.profile_image_url, u.is_verified
         FROM follows f
         JOIN users target ON f.following_id = target.id
         JOIN users u ON f.follower_id = u.id
         WHERE target.username = $1
         ORDER BY f.created_at DESC
         LIMIT $2 OFFSET $3`,
        [username, limit, offset]
      );
      
      return {
        followers: result.rows,
        pagination: {
          page,
          limit,
          hasMore: result.rows.length === limit
        }
      };
    } catch (error) {
      throw error;
    }
  });

  // Get user's following
  fastify.get('/:username/following', async (request, reply) => {
    const { username } = request.params;
    const page = parseInt(request.query.page) || 1;
    const limit = Math.min(parseInt(request.query.limit) || 20, 50);
    const offset = (page - 1) * limit;
    
    try {
      const result = await db.query(
        `SELECT u.id, u.username, u.display_name, u.profile_image_url, u.is_verified
         FROM follows f
         JOIN users follower ON f.follower_id = follower.id
         JOIN users u ON f.following_id = u.id
         WHERE follower.username = $1
         ORDER BY f.created_at DESC
         LIMIT $2 OFFSET $3`,
        [username, limit, offset]
      );
      
      return {
        following: result.rows,
        pagination: {
          page,
          limit,
          hasMore: result.rows.length === limit
        }
      };
    } catch (error) {
      throw error;
    }
  });
}

module.exports = routes;