-- Insert responses for all 102 dermatology questions for user gotluck13+18@gmail.com
INSERT INTO public.user_responses (user_id, question_id, response_status, response_value)
SELECT 
  '5f324eef-38ad-48ca-8ff5-ce69641c038e'::uuid as user_id,
  q.id as question_id,
  'answered' as response_status,
  CASE 
    WHEN q.question_type = 'text' THEN 'Test answer for question'
    WHEN q.question_type = 'textarea' THEN 'This is a longer test answer for textarea question with multiple lines of content'
    WHEN q.question_type = 'select' THEN 'Option 1'
    WHEN q.question_type = 'radio' THEN 'Yes'
    WHEN q.question_type = 'checkbox' THEN 'Option A'
    ELSE 'Test response'
  END as response_value
FROM questions q
LEFT JOIN question_blocks qb ON q.block_id = qb.id
LEFT JOIN quiz_templates qt ON qb.quiz_template_id = qt.id
WHERE qb.is_basic_block = true 
   OR qb.quiz_template_id IN (
     SELECT quiz_template_id 
     FROM industry_quiz_templates iqt
     LEFT JOIN industries i ON iqt.industry_id = i.id
     WHERE i.name = 'Dermatology'
   );

-- Mark the quiz as completed
INSERT INTO public.quiz_completions (user_id)
VALUES ('5f324eef-38ad-48ca-8ff5-ce69641c038e'::uuid);