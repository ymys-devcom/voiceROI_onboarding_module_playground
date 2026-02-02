-- Mark Jonathan Smith as having completed the quiz
INSERT INTO quiz_completions (user_id, completed_at) 
VALUES ('c81a61bd-66a6-4304-bf4b-094e735de9e3', now())
ON CONFLICT (user_id) DO UPDATE SET completed_at = now();