-- Update the test user's completion record with correct counts
UPDATE public.quiz_completions 
SET total_questions = 102, answered_questions = 102
WHERE user_id = '5f324eef-38ad-48ca-8ff5-ce69641c038e';