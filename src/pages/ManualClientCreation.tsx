import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ArrowLeft, Wand2, Loader2 } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';

interface Industry {
  id: string;
  name: string;
}

const ManualClientCreation = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [prettifying, setPrettifying] = useState(false);
  const [creating, setCreating] = useState(false);
  const [showPromptEditor, setShowPromptEditor] = useState(false);

  const [clientName, setClientName] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [clientEmail, setClientEmail] = useState('');
  const [industryId, setIndustryId] = useState('');
  const [transcript, setTranscript] = useState('');
  const [prettifyPrompt, setPrettifyPrompt] = useState(
    `You are an expert at processing call transcripts. Your task is to clean up and prettify call transcripts by:
1. Removing filler words, repetitions, and unnecessary conversational noise
2. Organizing the content into clear sections
3. Maintaining all important information about the client's needs, challenges, and requirements
4. Structuring the content to make it easy to extract business questions and answers
5. Keeping the natural flow of the conversation while making it more readable

Return the prettified transcript in a clear, structured format.`
  );
  const [prettifiedTranscript, setPrettifiedTranscript] = useState('');
  const [industries, setIndustries] = useState<Industry[]>([]);

  // Fetch industries on mount
  useEffect(() => {
    const fetchIndustries = async () => {
      const { data, error } = await supabase
        .from('industries')
        .select('id, name')
        .eq('is_active', true)
        .order('name');

      if (error) {
        console.error('Error fetching industries:', error);
        toast({
          title: 'Error',
          description: 'Failed to load industries',
          variant: 'destructive',
        });
      } else {
        setIndustries(data || []);
      }
    };

    fetchIndustries();
  }, []);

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

  const handleCreateClient = async () => {
    // Validation
    if (!clientName.trim() || !companyName.trim() || !clientEmail.trim()) {
      toast({
        title: 'Error',
        description: 'Please fill in all required fields',
        variant: 'destructive',
      });
      return;
    }

    if (!industryId) {
      toast({
        title: 'Error',
        description: 'Please select an industry',
        variant: 'destructive',
      });
      return;
    }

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
      // Call edge function to create client and generate template
      const { data, error } = await supabase.functions.invoke('create-manual-client', {
        body: {
          clientName,
          companyName,
          clientEmail,
          industryId,
          prettifiedTranscript
        }
      });

      if (error) throw error;

      if (data.error) {
        throw new Error(data.error);
      }

      toast({
        title: 'Success',
        description: `Client created successfully with custom template: ${data.templateName}`,
      });

      // Navigate to client review page
      navigate(`/admin/client/${data.userId}`);
    } catch (error: any) {
      console.error('Error creating client:', error);
      toast({
        title: 'Error',
        description: error.message || 'Failed to create client',
        variant: 'destructive',
      });
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="border-b">
        <div className="container mx-auto px-4 py-4 flex items-center space-x-4">
          <Button variant="ghost" size="icon" onClick={() => navigate('/admin')}>
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div>
            <h1 className="text-2xl font-bold">Create Client from Call</h1>
            <p className="text-sm text-muted-foreground">
              Create a new client manually with AI-generated template from call transcript
            </p>
          </div>
        </div>
      </header>

      <main className="container mx-auto px-4 py-8 max-w-4xl">
        <div className="space-y-6">
          {/* Client Information */}
          <Card>
            <CardHeader>
              <CardTitle>Client Information</CardTitle>
              <CardDescription>Enter the basic information about the client</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="clientName">Client Name *</Label>
                <Input
                  id="clientName"
                  placeholder="Enter client's full name"
                  value={clientName}
                  onChange={(e) => setClientName(e.target.value)}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="companyName">Company Name *</Label>
                <Input
                  id="companyName"
                  placeholder="Enter company name"
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="clientEmail">Client Email *</Label>
                <Input
                  id="clientEmail"
                  type="email"
                  placeholder="Enter client's email address"
                  value={clientEmail}
                  onChange={(e) => setClientEmail(e.target.value)}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="industry">Industry *</Label>
                <Select value={industryId} onValueChange={setIndustryId}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select industry" />
                  </SelectTrigger>
                  <SelectContent>
                    {industries.map((industry) => (
                      <SelectItem key={industry.id} value={industry.id}>
                        {industry.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </CardContent>
          </Card>

          {/* Call Transcript */}
          <Card>
            <CardHeader>
              <CardTitle>Call Transcript</CardTitle>
              <CardDescription>
                Paste the raw call transcript that will be processed to extract questions and answers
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

              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setShowPromptEditor(!showPromptEditor)}
                >
                  {showPromptEditor ? 'Hide' : 'Edit'} Prettify Prompt
                </Button>
              </div>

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
              <CardContent>
                <Textarea
                  value={prettifiedTranscript}
                  onChange={(e) => setPrettifiedTranscript(e.target.value)}
                  rows={15}
                  className="font-mono text-sm"
                />
              </CardContent>
            </Card>
          )}

          {/* Create Client Button */}
          <div className="flex justify-end gap-4">
            <Button variant="outline" onClick={() => navigate('/admin')}>
              Cancel
            </Button>
            <Button
              onClick={handleCreateClient}
              disabled={creating || !prettifiedTranscript.trim()}
              size="lg"
            >
              {creating ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Creating Client...
                </>
              ) : (
                'Create Client'
              )}
            </Button>
          </div>
        </div>
      </main>
    </div>
  );
};

export default ManualClientCreation;