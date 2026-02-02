import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { useRole } from '@/hooks/useRole';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { ArrowLeft, Loader2, LogOut } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';

const PromptReview = () => {
  const { clientId } = useParams<{ clientId: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { role, loading: roleLoading } = useRole();
  const { toast } = useToast();
  
  const [promptText, setPromptText] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [generatedPrompt, setGeneratedPrompt] = useState('');
  const [client, setClient] = useState<any>(null);
  const [questionBlocks, setQuestionBlocks] = useState<any[]>([]);
  const [questions, setQuestions] = useState<any[]>([]);
  const [responses, setResponses] = useState<any>({});
  const [promptGenerationId, setPromptGenerationId] = useState<string | null>(null);

  const handleSignOut = async () => {
    await user?.user_metadata ? supabase.auth.signOut() : null;
    navigate('/auth');
  };

  useEffect(() => {
    if (clientId) {
      fetchClientData();
    }
  }, [clientId]);

  const fetchClientData = async () => {
    try {
      // Fetch client profile
      const { data: profileData } = await supabase
        .from('profiles')
        .select('*')
        .eq('user_id', clientId)
        .single();
      
      setClient(profileData);

      // Fetch existing prompt generation
      const { data: promptData } = await supabase
        .from('prompt_generations')
        .select('*')
        .eq('client_id', clientId)
        .single();

      if (promptData) {
        setPromptText(promptData.prompt_mock || '');
        setGeneratedPrompt(promptData.generated_prompt || '');
        setPromptGenerationId(promptData.id);
      }

      // Fetch question blocks
      const { data: blocksData } = await supabase
        .from('question_blocks')
        .select('*')
        .order('order_index');
      
      setQuestionBlocks(blocksData || []);

      // Fetch questions
      const { data: questionsData } = await supabase
        .from('questions')
        .select('*')
        .order('order_index');
      
      setQuestions(questionsData || []);

      // Fetch user responses
      const { data: responsesData } = await supabase
        .from('user_responses')
        .select('*')
        .eq('user_id', clientId)
        .eq('response_status', 'answered');

      const responsesMap = {};
      responsesData?.forEach(response => {
        responsesMap[response.question_id] = {
          value: response.response_value,
          status: response.response_status
        };
      });
      setResponses(responsesMap);
    } catch (error) {
      console.error('Error fetching client data:', error);
      toast({
        title: "Error",
        description: "Failed to fetch client data",
        variant: "destructive",
      });
    }
  };

  // Redirect if not admin
  if (!roleLoading && (!user || role !== 'admin')) {
    navigate('/admin');
    return null;
  }

  if (roleLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-16 w-16 border-b-2 border-primary mx-auto mb-4"></div>
          <p className="text-muted-foreground">Loading...</p>
        </div>
      </div>
    );
  }

  const handleRegeneratePrompt = async () => {
    if (!promptText.trim()) {
      toast({
        title: "Error",
        description: "Please enter a prompt mock first",
        variant: "destructive",
      });
      return;
    }

    setIsGenerating(true);
    setGeneratedPrompt('');

    try {
      // Build the JSON structure
      const categories = questionBlocks.map(block => {
        const blockQuestions = questions.filter(q => q.block_id === block.id);
        const answers = blockQuestions.map(question => ({
          question: question.question_text,
          answer: responses[question.id]?.value || ""
        }));

        return {
          name: block.title,
          answers
        };
      });

      const requestData = {
        categories,
        promptTemplate: promptText
      };

      // Send to API
      const response = await fetch('https://backend-a3a4euepf3bdhxb9.z01.azurefd.net/onboarding/generatePromt', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(requestData)
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const result = await response.json();
      const generated = result.body?.prompt || result.prompt || 'No prompt received';
      setGeneratedPrompt(generated);
      
      // Update existing prompt generation record
      if (promptGenerationId) {
        await supabase
          .from('prompt_generations')
          .update({
            prompt_mock: promptText,
            generated_prompt: generated
          })
          .eq('id', promptGenerationId);
      } else {
        // Create new record if it doesn't exist
        const { data } = await supabase
          .from('prompt_generations')
          .insert({
            client_id: clientId,
            prompt_mock: promptText,
            generated_prompt: generated
          })
          .select()
          .single();
        
        if (data) {
          setPromptGenerationId(data.id);
        }
      }
      
      toast({
        title: "Success",
        description: "Prompt regenerated and saved successfully",
      });
    } catch (error) {
      console.error('Error regenerating prompt:', error);
      toast({
        title: "Error",
        description: "Failed to regenerate prompt. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <div className="min-h-screen bg-background">
      {/* Full page loader overlay */}
      {isGenerating && (
        <div className="fixed inset-0 bg-background/80 backdrop-blur-sm flex items-center justify-center z-50">
          <div className="text-center">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto mb-4"></div>
            <p className="text-lg font-medium text-foreground">Regenerating Prompt...</p>
            <p className="text-sm text-muted-foreground">This may take a moment</p>
          </div>
        </div>
      )}

      {/* Header */}
      <header className="border-b border-border bg-card">
        <div className="container mx-auto px-4 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <Button 
                variant="outline" 
                onClick={() => navigate('/admin')}
                disabled={isGenerating}
              >
                <ArrowLeft className="w-4 h-4 mr-2" />
                Back to Dashboard
              </Button>
              <h1 className="text-2xl font-bold text-foreground">Prompt Review</h1>
              <Badge variant="destructive" className="hover:bg-destructive pointer-events-none">Admin</Badge>
            </div>
            <Button variant="outline" onClick={handleSignOut} disabled={isGenerating}>
              <LogOut className="w-4 h-4 mr-2" />
              Sign Out
            </Button>
          </div>
        </div>
      </header>

      <main className="container mx-auto px-4 py-8">
        <Card className="max-w-4xl mx-auto">
          <CardHeader>
            <CardTitle>Review & Regenerate Prompt</CardTitle>
            {client && (
              <p className="text-muted-foreground">
                Client: {client.full_name} ({client.email})
              </p>
            )}
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="space-y-2">
              <Label htmlFor="prompt-text">Prompt Mock</Label>
              <Textarea
                id="prompt-text"
                placeholder="Enter your prompt mock here..."
                value={promptText}
                onChange={(e) => setPromptText(e.target.value)}
                rows={10}
                className="min-h-[200px]"
                disabled={isGenerating}
              />
            </div>
            
            <div className="flex justify-center">
              <Button 
                onClick={handleRegeneratePrompt}
                size="lg"
                className="px-8"
                disabled={isGenerating}
              >
                {isGenerating ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    Regenerating...
                  </>
                ) : (
                  'Regenerate Prompt'
                )}
              </Button>
            </div>
            
            {generatedPrompt && (
              <div className="space-y-2">
                <Label htmlFor="generated-prompt">Generated Prompt</Label>
                <Textarea
                  id="generated-prompt"
                  value={generatedPrompt}
                  readOnly
                  rows={15}
                  className="min-h-[300px] bg-muted"
                />
              </div>
            )}
          </CardContent>
        </Card>
      </main>
    </div>
  );
};

export default PromptReview;