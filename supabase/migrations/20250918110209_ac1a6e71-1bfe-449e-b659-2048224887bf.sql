-- Insert responses for all dental industry questions except one non-required question
INSERT INTO public.user_responses (user_id, question_id, response_status, response_value)
SELECT 
  '74ca7d42-273c-4511-82d2-6db97a8ef278'::uuid as user_id,
  q.id as question_id,
  'answered' as response_status,
  CASE 
    WHEN q.question_type = 'text' THEN 'Test answer for dental question'
    WHEN q.question_type = 'textarea' THEN 'This is a longer test answer for dental textarea question with multiple lines of content'
    WHEN q.question_type = 'select' THEN 'Option 1'
    WHEN q.question_type = 'radio' THEN 'Yes'
    WHEN q.question_type = 'checkbox' THEN 'Option A'
    ELSE 'Test dental response'
  END as response_value
FROM questions q
LEFT JOIN question_blocks qb ON q.block_id = qb.id
LEFT JOIN quiz_templates qt ON qb.quiz_template_id = qt.id
WHERE (qb.is_basic_block = true 
   OR qb.quiz_template_id IN (
     SELECT quiz_template_id 
     FROM industry_quiz_templates iqt
     WHERE iqt.industry_id = 'f3d89bd8-a5c7-46cf-9e1c-f5fff7578291'
   ))
   -- Skip one non-required question: "Any Seasonal Promotions, Discounts, or Service Packages AI Should Mention?"
   AND q.id != 'cfc7fa19-a9ca-40a1-bb3e-aed33b11ede9';

-- Mark the quiz as completed with correct counts (101 total, 100 answered)
INSERT INTO public.quiz_completions (user_id, total_questions, answered_questions)
VALUES ('74ca7d42-273c-4511-82d2-6db97a8ef278'::uuid, 101, 100);