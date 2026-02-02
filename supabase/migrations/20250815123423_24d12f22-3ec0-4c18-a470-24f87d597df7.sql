-- Create a table to track quiz completion
CREATE TABLE public.quiz_completions (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  completed_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable Row Level Security
ALTER TABLE public.quiz_completions ENABLE ROW LEVEL SECURITY;

-- Create policies for quiz completions
CREATE POLICY "Users can view their own quiz completion" 
ON public.quiz_completions 
FOR SELECT 
USING (auth.uid() = user_id);

CREATE POLICY "Users can create their own quiz completion" 
ON public.quiz_completions 
FOR INSERT 
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Admins can view all quiz completions" 
ON public.quiz_completions 
FOR SELECT 
USING (has_role(auth.uid(), 'admin'::app_role));

-- Create trigger for automatic timestamp updates
CREATE TRIGGER update_quiz_completions_updated_at
BEFORE UPDATE ON public.quiz_completions
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- Add unique constraint to prevent duplicate completions
ALTER TABLE public.quiz_completions 
ADD CONSTRAINT unique_user_completion UNIQUE (user_id);