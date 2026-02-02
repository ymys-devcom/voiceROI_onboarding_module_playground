-- Create industries table
CREATE TABLE public.industries (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  description TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Create quiz templates table
CREATE TABLE public.quiz_templates (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  industry_id UUID REFERENCES public.industries(id) ON DELETE CASCADE,
  is_basic_template BOOLEAN NOT NULL DEFAULT false,
  description TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Add quiz_template_id to question_blocks to link blocks to specific templates
ALTER TABLE public.question_blocks 
ADD COLUMN quiz_template_id UUID REFERENCES public.quiz_templates(id) ON DELETE CASCADE,
ADD COLUMN is_basic_block BOOLEAN NOT NULL DEFAULT false;

-- Enable RLS on new tables
ALTER TABLE public.industries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quiz_templates ENABLE ROW LEVEL SECURITY;

-- Create policies for industries
CREATE POLICY "Authenticated users can view industries" 
ON public.industries 
FOR SELECT 
USING (true);

CREATE POLICY "Admins can manage industries" 
ON public.industries 
FOR ALL 
USING (has_role(auth.uid(), 'admin'::app_role))
WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

-- Create policies for quiz templates
CREATE POLICY "Authenticated users can view active quiz templates" 
ON public.quiz_templates 
FOR SELECT 
USING (is_active = true);

CREATE POLICY "Admins can manage quiz templates" 
ON public.quiz_templates 
FOR ALL 
USING (has_role(auth.uid(), 'admin'::app_role))
WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

-- Add triggers for timestamps
CREATE TRIGGER update_industries_updated_at
BEFORE UPDATE ON public.industries
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_quiz_templates_updated_at
BEFORE UPDATE ON public.quiz_templates
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- Insert basic template for existing questions
INSERT INTO public.quiz_templates (name, is_basic_template, description)
VALUES ('Basic Template', true, 'Default questions that apply to all industries');

-- Update existing question blocks to use basic template
UPDATE public.question_blocks 
SET quiz_template_id = (SELECT id FROM public.quiz_templates WHERE is_basic_template = true LIMIT 1),
    is_basic_block = true;