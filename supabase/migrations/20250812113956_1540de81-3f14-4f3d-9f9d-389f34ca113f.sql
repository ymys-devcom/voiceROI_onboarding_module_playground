-- Allow admins to view all profiles
CREATE POLICY "Admins can view all profiles" 
ON public.profiles 
FOR SELECT 
USING (has_role(auth.uid(), 'admin'));

-- Allow admins to view all user responses
CREATE POLICY "Admins can view all user responses" 
ON public.user_responses 
FOR SELECT 
USING (has_role(auth.uid(), 'admin'));