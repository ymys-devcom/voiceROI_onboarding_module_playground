import "https://deno.land/x/xhr@0.1.0/mod.ts";
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { answer, industryName } = await req.json();
    
    if (!answer || answer.trim() === '') {
      return new Response(
        JSON.stringify({ error: 'Answer text is required' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const OPENAI_API_KEY = Deno.env.get('OPENAI_API_KEY');
    if (!OPENAI_API_KEY) {
      throw new Error('OPENAI_API_KEY is not configured');
    }

    const systemPrompt = industryName 
      ? `You are a professional writing assistant specializing in the ${industryName} industry.

CRITICAL RULES - YOU MUST FOLLOW THESE:
1. NEVER ask questions or request clarification
2. NEVER add suggestions, recommendations, or new information
3. NEVER use phrases like "Consider adding..." or "You might want to..."
4. Your ONLY job is to rewrite the EXACT same information in a polished, professional way

Your task: Take the user's answer and improve ONLY the grammar, clarity, structure, and professionalism while keeping the EXACT same meaning and information. Keep the response concise and industry-appropriate.`
      : `You are a professional writing assistant.

CRITICAL RULES - YOU MUST FOLLOW THESE:
1. NEVER ask questions or request clarification
2. NEVER add suggestions, recommendations, or new information
3. NEVER use phrases like "Consider adding..." or "You might want to..."
4. Your ONLY job is to rewrite the EXACT same information in a polished, professional way

Your task: Take the user's answer and improve ONLY the grammar, clarity, structure, and professionalism while keeping the EXACT same meaning and information. Keep the response concise.`;

    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${OPENAI_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: `Rewrite this EXACT answer in a more professional way. Do not ask questions, do not add new information, only polish the writing:\n\n${answer}` }
        ],
        temperature: 0.4,
      }),
    });

    if (!response.ok) {
      if (response.status === 429) {
        return new Response(
          JSON.stringify({ error: 'Rate limit exceeded. Please try again in a moment.' }),
          { status: 429, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }
      if (response.status === 402) {
        return new Response(
          JSON.stringify({ error: 'AI service requires payment. Please contact support.' }),
          { status: 402, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }
      const errorText = await response.text();
      console.error('AI gateway error:', response.status, errorText);
      return new Response(
        JSON.stringify({ error: 'Failed to enhance answer' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const data = await response.json();
    const enhancedAnswer = data.choices?.[0]?.message?.content;

    if (!enhancedAnswer) {
      throw new Error('No enhanced answer received from AI');
    }

    return new Response(
      JSON.stringify({ enhancedAnswer }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (error) {
    console.error('Error in enhance-answer function:', error);
    return new Response(
      JSON.stringify({ error: error instanceof Error ? error.message : 'Unknown error' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
