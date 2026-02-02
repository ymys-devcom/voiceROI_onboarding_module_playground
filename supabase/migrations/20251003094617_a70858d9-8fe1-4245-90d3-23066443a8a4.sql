-- Add company_website to profiles table
ALTER TABLE public.profiles 
ADD COLUMN company_website text;

-- Create company_data table
CREATE TABLE public.company_data (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  website_url text NOT NULL,
  scraped_data jsonb,
  scraping_status text NOT NULL DEFAULT 'pending',
  scraping_error text,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  UNIQUE(user_id)
);

-- Enable RLS
ALTER TABLE public.company_data ENABLE ROW LEVEL SECURITY;

-- RLS Policies for company_data
CREATE POLICY "Users can view their own company data"
ON public.company_data
FOR SELECT
USING (auth.uid() = user_id);

CREATE POLICY "Admins can view all company data"
ON public.company_data
FOR SELECT
USING (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Service role can manage company data"
ON public.company_data
FOR ALL
USING (true)
WITH CHECK (true);

-- Add trigger for updated_at
CREATE TRIGGER update_company_data_updated_at
BEFORE UPDATE ON public.company_data
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- Update handle_new_user function to include company_website
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  INSERT INTO public.profiles (user_id, email, full_name, company_name, company_website)
  VALUES (
    NEW.id, 
    NEW.email,
    NEW.raw_user_meta_data ->> 'full_name',
    NEW.raw_user_meta_data ->> 'company_name',
    NEW.raw_user_meta_data ->> 'company_website'
  );
  RETURN NEW;
END;
$function$;