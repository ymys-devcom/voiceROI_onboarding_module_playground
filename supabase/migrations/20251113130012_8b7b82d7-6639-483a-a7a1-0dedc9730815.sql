-- Create onboarding flow type enum
CREATE TYPE onboarding_flow_type AS ENUM ('manual', 'ai_automated');

-- Add onboarding flow to profiles
ALTER TABLE profiles 
ADD COLUMN onboarding_flow onboarding_flow_type DEFAULT 'manual';

-- Create onboarding documents table
CREATE TABLE onboarding_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  document_type text NOT NULL CHECK (document_type IN ('contract', 'transcript_1', 'transcript_2', 'transcript_3')),
  file_url text NOT NULL,
  file_name text NOT NULL,
  uploaded_at timestamp with time zone DEFAULT now(),
  uploaded_by uuid REFERENCES auth.users(id) NOT NULL,
  created_at timestamp with time zone DEFAULT now(),
  UNIQUE(user_id, document_type)
);

ALTER TABLE onboarding_documents ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can manage onboarding documents"
  ON onboarding_documents
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM user_roles
      WHERE user_roles.user_id = auth.uid()
      AND user_roles.role = 'admin'
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM user_roles
      WHERE user_roles.user_id = auth.uid()
      AND user_roles.role = 'admin'
    )
  );

-- Create transcript consolidations table
CREATE TABLE transcript_consolidations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL UNIQUE,
  consolidated_text text NOT NULL,
  inconsistencies jsonb DEFAULT '[]',
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'in_progress', 'completed', 'confirmed')),
  reviewed_by uuid REFERENCES auth.users(id),
  reviewed_at timestamp with time zone,
  created_at timestamp with time zone DEFAULT now(),
  updated_at timestamp with time zone DEFAULT now()
);

ALTER TABLE transcript_consolidations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can manage transcript consolidations"
  ON transcript_consolidations
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM user_roles
      WHERE user_roles.user_id = auth.uid()
      AND user_roles.role = 'admin'
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM user_roles
      WHERE user_roles.user_id = auth.uid()
      AND user_roles.role = 'admin'
    )
  );

-- Create extracted contexts table
CREATE TABLE extracted_contexts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL UNIQUE,
  context_data jsonb NOT NULL,
  industry_detected text,
  confidence_score decimal(3,2),
  created_at timestamp with time zone DEFAULT now(),
  updated_at timestamp with time zone DEFAULT now()
);

ALTER TABLE extracted_contexts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can manage extracted contexts"
  ON extracted_contexts
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM user_roles
      WHERE user_roles.user_id = auth.uid()
      AND user_roles.role = 'admin'
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM user_roles
      WHERE user_roles.user_id = auth.uid()
      AND user_roles.role = 'admin'
    )
  );

-- Update questions table
ALTER TABLE questions 
ADD COLUMN question_source text DEFAULT 'preset' CHECK (question_source IN ('preset', 'ai_generated')),
ADD COLUMN source_question_id uuid REFERENCES questions(id),
ADD COLUMN ai_generation_reason text;

-- Update quiz_templates table
ALTER TABLE quiz_templates
ADD COLUMN template_source text DEFAULT 'manual' CHECK (template_source IN ('manual', 'ai_automated', 'transcript'));

-- Create storage bucket for onboarding documents
INSERT INTO storage.buckets (id, name, public)
VALUES ('onboarding-documents', 'onboarding-documents', false)
ON CONFLICT (id) DO NOTHING;

-- Storage RLS Policies
CREATE POLICY "Admins can upload onboarding documents"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'onboarding-documents' 
    AND EXISTS (
      SELECT 1 FROM user_roles
      WHERE user_roles.user_id = auth.uid()
      AND user_roles.role = 'admin'
    )
  );

CREATE POLICY "Admins can view onboarding documents"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'onboarding-documents' 
    AND EXISTS (
      SELECT 1 FROM user_roles
      WHERE user_roles.user_id = auth.uid()
      AND user_roles.role = 'admin'
    )
  );

CREATE POLICY "Admins can delete onboarding documents"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'onboarding-documents' 
    AND EXISTS (
      SELECT 1 FROM user_roles
      WHERE user_roles.user_id = auth.uid()
      AND user_roles.role = 'admin'
    )
  );