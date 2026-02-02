-- First, get the ID of a basic template to use for backfilling
DO $$
DECLARE
    basic_template_id UUID;
BEGIN
    -- Find a basic template ID
    SELECT id INTO basic_template_id 
    FROM quiz_templates 
    WHERE is_basic_template = true 
    LIMIT 1;
    
    -- If we found a basic template, backfill NULL template_ids
    IF basic_template_id IS NOT NULL THEN
        UPDATE quiz_completions 
        SET template_id = basic_template_id 
        WHERE template_id IS NULL;
    END IF;
END $$;

-- Drop the old unique constraint that only considers user_id
ALTER TABLE quiz_completions DROP CONSTRAINT IF EXISTS unique_user_completion;

-- Make template_id NOT NULL now that we've backfilled
ALTER TABLE quiz_completions ALTER COLUMN template_id SET NOT NULL;

-- Add new composite unique constraint allowing one completion per user per template
ALTER TABLE quiz_completions ADD CONSTRAINT unique_user_template_completion 
    UNIQUE (user_id, template_id);