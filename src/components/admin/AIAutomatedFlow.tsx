import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import { Loader2, Upload, FileText, CheckCircle, AlertCircle } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { ConflictResolver } from './ConflictResolver';
import QuestionSourceBadge from './QuestionSourceBadge';
import { Badge } from '@/components/ui/badge';
import { StepNavigation } from './StepNavigation';

interface AIAutomatedFlowProps {
  clientId: string;
  clientName: string;
  companyName: string;
}

type FlowStage = 'upload' | 'consolidation' | 'context' | 'quiz';

interface TranscriptData {
  transcript_1: string;
  transcript_2: string;
  transcript_3: string;
}

export const AIAutomatedFlow = ({ clientId, clientName, companyName }: AIAutomatedFlowProps) => {
  const { toast } = useToast();
  const [currentStage, setCurrentStage] = useState<FlowStage>('upload');
  const [isProcessing, setIsProcessing] = useState(false);
  
  // Stage 1: Document Upload
  const [contractFile, setContractFile] = useState<File | null>(null);
  const [contractUploaded, setContractUploaded] = useState(false);
  const [transcripts, setTranscripts] = useState<TranscriptData>({
    transcript_1: '',
    transcript_2: '',
    transcript_3: ''
  });

  // Stage 2: Consolidation
  const [consolidation, setConsolidation] = useState<any>(null);
  const [consolidatedText, setConsolidatedText] = useState('');
  const [resolvedConflicts, setResolvedConflicts] = useState<Record<string, string>>({});
  
  // Stage 3: Context
  const [context, setContext] = useState<any>(null);
  
  // Stage 4: Quiz
  const [quizTemplate, setQuizTemplate] = useState<any>(null);
  const [quizBlocks, setQuizBlocks] = useState<any[]>([]);

  useEffect(() => {
    fetchExistingData();
  }, [clientId]);

  const fetchExistingData = async () => {
    // Check if we have existing progress
    const { data: consData } = await supabase
      .from('transcript_consolidations' as any)
      .select('*')
      .eq('user_id', clientId)
      .maybeSingle();
    
    if (consData) {
      setConsolidation(consData);
      setConsolidatedText((consData as any).consolidated_text);
      if ((consData as any).status === 'confirmed') {
        setCurrentStage('context');
      } else if ((consData as any).status === 'completed') {
        setCurrentStage('consolidation');
      }
    }

    const { data: ctxData } = await supabase
      .from('extracted_contexts' as any)
      .select('*')
      .eq('user_id', clientId)
      .maybeSingle();
    
    if (ctxData) {
      setContext(ctxData);
      if ((consData as any)?.status === 'confirmed') {
        setCurrentStage('quiz');
      }
    }

    // Check for quiz (simplified to avoid type errors)
    try {
      const quizResponse = await (supabase as any)
        .from('quiz_templates')
        .select('id, name')
        .eq('user_id', clientId)
        .eq('template_source', 'ai_automated')
        .maybeSingle();
      
      if (quizResponse?.data) {
        setQuizTemplate(quizResponse.data);
      }
    } catch (err) {
      console.log('Quiz template not found');
    }
  };

  const getCompletedSteps = (): string[] => {
    const completed: string[] = [];
    
    if (consolidation) {
      completed.push('upload');
    }
    
    if (consolidation && (consolidation as any).status === 'confirmed') {
      completed.push('consolidation');
    }
    
    if (context) {
      completed.push('context');
    }
    
    if (quizTemplate) {
      completed.push('quiz');
    }
    
    return completed;
  };

  const getStageNumber = (stage: FlowStage): number => {
    const stages = ['upload', 'consolidation', 'context', 'quiz'];
    return stages.indexOf(stage) + 1;
  };

  const handleTranscriptChange = (key: keyof TranscriptData, value: string) => {
    setTranscripts(prev => ({ ...prev, [key]: value }));
  };

  const handleUploadAndProcess = async () => {
    // Validate inputs - require at least 2 transcripts
    if (!transcripts.transcript_1.trim() || !transcripts.transcript_2.trim()) {
      toast({
        title: 'Error',
        description: 'Please provide at least the first 2 transcripts',
        variant: 'destructive',
      });
      return;
    }

    setIsProcessing(true);
    try {
      // Upload contract file if provided
      if (contractFile) {
        const filePath = `${clientId}/contract_${Date.now()}.${contractFile.name.split('.').pop()}`;
        const { error: uploadError } = await supabase.storage
          .from('onboarding-documents')
          .upload(filePath, contractFile);

        if (uploadError) throw uploadError;

        // Save contract metadata
        await supabase
          .from('onboarding_documents' as any)
          .upsert({
            user_id: clientId,
            document_type: 'contract',
            file_url: filePath,
            file_name: contractFile.name,
            uploaded_by: (await supabase.auth.getUser()).data.user?.id
          }, { onConflict: 'user_id, document_type' });

        setContractUploaded(true);

        toast({
          title: 'Success',
          description: 'Contract uploaded successfully',
        });
      }

      // Start consolidation with transcript text
      await startConsolidation();
    } catch (error: any) {
      console.error('Upload error:', error);
      toast({
        title: 'Error',
        description: error.message || 'Failed to process upload',
        variant: 'destructive',
      });
    } finally {
      setIsProcessing(false);
    }
  };

  const startConsolidation = async () => {
    setIsProcessing(true);
    setCurrentStage('consolidation');

    try {
      // Build array of non-empty transcripts
      const transcriptArray = [
        transcripts.transcript_1,
        transcripts.transcript_2,
        transcripts.transcript_3
      ].filter(t => t.trim());

      // Call consolidation function with transcript text directly
      const { data, error } = await supabase.functions.invoke('consolidate-transcripts', {
        body: {
          userId: clientId,
          transcripts: transcriptArray
        }
      });

      if (error) throw error;

      setConsolidation(data);
      setConsolidatedText(data.consolidated_text);
      
      toast({
        title: 'Success',
        description: 'Transcripts consolidated successfully',
      });
    } catch (error: any) {
      console.error('Consolidation error:', error);
      toast({
        title: 'Error',
        description: error.message || 'Failed to consolidate transcripts',
        variant: 'destructive',
      });
    } finally {
      setIsProcessing(false);
    }
  };

  const handleConfirmTranscript = async () => {
    // Check if all conflicts are resolved
    const conflicts = consolidation?.inconsistencies || [];
    const unresolvedCount = conflicts.filter((c: any) => !resolvedConflicts[c.id]).length;
    
    if (unresolvedCount > 0) {
      toast({
        title: 'Unresolved Conflicts',
        description: `Please resolve all ${unresolvedCount} conflict(s) before continuing`,
        variant: 'destructive',
      });
      return;
    }

    setIsProcessing(true);
    try {
      // Apply resolved conflicts to consolidated text
      let finalText = consolidatedText;
      Object.entries(resolvedConflicts).forEach(([conflictId, selectedValue]) => {
        const conflict = conflicts.find((c: any) => c.id === conflictId);
        if (conflict) {
          // Replace the conflict text with the selected value
          finalText = finalText.replace(conflict.text, selectedValue as string);
        }
      });

      // Update consolidation status
      const { error } = await supabase
        .from('transcript_consolidations' as any)
        .update({
          consolidated_text: finalText,
          status: 'confirmed',
          reviewed_by: (await supabase.auth.getUser()).data.user?.id,
          reviewed_at: new Date().toISOString()
        } as any)
        .eq('user_id', clientId);

      if (error) throw error;

      // Extract context
      await extractContext();
    } catch (error: any) {
      console.error('Confirmation error:', error);
      toast({
        title: 'Error',
        description: error.message || 'Failed to confirm transcript',
        variant: 'destructive',
      });
    } finally {
      setIsProcessing(false);
    }
  };

  const extractContext = async () => {
    setIsProcessing(true);
    setCurrentStage('context');

    try {
      const { data, error } = await supabase.functions.invoke('extract-core-context', {
        body: {
          userId: clientId,
          consolidatedText
        }
      });

      if (error) throw error;

      setContext(data);
      
      toast({
        title: 'Success',
        description: 'Core context extracted successfully',
      });
    } catch (error: any) {
      console.error('Context extraction error:', error);
      toast({
        title: 'Error',
        description: error.message || 'Failed to extract context',
        variant: 'destructive',
      });
    } finally {
      setIsProcessing(false);
    }
  };

  const handleGenerateQuiz = async () => {
    setIsProcessing(true);
    setCurrentStage('quiz');

    try {
      const { data, error } = await supabase.functions.invoke('generate-ai-quiz', {
        body: {
          userId: clientId,
          coreContext: context
        }
      });

      if (error) throw error;

      // Fetch the generated quiz
      const { data: template } = await supabase
        .from('quiz_templates')
        .select('*')
        .eq('id', data.templateId)
        .single();

      const { data: blocks } = await supabase
        .from('question_blocks')
        .select(`
          *,
          questions (*)
        `)
        .eq('quiz_template_id', data.templateId)
        .order('order_index');

      setQuizTemplate(template);
      setQuizBlocks(blocks || []);
      
      toast({
        title: 'Success',
        description: `Generated quiz with ${data.totalQuestions} questions`,
      });
    } catch (error: any) {
      console.error('Quiz generation error:', error);
      toast({
        title: 'Error',
        description: error.message || 'Failed to generate quiz',
        variant: 'destructive',
      });
    } finally {
      setIsProcessing(false);
    }
  };

  const handleResolveConflict = (conflictId: string, selectedValue: string) => {
    setResolvedConflicts(prev => ({
      ...prev,
      [conflictId]: selectedValue
    }));
  };

  // Compute the transcript with resolved conflicts injected
  const getResolvedTranscript = (): string => {
    let result = consolidatedText;
    
    // Replace each resolved conflict placeholder with its value
    Object.entries(resolvedConflicts).forEach(([conflictId, value]) => {
      // Escape special regex characters in the conflict ID
      const escapedId = conflictId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      // Replace only whole word matches to avoid partial replacements
      result = result.replace(new RegExp(`\\b${escapedId}\\b`, 'g'), value);
    });
    
    return result;
  };

  const renderStageContent = () => {
    switch (currentStage) {
      case 'upload':
        return (
          <div className="space-y-6">
            <div className="space-y-4">
              {/* Transcript Text Areas */}
              {(['transcript_1', 'transcript_2', 'transcript_3'] as const).map((key, index) => (
                <div key={key} className="space-y-2">
                  <Label>
                    Transcript {index + 1}
                    {index === 2 && <span className="ml-2 text-sm text-muted-foreground">(Optional)</span>}
                  </Label>
                  <Textarea
                    value={transcripts[key]}
                    onChange={(e) => handleTranscriptChange(key, e.target.value)}
                    placeholder={`Paste or type transcript ${index + 1} here...`}
                    className="min-h-[150px] font-mono text-sm"
                    disabled={isProcessing}
                  />
                </div>
              ))}

              {/* Contract File Upload - Now Optional and After Transcripts */}
              <div className="space-y-2">
                <Label>
                  Client Contract <span className="text-sm text-muted-foreground">(Optional)</span>
                  {contractUploaded && <CheckCircle className="inline w-4 h-4 ml-2 text-green-500" />}
                </Label>
                <Input
                  type="file"
                  accept=".pdf,.doc,.docx,.txt"
                  onChange={(e) => setContractFile(e.target.files?.[0] || null)}
                  disabled={isProcessing || contractUploaded}
                />
              </div>
            </div>

            <Button 
              onClick={handleUploadAndProcess} 
              disabled={isProcessing || !transcripts.transcript_1.trim() || !transcripts.transcript_2.trim()}
              className="w-full"
            >
              {isProcessing ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Processing...
                </>
              ) : (
                <>
                  <Upload className="w-4 h-4 mr-2" />
                  Process Transcripts
                </>
              )}
            </Button>
          </div>
        );

      case 'consolidation':
        return (
          <div className="space-y-6">
            {isProcessing ? (
              <div className="flex flex-col items-center justify-center py-12 space-y-4">
                <Loader2 className="w-12 h-12 animate-spin text-primary" />
                <p className="text-muted-foreground">AI is analyzing transcripts...</p>
              </div>
            ) : (
              <>
                <Card>
                  <CardHeader>
                    <CardTitle>Consolidated Transcript</CardTitle>
                    <CardDescription>
                      Review the merged transcript below. Conflicts will be replaced as you resolve them.
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <Textarea
                      value={getResolvedTranscript()}
                      onChange={(e) => setConsolidatedText(e.target.value)}
                      className="min-h-[300px] font-mono text-sm"
                      placeholder="Consolidated transcript will appear here..."
                    />
                  </CardContent>
                </Card>

                <ConflictResolver
                  conflicts={consolidation?.inconsistencies || []}
                  onResolve={handleResolveConflict}
                  resolvedConflicts={resolvedConflicts}
                />

                <Button 
                  onClick={handleConfirmTranscript} 
                  className="w-full"
                  disabled={
                    (consolidation?.inconsistencies || []).length > 0 &&
                    Object.keys(resolvedConflicts).length < (consolidation?.inconsistencies || []).length
                  }
                >
                  Confirm Transcript & Extract Context
                </Button>
              </>
            )}
          </div>
        );

      case 'context':
        return (
          <div className="space-y-6">
            {isProcessing ? (
              <div className="flex flex-col items-center justify-center py-12 space-y-4">
                <Loader2 className="w-12 h-12 animate-spin text-primary" />
                <p className="text-muted-foreground">Extracting core context...</p>
              </div>
            ) : context ? (
              <>
                <div className="grid gap-4 md:grid-cols-2">
                  <Card>
                    <CardHeader>
                      <CardTitle className="text-lg">Company Info</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-2">
                      <div>
                        <Label className="text-xs text-muted-foreground">Name</Label>
                        <p>{context.context_data?.companyInfo?.name || 'N/A'}</p>
                      </div>
                      <div>
                        <Label className="text-xs text-muted-foreground">Industry</Label>
                        <p>{context.context_data?.companyInfo?.industry || 'N/A'}</p>
                      </div>
                    </CardContent>
                  </Card>

                  <Card>
                    <CardHeader>
                      <CardTitle className="text-lg">Agent Requirements</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-2">
                      <div>
                        <Label className="text-xs text-muted-foreground">Purpose</Label>
                        <p className="text-sm">{context.context_data?.agentRequirements?.purpose || 'N/A'}</p>
                      </div>
                      <div>
                        <Label className="text-xs text-muted-foreground">Main Functions</Label>
                        <div className="flex flex-wrap gap-1 mt-1">
                          {context.context_data?.agentRequirements?.mainFunctions?.map((func: string, i: number) => (
                            <Badge key={i} variant="secondary" className="text-xs">{func}</Badge>
                          )) || 'N/A'}
                        </div>
                      </div>
                    </CardContent>
                  </Card>

                  <Card>
                    <CardHeader>
                      <CardTitle className="text-lg">Detected Industry</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <p className="font-semibold">{context.industry_detected || 'N/A'}</p>
                      {context.confidence_score && (
                        <p className="text-sm text-muted-foreground">
                          Confidence: {(context.confidence_score * 100).toFixed(0)}%
                        </p>
                      )}
                    </CardContent>
                  </Card>

                  <Card>
                    <CardHeader>
                      <CardTitle className="text-lg">Integrations</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="flex flex-wrap gap-1">
                        {context.context_data?.integrations?.map((int: string, i: number) => (
                          <Badge key={i} variant="outline" className="text-xs">{int}</Badge>
                        )) || 'N/A'}
                      </div>
                    </CardContent>
                  </Card>
                </div>

                <Button onClick={handleGenerateQuiz} className="w-full">
                  Generate Customized Quiz
                </Button>
              </>
            ) : null}
          </div>
        );

      case 'quiz':
        return (
          <div className="space-y-6">
            {isProcessing ? (
              <div className="flex flex-col items-center justify-center py-12 space-y-4">
                <Loader2 className="w-12 h-12 animate-spin text-primary" />
                <p className="text-muted-foreground">Generating customized quiz...</p>
              </div>
            ) : quizTemplate ? (
              <>
                <Card>
                  <CardHeader>
                    <CardTitle>{quizTemplate.name}</CardTitle>
                    <CardDescription>{quizTemplate.description}</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <p className="text-sm text-muted-foreground">
                      Total Blocks: {quizBlocks.length} | 
                      Total Questions: {quizBlocks.reduce((sum, b) => sum + (b.questions?.length || 0), 0)}
                    </p>
                  </CardContent>
                </Card>

                <div className="space-y-4">
                  {quizBlocks.map((block, blockIndex) => (
                    <Card key={block.id}>
                      <CardHeader>
                        <CardTitle className="text-lg">{block.title}</CardTitle>
                        {block.description && (
                          <CardDescription>{block.description}</CardDescription>
                        )}
                      </CardHeader>
                      <CardContent className="space-y-3">
                        {block.questions?.map((question: any, qIndex: number) => (
                          <div key={question.id} className="flex items-start justify-between p-3 rounded-lg bg-muted/50">
                            <div className="flex-1">
                              <p className="text-sm font-medium">
                                {blockIndex + 1}.{qIndex + 1}. {question.question_text}
                              </p>
                              <p className="text-xs text-muted-foreground mt-1">
                                Type: {question.question_type} | {question.is_required ? 'Required' : 'Optional'}
                              </p>
                            </div>
                            <QuestionSourceBadge source={question.question_source || 'preset'} />
                          </div>
                        ))}
                      </CardContent>
                    </Card>
                  ))}
                </div>

                <div className="flex gap-2">
                  <Button variant="outline" onClick={() => setCurrentStage('context')}>
                    Back to Context
                  </Button>
                  <Button className="flex-1">
                    Save Quiz & Continue
                  </Button>
                </div>
              </>
            ) : null}
          </div>
        );
    }
  };

  const progress = (getStageNumber(currentStage) / 4) * 100;

  return (
    <div className="space-y-6">
      {/* Step Navigation */}
      <Card>
        <CardHeader>
          <CardTitle>AI Automated Onboarding</CardTitle>
          <CardDescription>
            Navigate through the automated onboarding workflow
          </CardDescription>
        </CardHeader>
        <CardContent>
          <StepNavigation 
            currentStep={currentStage}
            onStepChange={(step) => setCurrentStage(step as FlowStage)}
            completedSteps={getCompletedSteps()}
          />
        </CardContent>
      </Card>

      {/* Stage Content */}
      <Card>
        <CardContent className="pt-6">
          {renderStageContent()}
        </CardContent>
      </Card>
    </div>
  );
};
