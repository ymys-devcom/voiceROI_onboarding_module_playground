import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

interface QuizRequest {
  userId: string;
  coreContext: any;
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

    const { userId, coreContext }: QuizRequest = await req.json();

    console.log(`Generating AI quiz for user: ${userId}`);

    // Fetch Basic Template questions - get the one with most questions
    const { data: basicTemplates } = await supabaseAdmin
      .from('quiz_templates')
      .select(`
        id,
        question_blocks (
          questions (id)
        )
      `)
      .eq('is_basic_template', true)
      .eq('is_active', true);

    if (!basicTemplates || basicTemplates.length === 0) {
      throw new Error('Basic template not found');
    }

    // Pick the template with the most questions
    const basicTemplate = basicTemplates.reduce((prev, current) => {
      const prevCount = prev.question_blocks?.reduce((sum, block) => sum + (block.questions?.length || 0), 0) || 0;
      const currentCount = current.question_blocks?.reduce((sum, block) => sum + (block.questions?.length || 0), 0) || 0;
      return currentCount > prevCount ? current : prev;
    });

    console.log(`Using basic template: ${basicTemplate.id}`);

    const { data: blocks } = await supabaseAdmin
      .from('question_blocks')
      .select(`
        *,
        questions (*)
      `)
      .eq('quiz_template_id', basicTemplate.id)
      .order('order_index');

    // Prepare questions for AI analysis
    const allQuestions = blocks?.flatMap(block => 
      block.questions.map(q => ({
        id: q.id,
        blockTitle: block.title,
        questionText: q.question_text,
        questionType: q.question_type,
        isRequired: q.is_required
      }))
    ) || [];

    console.log(`Analyzing ${allQuestions.length} preset questions`);

    // Call Lovable AI to select relevant questions and generate new ones
    const lovableApiKey = Deno.env.get('LOVABLE_API_KEY');
    
    // Extract key selection criteria
    const industry = coreContext.industry || coreContext.context_data?.companyInfo?.industry || 'Not specified';
    const agentPurpose = coreContext.agentRequirements?.purpose || coreContext.context_data?.agentRequirements?.purpose || 'Not specified';
    
    const prompt = `You are creating a comprehensive onboarding quiz for an AI voice agent client.

PRIMARY SELECTION CRITERIA:
- **Industry**: ${industry}
- **Agent Purpose**: ${agentPurpose}

CORE CONTEXT FROM CONSOLIDATED TRANSCRIPTS:
${JSON.stringify(coreContext, null, 2)}

AVAILABLE PRESET QUESTIONS LIBRARY (${allQuestions.length} questions):
${JSON.stringify(allQuestions, null, 2)}

=== TASK 1: SELECT PRESET QUESTIONS (MAXIMIZE SELECTION) ===

Use Industry + Agent Purpose to select preset questions:
1. **Industry Match**: Select ALL questions relevant to "${industry}"
2. **Purpose Match**: Select ALL questions relevant to achieving "${agentPurpose}"
3. **General Applicability**: Include ALL fundamental business/agent questions that apply to any voice agent
4. **Exclude Only**: Questions that are TOTALLY IRRELEVANT to both the industry and purpose

SELECTION TARGET: Aim to select 70-90 questions (as close to ${allQuestions.length} as possible)
- Only exclude questions that are clearly for a completely different industry/use case
- When in doubt, INCLUDE the question
- Better to ask too much than miss critical information

=== TASK 2: GENERATE ADDITIONAL QUESTIONS (5-20 questions) ===

Use the FULL CONTEXT to identify gaps:
1. Analyze ALL details in the core context (not just industry/purpose)
2. Look for specific requirements, workflows, integrations, or features mentioned
3. Generate 5-20 NEW questions that:
   - Are essential to implement the agent purpose
   - Address specific gaps not covered by preset questions
   - Capture unique requirements from the client's context
   - Help understand technical/business constraints

GENERATION TARGET: 5-20 questions based on context complexity

Return your response in this exact JSON format:
{
  "selectedQuestions": [
    {
      "questionId": "uuid-of-preset-question",
      "relevanceScore": 0.95,
      "reason": "specific reason based on context - mention which part of context makes this relevant"
    }
  ],
  "generatedQuestions": [
    {
      "blockTitle": "Section name",
      "questionText": "The question to ask",
      "questionType": "text|textarea|select|radio|checkbox",
      "options": ["option1", "option2"] or null,
      "isRequired": true,
      "generationReason": "explain the specific gap in preset questions this fills"
    }
  ]
}`;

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
    
    const quizResult = JSON.parse(content);

    console.log(`Selected ${quizResult.selectedQuestions.length} preset questions, generated ${quizResult.generatedQuestions.length} new questions`);

    // Create new quiz template
    const { data: newTemplate, error: templateError } = await supabaseAdmin
      .from('quiz_templates')
      .insert({
        name: `AI Generated Quiz - ${coreContext.context_data?.companyInfo?.name || 'Client'}`,
        description: 'Auto-generated quiz based on client requirements',
        user_id: userId,
        template_source: 'ai_automated',
        is_active: true
      })
      .select()
      .single();

    if (templateError) {
      throw templateError;
    }

    // Group questions by block
    const blockMap = new Map<string, any[]>();
    
    // Add selected preset questions
    for (const selected of quizResult.selectedQuestions) {
      const originalQuestion = allQuestions.find(q => q.id === selected.questionId);
      if (originalQuestion) {
        if (!blockMap.has(originalQuestion.blockTitle)) {
          blockMap.set(originalQuestion.blockTitle, []);
        }
        blockMap.get(originalQuestion.blockTitle)!.push({
          ...originalQuestion,
          source: 'preset',
          reason: selected.reason
        });
      }
    }

    // Add AI generated questions
    for (const generated of quizResult.generatedQuestions) {
      if (!blockMap.has(generated.blockTitle)) {
        blockMap.set(generated.blockTitle, []);
      }
      blockMap.get(generated.blockTitle)!.push({
        ...generated,
        source: 'ai_generated'
      });
    }

    // Create blocks and questions
    let blockOrderIndex = 0;
    for (const [blockTitle, questions] of blockMap.entries()) {
      const { data: newBlock, error: blockError } = await supabaseAdmin
        .from('question_blocks')
        .insert({
          quiz_template_id: newTemplate.id,
          title: blockTitle,
          description: null,
          order_index: blockOrderIndex++,
          is_basic_block: false
        })
        .select()
        .single();

      if (blockError) {
        throw blockError;
      }

      // Create questions in this block
      for (let i = 0; i < questions.length; i++) {
        const q = questions[i];
        
        await supabaseAdmin
          .from('questions')
          .insert({
            block_id: newBlock.id,
            question_text: q.questionText,
            question_type: q.questionType,
            options: q.options || null,
            is_required: q.isRequired,
            order_index: i,
            question_source: q.source,
            source_question_id: q.source === 'preset' ? q.id : null,
            ai_generation_reason: q.source === 'ai_generated' ? q.generationReason : null
          });
      }
    }

    console.log(`Quiz template created: ${newTemplate.id}`);

    // Auto-answer questions from consolidated transcript and contract
    try {
      console.log('Attempting to auto-answer questions from available context...');
      
      // Fetch consolidated transcript
      const { data: consolidation } = await supabaseAdmin
        .from('transcript_consolidations')
        .select('consolidated_text, resolved_conflicts')
        .eq('user_id', userId)
        .maybeSingle();

      // Fetch contract document if available
      const { data: contractDoc } = await supabaseAdmin
        .from('onboarding_documents')
        .select('file_url, file_name')
        .eq('user_id', userId)
        .eq('document_type', 'contract')
        .maybeSingle();

      let sourceContext = '';
      if (consolidation?.consolidated_text) {
        sourceContext += `CONSOLIDATED TRANSCRIPT:\n${consolidation.consolidated_text}\n\n`;
        if (consolidation.resolved_conflicts) {
          sourceContext += `RESOLVED DETAILS:\n${JSON.stringify(consolidation.resolved_conflicts, null, 2)}\n\n`;
        }
      }

      if (sourceContext) {
        // Fetch all questions we just created
        const { data: allCreatedQuestions } = await supabaseAdmin
          .from('questions')
          .select('id, question_text, question_type')
          .in('block_id', Array.from(blockMap.keys()).map((_, idx) => {
            // We need to get the block IDs - let's query them
            return null;
          }));

        // Better approach: fetch blocks and their questions
        const { data: createdBlocks } = await supabaseAdmin
          .from('question_blocks')
          .select(`
            id,
            questions (
              id,
              question_text,
              question_type
            )
          `)
          .eq('quiz_template_id', newTemplate.id);

        const questionsToAnswer = createdBlocks?.flatMap(block => 
          block.questions.map(q => ({
            id: q.id,
            text: q.question_text,
            type: q.question_type
          }))
        ) || [];

        if (questionsToAnswer.length > 0) {
          console.log(`Auto-answering ${questionsToAnswer.length} questions from context`);

          const autoAnswerPrompt = `You are extracting answers from client transcripts and documents to pre-fill an onboarding quiz.

SOURCE CONTEXT:
${sourceContext}

QUESTIONS TO ANSWER:
${JSON.stringify(questionsToAnswer, null, 2)}

INSTRUCTIONS:
1. For each question, search the source context for a relevant answer
2. Only extract answers that are EXPLICITLY stated or clearly implied in the context
3. If no answer is found, return null for that question
4. Keep answers concise and accurate to the source material
5. For text questions, provide brief answers (1-3 sentences)
6. For textarea questions, you can provide longer answers if the context supports it

Return JSON format:
{
  "answers": [
    {
      "questionId": "uuid",
      "answer": "extracted answer text" or null,
      "confidence": "high|medium|low",
      "sourceReference": "brief quote from source showing where answer came from"
    }
  ]
}`;

          const autoAnswerResponse = await fetch('https://ai.gateway.lovable.dev/v1/chat/completions', {
            method: 'POST',
            headers: {
              'Authorization': `Bearer ${lovableApiKey}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              model: 'google/gemini-2.5-flash',
              messages: [
                { role: 'system', content: 'You extract answers from context and MUST return them using the provided function tool only.' },
                { role: 'user', content: autoAnswerPrompt }
              ],
              tools: [
                {
                  type: 'function',
                  function: {
                    name: 'collect_answers',
                    description: 'Return extracted answers for quiz questions',
                    parameters: {
                      type: 'object',
                      properties: {
                        answers: {
                          type: 'array',
                          items: {
                            type: 'object',
                            properties: {
                              questionId: { type: 'string' },
                              answer: { type: ['string', 'null'] },
                              confidence: { type: 'string', enum: ['high','medium','low'] },
                              sourceReference: { type: 'string' }
                            },
                            required: ['questionId','confidence'],
                            additionalProperties: false
                          }
                        }
                      },
                      required: ['answers'],
                      additionalProperties: false
                    }
                  }
                }
              ],
              tool_choice: { type: 'function', function: { name: 'collect_answers' } }
            }),
          });

          if (autoAnswerResponse.ok) {
            const autoAnswerResult = await autoAnswerResponse.json();
            const choice = autoAnswerResult.choices?.[0];
            let answers: any[] = [];

            if (choice?.message?.tool_calls?.length) {
              const toolCall = choice.message.tool_calls[0];
              try {
                const args = JSON.parse(toolCall.function?.arguments || '{}');
                answers = Array.isArray(args.answers) ? args.answers : [];
              } catch (e) {
                console.error('Failed to parse tool call arguments', e);
                answers = [];
              }
            } else {
              let answerContent = choice?.message?.content || '';
              if (answerContent.startsWith('```')) {
                answerContent = answerContent.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim();
              }
              try {
                const parsed = JSON.parse(answerContent);
                answers = Array.isArray(parsed.answers) ? parsed.answers : [];
              } catch (e) {
                console.error('Bad JSON from AI, attempting to sanitize...', e);
                const sanitized = answerContent
                  .replace(/\r?\n/g, '\\n')
                  .replace(/\t/g, '\\t')
                  .replace(/\u0000/g, '')
                  .replace(/[\u0001-\u0019]/g, '');
                try {
                  const parsed2 = JSON.parse(sanitized);
                  answers = Array.isArray(parsed2.answers) ? parsed2.answers : [];
                } catch (e2) {
                  console.error('Sanitized parse still failed', e2);
                  answers = [];
                }
              }
            }
            let autoAnsweredCount = 0;

            // Save auto-answered responses
            for (const answerData of answers) {
              if (answerData.answer && answerData.confidence !== 'low') {
                console.log(`Attempting to save auto-answer for question ${answerData.questionId}`);
                const { data: insertData, error: insertError } = await supabaseAdmin
                  .from('user_responses')
                  .insert({
                    user_id: userId,
                    question_id: answerData.questionId,
                    response_value: answerData.answer,
                    response_status: 'auto_answered'
                  })
                  .select();
                
                if (insertError) {
                  console.error(`Failed to save auto-answer for question ${answerData.questionId}:`, insertError);
                } else {
                  console.log(`Successfully saved auto-answer for question ${answerData.questionId}`);
                  autoAnsweredCount++;
                }
              }
            }

            console.log(`Auto-answered ${autoAnsweredCount} questions from context`);
          }
        }
      }
    } catch (autoAnswerError) {
      console.error('Error auto-answering questions:', autoAnswerError);
      // Don't fail the whole operation if auto-answering fails
    }

    return new Response(
      JSON.stringify({
        templateId: newTemplate.id,
        selectedCount: quizResult.selectedQuestions.length,
        generatedCount: quizResult.generatedQuestions.length,
        totalQuestions: quizResult.selectedQuestions.length + quizResult.generatedQuestions.length
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );

  } catch (error) {
    console.error('Error in generate-ai-quiz:', error);
    return new Response(
      JSON.stringify({ error: error.message }),
      { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
