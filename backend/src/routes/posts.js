const Joi = require('joi');
const path = require('path');
const fs = require('fs').promises;
const sharp = require('sharp');
const db = require('../database/connection');
const redis = require('../services/redis');
const queue = require('../services/queue');
const { authenticate, requireSubscription } = require('../middleware/auth');

// Post type schemas
const zigzagPostSchema = Joi.object({
  content: Joi.string().min(1).max(240).required(),
  postType: Joi.string().valid('zigzag').required()
});

const imagePostSchema = Joi.object({
  content: Joi.string().max(240).required(),
  postType: Joi.string().valid('image').required()
});

const videoPostSchema = Joi.object({
  content: Joi.string().max(240).required(),
  postType: Joi.string().valid('video').required()
});

const blogPostSchema = Joi.object({
  content: Joi.string().min(1).max(5000).required(),
  postType: Joi.string().valid('blog').required()
});

const longVideoSchema = Joi.object({
  content: Joi.string().max(240).optional(),
  postType: Joi.string().valid('long_video').required(),
  title: Joi.string().min(1).max(100).required(),
  description: Joi.string().max(1000).optional()
});

async function routes(fastify, options) {
  // Create ZigZag (short post)
  fastify.post('/zigzag', {
    preHandler: [authenticate, requireSubscription],
    schema: { body: zigzagPostSchema }
  }, async (request, reply) => {
    const { content } = request.body;
    const userId = request.user.id;
    
    try {
      const result = await db.query(
        `INSERT INTO posts (user_id, content, post_type, processing_status) 
         VALUES ($1, $2, 'zigzag', 'pending') 
         RETURNING id, user_id, content, post_type, character_count, created_at, processing_status`,
        [userId, content]
      );
      
      const post = result.rows[0];
      
      // Add to AI processing queue
      await queue.addPostForScoring(post.id, content, userId);
      
      reply.code(201);
      return {
        message: 'ZigZag created successfully',
        post: {
          id: post.id,
          content: post.content,
          postType: post.post_type,
          characterCount: post.character_count,
          createdAt: post.created_at,
          processingStatus: post.processing_status
        }
      };
    } catch (error) {
      throw error;
    }
  });

  // Create image post
  fastify.post('/image', {
    preHandler: [authenticate, requireSubscription]
  }, async (request, reply) => {
    const userId = request.user.id;
    
    try {
      const data = await request.file();
      const content = request.body?.content || '';
      
      if (!data) {
        reply.code(400);
        throw new Error('No image file uploaded');
      }
      
      if (content.length > 240) {
        reply.code(400);
        throw new Error('Content exceeds 240 character limit for image posts');
      }
      
      // Validate file type
      const allowedTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
      if (!allowedTypes.includes(data.mimetype)) {
        reply.code(400);
        throw new Error('Invalid file type. Only JPEG, PNG, WebP, and GIF are allowed');
      }
      
      // Process image
      const buffer = await data.file.toBuffer();
      const filename = `${Date.now()}-${Math.random().toString(36).substring(7)}.jpg`;
      const imagePath = `uploads/images/${filename}`;
      const thumbnailPath = `uploads/thumbnails/${filename}`;
      
      // Create directories
      await fs.mkdir(path.dirname(imagePath), { recursive: true });
      await fs.mkdir(path.dirname(thumbnailPath), { recursive: true });
      
      let processedBuffer, metadata;
      
      if (data.mimetype === 'image/gif') {
        // For GIFs, save as-is but create a thumbnail
        await fs.writeFile(imagePath, buffer);
        
        // Create thumbnail from first frame
        const thumbnailBuffer = await sharp(buffer, { animated: false })
          .resize(400, 400, { fit: 'cover' })
          .jpeg({ quality: 80 })
          .toBuffer();
        
        await fs.writeFile(thumbnailPath, thumbnailBuffer);
        
        metadata = { 
          originalSize: buffer.length,
          isAnimated: true,
          mimeType: data.mimetype
        };
      } else {
        // Process static images
        const image = sharp(buffer);
        const imageMetadata = await image.metadata();
        
        processedBuffer = await image
          .resize(2048, 2048, { fit: 'inside', withoutEnlargement: true })
          .jpeg({ quality: 90 })
          .toBuffer();
        
        // Create thumbnail
        const thumbnailBuffer = await image
          .resize(400, 400, { fit: 'cover' })
          .jpeg({ quality: 80 })
          .toBuffer();
        
        await fs.writeFile(imagePath, processedBuffer);
        await fs.writeFile(thumbnailPath, thumbnailBuffer);
        
        metadata = {
          width: imageMetadata.width,
          height: imageMetadata.height,
          originalSize: buffer.length,
          processedSize: processedBuffer.length,
          format: imageMetadata.format
        };
      }
      
      // Create post
      const postResult = await db.query(
        `INSERT INTO posts (user_id, content, post_type, media_urls, media_metadata, thumbnail_url, processing_status) 
         VALUES ($1, $2, 'image', $3, $4, $5, 'pending') 
         RETURNING id, content, post_type, character_count, created_at`,
        [userId, content, [imagePath], metadata, thumbnailPath]
      );
      
      const post = postResult.rows[0];
      
      // Create media file record
      await db.query(
        `INSERT INTO media_files (post_id, file_url, file_type, file_size_bytes, mime_type, metadata, thumbnail_url)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [post.id, imagePath, 'image', metadata.processedSize || metadata.originalSize, data.mimetype, metadata, thumbnailPath]
      );
      
      // Add to AI processing queue
      await queue.addPostForScoring(post.id, content, userId);
      
      reply.code(201);
      return {
        message: 'Image post created successfully',
        post: {
          id: post.id,
          content: post.content,
          postType: post.post_type,
          characterCount: post.character_count,
          mediaUrls: [imagePath],
          thumbnailUrl: thumbnailPath,
          metadata,
          createdAt: post.created_at
        }
      };
    } catch (error) {
      throw error;
    }
  });

  // Create video post (up to 60 seconds)
  fastify.post('/video', {
    preHandler: [authenticate, requireSubscription]
  }, async (request, reply) => {
    const userId = request.user.id;
    
    try {
      const data = await request.file();
      const content = request.body?.content || '';
      
      if (!data) {
        reply.code(400);
        throw new Error('No video file uploaded');
      }
      
      if (content.length > 240) {
        reply.code(400);
        throw new Error('Content exceeds 240 character limit for video posts');
      }
      
      // Validate file type
      const allowedTypes = ['video/mp4', 'video/webm', 'video/mov', 'video/avi'];
      if (!allowedTypes.includes(data.mimetype)) {
        reply.code(400);
        throw new Error('Invalid file type. Only MP4, WebM, MOV, and AVI are allowed');
      }
      
      const buffer = await data.file.toBuffer();
      const filename = `${Date.now()}-${Math.random().toString(36).substring(7)}.mp4`;
      const videoPath = `uploads/videos/${filename}`;
      const thumbnailPath = `uploads/thumbnails/${filename.replace('.mp4', '.jpg')}`;
      
      // Create directories
      await fs.mkdir(path.dirname(videoPath), { recursive: true });
      await fs.mkdir(path.dirname(thumbnailPath), { recursive: true });
      
      // Save video file
      await fs.writeFile(videoPath, buffer);
      
      // TODO: Use FFmpeg to get video metadata and generate thumbnail
      // For now, we'll use placeholder values
      const metadata = {
        duration: 30, // Placeholder - should be extracted with FFmpeg
        size: buffer.length,
        format: data.mimetype,
        width: 1920, // Placeholder
        height: 1080 // Placeholder
      };
      
      if (metadata.duration > 60) {
        reply.code(400);
        throw new Error('Video duration exceeds 60 second limit for video posts');
      }
      
      // Create post
      const postResult = await db.query(
        `INSERT INTO posts (user_id, content, post_type, media_urls, media_metadata, video_duration_seconds, thumbnail_url, processing_status) 
         VALUES ($1, $2, 'video', $3, $4, $5, $6, 'pending') 
         RETURNING id, content, post_type, character_count, video_duration_seconds, created_at`,
        [userId, content, [videoPath], metadata, metadata.duration, thumbnailPath]
      );
      
      const post = postResult.rows[0];
      
      // Create media file record
      await db.query(
        `INSERT INTO media_files (post_id, file_url, file_type, file_size_bytes, mime_type, metadata, thumbnail_url, processing_status)
         VALUES ($1, $2, $3, $4, $5, $6, $7, 'processing')`,
        [post.id, videoPath, 'video', buffer.length, data.mimetype, metadata, thumbnailPath]
      );
      
      // Add to AI processing queue
      await queue.addPostForScoring(post.id, content, userId);
      
      reply.code(201);
      return {
        message: 'Video post created successfully',
        post: {
          id: post.id,
          content: post.content,
          postType: post.post_type,
          characterCount: post.character_count,
          videoDuration: post.video_duration_seconds,
          mediaUrls: [videoPath],
          thumbnailUrl: thumbnailPath,
          metadata,
          createdAt: post.created_at
        }
      };
    } catch (error) {
      throw error;
    }
  });

  // Create blog post
  fastify.post('/blog', {
    preHandler: [authenticate, requireSubscription],
    schema: { body: blogPostSchema }
  }, async (request, reply) => {
    const { content } = request.body;
    const userId = request.user.id;
    
    try {
      const result = await db.query(
        `INSERT INTO posts (user_id, content, post_type, processing_status) 
         VALUES ($1, $2, 'blog', 'pending') 
         RETURNING id, user_id, content, post_type, character_count, created_at, processing_status`,
        [userId, content]
      );
      
      const post = result.rows[0];
      
      // Add to AI processing queue
      await queue.addPostForScoring(post.id, content, userId);
      
      reply.code(201);
      return {
        message: 'Blog post created successfully',
        post: {
          id: post.id,
          content: post.content,
          postType: post.post_type,
          characterCount: post.character_count,
          createdAt: post.created_at,
          processingStatus: post.processing_status
        }
      };
    } catch (error) {
      throw error;
    }
  });

  // Create long video (up to 36 minutes)
  fastify.post('/long-video', {
    preHandler: [authenticate, requireSubscription]
  }, async (request, reply) => {
    const userId = request.user.id;
    
    try {
      const data = await request.file();
      const { title, description, content } = request.body;
      
      if (!data) {
        reply.code(400);
        throw new Error('No video file uploaded');
      }
      
      if (!title || title.length > 100) {
        reply.code(400);
        throw new Error('Title is required and must be under 100 characters');
      }
      
      // Validate file type
      const allowedTypes = ['video/mp4', 'video/webm', 'video/mov', 'video/avi'];
      if (!allowedTypes.includes(data.mimetype)) {
        reply.code(400);
        throw new Error('Invalid file type. Only MP4, WebM, MOV, and AVI are allowed');
      }
      
      const buffer = await data.file.toBuffer();
      const filename = `${Date.now()}-${Math.random().toString(36).substring(7)}.mp4`;
      const videoPath = `uploads/long-videos/${filename}`;
      const thumbnailPath = `uploads/thumbnails/${filename.replace('.mp4', '.jpg')}`;
      
      // Create directories
      await fs.mkdir(path.dirname(videoPath), { recursive: true });
      await fs.mkdir(path.dirname(thumbnailPath), { recursive: true });
      
      // Save video file
      await fs.writeFile(videoPath, buffer);
      
      // TODO: Use FFmpeg to get video metadata and generate thumbnail
      const metadata = {
        duration: 1800, // Placeholder - should be extracted with FFmpeg
        size: buffer.length,
        format: data.mimetype,
        width: 1920,
        height: 1080,
        title,
        description: description || ''
      };
      
      if (metadata.duration > 2160) { // 36 minutes
        reply.code(400);
        throw new Error('Video duration exceeds 36 minute limit');
      }
      
      // Create post
      const postResult = await db.query(
        `INSERT INTO posts (user_id, content, post_type, media_urls, media_metadata, video_duration_seconds, thumbnail_url, processing_status) 
         VALUES ($1, $2, 'long_video', $3, $4, $5, $6, 'pending') 
         RETURNING id, content, post_type, video_duration_seconds, created_at`,
        [userId, content || title, [videoPath], metadata, metadata.duration, thumbnailPath]
      );
      
      const post = postResult.rows[0];
      
      // Create media file record
      await db.query(
        `INSERT INTO media_files (post_id, file_url, file_type, file_size_bytes, mime_type, metadata, thumbnail_url, processing_status)
         VALUES ($1, $2, $3, $4, $5, $6, $7, 'processing')`,
        [post.id, videoPath, 'video', buffer.length, data.mimetype, metadata, thumbnailPath]
      );
      
      reply.code(201);
      return {
        message: 'Long video uploaded successfully',
        post: {
          id: post.id,
          content: post.content,
          postType: post.post_type,
          videoDuration: post.video_duration_seconds,
          mediaUrls: [videoPath],
          thumbnailUrl: thumbnailPath,
          metadata,
          createdAt: post.created_at
        }
      };
    } catch (error) {
      throw error;
    }
  });

  // Get posts with media (updated to include all post types)
  fastify.get('/', async (request, reply) => {
    const page = parseInt(request.query.page) || 1;
    const limit = Math.min(parseInt(request.query.limit) || 20, 50);
    const offset = (page - 1) * limit;
    const postType = request.query.postType; // Optional filter by post type
    
    try {
      let whereClause = 'WHERE p.visibility = \'public\' AND p.is_flagged = false';
      const queryParams = [limit, offset];
      let paramIndex = 3;
      
      if (postType) {
        whereClause += ` AND p.post_type = $${paramIndex}`;
        queryParams.push(postType);
        paramIndex++;
      }
      
      const result = await db.query(
        `SELECT p.id, p.content, p.post_type, p.character_count, p.video_duration_seconds,
                p.credibility_score, p.empathy_score, p.logic_score, p.conciseness_score, p.overall_score,
                p.is_scam, p.is_flagged, p.visibility, p.media_urls, p.media_metadata, p.thumbnail_url, p.created_at,
                u.username, u.display_name, u.profile_image_url, u.is_verified,
                (SELECT COUNT(*) FROM likes l WHERE l.post_id = p.id) as like_count,
                (SELECT COUNT(*) FROM comments c WHERE c.post_id = p.id) as comment_count
         FROM posts p
         JOIN users u ON p.user_id = u.id
         ${whereClause}
         ORDER BY p.created_at DESC
         LIMIT $1 OFFSET $2`,
        queryParams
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

  // Get post with media files
  fastify.get('/:postId', async (request, reply) => {
    const { postId } = request.params;
    
    try {
      const result = await db.query(
        `SELECT p.*, u.username, u.display_name, u.profile_image_url, u.is_verified,
                (SELECT COUNT(*) FROM likes l WHERE l.post_id = p.id) as like_count,
                (SELECT COUNT(*) FROM comments c WHERE c.post_id = p.id) as comment_count,
                COALESCE(
                  json_agg(
                    json_build_object(
                      'id', mf.id,
                      'fileUrl', mf.file_url,
                      'fileType', mf.file_type,
                      'fileSizeBytes', mf.file_size_bytes,
                      'mimeType', mf.mime_type,
                      'metadata', mf.metadata,
                      'thumbnailUrl', mf.thumbnail_url,
                      'processingStatus', mf.processing_status
                    )
                  ) FILTER (WHERE mf.id IS NOT NULL), 
                  '[]'::json
                ) as media_files
         FROM posts p
         JOIN users u ON p.user_id = u.id
         LEFT JOIN media_files mf ON p.id = mf.post_id
         WHERE p.id = $1 AND p.visibility = 'public'
         GROUP BY p.id, u.id`,
        [postId]
      );
      
      if (result.rows.length === 0) {
        reply.code(404);
        throw new Error('Post not found');
      }
      
      return { post: result.rows[0] };
    } catch (error) {
      throw error;
    }
  });

  // Add media to existing blog post
  fastify.post('/:postId/media', {
    preHandler: [authenticate]
  }, async (request, reply) => {
    const { postId } = request.params;
    const userId = request.user.id;
    
    try {
      // Check if user owns the post and it's a blog post
      const postCheck = await db.query(
        'SELECT id, post_type FROM posts WHERE id = $1 AND user_id = $2',
        [postId, userId]
      );
      
      if (postCheck.rows.length === 0) {
        reply.code(404);
        throw new Error('Post not found or unauthorized');
      }
      
      if (postCheck.rows[0].post_type !== 'blog') {
        reply.code(400);
        throw new Error('Media can only be added to blog posts');
      }
      
      const data = await request.file();
      if (!data) {
        reply.code(400);
        throw new Error('No file uploaded');
      }
      
      // Process and save the media file (similar to image post logic)
      const buffer = await data.file.toBuffer();
      const filename = `${Date.now()}-${Math.random().toString(36).substring(7)}.jpg`;
      const imagePath = `uploads/blog-images/${filename}`;
      
      await fs.mkdir(path.dirname(imagePath), { recursive: true });
      
      const processedBuffer = await sharp(buffer)
        .resize(1200, 1200, { fit: 'inside', withoutEnlargement: true })
        .jpeg({ quality: 85 })
        .toBuffer();
      
      await fs.writeFile(imagePath, processedBuffer);
      
      // Add to media_files table
      const mediaResult = await db.query(
        `INSERT INTO media_files (post_id, file_url, file_type, file_size_bytes, mime_type, metadata)
         VALUES ($1, $2, 'image', $3, $4, $5)
         RETURNING id, file_url`,
        [postId, imagePath, processedBuffer.length, data.mimetype, { addedToExistingPost: true }]
      );
      
      return {
        message: 'Media added to blog post successfully',
        media: mediaResult.rows[0]
      };
    } catch (error) {
      throw error;
    }
  });

  // Get posts by type for feed
  fastify.get('/feed/:postType', async (request, reply) => {
    const { postType } = request.params;
    const page = parseInt(request.query.page) || 1;
    const limit = Math.min(parseInt(request.query.limit) || 20, 50);
    const offset = (page - 1) * limit;
    
    const validPostTypes = ['zigzag', 'image', 'video', 'blog', 'long_video'];
    if (!validPostTypes.includes(postType)) {
      reply.code(400);
      throw new Error('Invalid post type');
    }
    
    try {
      const result = await db.query(
        `SELECT p.*, u.username, u.display_name, u.profile_image_url, u.is_verified,
                (SELECT COUNT(*) FROM likes l WHERE l.post_id = p.id) as like_count,
                (SELECT COUNT(*) FROM comments c WHERE c.post_id = p.id) as comment_count
         FROM posts p
         JOIN users u ON p.user_id = u.id
         WHERE p.post_type = $1 AND p.visibility = 'public' AND p.is_flagged = false
         ORDER BY p.created_at DESC
         LIMIT $2 OFFSET $3`,
        [postType, limit, offset]
      );
      
      return {
        posts: result.rows,
        postType,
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