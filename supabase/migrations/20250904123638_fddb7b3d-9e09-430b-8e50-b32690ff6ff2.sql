-- Add RLS policies for question_blocks table to allow admins to manage them
CREATE POLICY "Admins can manage question blocks" 
ON public.question_blocks 
FOR ALL 
USING (has_role(auth.uid(), 'admin'::app_role))
WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

-- Add RLS policies for questions table to allow admins to manage them  
CREATE POLICY "Admins can manage questions"
ON public.questions
FOR ALL
USING (has_role(auth.uid(), 'admin'::app_role))
WITH CHECK (has_role(auth.uid(), 'admin'::app_role));