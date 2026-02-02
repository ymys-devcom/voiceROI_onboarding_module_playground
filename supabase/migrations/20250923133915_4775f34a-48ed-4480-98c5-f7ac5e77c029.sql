-- Add industry_id column to profiles table to track user's selected industry
ALTER TABLE public.profiles 
ADD COLUMN industry_id UUID REFERENCES public.industries(id);

-- Add index for better performance
CREATE INDEX idx_profiles_industry_id ON public.profiles(industry_id);