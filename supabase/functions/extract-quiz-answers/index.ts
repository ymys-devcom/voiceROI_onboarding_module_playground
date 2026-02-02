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
    const supabaseClient = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    );

    const { userId, templateId, consolidatedTranscript } = await req.json();

    if (!userId || !templateId || !consolidatedTranscript) {
      throw new Error('Missing required parameters');
    }

    console.log('[extract-quiz-answers] Extracting answers for user:', userId, 'template:', templateId);

    // Fetch all questions from the template
    const { data: blocks, error: blocksError } = await supabaseClient
      .from('question_blocks')
      .select('*, questions(*)')
      .eq('quiz_template_id', templateId)
      .order('order_index', { ascending: true });

    if (blocksError) throw blocksError;

    // Flatten all questions
    const allQuestions = blocks?.flatMap(block => 
      block.questions.map((q: any) => ({
        ...q,
        block_title: block.title
      }))
    ) || [];

    console.log('[extract-quiz-answers] Found', allQuestions.length, 'questions');

    // Prepare questions for AI
    const questionsContext = allQuestions.map((q: any, index: number) => 
      `${index + 1}. [Block: ${q.block_title}] ${q.question_text}`
    ).join('\n');

    // Call AI to extract answers and suggest extra questions
    const lovableApiKey = Deno.env.get('LOVABLE_API_KEY');
    if (!lovableApiKey) {
      throw new Error('LOVABLE_API_KEY not configured');
    }

    const systemPrompt = `You are an AI assistant helping extract answers from an onboarding call transcript.

Your task:
1. Extract answers for each quiz question from the transcript
2. Identify any important topics discussed that aren't covered by the existing questions
3. Generate new questions for those topics

Return a JSON object with this exact structure:
{
  "extractedAnswers": [
    {
      "questionId": "question-uuid",
      "answer": "extracted answer text",
      "confidence": "high|medium|low"
    }
  ],
  "extraQuestions": [
    {
      "blockTitle": "block name to add this to",
      "questionText": "the question text",
      "answer": "the answer from the transcript",
      "reason": "why this question is important"
    }
  ]
}

Guidelines:
- Only extract answers that are clearly stated or strongly implied in the transcript
- Mark confidence as "low" if uncertain
- For extra questions, focus on business-critical information that was discussed
- Extra questions should be relevant to voice agent setup`;

    const userPrompt = `Here is the consolidated onboarding call transcript:

${consolidatedTranscript}

---

Here are the quiz questions to extract answers for:

${questionsContext}

---

Please extract answers for all questions and identify any additional important topics discussed that should become new questions.`;

    const aiResponse = await fetch('https://ai.gateway.lovable.dev/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${lovableApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'google/gemini-2.5-flash',
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt }
        ],
        temperature: 0.3,
      }),
    });

    if (!aiResponse.ok) {
      const errorText = await aiResponse.text();
      console.error('[extract-quiz-answers] AI API error:', errorText);
      throw new Error(`AI API error: ${aiResponse.status}`);
    }

    const aiResult = await aiResponse.json();
    const content = aiResult.choices[0].message.content;
    
    // Parse JSON from the response (handle markdown code blocks)
    let parsedResult;
    try {
      const jsonMatch = content.match(/```json\n([\s\S]*?)\n```/) || content.match(/```\n([\s\S]*?)\n```/);
      const jsonStr = jsonMatch ? jsonMatch[1] : content;
      parsedResult = JSON.parse(jsonStr);
    } catch (e) {
      console.error('[extract-quiz-answers] Failed to parse AI response:', content);
      throw new Error('Failed to parse AI response');
    }

    console.log('[extract-quiz-answers] Extracted', parsedResult.extractedAnswers?.length || 0, 'answers');
    console.log('[extract-quiz-answers] Generated', parsedResult.extraQuestions?.length || 0, 'extra questions');

    // Create extra questions in the database
    const extraQuestionsCreated = [];
    if (parsedResult.extraQuestions && parsedResult.extraQuestions.length > 0) {
      for (const extraQ of parsedResult.extraQuestions) {
        // Find the block to add this question to
        const targetBlock = blocks?.find((b: any) => 
          b.title.toLowerCase().includes(extraQ.blockTitle.toLowerCase())
        );

        if (targetBlock) {
          // Get the max order_index for this block
          const { data: maxOrderData } = await supabaseClient
            .from('questions')
            .select('order_index')
            .eq('block_id', targetBlock.id)
            .order('order_index', { ascending: false })
            .limit(1);

          const nextOrderIndex = (maxOrderData && maxOrderData[0]?.order_index !== undefined) 
            ? maxOrderData[0].order_index + 1 
            : 0;

          // Create the question
          const { data: newQuestion, error: questionError } = await supabaseClient
            .from('questions')
            .insert({
              block_id: targetBlock.id,
              question_text: extraQ.questionText,
              question_type: 'text',
              is_required: false,
              order_index: nextOrderIndex,
              question_source: 'ai_extra',
              ai_generation_reason: extraQ.reason
            })
            .select()
            .single();

          if (questionError) {
            console.error('[extract-quiz-answers] Error creating extra question:', questionError);
          } else {
            extraQuestionsCreated.push({
              questionId: newQuestion.id,
              questionText: extraQ.questionText,
              answer: extraQ.answer,
              blockTitle: targetBlock.title
            });
          }
        }
      }
    }

    // Prepare responses to save (including extra questions)
    const allAnswers = [
      ...parsedResult.extractedAnswers.map((a: any) => ({
        questionId: a.questionId,
        answer: a.answer,
        confidence: a.confidence
      })),
      ...extraQuestionsCreated.map((q: any) => ({
        questionId: q.questionId,
        answer: q.answer,
        confidence: 'high'
      }))
    ];

    return new Response(
      JSON.stringify({ 
        success: true,
        extractedAnswers: parsedResult.extractedAnswers || [],
        extraQuestionsCreated,
        totalAnswers: allAnswers.length
      }),
      { 
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 200 
      }
    );

  } catch (error: any) {
    console.error('[extract-quiz-answers] Error:', error);
    return new Response(
      JSON.stringify({ error: error.message }),
      {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      }
    );
  }
});
