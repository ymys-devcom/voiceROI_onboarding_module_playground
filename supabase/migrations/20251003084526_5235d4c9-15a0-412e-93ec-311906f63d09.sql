-- Add validation_type column to questions table for text/textarea field validation
ALTER TABLE questions 
ADD COLUMN validation_type text DEFAULT 'free_text' CHECK (validation_type IN ('free_text', 'email', 'phone_number'));