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
    
    const prompt = `You are creating a customized onboarding quiz for an AI voice agent client based on their specific needs.

CORE CONTEXT:
${JSON.stringify(coreContext, null, 2)}

AVAILABLE PRESET QUESTIONS (from library):
${JSON.stringify(allQuestions, null, 2)}

Your task:
1. Select ONLY the questions from the preset list that are relevant to this client's context
2. Generate 3-5 additional questions if needed to cover gaps in the client's specific requirements
3. Return your response in this exact JSON format:

{
  "selectedQuestions": [
    {
      "questionId": "uuid-of-preset-question",
      "relevanceScore": 0.95,
      "reason": "why this question is relevant"
    }
  ],
  "generatedQuestions": [
    {
      "blockTitle": "Section name",
      "questionText": "The question to ask",
      "questionType": "text|textarea|select|radio|checkbox",
      "options": ["option1", "option2"] or null,
      "isRequired": true,
      "generationReason": "why this question is needed"
    }
  ]
}

Focus on quality over quantity. Only select truly relevant questions.`;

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
