import "https://deno.land/x/xhr@0.1.0/mod.ts";
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.3';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { clientName, companyName, clientEmail, industryId, onboardingFlow } = await req.json();

    if (!clientName || !companyName || !clientEmail) {
      return new Response(
        JSON.stringify({ error: 'Missing required fields' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Industry is required for manual flow, optional for AI automated flow
    if (onboardingFlow === 'manual' && !industryId) {
      return new Response(
        JSON.stringify({ error: 'Industry is required for manual onboarding flow' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey);

    console.log('Checking if user already exists:', clientEmail);

    // Check if user already exists
    const { data: existingUser } = await supabaseAdmin.auth.admin.listUsers();
    const userExists = existingUser?.users?.some(u => u.email === clientEmail);

    if (userExists) {
      console.error('User already exists with email:', clientEmail);
      return new Response(
        JSON.stringify({ error: 'A user with this email already exists' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    console.log('Creating user account for:', clientEmail);

    // Create user account using admin API (without password - they won't be able to log in)
    const { data: authData, error: authError } = await supabaseAdmin.auth.admin.createUser({
      email: clientEmail,
      email_confirm: true,
      user_metadata: {
        full_name: clientName,
        company_name: companyName,
        company_website: ''
      }
    });

    if (authError) {
      console.error('Error creating auth user:', authError);
      throw authError;
    }

    const userId = authData.user.id;
    console.log('Created user with ID:', userId);

    // Create profile
    const { error: profileError } = await supabaseAdmin
      .from('profiles')
      .upsert({
        user_id: userId,
        email: clientEmail,
        full_name: clientName,
        company_name: companyName,
        industry_id: industryId || null,
        onboarding_flow: onboardingFlow || 'manual'
      }, {
        onConflict: 'user_id'
      });

    if (profileError) {
      console.error('Error creating profile:', profileError);
      throw profileError;
    }

    console.log('Created profile for user');

    return new Response(
      JSON.stringify({
        success: true,
        userId
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );

  } catch (error) {
    console.error('Error in create-client:', error);
    return new Response(
      JSON.stringify({ error: error instanceof Error ? error.message : 'Unknown error' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
