-- Remove industry_id column from quiz_templates table since industry selection is being removed
ALTER TABLE quiz_templates DROP COLUMN IF EXISTS industry_id;