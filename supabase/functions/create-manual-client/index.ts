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
    const { clientName, companyName, clientEmail, industryId, prettifiedTranscript, userId: existingUserId } = await req.json();

    if (!clientName || !companyName || !clientEmail || !industryId || !prettifiedTranscript) {
      return new Response(
        JSON.stringify({ error: 'Missing required fields' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey);

    let userId = existingUserId;

    // Only create new user if userId not provided
    if (!userId) {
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

      userId = authData.user.id;
      console.log('Created user with ID:', userId);

      // Create profile (use upsert to handle any edge cases)
      const { error: profileError } = await supabaseAdmin
        .from('profiles')
        .upsert({
          user_id: userId,
          email: clientEmail,
          full_name: clientName,
          company_name: companyName,
          industry_id: industryId
        }, {
          onConflict: 'user_id'
        });

      if (profileError) {
        console.error('Error creating profile:', profileError);
        throw profileError;
      }

      console.log('Created profile for user');
    } else {
      console.log('Using existing user ID:', userId);
    }

    // Call generate-client-template function
    const OPENAI_API_KEY = Deno.env.get('OPENAI_API_KEY');
    if (!OPENAI_API_KEY) {
      throw new Error('OPENAI_API_KEY not configured');
    }

    const systemPrompt = `You are an expert at analyzing business conversations and extracting structured information. 
Analyze the following call transcript and generate a quiz template with questions and answers.

Your response MUST be a valid JSON object with this exact structure:
{
  "templateName": "string",
  "templateDescription": "string",
  "blocks": [
    {
      "title": "string",
      "description": "string",
      "questions": [
        {
          "questionText": "string",
          "answer": "string"
        }
      ]
    }
  ]
}

Guidelines:
1. Extract 3-5 main topic blocks from the conversation
2. Each block should have 2-4 relevant questions
3. All answers should be extracted from the transcript
4. Questions should cover key business information, challenges, requirements, and goals
5. Make questions clear and professional
6. Keep answers concise but informative (2-3 sentences max)
7. Template name should be: "${clientName} - ${companyName} Call Transcription Quiz"
8. Template description should summarize the key topics covered

Return ONLY the JSON object, no additional text.`;

    console.log('Calling OpenAI to generate template...');
    const aiResponse = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${OPENAI_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: prettifiedTranscript }
        ],
      }),
    });

    if (!aiResponse.ok) {
      const errorText = await aiResponse.text();
      console.error('AI API error:', aiResponse.status, errorText);
      throw new Error('Failed to generate template from AI');
    }

    const aiData = await aiResponse.json();
    const content = aiData.choices?.[0]?.message?.content;

    if (!content) {
      throw new Error('No content received from AI');
    }

    // Parse the JSON response
    let templateData;
    try {
      const jsonStr = content.replace(/```json\n?|\n?```/g, '').trim();
      templateData = JSON.parse(jsonStr);
    } catch (parseError) {
      console.error('Failed to parse AI response:', content);
      throw new Error('Invalid JSON response from AI');
    }

    console.log('Generated template structure');

    // Create the quiz template
    const { data: template, error: templateError } = await supabaseAdmin
      .from('quiz_templates')
      .insert({
        name: templateData.templateName,
        description: templateData.templateDescription,
        is_active: true,
        is_basic_template: false,
        user_id: userId
      })
      .select()
      .single();

    if (templateError) {
      console.error('Error creating template:', templateError);
      throw templateError;
    }

    console.log('Created template:', template.id);

    // Create blocks and questions
    for (let blockIndex = 0; blockIndex < templateData.blocks.length; blockIndex++) {
      const blockData = templateData.blocks[blockIndex];

      const { data: block, error: blockError } = await supabaseAdmin
        .from('question_blocks')
        .insert({
          quiz_template_id: template.id,
          title: blockData.title,
          description: blockData.description,
          order_index: blockIndex,
          is_basic_block: false
        })
        .select()
        .single();

      if (blockError) {
        console.error('Error creating block:', blockError);
        throw blockError;
      }

      // Create questions and responses
      for (let qIndex = 0; qIndex < blockData.questions.length; qIndex++) {
        const questionData = blockData.questions[qIndex];

        const { data: question, error: questionError } = await supabaseAdmin
          .from('questions')
          .insert({
            block_id: block.id,
            question_text: questionData.questionText,
            question_type: 'textarea',
            is_required: true,
            order_index: qIndex,
            validation_type: 'free_text'
          })
          .select()
          .single();

        if (questionError) {
          console.error('Error creating question:', questionError);
          throw questionError;
        }

        // Create user response with the answer
        const { error: responseError } = await supabaseAdmin
          .from('user_responses')
          .insert({
            user_id: userId,
            question_id: question.id,
            response_value: questionData.answer,
            response_status: 'answered'
          });

        if (responseError) {
          console.error('Error creating response:', responseError);
          throw responseError;
        }
      }
    }

    // Create quiz completion record
    const { error: completionError } = await supabaseAdmin
      .from('quiz_completions')
      .insert({
        user_id: userId,
        template_id: template.id,
        completed_at: new Date().toISOString()
      });

    if (completionError) {
      console.error('Error creating completion:', completionError);
      throw completionError;
    }

    console.log('Successfully created client with template');

    return new Response(
      JSON.stringify({
        success: true,
        userId,
        templateId: template.id,
        templateName: template.name
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );

  } catch (error) {
    console.error('Error in create-manual-client:', error);
    return new Response(
      JSON.stringify({ error: error instanceof Error ? error.message : 'Unknown error' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});