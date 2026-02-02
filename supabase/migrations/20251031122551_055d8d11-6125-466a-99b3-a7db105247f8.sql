-- Add conditional question support to questions table
ALTER TABLE questions 
  ADD COLUMN conditional_parent_id uuid REFERENCES questions(id) ON DELETE CASCADE,
  ADD COLUMN conditional_trigger_value text,
  ADD COLUMN conditional_trigger_operator text DEFAULT 'equals',
  ADD COLUMN is_conditional boolean DEFAULT false;

-- Add index for better query performance
CREATE INDEX idx_questions_conditional_parent ON questions(conditional_parent_id);

-- Add comment for documentation
COMMENT ON COLUMN questions.conditional_parent_id IS 'References the parent question that triggers this conditional question';
COMMENT ON COLUMN questions.conditional_trigger_value IS 'The answer value that must match for this question to appear';
COMMENT ON COLUMN questions.conditional_trigger_operator IS 'Comparison operator: equals, contains, not_equals, any_of';
COMMENT ON COLUMN questions.is_conditional IS 'Flag indicating this is a conditional question';