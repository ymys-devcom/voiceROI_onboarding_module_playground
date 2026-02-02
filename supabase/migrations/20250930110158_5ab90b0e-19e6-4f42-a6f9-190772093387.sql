-- Ensure unique index for upsert
CREATE UNIQUE INDEX IF NOT EXISTS idx_quiz_completions_user_template
ON public.quiz_completions (user_id, template_id);

-- Create UPDATE policy only if it doesn't exist
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'quiz_completions'
      AND policyname = 'Users can update their own quiz completion'
  ) THEN
    CREATE POLICY "Users can update their own quiz completion"
    ON public.quiz_completions
    FOR UPDATE
    USING (auth.uid() = user_id);
  END IF;
END $$;

-- Create or replace RPC to reset admin confirmation
CREATE OR REPLACE FUNCTION public.reset_template_confirmation(_template_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $$
BEGIN
  DELETE FROM public.template_confirmations
  WHERE user_id = auth.uid()
    AND template_id = _template_id;
END;
$$;