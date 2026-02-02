-- Add transcript_type column to uploaded_transcripts table
ALTER TABLE uploaded_transcripts 
ADD COLUMN transcript_type text DEFAULT 'initial';

-- Add index for better query performance
CREATE INDEX idx_uploaded_transcripts_type ON uploaded_transcripts(user_id, transcript_type);