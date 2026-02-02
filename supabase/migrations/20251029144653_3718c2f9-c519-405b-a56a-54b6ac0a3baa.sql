-- Add accepts_documents column to questions table
ALTER TABLE public.questions
ADD COLUMN accepts_documents BOOLEAN NOT NULL DEFAULT false;

COMMENT ON COLUMN public.questions.accepts_documents IS 'Whether this question accepts document uploads for text extraction';