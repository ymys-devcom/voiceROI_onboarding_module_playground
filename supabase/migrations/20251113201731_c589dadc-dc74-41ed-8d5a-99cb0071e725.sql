-- Add resolved_conflicts field to transcript_consolidations table
ALTER TABLE transcript_consolidations
ADD COLUMN resolved_conflicts jsonb DEFAULT '{}'::jsonb;