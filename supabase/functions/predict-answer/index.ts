import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.53.0';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { questionText, userId, industryName } = await req.json();
    console.log('Predicting answer for question:', questionText);

    // Initialize Supabase client
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    // Fetch user's company data
    const { data: companyData, error: companyError } = await supabase
      .from('company_data')
      .select('scraped_data, scraping_status')
      .eq('user_id', userId)
      .single();

    if (companyError || !companyData) {
      return new Response(
        JSON.stringify({ 
          error: 'Company data not found. Please ensure your website has been scraped.' 
        }),
        { 
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          status: 404 
        }
      );
    }

    if (companyData.scraping_status !== 'completed') {
      return new Response(
        JSON.stringify({ 
          error: `Website scraping is ${companyData.scraping_status}. Please wait for it to complete.` 
        }),
        { 
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          status: 400 
        }
      );
    }

    // Fetch user's previous responses for context
    const { data: previousResponses, error: responsesError } = await supabase
      .from('user_responses')
      .select(`
        response_value,
        questions!inner(question_text)
      `)
      .eq('user_id', userId)
      .eq('response_status', 'answered')
      .not('response_value', 'is', null)
      .order('created_at', { ascending: false })
      .limit(20);

    console.log('Fetched previous responses:', previousResponses?.length || 0);

    // Build previous answers context
    const previousAnswersContext = previousResponses && previousResponses.length > 0
      ? previousResponses.map((resp: any) => ({
          question: resp.questions.question_text,
          answer: resp.response_value
        }))
      : [];

    // Use OpenAI to predict the answer
    const openaiApiKey = Deno.env.get('OPENAI_API_KEY');
    if (!openaiApiKey) {
      throw new Error('OPENAI_API_KEY not configured');
    }

    const companyInfo = JSON.stringify(companyData.scraped_data, null, 2);
    const previousAnswersText = previousAnswersContext.length > 0
      ? previousAnswersContext.map((pa: any) => `Q: ${pa.question}\nA: ${pa.answer}`).join('\n\n')
      : 'No previous answers yet.';
    
    console.log('Generating prediction with OpenAI...');
    const predictionResponse = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${openaiApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        messages: [
          {
            role: 'system',
            content: `You are an AI assistant helping users fill out business questionnaires. Based on the company's website data, previous answers, and industry context, provide accurate and relevant answers.

IMPORTANT INSTRUCTIONS:
1. Use the company website data as your primary source
2. Reference previous answers to maintain consistency in tone, style, and information
3. If previous answers provide relevant context, use them to inform your response
4. Keep answers concise and professional
5. Match the writing style and detail level of previous answers
6. If information is missing from both sources, provide a reasonable answer based on industry context`
          },
          {
            role: 'user',
            content: `Industry: ${industryName || 'Unknown'}

Company Information:
${companyInfo}

Previous Answers from User:
${previousAnswersText}

Current Question: ${questionText}

Please provide a clear, concise answer that:
- Uses company information when available
- Maintains consistency with previous answers
- Matches the user's established tone and style
- Fills knowledge gaps with reasonable industry-appropriate information`
          }
        ],
        max_tokens: 1000,
        temperature: 0.7,
      }),
    });

    if (!predictionResponse.ok) {
      const errorText = await predictionResponse.text();
      console.error('OpenAI API error:', predictionResponse.status, errorText);
      throw new Error(`OpenAI API error: ${predictionResponse.status}`);
    }

    const predictionData = await predictionResponse.json();
    const predictedAnswer = predictionData.choices[0].message.content;

    console.log('Prediction generated successfully');

    return new Response(
      JSON.stringify({ 
        success: true, 
        predictedAnswer 
      }),
      { 
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 200 
      }
    );

  } catch (error) {
    console.error('Error in predict-answer function:', error);
    return new Response(
      JSON.stringify({ 
        error: error instanceof Error ? error.message : 'Failed to predict answer' 
      }),
      { 
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 500 
      }
    );
  }
});