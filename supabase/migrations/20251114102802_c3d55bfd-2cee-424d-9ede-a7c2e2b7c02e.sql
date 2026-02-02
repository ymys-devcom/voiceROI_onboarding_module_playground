-- Update existing constraint to include auto_answered status
ALTER TABLE public.user_responses DROP CONSTRAINT IF EXISTS valid_response_status;

-- Add the new constraint with all valid statuses
ALTER TABLE public.user_responses
ADD CONSTRAINT valid_response_status
CHECK (response_status IN ('answered', 'auto_answered', 'skipped', 'answer_later'));