-- Create junction table for industry-quiz template relationships
CREATE TABLE public.industry_quiz_templates (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  industry_id UUID NOT NULL REFERENCES public.industries(id) ON DELETE CASCADE,
  quiz_template_id UUID NOT NULL REFERENCES public.quiz_templates(id) ON DELETE CASCADE,
  order_index INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE(industry_id, quiz_template_id)
);

-- Enable RLS
ALTER TABLE public.industry_quiz_templates ENABLE ROW LEVEL SECURITY;

-- Create RLS policies
CREATE POLICY "Admins can manage industry quiz template assignments" 
ON public.industry_quiz_templates 
FOR ALL 
USING (has_role(auth.uid(), 'admin'::app_role))
WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Authenticated users can view industry quiz template assignments" 
ON public.industry_quiz_templates 
FOR SELECT 
USING (true);

-- Create index for better performance
CREATE INDEX idx_industry_quiz_templates_industry_id ON public.industry_quiz_templates(industry_id);
CREATE INDEX idx_industry_quiz_templates_quiz_template_id ON public.industry_quiz_templates(quiz_template_id);