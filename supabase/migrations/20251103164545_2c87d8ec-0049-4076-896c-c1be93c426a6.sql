-- Update the validation_type check constraint to include 'digits_only'
ALTER TABLE public.questions 
DROP CONSTRAINT IF EXISTS questions_validation_type_check;

ALTER TABLE public.questions 
ADD CONSTRAINT questions_validation_type_check 
CHECK (validation_type = ANY (ARRAY['free_text'::text, 'email'::text, 'phone_number'::text, 'digits_only'::text]));