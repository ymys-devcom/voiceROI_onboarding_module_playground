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

type FlowStage = 'upload' | 'consolidation' | 'quiz';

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
  const [uploadedTranscripts, setUploadedTranscripts] = useState<any[]>([]);

  // Stage 2: Consolidation
  const [consolidation, setConsolidation] = useState<any>(null);
  const [consolidatedText, setConsolidatedText] = useState('');
  const [resolvedConflicts, setResolvedConflicts] = useState<Record<string, string>>({});
  const [isEditingTranscript, setIsEditingTranscript] = useState(false);
  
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
      
      // Load resolved conflicts from database
      if ((consData as any).resolved_conflicts) {
        setResolvedConflicts((consData as any).resolved_conflicts);
      }
      
      if ((consData as any).status === 'completed') {
        setCurrentStage('consolidation');
      }
    }

    // Fetch uploaded transcripts
    const { data: transcriptsData } = await supabase
      .from('uploaded_transcripts' as any)
      .select('*')
      .eq('user_id', clientId)
      .order('upload_order', { ascending: true });
    
    if (transcriptsData) {
      setUploadedTranscripts(transcriptsData);
    }

    const { data: ctxData } = await supabase
      .from('extracted_contexts' as any)
      .select('*')
      .eq('user_id', clientId)
      .maybeSingle();
    
    if (ctxData) {
      setContext(ctxData);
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
    
    if (quizTemplate) {
      completed.push('quiz');
    }
    
    return completed;
  };

  const getStageNumber = (stage: FlowStage): number => {
    const stages = ['upload', 'consolidation', 'quiz'];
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

      // Save uploaded transcripts to database
      const transcriptsToSave = [
        { text: transcripts.transcript_1, order: 1 },
        { text: transcripts.transcript_2, order: 2 },
        { text: transcripts.transcript_3, order: 3 }
      ].filter(t => t.text.trim());

      // Delete existing transcripts for this user first
      await supabase
        .from('uploaded_transcripts' as any)
        .delete()
        .eq('user_id', clientId);

      // Insert new transcripts
      for (const t of transcriptsToSave) {
        await supabase
          .from('uploaded_transcripts' as any)
          .insert({
            user_id: clientId,
            transcript_text: t.text,
            upload_order: t.order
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

  const handleConfirmAndGenerateQuiz = async () => {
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
      // Step 1: Apply resolved conflicts and confirm transcript
      let finalText = consolidatedText;
      Object.entries(resolvedConflicts).forEach(([conflictId, selectedValue]) => {
        // Replace the conflict marker (e.g., CONFLICT-1) with the selected value
        const regex = new RegExp(`\\b${conflictId}\\b`, 'g');
        finalText = finalText.replace(regex, selectedValue as string);
      });

      const { error: confirmError } = await supabase
        .from('transcript_consolidations' as any)
        .update({
          consolidated_text: finalText,
          status: 'confirmed',
          reviewed_by: (await supabase.auth.getUser()).data.user?.id,
          reviewed_at: new Date().toISOString()
        } as any)
        .eq('user_id', clientId);

      if (confirmError) throw confirmError;

      // Step 2: Extract context
      const { data: contextData, error: contextError } = await supabase.functions.invoke('extract-core-context', {
        body: {
          userId: clientId,
          consolidatedText: finalText
        }
      });

      if (contextError) throw contextError;
      setContext(contextData);

      // Step 3: Generate quiz
      const { data: quizData, error: quizError } = await supabase.functions.invoke('generate-ai-quiz', {
        body: {
          userId: clientId,
          coreContext: contextData
        }
      });

      if (quizError) throw quizError;

      // Fetch the generated quiz
      const { data: template } = await supabase
        .from('quiz_templates')
        .select('*')
        .eq('id', quizData.templateId)
        .single();

      const { data: blocks } = await supabase
        .from('question_blocks')
        .select(`
          *,
          questions (*)
        `)
        .eq('quiz_template_id', quizData.templateId)
        .order('order_index');

      setQuizTemplate(template);
      setQuizBlocks(blocks || []);
      
      // Move to quiz stage
      setCurrentStage('quiz');
      
      toast({
        title: 'Success',
        description: `Quiz generated with ${quizData.totalQuestions} questions`,
      });
    } catch (error: any) {
      console.error('Processing error:', error);
      toast({
        title: 'Error',
        description: error.message || 'Failed to process transcript and generate quiz',
        variant: 'destructive',
      });
    } finally {
      setIsProcessing(false);
    }
  };

  const extractContext = async () => {
    setIsProcessing(true);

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

  const handleResolveConflict = async (conflictId: string, selectedValue: string) => {
    const newResolvedConflicts = {
      ...resolvedConflicts,
      [conflictId]: selectedValue
    };
    
    setResolvedConflicts(newResolvedConflicts);
    
    // Save to database
    try {
      await supabase
        .from('transcript_consolidations' as any)
        .update({ resolved_conflicts: newResolvedConflicts } as any)
        .eq('user_id', clientId);
    } catch (error) {
      console.error('Error saving resolved conflict:', error);
      toast({
        title: 'Warning',
        description: 'Failed to save conflict resolution. Please try again.',
        variant: 'destructive',
      });
    }
  };

  // Compute the transcript with resolved conflicts injected
  const getResolvedTranscript = (): string => {
    let result = consolidatedText;
    
    // Replace each resolved conflict placeholder with its value
    Object.entries(resolvedConflicts).forEach(([conflictId, value]) => {
      // Escape special regex characters in the conflict ID (handle hyphens)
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
            {/* Display Previously Uploaded Transcripts and Contract */}
            {uploadedTranscripts.length > 0 && (
              <Card className="bg-muted/30">
                <CardHeader>
                  <CardTitle className="text-lg flex items-center gap-2">
                    <CheckCircle className="w-5 h-5 text-green-500" />
                    Previously Uploaded Documents
                  </CardTitle>
                  <CardDescription>
                    Transcripts and contracts that have been uploaded for this client
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  {uploadedTranscripts.map((t) => (
                    <div key={t.id} className="border rounded-lg p-4 bg-background">
                      <div className="flex items-center justify-between mb-2">
                        <Label className="font-semibold">Transcript {t.upload_order}</Label>
                        <Badge variant="secondary">
                          {new Date(t.created_at).toLocaleDateString()}
                        </Badge>
                      </div>
                      <Textarea
                        value={t.transcript_text}
                        readOnly
                        className="min-h-[100px] font-mono text-sm bg-muted/50"
                      />
                    </div>
                  ))}
                  {contractUploaded && (
                    <div className="border rounded-lg p-4 bg-background">
                      <div className="flex items-center gap-2">
                        <FileText className="w-4 h-4" />
                        <Label className="font-semibold">Client Contract</Label>
                        <CheckCircle className="w-4 h-4 text-green-500" />
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            )}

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
                <p className="text-muted-foreground">Processing transcript and generating quiz...</p>
                <p className="text-sm text-muted-foreground">This may take a few moments</p>
              </div>
            ) : (
              <>
                <Card>
                  <CardHeader>
                    <div className="flex items-center justify-between">
                      <div>
                        <CardTitle>Consolidated Transcript</CardTitle>
                        <CardDescription>
                          {isEditingTranscript 
                            ? "Edit the transcript manually. Changes are saved automatically."
                            : "Review the merged transcript below. Unresolved conflicts are highlighted in yellow."}
                        </CardDescription>
                      </div>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setIsEditingTranscript(!isEditingTranscript)}
                      >
                        {isEditingTranscript ? "View Mode" : "Edit Mode"}
                      </Button>
                    </div>
                  </CardHeader>
                  <CardContent>
                    {isEditingTranscript ? (
                      <Textarea
                        value={consolidatedText}
                        onChange={(e) => setConsolidatedText(e.target.value)}
                        className="h-[500px] min-h-[300px] max-h-[500px] overflow-y-auto border rounded-md p-4 bg-muted/30 font-mono text-sm leading-relaxed whitespace-pre-wrap resize-none focus-visible:ring-0 focus-visible:ring-offset-0"
                        placeholder="Edit consolidated transcript..."
                      />
                    ) : (
                      <div className="min-h-[300px] max-h-[500px] overflow-y-auto border rounded-md p-4 bg-muted/30">
                        <pre className="whitespace-pre-wrap font-mono text-sm leading-relaxed">
                          {getResolvedTranscript().split(/(\bCONFLICT-\d+\b)/).map((part, index) => {
                            if (/^CONFLICT-\d+$/.test(part)) {
                              return (
                                <span 
                                  key={index} 
                                  className="bg-yellow-200 dark:bg-yellow-900 text-yellow-900 dark:text-yellow-100 px-1 py-0.5 rounded font-semibold"
                                >
                                  {part}
                                </span>
                              );
                            }
                            return <span key={index}>{part}</span>;
                          })}
                        </pre>
                      </div>
                    )}
                  </CardContent>
                </Card>

                <ConflictResolver
                  conflicts={consolidation?.inconsistencies || []}
                  onResolve={handleResolveConflict}
                  resolvedConflicts={resolvedConflicts}
                />

                <Button 
                  onClick={handleConfirmAndGenerateQuiz} 
                  className="w-full"
                  disabled={
                    (consolidation?.inconsistencies || []).length > 0 &&
                    Object.keys(resolvedConflicts).length < (consolidation?.inconsistencies || []).length
                  }
                >
                  Confirm Transcript & Generate Custom Quiz
                </Button>
              </>
            )}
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
                <Card className="mb-6">
                  <CardHeader>
                    <CardTitle>Generated Quiz Ready for Review</CardTitle>
                    <CardDescription>
                      Review and edit the AI-generated quiz before continuing. Click "Review & Edit Quiz" to open the full editor.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="grid grid-cols-3 gap-4 p-4 bg-muted/50 rounded-lg">
                      <div>
                        <p className="text-sm text-muted-foreground">Template Name</p>
                        <p className="font-medium">{quizTemplate.name}</p>
                      </div>
                      <div>
                        <p className="text-sm text-muted-foreground">Total Blocks</p>
                        <p className="font-medium">{quizBlocks.length}</p>
                      </div>
                      <div>
                        <p className="text-sm text-muted-foreground">Total Questions</p>
                        <p className="font-medium">{quizBlocks.reduce((sum: number, b: any) => sum + (b.questions?.length || 0), 0)}</p>
                      </div>
                    </div>

                    <div className="space-y-3">
                      <h3 className="font-semibold text-sm">Question Summary by Block:</h3>
                      {quizBlocks.map((block: any, blockIndex: number) => (
                        <div key={block.id} className="p-3 border rounded-lg">
                          <div className="flex items-center justify-between mb-2">
                            <h4 className="font-medium">
                              <span className="text-muted-foreground mr-2">Block {blockIndex + 1}:</span>
                              {block.title}
                            </h4>
                            <Badge variant="outline">
                              {block.questions?.length || 0} questions
                            </Badge>
                          </div>
                          <div className="grid grid-cols-2 gap-2 text-xs">
                            <div>
                              <span className="text-muted-foreground">Preset: </span>
                              <span className="font-medium">
                                {block.questions?.filter((q: any) => q.question_source === 'preset').length || 0}
                              </span>
                            </div>
                            <div>
                              <span className="text-muted-foreground">AI Generated: </span>
                              <span className="font-medium">
                                {block.questions?.filter((q: any) => q.question_source === 'ai_generated').length || 0}
                              </span>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>

                <div className="flex gap-2">
                  <Button variant="outline" onClick={() => setCurrentStage('consolidation')}>
                    Back to Consolidation
                  </Button>
                  <Button 
                    className="flex-1"
                    onClick={() => {
                      // Navigate to template review page for full editing
                      window.location.href = `/admin/template/${quizTemplate.id}/client/${clientId}`;
                    }}
                  >
                    Review & Edit Quiz
                  </Button>
                </div>
              </>
            ) : null}
          </div>
        );
    }
  };

  const progress = (getStageNumber(currentStage) / 3) * 100;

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
