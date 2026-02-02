import "https://deno.land/x/xhr@0.1.0/mod.ts";
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    console.log('Document text extraction request received');
    
    const contentType = req.headers.get('content-type') || '';
    let file: File | null = null;
    let jsonPayload: any = null;

    if (contentType.includes('application/json')) {
      jsonPayload = await req.json();
    } else {
      const formData = await req.formData();
      file = formData.get('file') as File;
    }

    // JSON payload mode (preferred to avoid FormData issues)
    if (jsonPayload) {
      const name: string = jsonPayload.name || 'upload';
      const type: string = jsonPayload.type || '';
      const content: string | undefined = jsonPayload.content; // for text/plain
      const contentBase64: string | undefined = jsonPayload.contentBase64; // for docx

      console.log('JSON upload received:', name, type, content ? content.length : 0, contentBase64 ? contentBase64.length : 0);

      if (type === 'text/plain' && typeof content === 'string') {
        return new Response(
          JSON.stringify({ extractedText: content }),
          { headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
        );
      }

      const isDocx = type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' || name.toLowerCase().endsWith('.docx');
      if (isDocx && typeof contentBase64 === 'string') {
        try {
          console.log('Processing DOCX, base64 length:', contentBase64.length);
          const mammoth = (await import('npm:mammoth')).default as any;
          const { Buffer } = await import('node:buffer');
          console.log('Mammoth imported, decoding base64...');
          const binary = Uint8Array.from(atob(contentBase64), c => c.charCodeAt(0));
          console.log('Base64 decoded, binary length:', binary.length, 'buffer length:', binary.buffer.byteLength);
          console.log('Extracting text with mammoth using buffer...');
          let extractedText = '';
          try {
            const { value } = await mammoth.extractRawText({ buffer: Buffer.from(binary) });
            extractedText = (value || '').trim();
          } catch (err1) {
            console.warn('Mammoth buffer path failed, trying arrayBuffer...', err1);
            const { value } = await mammoth.extractRawText({ arrayBuffer: binary.buffer });
            extractedText = (value || '').trim();
          }
          console.log('DOCX text extracted (JSON), length:', extractedText.length);
          return new Response(
            JSON.stringify({ extractedText }),
            { headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
          );
        } catch (e) {
          console.error('DOCX extraction failed (JSON):', e);
          console.error('Error details:', e instanceof Error ? e.message : String(e));
          console.error('Error stack:', e instanceof Error ? e.stack : 'No stack');
          return new Response(
            JSON.stringify({ error: 'Failed to extract text from DOCX document', details: e instanceof Error ? e.message : String(e) }),
            { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
          );
        }
      }

      return new Response(
        JSON.stringify({ error: `Unsupported JSON payload or file type: ${type || 'unknown'}` }),
        { status: 415, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    if (!file) {
      throw new Error('No file provided');
    }

    console.log('File received:', file.name, file.type, file.size);

    // Handle plain text files directly
    if (file.type === 'text/plain') {
      const text = await file.text();
      console.log('Plain text file processed, length:', text.length);
      return new Response(
        JSON.stringify({ extractedText: text }),
        { 
          headers: { 
            ...corsHeaders, 
            'Content-Type': 'application/json' 
          } 
        }
      );
    }

    // For Word documents (.docx), extract text using Mammoth
    const type = file.type || '';
    const name = file.name || '';

    const isDocx = type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' || name.toLowerCase().endsWith('.docx');
    const isDoc = type === 'application/msword' || name.toLowerCase().endsWith('.doc');

    if (isDocx) {
      try {
        // Import mammoth via npm spec (supported in Deno/Supabase Edge)
        const mammoth = (await import('npm:mammoth')).default as any;
        const { Buffer } = await import('node:buffer');
        const arrayBuffer = await file.arrayBuffer();
        const uint8 = new Uint8Array(arrayBuffer);
        let extractedText = '';
        try {
          const { value } = await mammoth.extractRawText({ buffer: Buffer.from(uint8) });
          extractedText = (value || '').trim();
        } catch (err1) {
          console.warn('Mammoth buffer path failed, trying arrayBuffer...', err1);
          const { value } = await mammoth.extractRawText({ arrayBuffer });
          extractedText = (value || '').trim();
        }
        console.log('DOCX text extracted, length:', extractedText.length);
        return new Response(
          JSON.stringify({ extractedText }),
          {
            headers: {
              ...corsHeaders,
              'Content-Type': 'application/json',
            },
          },
        );
      } catch (e) {
        console.error('DOCX extraction failed:', e);
        return new Response(
          JSON.stringify({ error: 'Failed to extract text from DOCX document' }),
          { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
        );
      }
    }

    if (isDoc) {
      // Legacy .doc is not supported by Mammoth; return an explicit error to the client
      return new Response(
        JSON.stringify({ error: 'Legacy .doc format is not supported. Please upload a .docx or .txt file.' }),
        { status: 415, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    // Unsupported type
    return new Response(
      JSON.stringify({ error: `Unsupported file type: ${type || 'unknown'}` }),
      { status: 415, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    );

  } catch (error) {
    console.error('Error in extract-document-text:', error);
    return new Response(
      JSON.stringify({ 
        error: error instanceof Error ? error.message : 'Unknown error occurred' 
      }),
      {
        status: 500,
        headers: { 
          ...corsHeaders, 
          'Content-Type': 'application/json' 
        },
      }
    );
  }
});
