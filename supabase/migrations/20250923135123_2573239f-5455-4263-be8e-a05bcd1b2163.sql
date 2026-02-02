-- Add columns to industries table to store template names and quantity directly
ALTER TABLE public.industries 
ADD COLUMN assigned_template_names TEXT[] DEFAULT '{}',
ADD COLUMN assigned_template_count INTEGER DEFAULT 0;

-- Update existing industries with their current template assignments
UPDATE public.industries 
SET 
  assigned_template_names = subquery.template_names,
  assigned_template_count = subquery.template_count
FROM (
  SELECT 
    i.id,
    COALESCE(ARRAY_AGG(qt.name ORDER BY iqt.order_index), '{}') as template_names,
    COUNT(qt.id) as template_count
  FROM public.industries i
  LEFT JOIN public.industry_quiz_templates iqt ON i.id = iqt.industry_id
  LEFT JOIN public.quiz_templates qt ON iqt.quiz_template_id = qt.id
  GROUP BY i.id
) as subquery
WHERE public.industries.id = subquery.id;