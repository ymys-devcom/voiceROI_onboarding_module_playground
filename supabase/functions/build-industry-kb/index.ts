import "https://deno.land/x/xhr@0.1.0/mod.ts";
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.7.1';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { industryId } = await req.json();

    if (!industryId) {
      throw new Error('Industry ID is required');
    }

    // Initialize Supabase client
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseKey);

    // Get industry data
    const { data: industry, error: fetchError } = await supabase
      .from('industries')
      .select('*')
      .eq('id', industryId)
      .single();

    if (fetchError || !industry) {
      throw new Error('Industry not found');
    }

    if (!industry.source_urls || industry.source_urls.length === 0) {
      throw new Error('No source URLs provided for this industry');
    }

    // Update status to in_progress
    await supabase
      .from('industries')
      .update({ 
        kb_crawling_status: 'in_progress',
        kb_crawling_error: null 
      })
      .eq('id', industryId);

    console.log(`Starting KB build for industry: ${industry.name}`);
    console.log(`Source URLs: ${industry.source_urls.join(', ')}`);

    // Crawl all URLs with Firecrawl
    const firecrawlApiKey = Deno.env.get('FIRECRAWL_API_KEY');
    if (!firecrawlApiKey) {
      throw new Error('FIRECRAWL_API_KEY not configured');
    }

    let allCrawledContent = '';

    for (const url of industry.source_urls) {
      try {
        console.log(`Crawling URL: ${url}`);
        
        const crawlResponse = await fetch('https://api.firecrawl.dev/v1/crawl', {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${firecrawlApiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            url: url,
            limit: 10,
            scrapeOptions: {
              formats: ['markdown'],
            }
          }),
        });

        if (!crawlResponse.ok) {
          const errorText = await crawlResponse.text();
          console.error(`Firecrawl error for ${url}:`, crawlResponse.status, errorText);
          continue;
        }

        const crawlData = await crawlResponse.json();
        console.log(`Crawl initiated for ${url}, job ID: ${crawlData.id}`);

        // Poll for completion
        let attempts = 0;
        const maxAttempts = 60;
        let crawlCompleted = false;

        while (attempts < maxAttempts && !crawlCompleted) {
          await new Promise(resolve => setTimeout(resolve, 5000)); // Wait 5 seconds
          attempts++;

          const statusResponse = await fetch(`https://api.firecrawl.dev/v1/crawl/${crawlData.id}`, {
            headers: {
              'Authorization': `Bearer ${firecrawlApiKey}`,
            },
          });

          if (!statusResponse.ok) {
            console.error(`Status check failed for ${url}`);
            break;
          }

          const statusData = await statusResponse.json();
          console.log(`Crawl status for ${url}: ${statusData.status}, completed: ${statusData.completed}/${statusData.total}`);

          if (statusData.status === 'completed') {
            crawlCompleted = true;
            
            // Extract content from all crawled pages
            if (statusData.data && Array.isArray(statusData.data)) {
              for (const page of statusData.data) {
                if (page.markdown) {
                  allCrawledContent += `\n\n--- Content from ${page.metadata?.sourceURL || url} ---\n\n`;
                  allCrawledContent += page.markdown;
                }
              }
            }
            console.log(`Successfully crawled ${url}`);
          } else if (statusData.status === 'failed') {
            console.error(`Crawl failed for ${url}`);
            break;
          }
        }

        if (!crawlCompleted) {
          console.warn(`Crawl timed out or failed for ${url}`);
        }

      } catch (error) {
        console.error(`Error crawling ${url}:`, error);
      }
    }

    if (!allCrawledContent) {
      throw new Error('No content could be crawled from the provided URLs');
    }

    console.log(`Total content length: ${allCrawledContent.length} characters`);

    // Use OpenAI to structure the knowledge base
    const openaiApiKey = Deno.env.get('OPENAI_API_KEY');
    if (!openaiApiKey) {
      throw new Error('OPENAI_API_KEY not configured');
    }

    const systemPrompt = `You are an expert at analyzing industry information and creating structured knowledge bases in JSON format. 

Your task is to analyze the provided content about the ${industry.name} industry and create a comprehensive, well-structured knowledge base.

The knowledge base must have the following structure in JSON format:
{
  "overview": "A comprehensive overview of the industry (2-3 paragraphs)",
  "key_concepts": [
    {
      "title": "Concept name",
      "description": "Detailed explanation"
    }
  ],
  "industry_trends": [
    {
      "title": "Trend name",
      "description": "Detailed explanation of the trend"
    }
  ],
  "best_practices": [
    {
      "title": "Practice name",
      "description": "Detailed explanation"
    }
  ],
  "challenges": [
    {
      "title": "Challenge name",
      "description": "Detailed explanation"
    }
  ],
  "opportunities": [
    {
      "title": "Opportunity name",
      "description": "Detailed explanation"
    }
  ]
}

Extract the most important and relevant information from the content. Be thorough and detailed.`;

    const openaiResponse = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${openaiApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: `Here is the content about the ${industry.name} industry:\n\n${allCrawledContent.substring(0, 100000)}` }
        ],
        response_format: { type: "json_object" },
        temperature: 0.7,
      }),
    });

    if (!openaiResponse.ok) {
      const errorText = await openaiResponse.text();
      console.error('OpenAI API error:', openaiResponse.status, errorText);
      throw new Error('Failed to generate knowledge base structure');
    }

    const openaiData = await openaiResponse.json();
    const knowledgeBaseText = openaiData.choices[0].message.content;
    
    let knowledgeBase;
    try {
      knowledgeBase = JSON.parse(knowledgeBaseText);
    } catch (parseError) {
      console.error('Failed to parse OpenAI response as JSON:', knowledgeBaseText);
      throw new Error('Failed to parse knowledge base structure');
    }

    console.log('Knowledge base structure created successfully');

    // Update industry with knowledge base
    const { error: updateError } = await supabase
      .from('industries')
      .update({
        knowledge_base: knowledgeBase,
        kb_crawling_status: 'completed',
        kb_last_updated: new Date().toISOString(),
        kb_crawling_error: null
      })
      .eq('id', industryId);

    if (updateError) {
      throw updateError;
    }

    console.log(`Knowledge base successfully built for ${industry.name}`);

    return new Response(
      JSON.stringify({ 
        success: true,
        message: 'Knowledge base built successfully'
      }),
      { 
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 200 
      }
    );

  } catch (error) {
    console.error('Error in build-industry-kb function:', error);
    
    // Try to update error status if we have industryId
    try {
      const { industryId } = await req.json();
      if (industryId) {
        const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
        const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
        const supabase = createClient(supabaseUrl, supabaseKey);
        
        await supabase
          .from('industries')
          .update({
            kb_crawling_status: 'failed',
            kb_crawling_error: error instanceof Error ? error.message : 'Unknown error'
          })
          .eq('id', industryId);
      }
    } catch (updateError) {
      console.error('Failed to update error status:', updateError);
    }

    return new Response(
      JSON.stringify({ 
        success: false, 
        error: error instanceof Error ? error.message : 'Unknown error occurred' 
      }),
      { 
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 500 
      }
    );
  }
});
