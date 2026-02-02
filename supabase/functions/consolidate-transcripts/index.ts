import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

interface ConsolidationRequest {
  userId: string;
  transcripts: string[]; // 2 or 3 transcripts
}

interface ConflictOption {
  transcriptNumber: number;
  value: string;
}

interface Inconsistency {
  id: string;
  position: number;
  text: string;
  options: ConflictOption[];
  severity: 'high' | 'medium' | 'low';
  description: string;
  context?: string;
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

    const { userId, transcripts }: ConsolidationRequest = await req.json();

    console.log(`Starting transcript consolidation for user: ${userId} with ${transcripts.length} transcripts`);

    if (transcripts.length < 2 || transcripts.length > 3) {
      throw new Error('Must provide 2 or 3 transcripts');
    }

    // Update status to in_progress
    await supabaseAdmin
      .from('transcript_consolidations')
      .upsert({
        user_id: userId,
        consolidated_text: '',
        status: 'in_progress',
        inconsistencies: []
      }, { onConflict: 'user_id' });

    // Call Lovable AI for consolidation
    const lovableApiKey = Deno.env.get('LOVABLE_API_KEY');
    
    const transcriptCount = transcripts.length;
    const transcriptText = transcripts.map((t, i) => `TRANSCRIPT ${i + 1}:\n${t}`).join('\n\n');
    
    const prompt = `You are analyzing ${transcriptCount} call transcripts from a sales meeting to extract BUSINESS-CRITICAL information for building a voice AI agent. Your task is to:

1. Compare all ${transcriptCount} transcripts carefully
2. Where data matches in ${transcriptCount === 2 ? 'both' : '2 or more'} transcripts, use that data in the consolidated version - this is the TRUTH and should NOT be marked as a conflict
3. ${transcriptCount === 2 
  ? 'Where both transcripts differ on BUSINESS-CRITICAL information, mark it as an inconsistency' 
  : 'ONLY mark as inconsistency when there is NO clear majority - meaning all 3 transcripts have different values, or a 1-1-1 split. If 2 out of 3 transcripts agree, that is the truth and should be used directly WITHOUT marking as conflict'}
4. For EACH inconsistency, extract the EXACT conflicting values from each transcript
5. CRITICAL: Only flag conflicts that affect BUSINESS-CRITICAL DATA needed for a voice AI agent:
   - Company names, product names, feature names
   - Key requirements, specifications, numbers, metrics
   - Important dates, deadlines, timelines
   - Decision maker names and titles (focus on the NAME, not greeting style)
   - Budget, pricing, contract terms
6. IGNORE and DO NOT flag as conflicts:
   - Greeting variations ("Hi", "Hello", "Hey")
   - Conversational fillers ("um", "well", "so")
   - Minor wording differences that convey the same meaning
   - Tone or formality differences
   - Small transcription errors that don't change meaning
7. For names: If 2+ transcripts agree on a person's name/title (e.g., "Dr. Miller"), use that regardless of how they were greeted
8. FORMATTING: Preserve natural paragraph breaks and line breaks for readability. Use blank lines between conversation turns or topic changes to make the transcript human-friendly and easy to read.
9. Return a consolidated transcript (leave placeholders like "CONFLICT_1", "CONFLICT_2" where conflicts exist) and list of inconsistencies with actual values

Here are the ${transcriptCount} transcripts:

${transcriptText}

Provide your response in this exact JSON format:
{
  "consolidatedText": "the merged transcript text with placeholders like CONFLICT-1, CONFLICT-2 where conflicts exist",
  "inconsistencies": [
    {
      "id": "CONFLICT-1",
      "position": 0,
      "text": "Name inconsistency",
      "options": [
        {
          "transcriptNumber": 1,
          "value": "the exact value from transcript 1"
        },
        {
          "transcriptNumber": 2,
          "value": "the exact value from transcript 2"
        }
      ],
      "severity": "high",
      "description": "what's inconsistent and why it matters",
      "context": "surrounding text for context"
    }
  ]
}

CRITICAL: Number conflicts sequentially starting from CONFLICT-1, then CONFLICT-2, CONFLICT-3, etc. Use hyphens, not underscores.

CRITICAL: The "options" array must contain the ACTUAL conflicting values extracted from each transcript, not descriptions.`;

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
    
    const consolidationResult = JSON.parse(content);

    // Post-process to enforce majority rule for 3 transcripts:
    // If 2 out of 3 options match (after normalization), auto-resolve and inject into the transcript,
    // and DO NOT include as a conflict.
    const normalize = (v: string) => (v || '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ') // remove punctuation, collapse separators
      .trim();

    const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

    let consolidatedText: string = consolidationResult.consolidatedText ?? '';
    const originalInconsistencies: any[] = Array.isArray(consolidationResult.inconsistencies)
      ? consolidationResult.inconsistencies
      : [];

    const unresolvedInconsistencies: any[] = [];

    for (const inc of originalInconsistencies) {
      const options = Array.isArray(inc?.options) ? inc.options : [];

      if (transcriptCount === 3 && options.length > 0) {
        const counts = new Map<string, { count: number; original: string }>();
        for (const opt of options) {
          const norm = normalize(opt?.value ?? '');
          const entry = counts.get(norm);
          if (entry) entry.count += 1; else counts.set(norm, { count: 1, original: opt?.value ?? '' });
        }
        // Find majority if any
        let majorityValue = '';
        let max = 0;
        for (const { count, original } of counts.values()) {
          if (count > max) { max = count; majorityValue = original; }
        }
        if (max >= 2) {
          const escapedId = escapeRegExp(inc.id ?? '');
          const patterns = [
            new RegExp(`\\b${escapedId}\\b`, 'g'), // e.g., CONFLICT-1
            new RegExp(`\\[${escapedId}\\]`, 'g'), // legacy placeholder e.g., [CONFLICT-1]
          ];
          for (const p of patterns) {
            consolidatedText = consolidatedText.replace(p, majorityValue);
          }
          console.log(`Auto-resolved majority for ${inc.id} -> ${majorityValue}`);
          continue; // skip adding as conflict
        }
      }

      // Keep as unresolved conflict if no majority
      unresolvedInconsistencies.push(inc);
    }

    console.log(`Auto-resolved ${originalInconsistencies.length - unresolvedInconsistencies.length} conflicts by majority. Remaining: ${unresolvedInconsistencies.length}`);

    // Save consolidation result
    const { data: consolidation, error: saveError } = await supabaseAdmin
      .from('transcript_consolidations')
      .upsert({
        user_id: userId,
        consolidated_text: consolidatedText,
        inconsistencies: unresolvedInconsistencies,
        resolved_conflicts: {}, // Clear old resolved conflicts when new consolidation runs
        status: 'completed',
        updated_at: new Date().toISOString()
      }, { onConflict: 'user_id' })
      .select()
      .single();

    if (saveError) {
      throw saveError;
    }

    return new Response(
      JSON.stringify(consolidation),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );

  } catch (error) {
    console.error('Error in consolidate-transcripts:', error);
    return new Response(
      JSON.stringify({ error: error.message }),
      { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
