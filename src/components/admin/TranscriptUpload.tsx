import { useState, useEffect, useRef } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Wand2, Loader2, Upload } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';

interface TranscriptUploadProps {
  clientId: string;
  onTemplateCreated?: () => void;
}

const DEFAULT_PRETTIFY_PROMPT = `You are an expert at processing call transcripts. Your task is to clean up and prettify call transcripts by:
1. Removing filler words, repetitions, and unnecessary conversational noise
2. Organizing the content into clear sections
3. Maintaining all important information about the client's needs, challenges, and requirements
4. Structuring the content to make it easy to extract business questions and answers
5. Keeping the natural flow of the conversation while making it more readable

Return the prettified transcript in a clear, structured format.`;

const STORAGE_KEY = 'prettify-prompt';

export const TranscriptUpload = ({ clientId, onTemplateCreated }: TranscriptUploadProps) => {
  const { toast } = useToast();
  const [prettifying, setPrettifying] = useState(false);
  const [creating, setCreating] = useState(false);
  const [showPromptEditor, setShowPromptEditor] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [prettifyPrompt, setPrettifyPrompt] = useState('');
  const [prettifiedTranscript, setPrettifiedTranscript] = useState('');
  const debounceTimerRef = useRef<NodeJS.Timeout | null>(null);

  // Load saved prompt from localStorage on mount
  useEffect(() => {
    const savedPrompt = localStorage.getItem(STORAGE_KEY);
    setPrettifyPrompt(savedPrompt || DEFAULT_PRETTIFY_PROMPT);
  }, []);

  // Auto-save prompt with debounce
  useEffect(() => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }

    debounceTimerRef.current = setTimeout(() => {
      if (prettifyPrompt && prettifyPrompt !== DEFAULT_PRETTIFY_PROMPT) {
        localStorage.setItem(STORAGE_KEY, prettifyPrompt);
        toast({
          description: 'Prompt saved',
        });
      }
    }, 1000);

    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
    };
  }, [prettifyPrompt, toast]);

  const handlePrettifyTranscript = async () => {
    if (!transcript.trim()) {
      toast({
        title: 'Error',
        description: 'Please enter a call transcript first',
        variant: 'destructive',
      });
      return;
    }

    setPrettifying(true);
    try {
      const { data, error } = await supabase.functions.invoke('prettify-transcript', {
        body: { transcript, prompt: prettifyPrompt }
      });

      if (error) throw error;

      if (data.error) {
        throw new Error(data.error);
      }

      setPrettifiedTranscript(data.prettifiedTranscript);
      toast({
        title: 'Success',
        description: 'Transcript has been prettified',
      });
    } catch (error: any) {
      console.error('Error prettifying transcript:', error);
      toast({
        title: 'Error',
        description: error.message || 'Failed to prettify transcript',
        variant: 'destructive',
      });
    } finally {
      setPrettifying(false);
    }
  };

  const handleGenerateTemplate = async () => {
    if (!prettifiedTranscript.trim()) {
      toast({
        title: 'Error',
        description: 'Please prettify the transcript first',
        variant: 'destructive',
      });
      return;
    }

    setCreating(true);
    try {
      // Get client info
      const { data: profile, error: profileError } = await supabase
        .from('profiles')
        .select('full_name, company_name, email, industry_id')
        .eq('user_id', clientId)
        .single();

      if (profileError) throw profileError;

      // Call edge function to generate template
      const { data, error } = await supabase.functions.invoke('create-manual-client', {
        body: {
          clientName: profile.full_name,
          companyName: profile.company_name,
          clientEmail: profile.email,
          industryId: profile.industry_id,
          prettifiedTranscript,
          userId: clientId, // Pass existing user ID
        }
      });

      if (error) throw error;

      if (data.error) {
        throw new Error(data.error);
      }

      toast({
        title: 'Success',
        description: `Template created successfully: ${data.templateName}`,
      });

      // Reset form
      setTranscript('');
      setPrettifiedTranscript('');
      onTemplateCreated?.();
    } catch (error: any) {
      console.error('Error generating template:', error);
      toast({
        title: 'Error',
        description: error.message || 'Failed to generate template',
        variant: 'destructive',
      });
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Call Transcript */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Upload className="w-5 h-5" />
            Upload Call Transcript
          </CardTitle>
          <CardDescription>
            Paste the raw call transcript to generate a custom quiz for this client
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="transcript">Raw Transcript</Label>
            <Textarea
              id="transcript"
              placeholder="Paste the call transcript here..."
              value={transcript}
              onChange={(e) => setTranscript(e.target.value)}
              rows={10}
              className="font-mono text-sm"
            />
          </div>

          <Button
            variant="outline"
            size="sm"
            onClick={() => setShowPromptEditor(!showPromptEditor)}
          >
            {showPromptEditor ? 'Hide' : 'Edit'} Prettify Prompt
          </Button>

          {showPromptEditor && (
            <div className="space-y-2">
              <Label htmlFor="prettifyPrompt">Prettify Prompt</Label>
              <Textarea
                id="prettifyPrompt"
                value={prettifyPrompt}
                onChange={(e) => setPrettifyPrompt(e.target.value)}
                rows={8}
                className="font-mono text-sm"
              />
            </div>
          )}

          <Button
            onClick={handlePrettifyTranscript}
            disabled={prettifying || !transcript.trim()}
            className="w-full"
          >
            {prettifying ? (
              <>
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                Prettifying...
              </>
            ) : (
              <>
                <Wand2 className="w-4 h-4 mr-2" />
                Prettify Transcript
              </>
            )}
          </Button>
        </CardContent>
      </Card>

      {/* Prettified Transcript */}
      {prettifiedTranscript && (
        <Card>
          <CardHeader>
            <CardTitle>Prettified Transcript</CardTitle>
            <CardDescription>
              Cleaned and structured transcript ready for template generation
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Textarea
              value={prettifiedTranscript}
              onChange={(e) => setPrettifiedTranscript(e.target.value)}
              rows={15}
              className="font-mono text-sm"
            />
            
            <Button
              onClick={handleGenerateTemplate}
              disabled={creating}
              size="lg"
              className="w-full"
            >
              {creating ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Generating Template...
                </>
              ) : (
                'Generate Custom Quiz'
              )}
            </Button>
          </CardContent>
        </Card>
      )}
    </div>
  );
};
