import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

interface ContextRequest {
  userId: string;
  consolidatedText: string;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseAdmin = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    );

    // Verify admin user
    const authHeader = req.headers.get('Authorization')!;
    const token = authHeader.replace('Bearer ', '');
    const { data: { user }, error: userError } = await supabaseAdmin.auth.getUser(token);
    
    if (userError || !user) {
      throw new Error('Unauthorized');
    }

    const { data: roleData } = await supabaseAdmin
      .from('user_roles')
      .select('role')
      .eq('user_id', user.id)
      .single();

    if (roleData?.role !== 'admin') {
      throw new Error('Admin access required');
    }

    const { userId, consolidatedText }: ContextRequest = await req.json();

    console.log(`Extracting core context for user: ${userId}`);

    // Call Lovable AI for context extraction
    const lovableApiKey = Deno.env.get('LOVABLE_API_KEY');
    
    const prompt = `Analyze this call transcript from a sales meeting and extract structured core information about the client's AI voice agent requirements.

TRANSCRIPT:
${consolidatedText}

Extract and structure the following information in JSON format:
{
  "companyInfo": {
    "name": "company name",
    "industry": "industry sector",
    "size": "company size if mentioned",
    "location": "location if mentioned"
  },
  "agentRequirements": {
    "purpose": "main purpose of the AI agent",
    "mainFunctions": ["function1", "function2"],
    "features": ["feature1", "feature2"]
  },
  "integrations": ["system1", "system2"],
  "targetAudience": "who will interact with the agent",
  "businessProcesses": ["process1", "process2"],
  "specialRequirements": ["requirement1", "requirement2"],
  "detectedIndustry": "best matching industry",
  "confidenceScore": 0.95
}

Be thorough and extract all relevant information. If something isn't mentioned, use null or empty arrays.`;

    const aiResponse = await fetch('https://ai.gateway.lovable.dev/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${lovableApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'google/gemini-2.5-flash',
        messages: [
          {
            role: 'user',
            content: prompt
          }
        ],
        response_format: { type: 'json_object' }
      }),
    });

    if (!aiResponse.ok) {
      throw new Error(`AI API error: ${aiResponse.statusText}`);
    }

    const aiResult = await aiResponse.json();
    let content = aiResult.choices[0].message.content;
    
    // Strip markdown code blocks if present
    if (content.startsWith('```')) {
      content = content.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim();
    }
    
    const contextData = JSON.parse(content);

    console.log(`Context extracted. Detected industry: ${contextData.detectedIndustry}`);

    // Save extracted context
    const { data: context, error: saveError } = await supabaseAdmin
      .from('extracted_contexts')
      .upsert({
        user_id: userId,
        context_data: contextData,
        industry_detected: contextData.detectedIndustry,
        confidence_score: contextData.confidenceScore,
        updated_at: new Date().toISOString()
      }, { onConflict: 'user_id' })
      .select()
      .single();

    if (saveError) {
      throw saveError;
    }

    return new Response(
      JSON.stringify(context),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );

  } catch (error) {
    console.error('Error in extract-core-context:', error);
    return new Response(
      JSON.stringify({ error: error.message }),
      { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
