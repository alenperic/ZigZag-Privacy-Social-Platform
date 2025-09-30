-- Update posts table for ZigZag platform with different post types

-- Add new columns for different post types
ALTER TABLE posts 
ADD COLUMN post_type VARCHAR(20) DEFAULT 'zigzag' CHECK (post_type IN ('zigzag', 'image', 'video', 'blog', 'long_video')),
ADD COLUMN media_urls TEXT[], -- Array of media URLs
ADD COLUMN media_metadata JSONB, -- Store media metadata (duration, dimensions, etc.)
ADD COLUMN character_count INTEGER DEFAULT 0,
ADD COLUMN video_duration_seconds INTEGER,
ADD COLUMN thumbnail_url TEXT;

-- Update content length constraints based on post type
ALTER TABLE posts DROP CONSTRAINT IF EXISTS posts_content_check;

-- Create function to validate post content based on type
CREATE OR REPLACE FUNCTION validate_post_content(post_type TEXT, content TEXT, media_urls TEXT[], video_duration INTEGER)
RETURNS BOOLEAN AS $$
BEGIN
    CASE post_type
        WHEN 'zigzag' THEN
            -- ZigZag posts: max 240 characters, no media
            RETURN LENGTH(content) <= 240 AND (media_urls IS NULL OR array_length(media_urls, 1) IS NULL);
        
        WHEN 'image' THEN
            -- Image posts: max 240 characters + images
            RETURN LENGTH(content) <= 240 AND media_urls IS NOT NULL AND array_length(media_urls, 1) > 0;
        
        WHEN 'video' THEN
            -- Video posts: max 240 characters + video up to 60 seconds
            RETURN LENGTH(content) <= 240 AND media_urls IS NOT NULL AND array_length(media_urls, 1) > 0 
                   AND video_duration <= 60;
        
        WHEN 'blog' THEN
            -- Blog posts: max 5000 characters + optional images
            RETURN LENGTH(content) <= 5000;
        
        WHEN 'long_video' THEN
            -- Long videos: up to 36 minutes (2160 seconds)
            RETURN media_urls IS NOT NULL AND array_length(media_urls, 1) > 0 
                   AND video_duration <= 2160;
        
        ELSE
            RETURN FALSE;
    END CASE;
END;
$$ LANGUAGE plpgsql;

-- Add check constraint using the function
ALTER TABLE posts 
ADD CONSTRAINT posts_content_validation 
CHECK (validate_post_content(post_type, content, media_urls, video_duration_seconds));

-- Create trigger to update character count
CREATE OR REPLACE FUNCTION update_character_count()
RETURNS TRIGGER AS $$
BEGIN
    NEW.character_count = LENGTH(NEW.content);
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_posts_character_count 
BEFORE INSERT OR UPDATE ON posts 
FOR EACH ROW EXECUTE FUNCTION update_character_count();

-- Add indexes for new columns
CREATE INDEX idx_posts_post_type ON posts(post_type);
CREATE INDEX idx_posts_character_count ON posts(character_count);
CREATE INDEX idx_posts_video_duration ON posts(video_duration_seconds);
CREATE INDEX idx_posts_media_metadata ON posts USING GIN (media_metadata);

-- Create media_files table for better media management
CREATE TABLE media_files (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    post_id UUID REFERENCES posts(id) ON DELETE CASCADE,
    file_url TEXT NOT NULL,
    file_type VARCHAR(20) NOT NULL, -- image, video, gif
    file_size_bytes BIGINT,
    mime_type VARCHAR(100),
    metadata JSONB, -- width, height, duration, etc.
    thumbnail_url TEXT,
    processing_status VARCHAR(20) DEFAULT 'pending', -- pending, processing, completed, failed
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_media_files_post_id ON media_files(post_id);
CREATE INDEX idx_media_files_file_type ON media_files(file_type);
CREATE INDEX idx_media_files_processing_status ON media_files(processing_status);

-- Update existing posts to have default values
UPDATE posts SET 
    post_type = 'zigzag',
    character_count = LENGTH(content)
WHERE post_type IS NULL;

-- Create view for posts with media
CREATE VIEW posts_with_media AS
SELECT 
    p.*,
    COALESCE(
        json_agg(
            json_build_object(
                'id', mf.id,
                'file_url', mf.file_url,
                'file_type', mf.file_type,
                'file_size_bytes', mf.file_size_bytes,
                'mime_type', mf.mime_type,
                'metadata', mf.metadata,
                'thumbnail_url', mf.thumbnail_url,
                'processing_status', mf.processing_status
            )
        ) FILTER (WHERE mf.id IS NOT NULL), 
        '[]'::json
    ) as media_files
FROM posts p
LEFT JOIN media_files mf ON p.id = mf.post_id
GROUP BY p.id;