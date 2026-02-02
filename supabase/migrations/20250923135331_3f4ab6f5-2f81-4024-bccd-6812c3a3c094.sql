-- Add column to store template IDs for quiz loading
ALTER TABLE public.industries 
ADD COLUMN assigned_template_ids UUID[] DEFAULT '{}';

-- Update existing industries with their current template IDs
UPDATE public.industries 
SET assigned_template_ids = subquery.template_ids
FROM (
  SELECT 
    i.id,
    COALESCE(ARRAY_AGG(iqt.quiz_template_id ORDER BY iqt.order_index), '{}') as template_ids
  FROM public.industries i
  LEFT JOIN public.industry_quiz_templates iqt ON i.id = iqt.industry_id
  GROUP BY i.id
) as subquery
WHERE public.industries.id = subquery.id;