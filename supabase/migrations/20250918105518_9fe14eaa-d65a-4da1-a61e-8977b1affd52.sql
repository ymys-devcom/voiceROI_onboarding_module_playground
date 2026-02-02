-- Add columns to store total and answered questions in quiz_completions table
ALTER TABLE public.quiz_completions 
ADD COLUMN total_questions INTEGER,
ADD COLUMN answered_questions INTEGER;