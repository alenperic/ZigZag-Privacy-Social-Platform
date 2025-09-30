const Joi = require('joi');
const db = require('../database/connection');
const { authenticate } = require('../middleware/auth');

const reportSchema = Joi.object({
  reportedUserId: Joi.string().uuid().optional(),
  reportedPostId: Joi.string().uuid().optional(),
  reportType: Joi.string().valid('scam', 'impersonation', 'harassment', 'spam', 'other').required(),
  description: Joi.string().min(10).max(1000).required()
}).or('reportedUserId', 'reportedPostId');

async function routes(fastify, options) {
  // Create a report
  fastify.post('/', {
    preHandler: authenticate,
    schema: {
      body: reportSchema
    }
  }, async (request, reply) => {
    const { reportedUserId, reportedPostId, reportType, description } = request.body;
    const reporterId = request.user.id;
    
    try {
      // Validate that the reported user/post exists
      if (reportedUserId) {
        const userCheck = await db.query(
          'SELECT id FROM users WHERE id = $1',
          [reportedUserId]
        );
        
        if (userCheck.rows.length === 0) {
          reply.code(404);
          throw new Error('Reported user not found');
        }
        
        // Check if user is trying to report themselves
        if (reportedUserId === reporterId) {
          reply.code(400);
          throw new Error('Cannot report yourself');
        }
      }
      
      if (reportedPostId) {
        const postCheck = await db.query(
          'SELECT id, user_id FROM posts WHERE id = $1',
          [reportedPostId]
        );
        
        if (postCheck.rows.length === 0) {
          reply.code(404);
          throw new Error('Reported post not found');
        }
        
        // Check if user is trying to report their own post
        if (postCheck.rows[0].user_id === reporterId) {
          reply.code(400);
          throw new Error('Cannot report your own post');
        }
      }
      
      // Check for duplicate reports
      const duplicateCheck = await db.query(
        `SELECT id FROM reports 
         WHERE reporter_id = $1 
           AND ((reported_user_id = $2 AND $2 IS NOT NULL) OR (reported_post_id = $3 AND $3 IS NOT NULL))
           AND status IN ('pending', 'investigating')`,
        [reporterId, reportedUserId, reportedPostId]
      );
      
      if (duplicateCheck.rows.length > 0) {
        reply.code(409);
        throw new Error('You have already reported this user/post');
      }
      
      // Create the report
      const result = await db.query(
        `INSERT INTO reports (reporter_id, reported_user_id, reported_post_id, report_type, description)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id, report_type, status, created_at`,
        [reporterId, reportedUserId, reportedPostId, reportType, description]
      );
      
      const report = result.rows[0];
      
      // Auto-flag content based on report type
      if (reportType === 'scam' && reportedPostId) {
        await db.query(
          'UPDATE posts SET is_flagged = true WHERE id = $1',
          [reportedPostId]
        );
      }
      
      if (reportType === 'impersonation' && reportedUserId) {
        // Temporarily reduce visibility of potentially impersonating account
        await db.query(
          `UPDATE posts SET visibility = 'hidden' 
           WHERE user_id = $1 AND created_at >= CURRENT_TIMESTAMP - INTERVAL '7 days'`,
          [reportedUserId]
        );
      }
      
      reply.code(201);
      return {
        message: 'Report submitted successfully',
        report: {
          id: report.id,
          reportType: report.report_type,
          status: report.status,
          createdAt: report.created_at
        }
      };
    } catch (error) {
      throw error;
    }
  });

  // Get user's reports
  fastify.get('/my-reports', {
    preHandler: authenticate
  }, async (request, reply) => {
    const reporterId = request.user.id;
    const page = parseInt(request.query.page) || 1;
    const limit = Math.min(parseInt(request.query.limit) || 20, 50);
    const offset = (page - 1) * limit;
    
    try {
      const result = await db.query(
        `SELECT r.id, r.report_type, r.description, r.status, r.created_at, r.resolved_at,
                ru.username as reported_username, ru.display_name as reported_display_name,
                p.content as reported_post_content
         FROM reports r
         LEFT JOIN users ru ON r.reported_user_id = ru.id
         LEFT JOIN posts p ON r.reported_post_id = p.id
         WHERE r.reporter_id = $1
         ORDER BY r.created_at DESC
         LIMIT $2 OFFSET $3`,
        [reporterId, limit, offset]
      );
      
      return {
        reports: result.rows,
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

  // Get report details
  fastify.get('/:reportId', {
    preHandler: authenticate
  }, async (request, reply) => {
    const { reportId } = request.params;
    const userId = request.user.id;
    
    try {
      const result = await db.query(
        `SELECT r.id, r.report_type, r.description, r.status, r.admin_notes, 
                r.created_at, r.resolved_at,
                ru.username as reported_username, ru.display_name as reported_display_name,
                p.content as reported_post_content
         FROM reports r
         LEFT JOIN users ru ON r.reported_user_id = ru.id
         LEFT JOIN posts p ON r.reported_post_id = p.id
         WHERE r.id = $1 AND r.reporter_id = $2`,
        [reportId, userId]
      );
      
      if (result.rows.length === 0) {
        reply.code(404);
        throw new Error('Report not found');
      }
      
      return { report: result.rows[0] };
    } catch (error) {
      throw error;
    }
  });

  // Get report statistics (for user dashboard)
  fastify.get('/stats', {
    preHandler: authenticate
  }, async (request, reply) => {
    const userId = request.user.id;
    
    try {
      const stats = await db.query(
        `SELECT 
           COUNT(*) as total_reports,
           COUNT(CASE WHEN status = 'pending' THEN 1 END) as pending_reports,
           COUNT(CASE WHEN status = 'investigating' THEN 1 END) as investigating_reports,
           COUNT(CASE WHEN status = 'resolved' THEN 1 END) as resolved_reports,
           COUNT(CASE WHEN status = 'dismissed' THEN 1 END) as dismissed_reports,
           COUNT(CASE WHEN report_type = 'scam' THEN 1 END) as scam_reports,
           COUNT(CASE WHEN report_type = 'impersonation' THEN 1 END) as impersonation_reports
         FROM reports 
         WHERE reporter_id = $1`,
        [userId]
      );
      
      return { stats: stats.rows[0] };
    } catch (error) {
      throw error;
    }
  });

  // Admin endpoints (would typically require admin authentication)
  
  // Get all reports (admin only)
  fastify.get('/admin/all', {
    preHandler: authenticate
    // TODO: Add admin role check middleware
  }, async (request, reply) => {
    const page = parseInt(request.query.page) || 1;
    const limit = Math.min(parseInt(request.query.limit) || 20, 50);
    const offset = (page - 1) * limit;
    const status = request.query.status; // pending, investigating, resolved, dismissed
    const reportType = request.query.reportType;
    
    try {
      let whereClause = 'WHERE 1=1';
      const queryParams = [limit, offset];
      let paramIndex = 3;
      
      if (status) {
        whereClause += ` AND r.status = $${paramIndex}`;
        queryParams.push(status);
        paramIndex++;
      }
      
      if (reportType) {
        whereClause += ` AND r.report_type = $${paramIndex}`;
        queryParams.push(reportType);
        paramIndex++;
      }
      
      const result = await db.query(
        `SELECT r.id, r.report_type, r.description, r.status, r.created_at,
                reporter.username as reporter_username,
                ru.username as reported_username, ru.display_name as reported_display_name,
                p.content as reported_post_content
         FROM reports r
         JOIN users reporter ON r.reporter_id = reporter.id
         LEFT JOIN users ru ON r.reported_user_id = ru.id
         LEFT JOIN posts p ON r.reported_post_id = p.id
         ${whereClause}
         ORDER BY r.created_at DESC
         LIMIT $1 OFFSET $2`,
        queryParams
      );
      
      return {
        reports: result.rows,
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

  // Update report status (admin only)
  fastify.put('/admin/:reportId/status', {
    preHandler: authenticate,
    // TODO: Add admin role check middleware
    schema: {
      body: Joi.object({
        status: Joi.string().valid('pending', 'investigating', 'resolved', 'dismissed').required(),
        adminNotes: Joi.string().max(1000).optional()
      })
    }
  }, async (request, reply) => {
    const { reportId } = request.params;
    const { status, adminNotes } = request.body;
    
    try {
      const result = await db.query(
        `UPDATE reports 
         SET status = $1, 
             admin_notes = $2,
             resolved_at = CASE WHEN $1 IN ('resolved', 'dismissed') THEN CURRENT_TIMESTAMP ELSE NULL END
         WHERE id = $3
         RETURNING id, status, resolved_at`,
        [status, adminNotes, reportId]
      );
      
      if (result.rows.length === 0) {
        reply.code(404);
        throw new Error('Report not found');
      }
      
      return {
        message: 'Report status updated successfully',
        report: result.rows[0]
      };
    } catch (error) {
      throw error;
    }
  });
}

module.exports = routes;