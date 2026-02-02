-- Add policy to allow admins to insert user responses for any user
CREATE POLICY "Admins can create responses for any user" 
ON public.user_responses 
FOR INSERT 
WITH CHECK (has_role(auth.uid(), 'admin'::app_role));