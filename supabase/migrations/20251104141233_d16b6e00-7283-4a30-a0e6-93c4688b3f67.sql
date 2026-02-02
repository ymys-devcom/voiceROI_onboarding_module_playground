-- Add user_id field to quiz_templates to support client-specific templates
ALTER TABLE public.quiz_templates
ADD COLUMN user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE;

-- Add index for better performance when querying client-specific templates
CREATE INDEX idx_quiz_templates_user_id ON public.quiz_templates(user_id);

-- Update RLS policies to handle client-specific templates
-- Allow users to view their own client-specific templates
CREATE POLICY "Users can view their own templates"
ON public.quiz_templates
FOR SELECT
USING (
  (is_active = true AND user_id IS NULL) OR 
  (user_id = auth.uid())
);