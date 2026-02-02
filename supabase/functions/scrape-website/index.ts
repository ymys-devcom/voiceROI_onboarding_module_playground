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
    const { userId, websiteUrl } = await req.json();
    console.log('Starting website scraping for user:', userId, 'URL:', websiteUrl);

    // Initialize Supabase client with service role
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    // Create initial company_data record
    const { error: insertError } = await supabase
      .from('company_data')
      .insert({
        user_id: userId,
        website_url: websiteUrl,
        scraping_status: 'in_progress'
      });

    if (insertError) {
      console.error('Error creating company_data record:', insertError);
      throw insertError;
    }

    // Use Firecrawl to crawl multiple pages
    const firecrawlApiKey = Deno.env.get('FIRECRAWL_API_KEY');
    if (!firecrawlApiKey) {
      throw new Error('FIRECRAWL_API_KEY not configured');
    }

    console.log('Starting Firecrawl crawl for:', websiteUrl);
    const crawlResponse = await fetch('https://api.firecrawl.dev/v1/crawl', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${firecrawlApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        url: websiteUrl,
        limit: 30,
        scrapeOptions: {
          formats: ['markdown', 'html'],
        },
        includePaths: [
          '/contact*',
          '/about*',
          '/services*',
          '/locations*',
          '/team*',
          '/hours*',
        ],
        excludePaths: [
          '/blog/*',
          '/privacy*',
          '/terms*',
          '/legal*',
        ],
      }),
    });

    if (!crawlResponse.ok) {
      const errorText = await crawlResponse.text();
      console.error('Firecrawl API error:', crawlResponse.status, errorText);
      throw new Error(`Firecrawl API error: ${crawlResponse.status}`);
    }

    const crawlData = await crawlResponse.json();
    const crawlId = crawlData.id;
    console.log('Crawl started, ID:', crawlId);

    // Poll for crawl completion
    let crawlStatus = 'scraping';
    let crawlResult;
    let attempts = 0;
    const maxAttempts = 60; // 5 minutes max

    while (crawlStatus === 'scraping' && attempts < maxAttempts) {
      await new Promise(resolve => setTimeout(resolve, 5000)); // Wait 5 seconds
      attempts++;

      const statusResponse = await fetch(`https://api.firecrawl.dev/v1/crawl/${crawlId}`, {
        headers: {
          'Authorization': `Bearer ${firecrawlApiKey}`,
        },
      });

      if (!statusResponse.ok) {
        throw new Error(`Failed to check crawl status: ${statusResponse.status}`);
      }

      crawlResult = await statusResponse.json();
      crawlStatus = crawlResult.status;
      console.log(`Crawl status: ${crawlStatus}, pages: ${crawlResult.completed}/${crawlResult.total}`);
    }

    if (crawlStatus !== 'completed') {
      throw new Error(`Crawl did not complete in time. Status: ${crawlStatus}`);
    }

    // Combine all page content
    const pages = crawlResult.data || [];
    console.log(`Crawl completed with ${pages.length} pages`);
    
    let combinedContent = pages
      .map((page: any, index: number) => {
        const markdown = page.markdown || '';
        const url = page.metadata?.sourceURL || '';
        return `\n\n=== PAGE ${index + 1}: ${url} ===\n${markdown}`;
      })
      .join('\n');

    // Limit content to avoid token limits
    if (combinedContent.length > 50000) {
      combinedContent = combinedContent.slice(0, 50000);
    }

    // Use OpenAI to extract structured data from all crawled pages
    const openaiApiKey = Deno.env.get('OPENAI_API_KEY');
    if (!openaiApiKey) {
      throw new Error('OPENAI_API_KEY not configured');
    }

    console.log('Analyzing crawled content with OpenAI...');
    const analysisResponse = await fetch('https://api.openai.com/v1/chat/completions', {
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
            content: `You are a data extraction assistant. Extract comprehensive business information from multiple website pages and return it as JSON with these fields:
- working_hours: string (e.g., "Mon-Fri 9am-5pm")
- services: array of service names/descriptions
- contacts: object with phones (array), emails (array), addresses (array)
- locations: array of location objects with name, address, phone, hours
- team_members: array of team member names/titles if available
- specialties: array of areas of expertise
- description: brief company description
- about_company: detailed about information
- key_features: array of unique features/benefits

Return ONLY valid JSON, no markdown or explanations. If information is not found, use empty array [] or null.`
          },
          {
            role: 'user',
            content: `Extract business information from these website pages:\n${combinedContent}`
          }
        ],
        max_tokens: 2000,
        temperature: 0.3,
      }),
    });

    if (!analysisResponse.ok) {
      const errorText = await analysisResponse.text();
      console.error('OpenAI API error:', analysisResponse.status, errorText);
      throw new Error(`OpenAI API error: ${analysisResponse.status}`);
    }

    const analysisData = await analysisResponse.json();
    console.log('OpenAI response received');
    
    let scrapedData;
    try {
      const content = analysisData.choices[0].message.content;
      // Remove markdown code blocks if present
      const jsonContent = content.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim();
      scrapedData = JSON.parse(jsonContent);
      console.log('Parsed scraped data:', JSON.stringify(scrapedData, null, 2));
    } catch (parseError) {
      console.error('Failed to parse OpenAI response:', parseError);
      scrapedData = { raw_content: analysisData.choices[0].message.content };
    }

    // Update company_data with scraped information
    const { error: updateError } = await supabase
      .from('company_data')
      .update({
        scraped_data: scrapedData,
        scraping_status: 'completed',
        updated_at: new Date().toISOString()
      })
      .eq('user_id', userId);

    if (updateError) {
      console.error('Error updating company_data:', updateError);
      throw updateError;
    }

    console.log('Website scraping completed successfully for user:', userId);

    return new Response(
      JSON.stringify({ 
        success: true, 
        message: 'Website scraped successfully',
        data: scrapedData 
      }),
      { 
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 200 
      }
    );

  } catch (error) {
    console.error('Error in scrape-website function:', error);

    // Try to update status to failed
    try {
      const { userId } = await req.json();
      const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
      const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
      const supabase = createClient(supabaseUrl, supabaseServiceKey);

      await supabase
        .from('company_data')
        .update({
          scraping_status: 'failed',
          scraping_error: error instanceof Error ? error.message : 'Unknown error',
          updated_at: new Date().toISOString()
        })
        .eq('user_id', userId);
    } catch (updateErr) {
      console.error('Failed to update error status:', updateErr);
    }

    return new Response(
      JSON.stringify({ 
        success: false, 
        error: error instanceof Error ? error.message : 'Unknown error' 
      }),
      { 
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 500 
      }
    );
  }
});