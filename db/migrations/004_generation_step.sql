-- Add generation pipeline step tracking to courses
ALTER TABLE courses ADD COLUMN IF NOT EXISTS generation_step INTEGER;
ALTER TABLE courses ADD COLUMN IF NOT EXISTS generation_step_name VARCHAR(100);
