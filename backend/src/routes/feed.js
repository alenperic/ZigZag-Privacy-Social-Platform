const db = require('../database/connection');
const redis = require('../services/redis');
const { authenticate } = require('../middleware/auth');

async function routes(fastify, options) {
  // Get personalized feed
  fastify.get('/', {
    preHandler: authenticate
  }, async (request, reply) => {
    const userId = request.user.id;
    const page = parseInt(request.query.page) || 1;
    const limit = Math.min(parseInt(request.query.limit) || 20, 50);
    const offset = (page - 1) * limit;
    
    try {
      // Get cached feed first
      const cacheKey = `feed:${userId}:${page}:${limit}`;
      const cachedFeed = await redis.get(cacheKey);
      
      if (cachedFeed) {
        return JSON.parse(cachedFeed);
      }
      
      // Generate personalized feed based on follows and AI scores
      const result = await db.query(`
        WITH user_feed AS (
          SELECT DISTINCT p.id, p.user_id, p.content, p.credibility_score, 
                 p.empathy_score, p.logic_score, p.conciseness_score, p.overall_score,
                 p.is_scam, p.is_flagged, p.created_at,
                 u.username, u.display_name, u.profile_image_url, u.is_verified,
                 (SELECT COUNT(*) FROM likes l WHERE l.post_id = p.id) as like_count,
                 (SELECT COUNT(*) FROM comments c WHERE c.post_id = p.id) as comment_count,
                 (CASE WHEN f.following_id IS NOT NULL THEN 1 ELSE 0 END) as is_following,
                 (CASE WHEN ul.user_id IS NOT NULL THEN true ELSE false END) as user_liked,
                 -- Engagement score calculation
                 (p.overall_score * 0.4 + 
                  (EXTRACT(EPOCH FROM (CURRENT_TIMESTAMP - p.created_at)) / 3600)::float * -0.1 +
                  (SELECT COUNT(*) FROM likes l WHERE l.post_id = p.id)::float * 0.3 +
                  (SELECT COUNT(*) FROM comments c WHERE c.post_id = p.id)::float * 0.3) as engagement_score
          FROM posts p
          JOIN users u ON p.user_id = u.id
          LEFT JOIN follows f ON (f.following_id = p.user_id AND f.follower_id = $1)
          LEFT JOIN likes ul ON (ul.post_id = p.id AND ul.user_id = $1)
          WHERE p.visibility = 'public' 
            AND p.is_flagged = false
            AND (f.following_id IS NOT NULL OR p.overall_score > 6.0)
            AND (p.is_scam = false OR p.scam_score < 0.3)
        )
        SELECT * FROM user_feed
        ORDER BY engagement_score DESC, created_at DESC
        LIMIT $2 OFFSET $3
      `, [userId, limit, offset]);
      
      const feedData = {
        posts: result.rows,
        pagination: {
          page,
          limit,
          hasMore: result.rows.length === limit
        }
      };
      
      // Cache feed for 5 minutes
      await redis.setEx(cacheKey, 300, JSON.stringify(feedData));
      
      return feedData;
    } catch (error) {
      throw error;
    }
  });

  // Get trending posts
  fastify.get('/trending', async (request, reply) => {
    const page = parseInt(request.query.page) || 1;
    const limit = Math.min(parseInt(request.query.limit) || 20, 50);
    const offset = (page - 1) * limit;
    const timeframe = request.query.timeframe || '24h'; // 24h, 7d, 30d
    
    try {
      // Get cached trending posts
      const cacheKey = `trending:${timeframe}:${page}:${limit}`;
      const cachedTrending = await redis.get(cacheKey);
      
      if (cachedTrending) {
        return JSON.parse(cachedTrending);
      }
      
      let timeCondition = "p.created_at >= CURRENT_TIMESTAMP - INTERVAL '24 hours'";
      if (timeframe === '7d') {
        timeCondition = "p.created_at >= CURRENT_TIMESTAMP - INTERVAL '7 days'";
      } else if (timeframe === '30d') {
        timeCondition = "p.created_at >= CURRENT_TIMESTAMP - INTERVAL '30 days'";
      }
      
      const result = await db.query(`
        SELECT p.id, p.content, p.credibility_score, p.empathy_score, 
               p.logic_score, p.conciseness_score, p.overall_score,
               p.is_scam, p.is_flagged, p.created_at,
               u.username, u.display_name, u.profile_image_url, u.is_verified,
               (SELECT COUNT(*) FROM likes l WHERE l.post_id = p.id) as like_count,
               (SELECT COUNT(*) FROM comments c WHERE c.post_id = p.id) as comment_count,
               -- Trending score calculation
               ((SELECT COUNT(*) FROM likes l WHERE l.post_id = p.id)::float * 0.4 +
                (SELECT COUNT(*) FROM comments c WHERE c.post_id = p.id)::float * 0.3 +
                p.overall_score * 0.2 +
                (24 - EXTRACT(EPOCH FROM (CURRENT_TIMESTAMP - p.created_at)) / 3600)::float * 0.1) as trending_score
        FROM posts p
        JOIN users u ON p.user_id = u.id
        WHERE p.visibility = 'public' 
          AND p.is_flagged = false
          AND p.is_scam = false
          AND ${timeCondition}
        ORDER BY trending_score DESC, like_count DESC
        LIMIT $1 OFFSET $2
      `, [limit, offset]);
      
      const trendingData = {
        posts: result.rows,
        timeframe,
        pagination: {
          page,
          limit,
          hasMore: result.rows.length === limit
        }
      };
      
      // Cache for 15 minutes
      await redis.setEx(cacheKey, 900, JSON.stringify(trendingData));
      
      return trendingData;
    } catch (error) {
      throw error;
    }
  });

  // Get top posts by AI scores
  fastify.get('/top-scores', async (request, reply) => {
    const page = parseInt(request.query.page) || 1;
    const limit = Math.min(parseInt(request.query.limit) || 20, 50);
    const offset = (page - 1) * limit;
    const scoreType = request.query.scoreType || 'overall'; // overall, credibility, empathy, logic, conciseness
    
    try {
      const validScoreTypes = ['overall', 'credibility', 'empathy', 'logic', 'conciseness'];
      if (!validScoreTypes.includes(scoreType)) {
        reply.code(400);
        throw new Error('Invalid score type');
      }
      
      const scoreColumn = scoreType === 'overall' ? 'overall_score' : `${scoreType}_score`;
      
      const result = await db.query(`
        SELECT p.id, p.content, p.credibility_score, p.empathy_score, 
               p.logic_score, p.conciseness_score, p.overall_score,
               p.is_scam, p.is_flagged, p.created_at,
               u.username, u.display_name, u.profile_image_url, u.is_verified,
               (SELECT COUNT(*) FROM likes l WHERE l.post_id = p.id) as like_count,
               (SELECT COUNT(*) FROM comments c WHERE c.post_id = p.id) as comment_count
        FROM posts p
        JOIN users u ON p.user_id = u.id
        WHERE p.visibility = 'public' 
          AND p.is_flagged = false
          AND p.is_scam = false
          AND p.${scoreColumn} > 0
          AND p.created_at >= CURRENT_TIMESTAMP - INTERVAL '7 days'
        ORDER BY p.${scoreColumn} DESC, p.created_at DESC
        LIMIT $1 OFFSET $2
      `, [limit, offset]);
      
      return {
        posts: result.rows,
        scoreType,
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

  // Search posts
  fastify.get('/search', async (request, reply) => {
    const query = request.query.q;
    const page = parseInt(request.query.page) || 1;
    const limit = Math.min(parseInt(request.query.limit) || 20, 50);
    const offset = (page - 1) * limit;
    
    if (!query || query.trim().length < 2) {
      reply.code(400);
      throw new Error('Search query must be at least 2 characters long');
    }
    
    try {
      const result = await db.query(`
        SELECT p.id, p.content, p.credibility_score, p.empathy_score, 
               p.logic_score, p.conciseness_score, p.overall_score,
               p.is_scam, p.is_flagged, p.created_at,
               u.username, u.display_name, u.profile_image_url, u.is_verified,
               (SELECT COUNT(*) FROM likes l WHERE l.post_id = p.id) as like_count,
               (SELECT COUNT(*) FROM comments c WHERE c.post_id = p.id) as comment_count,
               ts_rank(to_tsvector('english', p.content), plainto_tsquery('english', $1)) as relevance
        FROM posts p
        JOIN users u ON p.user_id = u.id
        WHERE p.visibility = 'public' 
          AND p.is_flagged = false
          AND p.is_scam = false
          AND to_tsvector('english', p.content) @@ plainto_tsquery('english', $1)
        ORDER BY relevance DESC, p.overall_score DESC, p.created_at DESC
        LIMIT $2 OFFSET $3
      `, [query.trim(), limit, offset]);
      
      return {
        posts: result.rows,
        query: query.trim(),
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

  // Get feed statistics
  fastify.get('/stats', {
    preHandler: authenticate
  }, async (request, reply) => {
    const userId = request.user.id;
    
    try {
      const stats = await db.query(`
        SELECT 
          (SELECT COUNT(*) FROM posts p 
           JOIN follows f ON p.user_id = f.following_id 
           WHERE f.follower_id = $1 AND p.created_at >= CURRENT_TIMESTAMP - INTERVAL '24 hours') as new_posts_24h,
          (SELECT COUNT(*) FROM follows WHERE follower_id = $1) as following_count,
          (SELECT AVG(overall_score) FROM posts p 
           JOIN follows f ON p.user_id = f.following_id 
           WHERE f.follower_id = $1 AND p.created_at >= CURRENT_TIMESTAMP - INTERVAL '7 days') as avg_feed_quality,
          (SELECT COUNT(*) FROM posts p 
           JOIN follows f ON p.user_id = f.following_id 
           WHERE f.follower_id = $1 AND p.is_scam = true AND p.created_at >= CURRENT_TIMESTAMP - INTERVAL '7 days') as scam_posts_detected
      `, [userId]);
      
      return {
        stats: stats.rows[0]
      };
    } catch (error) {
      throw error;
    }
  });
}

module.exports = routes;