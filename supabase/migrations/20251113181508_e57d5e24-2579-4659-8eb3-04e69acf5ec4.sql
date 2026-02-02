-- Create table for storing uploaded transcripts
CREATE TABLE IF NOT EXISTS public.uploaded_transcripts (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  transcript_text TEXT NOT NULL,
  prettified_text TEXT,
  upload_order INTEGER NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.uploaded_transcripts ENABLE ROW LEVEL SECURITY;

-- Create policies
CREATE POLICY "Admins can manage uploaded transcripts"
ON public.uploaded_transcripts
FOR ALL
USING (has_role(auth.uid(), 'admin'::app_role))
WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

-- Create index for faster lookups
CREATE INDEX idx_uploaded_transcripts_user_id ON public.uploaded_transcripts(user_id);

-- Create trigger for automatic timestamp updates
CREATE TRIGGER update_uploaded_transcripts_updated_at
BEFORE UPDATE ON public.uploaded_transcripts
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();