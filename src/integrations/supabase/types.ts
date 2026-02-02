export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "12.2.12 (cd3cf9e)"
  }
  public: {
    Tables: {
      company_data: {
        Row: {
          created_at: string
          id: string
          scraped_data: Json | null
          scraping_error: string | null
          scraping_status: string
          updated_at: string
          user_id: string
          website_url: string
        }
        Insert: {
          created_at?: string
          id?: string
          scraped_data?: Json | null
          scraping_error?: string | null
          scraping_status?: string
          updated_at?: string
          user_id: string
          website_url: string
        }
        Update: {
          created_at?: string
          id?: string
          scraped_data?: Json | null
          scraping_error?: string | null
          scraping_status?: string
          updated_at?: string
          user_id?: string
          website_url?: string
        }
        Relationships: []
      }
      extracted_contexts: {
        Row: {
          confidence_score: number | null
          context_data: Json
          created_at: string | null
          id: string
          industry_detected: string | null
          updated_at: string | null
          user_id: string
        }
        Insert: {
          confidence_score?: number | null
          context_data: Json
          created_at?: string | null
          id?: string
          industry_detected?: string | null
          updated_at?: string | null
          user_id: string
        }
        Update: {
          confidence_score?: number | null
          context_data?: Json
          created_at?: string | null
          id?: string
          industry_detected?: string | null
          updated_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      industries: {
        Row: {
          assigned_template_count: number | null
          assigned_template_ids: string[] | null
          assigned_template_names: string[] | null
          created_at: string
          description: string | null
          id: string
          is_active: boolean
          kb_crawling_error: string | null
          kb_crawling_status: string | null
          kb_last_updated: string | null
          knowledge_base: Json | null
          name: string
          source_urls: Json | null
          updated_at: string
        }
        Insert: {
          assigned_template_count?: number | null
          assigned_template_ids?: string[] | null
          assigned_template_names?: string[] | null
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          kb_crawling_error?: string | null
          kb_crawling_status?: string | null
          kb_last_updated?: string | null
          knowledge_base?: Json | null
          name: string
          source_urls?: Json | null
          updated_at?: string
        }
        Update: {
          assigned_template_count?: number | null
          assigned_template_ids?: string[] | null
          assigned_template_names?: string[] | null
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          kb_crawling_error?: string | null
          kb_crawling_status?: string | null
          kb_last_updated?: string | null
          knowledge_base?: Json | null
          name?: string
          source_urls?: Json | null
          updated_at?: string
        }
        Relationships: []
      }
      industry_quiz_templates: {
        Row: {
          created_at: string
          id: string
          industry_id: string
          order_index: number
          quiz_template_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          industry_id: string
          order_index?: number
          quiz_template_id: string
        }
        Update: {
          created_at?: string
          id?: string
          industry_id?: string
          order_index?: number
          quiz_template_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "industry_quiz_templates_industry_id_fkey"
            columns: ["industry_id"]
            isOneToOne: false
            referencedRelation: "industries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "industry_quiz_templates_quiz_template_id_fkey"
            columns: ["quiz_template_id"]
            isOneToOne: false
            referencedRelation: "quiz_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      onboarding_documents: {
        Row: {
          created_at: string | null
          document_type: string
          file_name: string
          file_url: string
          id: string
          uploaded_at: string | null
          uploaded_by: string
          user_id: string
        }
        Insert: {
          created_at?: string | null
          document_type: string
          file_name: string
          file_url: string
          id?: string
          uploaded_at?: string | null
          uploaded_by: string
          user_id: string
        }
        Update: {
          created_at?: string | null
          document_type?: string
          file_name?: string
          file_url?: string
          id?: string
          uploaded_at?: string | null
          uploaded_by?: string
          user_id?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          company_name: string | null
          company_website: string | null
          created_at: string
          email: string | null
          full_name: string | null
          id: string
          industry_id: string | null
          onboarding_flow:
            | Database["public"]["Enums"]["onboarding_flow_type"]
            | null
          phone_number: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          company_name?: string | null
          company_website?: string | null
          created_at?: string
          email?: string | null
          full_name?: string | null
          id?: string
          industry_id?: string | null
          onboarding_flow?:
            | Database["public"]["Enums"]["onboarding_flow_type"]
            | null
          phone_number?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          company_name?: string | null
          company_website?: string | null
          created_at?: string
          email?: string | null
          full_name?: string | null
          id?: string
          industry_id?: string | null
          onboarding_flow?:
            | Database["public"]["Enums"]["onboarding_flow_type"]
            | null
          phone_number?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "profiles_industry_id_fkey"
            columns: ["industry_id"]
            isOneToOne: false
            referencedRelation: "industries"
            referencedColumns: ["id"]
          },
        ]
      }
      prompt_generations: {
        Row: {
          client_id: string
          created_at: string
          generated_prompt: string | null
          id: string
          prompt_mock: string
          updated_at: string
        }
        Insert: {
          client_id: string
          created_at?: string
          generated_prompt?: string | null
          id?: string
          prompt_mock: string
          updated_at?: string
        }
        Update: {
          client_id?: string
          created_at?: string
          generated_prompt?: string | null
          id?: string
          prompt_mock?: string
          updated_at?: string
        }
        Relationships: []
      }
      question_blocks: {
        Row: {
          created_at: string
          description: string | null
          id: string
          is_basic_block: boolean
          order_index: number
          quiz_template_id: string | null
          title: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          is_basic_block?: boolean
          order_index: number
          quiz_template_id?: string | null
          title: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          is_basic_block?: boolean
          order_index?: number
          quiz_template_id?: string | null
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "question_blocks_quiz_template_id_fkey"
            columns: ["quiz_template_id"]
            isOneToOne: false
            referencedRelation: "quiz_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      questions: {
        Row: {
          accepts_documents: boolean
          ai_generation_reason: string | null
          block_id: string
          conditional_parent_id: string | null
          conditional_trigger_operator: string | null
          conditional_trigger_value: string | null
          created_at: string
          id: string
          is_conditional: boolean | null
          is_required: boolean
          options: Json | null
          order_index: number
          question_source: string | null
          question_text: string
          question_type: string
          source_question_id: string | null
          validation_type: string | null
        }
        Insert: {
          accepts_documents?: boolean
          ai_generation_reason?: string | null
          block_id: string
          conditional_parent_id?: string | null
          conditional_trigger_operator?: string | null
          conditional_trigger_value?: string | null
          created_at?: string
          id?: string
          is_conditional?: boolean | null
          is_required?: boolean
          options?: Json | null
          order_index: number
          question_source?: string | null
          question_text: string
          question_type?: string
          source_question_id?: string | null
          validation_type?: string | null
        }
        Update: {
          accepts_documents?: boolean
          ai_generation_reason?: string | null
          block_id?: string
          conditional_parent_id?: string | null
          conditional_trigger_operator?: string | null
          conditional_trigger_value?: string | null
          created_at?: string
          id?: string
          is_conditional?: boolean | null
          is_required?: boolean
          options?: Json | null
          order_index?: number
          question_source?: string | null
          question_text?: string
          question_type?: string
          source_question_id?: string | null
          validation_type?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "questions_block_id_fkey"
            columns: ["block_id"]
            isOneToOne: false
            referencedRelation: "question_blocks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "questions_conditional_parent_id_fkey"
            columns: ["conditional_parent_id"]
            isOneToOne: false
            referencedRelation: "questions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "questions_source_question_id_fkey"
            columns: ["source_question_id"]
            isOneToOne: false
            referencedRelation: "questions"
            referencedColumns: ["id"]
          },
        ]
      }
      quiz_completions: {
        Row: {
          answered_questions: number | null
          completed_at: string
          created_at: string
          id: string
          template_id: string
          total_questions: number | null
          updated_at: string
          user_id: string
        }
        Insert: {
          answered_questions?: number | null
          completed_at?: string
          created_at?: string
          id?: string
          template_id: string
          total_questions?: number | null
          updated_at?: string
          user_id: string
        }
        Update: {
          answered_questions?: number | null
          completed_at?: string
          created_at?: string
          id?: string
          template_id?: string
          total_questions?: number | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "quiz_completions_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "quiz_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      quiz_templates: {
        Row: {
          created_at: string
          description: string | null
          id: string
          is_active: boolean
          is_basic_template: boolean
          name: string
          template_source: string | null
          updated_at: string
          user_id: string | null
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          is_basic_template?: boolean
          name: string
          template_source?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          is_basic_template?: boolean
          name?: string
          template_source?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
      template_confirmations: {
        Row: {
          confirmed_at: string
          confirmed_by: string
          created_at: string
          generated_prompt: string | null
          id: string
          prompt_mock: string | null
          template_id: string
          user_id: string
        }
        Insert: {
          confirmed_at?: string
          confirmed_by: string
          created_at?: string
          generated_prompt?: string | null
          id?: string
          prompt_mock?: string | null
          template_id: string
          user_id: string
        }
        Update: {
          confirmed_at?: string
          confirmed_by?: string
          created_at?: string
          generated_prompt?: string | null
          id?: string
          prompt_mock?: string | null
          template_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "template_confirmations_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "quiz_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      transcript_consolidations: {
        Row: {
          consolidated_text: string
          created_at: string | null
          id: string
          inconsistencies: Json | null
          resolved_conflicts: Json | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          updated_at: string | null
          user_id: string
        }
        Insert: {
          consolidated_text: string
          created_at?: string | null
          id?: string
          inconsistencies?: Json | null
          resolved_conflicts?: Json | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          updated_at?: string | null
          user_id: string
        }
        Update: {
          consolidated_text?: string
          created_at?: string | null
          id?: string
          inconsistencies?: Json | null
          resolved_conflicts?: Json | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          updated_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      uploaded_transcripts: {
        Row: {
          created_at: string
          id: string
          prettified_text: string | null
          transcript_text: string
          transcript_type: string | null
          updated_at: string
          upload_order: number
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          prettified_text?: string | null
          transcript_text: string
          transcript_type?: string | null
          updated_at?: string
          upload_order: number
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          prettified_text?: string | null
          transcript_text?: string
          transcript_type?: string | null
          updated_at?: string
          upload_order?: number
          user_id?: string
        }
        Relationships: []
      }
      user_responses: {
        Row: {
          created_at: string
          id: string
          question_id: string
          response_status: string
          response_value: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          question_id: string
          response_status?: string
          response_value?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          question_id?: string
          response_status?: string
          response_value?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_responses_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "questions"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      assign_admin_role_by_email: {
        Args: { user_email: string }
        Returns: undefined
      }
      get_user_role: {
        Args: { _user_id: string }
        Returns: Database["public"]["Enums"]["app_role"]
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      reset_template_confirmation: {
        Args: { _template_id: string }
        Returns: undefined
      }
    }
    Enums: {
      app_role: "admin" | "user"
      onboarding_flow_type: "manual" | "ai_automated"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "user"],
      onboarding_flow_type: ["manual", "ai_automated"],
    },
  },
} as const
