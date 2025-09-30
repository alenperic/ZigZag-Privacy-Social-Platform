const Joi = require('joi');
const crypto = require('crypto');
const db = require('../database/connection');
const { authenticate } = require('../middleware/auth');

async function routes(fastify, options) {
  // Check identity fingerprint for potential duplicates
  fastify.post('/check', {
    preHandler: authenticate,
    schema: {
      body: Joi.object({
        username: Joi.string().alphanum().min(3).max(30).required(),
        imageHash: Joi.string().optional()
      })
    }
  }, async (request, reply) => {
    const { username, imageHash } = request.body;
    const userId = request.user.id;
    
    try {
      // Calculate identity fingerprint
      const identityFingerprint = crypto
        .createHash('sha256')
        .update(username.toLowerCase() + (imageHash || ''))
        .digest('hex');
      
      // Check for existing users with similar identity fingerprint
      const similarUsers = await db.query(
        `SELECT id, username, display_name, profile_image_url, created_at,
                identity_fingerprint
         FROM users 
         WHERE identity_fingerprint = $1 AND id != $2`,
        [identityFingerprint, userId]
      );
      
      // Check for users with similar usernames (edit distance)
      const similarUsernames = await db.query(
        `SELECT id, username, display_name, profile_image_url, created_at
         FROM users 
         WHERE levenshtein(LOWER(username), LOWER($1)) <= 2 
           AND id != $2 
           AND LENGTH(username) >= 3
         ORDER BY levenshtein(LOWER(username), LOWER($1))
         LIMIT 10`,
        [username, userId]
      );
      
      let riskLevel = 'low';
      const warnings = [];
      
      if (similarUsers.rows.length > 0) {
        riskLevel = 'high';
        warnings.push('Identical identity fingerprint detected');
        
        // Create identity duplicate record
        for (const similarUser of similarUsers.rows) {
          await db.query(
            `INSERT INTO identity_duplicates 
             (user_id, duplicate_user_id, similarity_score, detection_method)
             VALUES ($1, $2, 1.0, 'hash_match')
             ON CONFLICT (user_id, duplicate_user_id) DO NOTHING`,
            [userId, similarUser.id]
          );
        }
      }
      
      if (similarUsernames.rows.length > 0) {
        const highSimilarity = similarUsernames.rows.filter(user => {
          const distance = levenshteinDistance(username.toLowerCase(), user.username.toLowerCase());
          return distance <= 1;
        });
        
        if (highSimilarity.length > 0) {
          riskLevel = riskLevel === 'high' ? 'high' : 'medium';
          warnings.push('Similar username detected');
        }
      }
      
      return {
        riskLevel,
        warnings,
        identityFingerprint,
        similarUsers: similarUsers.rows.map(user => ({
          id: user.id,
          username: user.username,
          displayName: user.display_name,
          profileImageUrl: user.profile_image_url,
          createdAt: user.created_at
        })),
        similarUsernames: similarUsernames.rows.map(user => ({
          id: user.id,
          username: user.username,
          displayName: user.display_name,
          similarity: 1 - (levenshteinDistance(username.toLowerCase(), user.username.toLowerCase()) / Math.max(username.length, user.username.length))
        }))
      };
    } catch (error) {
      throw error;
    }
  });

  // Get identity duplicates for a user
  fastify.get('/duplicates', {
    preHandler: authenticate
  }, async (request, reply) => {
    const userId = request.user.id;
    
    try {
      const result = await db.query(
        `SELECT id.id, id.similarity_score, id.detection_method, id.status, id.created_at,
                u.username, u.display_name, u.profile_image_url, u.created_at as user_created_at
         FROM identity_duplicates id
         JOIN users u ON id.duplicate_user_id = u.id
         WHERE id.user_id = $1
         ORDER BY id.similarity_score DESC, id.created_at DESC`,
        [userId]
      );
      
      return {
        duplicates: result.rows
      };
    } catch (error) {
      throw error;
    }
  });

  // Report identity duplicate as false positive
  fastify.put('/duplicates/:duplicateId/false-positive', {
    preHandler: authenticate
  }, async (request, reply) => {
    const { duplicateId } = request.params;
    const userId = request.user.id;
    
    try {
      const result = await db.query(
        `UPDATE identity_duplicates 
         SET status = 'false_positive'
         WHERE id = $1 AND user_id = $2
         RETURNING id, status`,
        [duplicateId, userId]
      );
      
      if (result.rows.length === 0) {
        reply.code(404);
        throw new Error('Identity duplicate record not found');
      }
      
      return {
        message: 'Marked as false positive',
        duplicate: result.rows[0]
      };
    } catch (error) {
      throw error;
    }
  });

  // Get identity verification status
  fastify.get('/verification-status', {
    preHandler: authenticate
  }, async (request, reply) => {
    const userId = request.user.id;
    
    try {
      const result = await db.query(
        `SELECT is_verified, identity_fingerprint, profile_image_hash,
                (SELECT COUNT(*) FROM identity_duplicates 
                 WHERE user_id = $1 AND status = 'pending') as pending_duplicates,
                (SELECT COUNT(*) FROM reports 
                 WHERE reported_user_id = $1 AND report_type = 'impersonation' 
                   AND status IN ('pending', 'investigating')) as impersonation_reports
         FROM users WHERE id = $1`,
        [userId]
      );
      
      const user = result.rows[0];
      
      let verificationStatus = 'unverified';
      const issues = [];
      
      if (user.pending_duplicates > 0) {
        issues.push('Potential duplicate accounts detected');
      }
      
      if (user.impersonation_reports > 0) {
        issues.push('Impersonation reports pending investigation');
      }
      
      if (user.is_verified) {
        verificationStatus = 'verified';
      } else if (issues.length === 0 && user.identity_fingerprint) {
        verificationStatus = 'eligible';
      } else if (issues.length > 0) {
        verificationStatus = 'flagged';
      }
      
      return {
        verificationStatus,
        isVerified: user.is_verified,
        hasIdentityFingerprint: !!user.identity_fingerprint,
        hasProfileImage: !!user.profile_image_hash,
        pendingDuplicates: user.pending_duplicates,
        impersonationReports: user.impersonation_reports,
        issues
      };
    } catch (error) {
      throw error;
    }
  });

  // Admin endpoint to manually verify a user
  fastify.post('/admin/:userId/verify', {
    preHandler: authenticate,
    // TODO: Add admin role check middleware
    schema: {
      body: Joi.object({
        verified: Joi.boolean().required(),
        notes: Joi.string().max(500).optional()
      })
    }
  }, async (request, reply) => {
    const { userId: targetUserId } = request.params;
    const { verified, notes } = request.body;
    
    try {
      const result = await db.query(
        `UPDATE users 
         SET is_verified = $1, updated_at = CURRENT_TIMESTAMP
         WHERE id = $2
         RETURNING id, username, is_verified`,
        [verified, targetUserId]
      );
      
      if (result.rows.length === 0) {
        reply.code(404);
        throw new Error('User not found');
      }
      
      // Log verification action (you might want a separate admin_actions table)
      await db.query(
        `INSERT INTO admin_actions (admin_id, target_user_id, action_type, notes)
         VALUES ($1, $2, $3, $4)`,
        [request.user.id, targetUserId, verified ? 'verify_user' : 'unverify_user', notes]
      );
      
      return {
        message: `User ${verified ? 'verified' : 'unverified'} successfully`,
        user: result.rows[0]
      };
    } catch (error) {
      if (error.code === '42P01') {
        // admin_actions table doesn't exist, skip logging
        return {
          message: `User ${verified ? 'verified' : 'unverified'} successfully`,
          user: result.rows[0]
        };
      }
      throw error;
    }
  });
}

// Helper function to calculate Levenshtein distance
function levenshteinDistance(str1, str2) {
  const matrix = [];
  
  for (let i = 0; i <= str2.length; i++) {
    matrix[i] = [i];
  }
  
  for (let j = 0; j <= str1.length; j++) {
    matrix[0][j] = j;
  }
  
  for (let i = 1; i <= str2.length; i++) {
    for (let j = 1; j <= str1.length; j++) {
      if (str2.charAt(i - 1) === str1.charAt(j - 1)) {
        matrix[i][j] = matrix[i - 1][j - 1];
      } else {
        matrix[i][j] = Math.min(
          matrix[i - 1][j - 1] + 1,
          matrix[i][j - 1] + 1,
          matrix[i - 1][j] + 1
        );
      }
    }
  }
  
  return matrix[str2.length][str1.length];
}

module.exports = routes;