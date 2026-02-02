-- Allow admins to create quiz completions for any user
CREATE POLICY "Admins can create quiz completions for any user"
ON public.quiz_completions
FOR INSERT
TO authenticated
WITH CHECK (has_role(auth.uid(), 'admin'::app_role));