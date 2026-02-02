-- Add response_status column to user_responses table to track different states
ALTER TABLE public.user_responses 
ADD COLUMN response_status text NOT NULL DEFAULT 'answered';

-- Add check constraint for valid response statuses
ALTER TABLE public.user_responses 
ADD CONSTRAINT valid_response_status 
CHECK (response_status IN ('answered', 'skipped', 'answer_later'));

-- Update existing records to have 'answered' status
UPDATE public.user_responses 
SET response_status = 'answered' 
WHERE response_status IS NULL OR response_status = '';

-- Allow null response_value for skipped and answer_later questions
ALTER TABLE public.user_responses 
ALTER COLUMN response_value DROP NOT NULL;