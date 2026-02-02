-- Add policy to allow admins to update user responses
CREATE POLICY "Admins can update all user responses" 
ON public.user_responses 
FOR UPDATE 
USING (has_role(auth.uid(), 'admin'::app_role));