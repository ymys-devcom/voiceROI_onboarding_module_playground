import { useState, useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import { Loader2, Upload, FileText, CheckCircle, AlertCircle, Pencil, Trash2, Plus, ChevronDown, Phone, Brain } from 'lucide-react';
import { Checkbox } from '@/components/ui/checkbox';
import { useToast } from '@/hooks/use-toast';
import { ConflictResolver } from './ConflictResolver';
import QuestionSourceBadge from './QuestionSourceBadge';
import { Badge } from '@/components/ui/badge';
import { StepNavigation } from './StepNavigation';
import QuestionField from '@/components/quiz/QuestionField';
import { Separator } from '@/components/ui/separator';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';

interface AIAutomatedFlowProps {
  clientId: string;
  clientName: string;
  companyName: string;
}

type FlowStage = 'upload' | 'consolidation' | 'quiz' | 'onboarding_call' | 'onboard_upload' | 'onboarding_consolidation' | 'script_input_quiz';

interface TranscriptData {
  transcript_1: string;
  transcript_2: string;
  transcript_3: string;
}

export const AIAutomatedFlow = ({ clientId, clientName, companyName }: AIAutomatedFlowProps) => {
  const { toast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  
  // Initialize stage from URL parameter or default to 'upload'
  const initialStage = (searchParams.get('step') as FlowStage) || 'upload';
  const [currentStage, setCurrentStage] = useState<FlowStage>(initialStage);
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
  const [isDocumentsOpen, setIsDocumentsOpen] = useState(false);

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
  const [quizQuestions, setQuizQuestions] = useState<any[]>([]);
  const [quizResponses, setQuizResponses] = useState<Record<string, { value: string; status: 'answered' | 'skipped' | 'answer_later' | 'auto_answered' }>>({});
  const [editingBlockId, setEditingBlockId] = useState<string | null>(null);
  const [editingQuestionId, setEditingQuestionId] = useState<string | null>(null);
  const [editBlockTitle, setEditBlockTitle] = useState('');
  const [editBlockDescription, setEditBlockDescription] = useState('');
  const [editQuestionText, setEditQuestionText] = useState('');
  
  // Stage 5: Onboarding Call
  const [discussedQuestions, setDiscussedQuestions] = useState<Record<string, boolean>>({});
  
  // Stage 6: Onboard Upload
  const [onboardingTranscripts, setOnboardingTranscripts] = useState<TranscriptData>({
    transcript_1: '',
    transcript_2: '',
    transcript_3: ''
  });
  const [uploadedOnboardingTranscripts, setUploadedOnboardingTranscripts] = useState<any[]>([]);
  const [isOnboardingDocumentsOpen, setIsOnboardingDocumentsOpen] = useState(false);
  
  // Stage 7: Onboarding Consolidation
  const [onboardingConsolidation, setOnboardingConsolidation] = useState<any>(null);
  const [onboardingConsolidatedText, setOnboardingConsolidatedText] = useState('');
  const [onboardingResolvedConflicts, setOnboardingResolvedConflicts] = useState<Record<string, string>>({});
  const [isEditingOnboardingTranscript, setIsEditingOnboardingTranscript] = useState(false);
  
  // Stage 8: Script Input Quiz
  const [scriptInputResponses, setScriptInputResponses] = useState<Record<string, { value: string; status: 'answered' | 'skipped' | 'answer_later' | 'auto_answered' }>>({});
  const [isExtractingAnswers, setIsExtractingAnswers] = useState(false);
  const [extraQuestionsGenerated, setExtraQuestionsGenerated] = useState<any[]>([]);
  
  // Quiz generation loader state
  const [isGeneratingQuiz, setIsGeneratingQuiz] = useState(false);
  const [generationMessage, setGenerationMessage] = useState('Generating quiz and auto-filling answers...');
  
  // Debounce timer for saving responses
  const saveTimeoutRef = useRef<Record<string, NodeJS.Timeout>>({});

  // Sync current stage with URL parameter
  useEffect(() => {
    setSearchParams({ step: currentStage }, { replace: true });
  }, [currentStage, setSearchParams]);

  useEffect(() => {
    fetchExistingData();
  }, [clientId]);

  const fetchExistingData = async () => {
    try {
      console.log('[AIAutomatedFlow] Fetching existing data for client:', clientId);
      
      // Check if we have existing progress
      const { data: consData, error: consError } = await supabase
        .from('transcript_consolidations' as any)
        .select('*')
        .eq('user_id', clientId)
        .maybeSingle();
      
      if (consError) {
        console.error('[AIAutomatedFlow] Error fetching consolidation:', consError);
      }
      
      if (consData) {
        console.log('[AIAutomatedFlow] Found consolidation data:', consData);
        setConsolidation(consData);
        setConsolidatedText((consData as any).consolidated_text);
        
        // Load resolved conflicts from database
        if ((consData as any).resolved_conflicts) {
          setResolvedConflicts((consData as any).resolved_conflicts);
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

      // Fetch uploaded onboarding transcripts
      const { data: onboardingTranscriptsData } = await supabase
        .from('uploaded_transcripts' as any)
        .select('*')
        .eq('user_id', clientId)
        .eq('transcript_type', 'onboarding')
        .order('upload_order', { ascending: true });
      
      if (onboardingTranscriptsData) {
        setUploadedOnboardingTranscripts(onboardingTranscriptsData);
      }

      const { data: ctxData } = await supabase
        .from('extracted_contexts' as any)
        .select('*')
        .eq('user_id', clientId)
        .maybeSingle();
      
      if (ctxData) {
        console.log('[AIAutomatedFlow] Found context data');
        setContext(ctxData);
      }

      // Check for existing quiz template - this is crucial for persistence
      console.log('[AIAutomatedFlow] Checking for existing quiz template...');
      const { data: quizData, error: quizError } = await (supabase as any)
        .from('quiz_templates')
          .select('*')
          .eq('user_id', clientId)
          .eq('template_source', 'ai_automated')
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle();
      
      if (quizError) {
        console.error('[AIAutomatedFlow] Error fetching quiz template:', quizError);
      }
      
      if (quizData) {
        console.log('[AIAutomatedFlow] Found existing quiz template:', quizData.id);
        setQuizTemplate(quizData);

        // Fetch blocks and questions
        const { data: blocks, error: blocksError } = await (supabase as any)
          .from('question_blocks')
          .select('*')
          .eq('quiz_template_id', quizData.id)
          .order('order_index', { ascending: true });

        if (blocksError) {
          console.error('[AIAutomatedFlow] Error fetching blocks:', blocksError);
        }

        if (blocks && blocks.length > 0) {
          console.log('[AIAutomatedFlow] Found', blocks.length, 'blocks');
          setQuizBlocks(blocks);

          // Fetch all questions for these blocks
          const { data: questions, error: questionsError } = await (supabase as any)
            .from('questions')
            .select('*')
            .in('block_id', blocks.map((b: any) => b.id))
            .order('order_index', { ascending: true });

          if (questionsError) {
            console.error('[AIAutomatedFlow] Error fetching questions:', questionsError);
          }

          if (questions) {
            console.log('[AIAutomatedFlow] Found', questions.length, 'questions');
            setQuizQuestions(questions);

            // Fetch existing responses
            const { data: responses, error: responsesError } = await (supabase as any)
              .from('user_responses')
              .select('*')
              .eq('user_id', clientId);

            if (responsesError) {
              console.error('[AIAutomatedFlow] Error fetching responses:', responsesError);
            }

            if (responses) {
              console.log('[AIAutomatedFlow] Found', responses.length, 'existing responses');
              const responsesMap: Record<string, { value: string; status: 'answered' | 'skipped' | 'answer_later' | 'auto_answered' }> = {};
              responses.forEach((r: any) => {
                responsesMap[r.question_id] = {
                  value: r.response_value || '',
                  status: r.response_status || 'answered'
                };
              });
              setQuizResponses(responsesMap);
            }

            // Quiz exists but don't auto-navigate - let user control the flow
            console.log('[AIAutomatedFlow] Quiz template found, keeping current stage');
          }
        }
      }
      
      // Only set initial stage if we don't have a quiz (first time user)
      if (!quizData) {
        console.log('[AIAutomatedFlow] No existing quiz template found');
        
        // Determine stage based on what data we have
        if (consData && (consData as any).status === 'confirmed') {
          console.log('[AIAutomatedFlow] Setting stage to consolidation (confirmed)');
          setCurrentStage('consolidation');
        } else if (consData) {
          console.log('[AIAutomatedFlow] Setting stage to consolidation');
          setCurrentStage('consolidation');
        } else {
          console.log('[AIAutomatedFlow] Setting stage to upload');
          setCurrentStage('upload');
        }
      }
    } catch (error) {
      console.error('[AIAutomatedFlow] Error in fetchExistingData:', error);
      toast({
        title: 'Error',
        description: 'Failed to load existing data. Please refresh the page.',
        variant: 'destructive',
      });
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
    const stages = ['upload', 'consolidation', 'quiz', 'onboarding_call', 'onboard_upload', 'onboarding_consolidation', 'script_input_quiz'];
    return stages.indexOf(stage) + 1;
  };

  const handleTranscriptChange = (key: keyof TranscriptData, value: string) => {
    setTranscripts(prev => ({ ...prev, [key]: value }));
  };

  const handleOnboardingTranscriptChange = (key: keyof TranscriptData, value: string) => {
    setOnboardingTranscripts(prev => ({ ...prev, [key]: value }));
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
    
    // Clear previous resolved conflicts when starting new consolidation
    setResolvedConflicts({});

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

  const handleOnboardingUploadAndProcess = async () => {
    // Validate inputs - require at least 2 transcripts
    if (!onboardingTranscripts.transcript_1.trim() || !onboardingTranscripts.transcript_2.trim()) {
      toast({
        title: 'Error',
        description: 'Please provide at least the first 2 transcripts',
        variant: 'destructive',
      });
      return;
    }

    setIsProcessing(true);
    try {
      // Save uploaded transcripts to database
      const transcriptsToSave = [
        { text: onboardingTranscripts.transcript_1, order: 1 },
        { text: onboardingTranscripts.transcript_2, order: 2 },
        { text: onboardingTranscripts.transcript_3, order: 3 }
      ].filter(t => t.text.trim());

      // Delete existing onboarding transcripts for this user first
      await supabase
        .from('uploaded_transcripts' as any)
        .delete()
        .eq('user_id', clientId)
        .eq('transcript_type', 'onboarding');

      // Insert new onboarding transcripts
      const insertedTranscripts = [];
      for (const t of transcriptsToSave) {
        const { data } = await supabase
          .from('uploaded_transcripts' as any)
          .insert({
            user_id: clientId,
            transcript_text: t.text,
            upload_order: t.order,
            transcript_type: 'onboarding'
          })
          .select()
          .single();
        if (data) insertedTranscripts.push(data);
      }

      setUploadedOnboardingTranscripts(insertedTranscripts);

      // Start consolidation with transcript text
      await startOnboardingConsolidation();
    } catch (error: any) {
      console.error('Upload error:', error);
      toast({
        title: 'Error',
        description: error.message || 'Failed to process upload',
        variant: 'destructive',
      });
      setIsProcessing(false);
    }
  };

  const startOnboardingConsolidation = async () => {
    setCurrentStage('onboarding_consolidation');
    
    // Clear previous resolved conflicts when starting new consolidation
    setOnboardingResolvedConflicts({});

    try {
      // Build array of non-empty transcripts
      const transcriptArray = [
        onboardingTranscripts.transcript_1,
        onboardingTranscripts.transcript_2,
        onboardingTranscripts.transcript_3
      ].filter(t => t.trim());

      // Call consolidation function with transcript text directly
      const { data, error } = await supabase.functions.invoke('consolidate-transcripts', {
        body: {
          userId: clientId,
          transcripts: transcriptArray,
          transcriptType: 'onboarding'
        }
      });

      if (error) throw error;

      setOnboardingConsolidation(data);
      setOnboardingConsolidatedText(data.consolidated_text);
      
      toast({
        title: 'Success',
        description: 'Onboarding transcripts consolidated successfully',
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
        const conflict = conflicts.find((c: any) => c.id === conflictId);
        if (conflict) {
          finalText = finalText.replace(conflict.text, selectedValue as string);
        }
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
      setIsGeneratingQuiz(true);
      setGenerationMessage('Generating quiz and auto-filling answers...');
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
        .select('*')
        .eq('quiz_template_id', quizData.templateId)
        .order('order_index', { ascending: true });

      const { data: questions } = await supabase
        .from('questions')
        .select('*')
        .in('block_id', (blocks || []).map((b: any) => b.id))
        .order('order_index', { ascending: true });

      // Wait for auto-answered responses to be persisted
      const questionIds = (questions || []).map((q: any) => q.id);
      let responses = await pollAutoResponses(questionIds);
      if (!responses || responses.length === 0) {
        const { data: immediate } = await supabase
          .from('user_responses')
          .select('*')
          .eq('user_id', clientId)
          .in('question_id', questionIds);
        responses = immediate || [];
      }

      // Build responses map
      const responsesMap: Record<string, { value: string; status: 'answered' | 'skipped' | 'answer_later' | 'auto_answered' }> = {};
      (responses || []).forEach((r: any) => {
        responsesMap[r.question_id] = {
          value: r.response_value || '',
          status: r.response_status || 'answer_later'
        };
      });

      setQuizTemplate(template);
      setQuizBlocks(blocks || []);
      setQuizQuestions(questions || []);
      setQuizResponses(responsesMap);

      const autoAnsweredCount = Object.values(responsesMap).filter(r => r.status === 'auto_answered').length;

      // Move to quiz stage only after auto answers exist (or we timed out)
      setCurrentStage('quiz');
      setIsGeneratingQuiz(false);
      
      toast({
        title: 'Success',
        description: `Quiz generated with ${quizData.totalQuestions} questions (${autoAnsweredCount} auto-filled)`,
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

  const handleQuizResponseChange = async (questionId: string, value: string, status: 'answered' | 'skipped' | 'answer_later' | 'auto_answered') => {
    // Update local state immediately for responsive UI
    setQuizResponses(prev => ({
      ...prev,
      [questionId]: { value, status }
    }));

    // Clear existing timeout for this question
    if (saveTimeoutRef.current[questionId]) {
      clearTimeout(saveTimeoutRef.current[questionId]);
    }

    // Debounce the database save (1 second delay)
    saveTimeoutRef.current[questionId] = setTimeout(async () => {
      try {
        const { error } = await supabase
          .from('user_responses')
          .upsert({
            user_id: clientId,
            question_id: questionId,
            response_value: value,
            response_status: status
          }, {
            onConflict: 'user_id,question_id'
          });

        if (error) throw error;
      } catch (error) {
        console.error('Error saving response:', error);
        toast({
          title: "Error",
          description: "Failed to save response",
          variant: "destructive",
        });
      }
      
      // Clean up timeout reference
      delete saveTimeoutRef.current[questionId];
    }, 1000);
  };

  const handleSubmitQuiz = async () => {
    try {
      setIsProcessing(true);

      if (!quizTemplate?.id) {
        throw new Error('No quiz template found');
      }

      const totalQuestions = quizQuestions.length;
      const answeredQuestions = Object.values(quizResponses).filter(
        r => r.status === 'answered' && r.value.trim()
      ).length;

      // Create quiz completion record
      const { data: existingCompletion } = await supabase
        .from('quiz_completions')
        .select('id')
        .eq('user_id', clientId)
        .eq('template_id', quizTemplate.id)
        .maybeSingle();

      if (existingCompletion?.id) {
        await supabase
          .from('quiz_completions')
          .update({
            total_questions: totalQuestions,
            answered_questions: answeredQuestions,
            updated_at: new Date().toISOString()
          })
          .eq('id', existingCompletion.id);
      } else {
        await supabase
          .from('quiz_completions')
          .insert({
            user_id: clientId,
            template_id: quizTemplate.id,
            total_questions: totalQuestions,
            answered_questions: answeredQuestions
          });
      }

      // Create template confirmation
      const { data: existingConfirmation } = await supabase
        .from('template_confirmations')
        .select('id')
        .eq('user_id', clientId)
        .eq('template_id', quizTemplate.id)
        .maybeSingle();

      const adminId = (await supabase.auth.getUser()).data.user?.id;

      if (existingConfirmation?.id) {
        await supabase
          .from('template_confirmations')
          .update({
            confirmed_by: adminId,
            confirmed_at: new Date().toISOString()
          })
          .eq('id', existingConfirmation.id);
      } else {
        await supabase
          .from('template_confirmations')
          .insert({
            user_id: clientId,
            template_id: quizTemplate.id,
            confirmed_by: adminId
          });
      }

      toast({
        title: "Success",
        description: "Quiz completed and saved successfully",
      });
    } catch (error) {
      console.error('Error submitting quiz:', error);
      toast({
        title: "Error",
        description: "Failed to submit quiz",
        variant: "destructive",
      });
    } finally {
      setIsProcessing(false);
    }
  };


  // Poll for auto-answered responses until stable or timeout
  const pollAutoResponses = async (questionIds: string[]) => {
    const timeoutMs = 20000;
    const intervalMs = 800;
    const start = Date.now();
    let lastCount = -1;
    let stableRounds = 0;
    let latest: any[] = [];
    while (Date.now() - start < timeoutMs && stableRounds < 3) {
      const { data: res } = await supabase
        .from('user_responses')
        .select('*')
        .eq('user_id', clientId)
        .in('question_id', questionIds);
      const count = (res || []).length;
      latest = res || [];
      if (count === lastCount) stableRounds++; else { stableRounds = 0; lastCount = count; }
      await new Promise(r => setTimeout(r, intervalMs));
    }
    return latest;
  };

  const handleGenerateQuiz = async () => {
    setIsProcessing(true);
    setIsGeneratingQuiz(true);
    setGenerationMessage('Generating quiz and auto-filling answers...');

    try {
      toast({
        title: 'Generating quiz...',
        description: 'Creating questions and auto-filling answers from context',
      });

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
        .select('*')
        .eq('quiz_template_id', data.templateId)
        .order('order_index', { ascending: true });

      const { data: questions } = await supabase
        .from('questions')
        .select('*')
        .in('block_id', (blocks || []).map((b: any) => b.id))
        .order('order_index', { ascending: true });

      // Wait for auto-answered responses to be persisted
      const questionIds = (questions || []).map((q: any) => q.id);
      let responses = await pollAutoResponses(questionIds);
      if (!responses || responses.length === 0) {
        const { data: immediate } = await supabase
          .from('user_responses')
          .select('*')
          .eq('user_id', clientId)
          .in('question_id', questionIds);
        responses = immediate || [];
      }

      // Build responses map
      const responsesMap: Record<string, { value: string; status: 'answered' | 'skipped' | 'answer_later' | 'auto_answered' }> = {};
      (responses || []).forEach((r: any) => {
        responsesMap[r.question_id] = {
          value: r.response_value || '',
          status: r.response_status || 'answer_later'
        };
      });

      setQuizTemplate(template);
      setQuizBlocks(blocks || []);
      setQuizQuestions(questions || []);
      setQuizResponses(responsesMap);

      const autoAnsweredCount = Object.values(responsesMap).filter(r => r.status === 'auto_answered').length;
      
      toast({
        title: 'Success',
        description: `Generated quiz with ${data.totalQuestions} questions (${autoAnsweredCount} auto-filled)`,
      });

      // Only show the quiz after auto-answering phase
      setCurrentStage('quiz');
      setIsGeneratingQuiz(false);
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

  const handleStartEditBlock = (block: any) => {
    setEditingBlockId(block.id);
    setEditBlockTitle(block.title);
    setEditBlockDescription(block.description || '');
  };

  const handleSaveBlock = async (blockId: string) => {
    try {
      const { error } = await supabase
        .from('question_blocks')
        .update({
          title: editBlockTitle,
          description: editBlockDescription || null
        })
        .eq('id', blockId);

      if (error) throw error;
      
      setQuizBlocks(quizBlocks.map(b => 
        b.id === blockId 
          ? { ...b, title: editBlockTitle, description: editBlockDescription || null }
          : b
      ));
      
      setEditingBlockId(null);
      toast({
        title: "Block updated",
        description: "Block has been saved",
      });
    } catch (error) {
      console.error('Error updating block:', error);
      toast({
        title: "Error",
        description: "Failed to update block",
        variant: "destructive",
      });
    }
  };

  const handleDeleteBlock = async (blockId: string) => {
    if (!confirm('Are you sure you want to delete this block? All questions in this block will also be deleted.')) {
      return;
    }

    try {
      const { error } = await supabase
        .from('question_blocks')
        .delete()
        .eq('id', blockId);

      if (error) throw error;
      
      setQuizBlocks(quizBlocks.filter(b => b.id !== blockId));
      setQuizQuestions(quizQuestions.filter(q => q.block_id !== blockId));
      
      toast({
        title: "Block deleted",
        description: "Block and its questions have been removed",
      });
    } catch (error) {
      console.error('Error deleting block:', error);
      toast({
        title: "Error",
        description: "Failed to delete block",
        variant: "destructive",
      });
    }
  };

  const handleStartEditQuestion = (question: any) => {
    setEditingQuestionId(question.id);
    setEditQuestionText(question.question_text);
  };

  const handleSaveQuestion = async (questionId: string) => {
    try {
      const { error } = await supabase
        .from('questions')
        .update({
          question_text: editQuestionText
        })
        .eq('id', questionId);

      if (error) throw error;
      
      setQuizQuestions(quizQuestions.map(q => 
        q.id === questionId 
          ? { ...q, question_text: editQuestionText }
          : q
      ));
      
      setEditingQuestionId(null);
      toast({
        title: "Question updated",
        description: "Question has been saved",
      });
    } catch (error) {
      console.error('Error updating question:', error);
      toast({
        title: "Error",
        description: "Failed to update question",
        variant: "destructive",
      });
    }
  };

  const handleDeleteQuestion = async (questionId: string) => {
    if (!confirm('Are you sure you want to delete this question?')) {
      return;
    }

    try {
      const { error } = await supabase
        .from('questions')
        .delete()
        .eq('id', questionId);

      if (error) throw error;
      
      setQuizQuestions(quizQuestions.filter(q => q.id !== questionId));
      
      toast({
        title: "Question deleted",
        description: "Question has been removed",
      });
    } catch (error) {
      console.error('Error deleting question:', error);
      toast({
        title: "Error",
        description: "Failed to delete question",
        variant: "destructive",
      });
    }
  };

  const handleAddQuestion = async (blockId: string) => {
    try {
      const blockQuestions = quizQuestions.filter(q => q.block_id === blockId);
      const newOrderIndex = blockQuestions.length;
      
      const { data, error } = await supabase
        .from('questions')
        .insert({
          block_id: blockId,
          question_text: 'New Question',
          question_type: 'textarea',
          is_required: false,
          order_index: newOrderIndex
        })
        .select()
        .single();

      if (error) throw error;
      
      setQuizQuestions([...quizQuestions, data]);
      toast({
        title: "Question added",
        description: "New question has been created",
      });
    } catch (error) {
      console.error('Error adding question:', error);
      toast({
        title: "Error",
        description: "Failed to add question",
        variant: "destructive",
      });
    }
  };

  const handleAddBlock = async () => {
    if (!quizTemplate?.id) return;
    
    try {
      const newOrderIndex = quizBlocks.length;
      const { data, error } = await supabase
        .from('question_blocks')
        .insert({
          quiz_template_id: quizTemplate.id,
          title: 'New Block',
          description: null,
          order_index: newOrderIndex,
          is_basic_block: false
        })
        .select()
        .single();

      if (error) throw error;
      
      setQuizBlocks([...quizBlocks, data]);
      toast({
        title: "Block added",
        description: "New block has been created",
      });
    } catch (error) {
      console.error('Error adding block:', error);
      toast({
        title: "Error",
        description: "Failed to add block",
        variant: "destructive",
      });
    }
  };

  const renderStageContent = () => {
    switch (currentStage) {
      case 'upload':
        return (
          <div className="space-y-6">
            {/* Display Previously Uploaded Transcripts and Contract */}
            {uploadedTranscripts.length > 0 && (
              <Card className="bg-muted/30">
                <Collapsible open={isDocumentsOpen} onOpenChange={setIsDocumentsOpen}>
                  <CardHeader className="pb-3 !cursor-pointer">
                    <CollapsibleTrigger className="flex items-center justify-between w-full hover:opacity-80 transition-opacity [&]:!cursor-pointer [&_*]:!cursor-pointer">
                      <div className="flex items-center gap-2">
                        <CheckCircle className="w-5 h-5 text-green-500" />
                        <CardTitle className="text-lg">Previously Uploaded Documents</CardTitle>
                      </div>
                      <ChevronDown className={`w-5 h-5 transition-transform duration-200 ${isDocumentsOpen ? 'rotate-180' : ''}`} />
                    </CollapsibleTrigger>
                    <CardDescription className="!cursor-pointer">
                      Transcripts and contracts that have been uploaded for this client
                    </CardDescription>
                  </CardHeader>
                  <CollapsibleContent>
                    <CardContent className="space-y-4 pt-0">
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
                  </CollapsibleContent>
                </Collapsible>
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
                <p className="text-muted-foreground">Consolidating transcripts...</p>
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
                          {(() => {
                            const text = getResolvedTranscript();
                            const conflicts = consolidation?.inconsistencies || [];
                            
                            if (conflicts.length === 0) {
                              return text;
                            }

                            // Match conflict placeholders like CONFLICT-1, CONFLICT-2, etc.
                            const pattern = /\b(CONFLICT-\d+)\b/g;
                            const parts: Array<{ text: string; isConflict: boolean; conflictId?: string }> = [];
                            let lastIndex = 0;
                            
                            let match;
                            while ((match = pattern.exec(text)) !== null) {
                              const conflictId = match[1];
                              // Only highlight if this conflict is actually unresolved
                              const isUnresolved = !resolvedConflicts[conflictId] && 
                                                   conflicts.some((c: any) => c.id === conflictId);
                              
                              if (match.index > lastIndex) {
                                parts.push({ text: text.slice(lastIndex, match.index), isConflict: false });
                              }
                              
                              if (isUnresolved) {
                                parts.push({ text: match[0], isConflict: true, conflictId: match[0] });
                              } else {
                                // If resolved, just show as regular text (shouldn't happen after getResolvedTranscript)
                                parts.push({ text: match[0], isConflict: false });
                              }
                              
                              lastIndex = match.index + match[0].length;
                            }
                            
                            if (lastIndex < text.length) {
                              parts.push({ text: text.slice(lastIndex), isConflict: false });
                            }
                            
                            if (parts.length === 0) {
                              return text;
                            }
                              
                            return parts.map((part, index) => 
                              part.isConflict ? (
                                <span 
                                  key={index} 
                                  className="inline-flex items-center gap-1 bg-yellow-200 dark:bg-yellow-900/50 text-yellow-900 dark:text-yellow-100 px-2 py-1 rounded font-semibold border border-yellow-400 dark:border-yellow-700 mx-0.5"
                                  title={`Unresolved conflict: ${part.conflictId} - Please resolve below`}
                                >
                                  <AlertCircle className="w-3 h-3" />
                                  {part.text}
                                </span>
                              ) : (
                                <span key={index}>{part.text}</span>
                              )
                            );
                          })()}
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
        const totalQuestions = quizQuestions.length;
        const answeredCount = Object.values(quizResponses).filter(r => r.status === 'answered' && r.value.trim()).length;
        
        return (
          <div className="space-y-6">
            {isProcessing ? (
              <div className="flex flex-col items-center justify-center py-12 space-y-4">
                <Loader2 className="w-12 h-12 animate-spin text-primary" />
                <p className="text-muted-foreground">Generating customized quiz...</p>
              </div>
            ) : quizTemplate ? (
              <>
                {/* Quiz Header with Stats */}
                <Card>
                  <CardHeader>
                    <div className="flex items-center justify-between">
                      <div>
                        <CardTitle>{quizTemplate.name}</CardTitle>
                        <CardDescription>
                          Answer the questions below to complete the onboarding
                        </CardDescription>
                      </div>
                      <Badge className="bg-green-500 text-white hover:bg-green-600">
                        <CheckCircle className="w-4 h-4 mr-1" />
                        Generated
                      </Badge>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <div className="flex items-center gap-6 text-sm">
                      <div>
                        <span className="text-muted-foreground">Total Questions:</span>{' '}
                        <span className="font-medium">{totalQuestions}</span>
                      </div>
                      <div>
                        <span className="text-muted-foreground">Answered:</span>{' '}
                        <span className="font-medium">{answeredCount}</span>
                      </div>
                      <div>
                        <span className="text-muted-foreground">Blocks:</span>{' '}
                        <span className="font-medium">{quizBlocks.length}</span>
                      </div>
                    </div>
                  </CardContent>
                </Card>

                {/* Question Blocks */}
                <div className="space-y-8">
                  {quizBlocks.map((block: any, blockIndex: number) => {
                    const blockQuestions = quizQuestions.filter(q => q.block_id === block.id);
                    
                    return (
                      <Card key={block.id}>
                        <CardHeader>
                          <div className="flex items-start justify-between gap-4">
                            <div className="flex-1">
                              {editingBlockId === block.id ? (
                                <div className="space-y-2">
                                  <Input
                                    value={editBlockTitle}
                                    onChange={(e) => setEditBlockTitle(e.target.value)}
                                    placeholder="Block title"
                                    className="font-semibold"
                                  />
                                  <Input
                                    value={editBlockDescription}
                                    onChange={(e) => setEditBlockDescription(e.target.value)}
                                    placeholder="Block description (optional)"
                                  />
                                  <div className="flex gap-2">
                                    <Button size="sm" onClick={() => handleSaveBlock(block.id)}>
                                      Save
                                    </Button>
                                    <Button size="sm" variant="outline" onClick={() => setEditingBlockId(null)}>
                                      Cancel
                                    </Button>
                                  </div>
                                </div>
                              ) : (
                                <>
                                  <CardTitle className="flex items-center gap-2">
                                    <span className="bg-primary text-primary-foreground rounded-full w-8 h-8 flex items-center justify-center text-sm font-bold">
                                      {blockIndex + 1}
                                    </span>
                                    {block.title}
                                  </CardTitle>
                                  {block.description && (
                                    <p className="text-muted-foreground mt-2">{block.description}</p>
                                  )}
                                </>
                              )}
                            </div>
                            {editingBlockId !== block.id && (
                              <div className="flex gap-2">
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => handleStartEditBlock(block)}
                                >
                                  <Pencil className="w-4 h-4" />
                                </Button>
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => handleDeleteBlock(block.id)}
                                >
                                  <Trash2 className="w-4 h-4" />
                                </Button>
                              </div>
                            )}
                          </div>
                        </CardHeader>
                        <Separator />
                        <CardContent className="space-y-6 pt-6">
                          {blockQuestions.map((question: any, questionIndex: number) => (
                            <div key={question.id}>
                              {editingQuestionId === question.id && (
                                <div className="space-y-2 mb-3">
                                  <Input
                                    value={editQuestionText}
                                    onChange={(e) => setEditQuestionText(e.target.value)}
                                    placeholder="Question text"
                                    className="font-medium"
                                  />
                                  <div className="flex gap-2">
                                    <Button size="sm" onClick={() => handleSaveQuestion(question.id)}>
                                      Save
                                    </Button>
                                    <Button size="sm" variant="outline" onClick={() => setEditingQuestionId(null)}>
                                      Cancel
                                    </Button>
                                  </div>
                                </div>
                              )}
                              <div className="flex items-center justify-between gap-2 mb-1">
                                <div className="flex items-center gap-2">
                                  <QuestionSourceBadge source={question.question_source || 'preset'} />
                                  {quizResponses[question.id]?.status === 'auto_answered' && (
                                    <Badge variant="secondary" className="bg-blue-500 text-white text-xs">
                                      Auto-filled
                                    </Badge>
                                  )}
                                  {!editingQuestionId && (
                                    <span className="font-medium text-sm">{question.question_text}</span>
                                  )}
                                </div>
                                {editingQuestionId !== question.id && (
                                  <div className="flex gap-1">
                                    <Button
                                      size="sm"
                                      variant="ghost"
                                      onClick={() => handleStartEditQuestion(question)}
                                      className="h-7 px-2"
                                    >
                                      <Pencil className="w-3 h-3" />
                                    </Button>
                                    <Button
                                      size="sm"
                                      variant="ghost"
                                      onClick={() => handleDeleteQuestion(question.id)}
                                      className="h-7 px-2"
                                    >
                                      <Trash2 className="w-3 h-3" />
                                    </Button>
                                  </div>
                                )}
                              </div>
                              <QuestionField
                                question={{...question, question_type: 'textarea'}}
                                value={quizResponses[question.id]?.value || ''}
                                status={quizResponses[question.id]?.status || 'answered'}
                                onChange={(value, status) => handleQuizResponseChange(question.id, value, status)}
                                hideLaterButton={true}
                                userId={clientId}
                                showEditButtons={false}
                                hideQuestionText={true}
                              />
                              {questionIndex < blockQuestions.length - 1 && (
                                <Separator className="mt-6" />
                              )}
                            </div>
                          ))}
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleAddQuestion(block.id)}
                            className="w-full mt-4"
                          >
                            <Plus className="w-4 h-4 mr-2" />
                            Add Question
                          </Button>
                        </CardContent>
                      </Card>
                    );
                  })}
                </div>

                {/* Add Block Button */}
                <Button
                  variant="outline"
                  onClick={handleAddBlock}
                  className="w-full"
                >
                  <Plus className="w-4 h-4 mr-2" />
                  Add Block
                </Button>

                {/* Action Buttons */}
                <div className="flex gap-2">
                  <Button variant="outline" onClick={() => setCurrentStage('consolidation')}>
                    Back to Consolidation
                  </Button>
                  <Button 
                    className="flex-1"
                    onClick={() => setCurrentStage('onboarding_call')}
                  >
                    Save Onboarding Quiz
                  </Button>
                </div>
              </>
            ) : null}
          </div>
        );
      
      case 'onboarding_call':
        return (
          <div className="space-y-6">
            {quizTemplate ? (
              <>
                <Card>
                  <CardHeader>
                    <div className="flex items-center justify-between">
                      <div>
                        <CardTitle>Onboarding Call</CardTitle>
                        <CardDescription>
                          Use this checklist during your onboarding call with the customer
                        </CardDescription>
                      </div>
                      <Badge className="bg-blue-500 text-white hover:bg-blue-600">
                        <Phone className="w-4 h-4 mr-1" />
                        Call Mode
                      </Badge>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <div className="flex items-center gap-6 text-sm">
                      <div>
                        <span className="text-muted-foreground">Total Questions:</span>{' '}
                        <span className="font-medium">{quizQuestions.length}</span>
                      </div>
                      <div>
                        <span className="text-muted-foreground">Discussed:</span>{' '}
                        <span className="font-medium">
                          {Object.values(discussedQuestions).filter(Boolean).length}
                        </span>
                      </div>
                    </div>
                  </CardContent>
                </Card>

                {/* Question Blocks */}
                <div className="space-y-6">
                  {quizBlocks.map((block) => {
                    const blockQuestions = quizQuestions.filter(q => q.block_id === block.id);
                    
                    return (
                      <Card key={block.id}>
                        <CardHeader>
                          <CardTitle className="text-lg">{block.title}</CardTitle>
                          {block.description && (
                            <CardDescription>{block.description}</CardDescription>
                          )}
                        </CardHeader>
                        <Separator />
                        <CardContent className="pt-6">
                          {blockQuestions.map((question, questionIndex) => (
                            <div key={question.id} className="space-y-3">
                              <div className="flex items-start gap-3">
                                <Checkbox
                                  checked={discussedQuestions[question.id] || false}
                                  onCheckedChange={(checked) => 
                                    setDiscussedQuestions(prev => ({
                                      ...prev,
                                      [question.id]: checked === true
                                    }))
                                  }
                                  className="mt-1"
                                />
                                <div className="flex-1 space-y-2">
                                  <div className="flex items-center gap-2">
                                    {question.question_source && (
                                      <Badge variant="outline" className="text-xs">
                                        {question.question_source}
                                      </Badge>
                                    )}
                                    <span className="font-medium text-sm">{question.question_text}</span>
                                  </div>
                                  {quizResponses[question.id]?.value && (
                                    <div className="pl-4 border-l-2 border-muted">
                                      <p className="text-sm text-muted-foreground mb-1">Current Answer:</p>
                                      <p className="text-sm">{quizResponses[question.id].value}</p>
                                    </div>
                                  )}
                                </div>
                              </div>
                              {questionIndex < blockQuestions.length - 1 && (
                                <Separator className="mt-6" />
                              )}
                            </div>
                          ))}
                        </CardContent>
                      </Card>
                    );
                  })}
                </div>

                {/* Action Buttons */}
                <div className="flex gap-2">
                  <Button variant="outline" onClick={() => setCurrentStage('quiz')}>
                    Back to Quiz
                  </Button>
                  <Button 
                    className="flex-1"
                    onClick={() => {
                      toast({
                        title: "Success",
                        description: "Onboarding call completed! Now upload the call transcripts."
                      });
                      setCurrentStage('onboard_upload');
                    }}
                  >
                    Continue to Upload Call Transcripts
                  </Button>
                </div>
              </>
            ) : (
              <div className="flex flex-col items-center justify-center py-12 space-y-4">
                <AlertCircle className="w-12 h-12 text-muted-foreground" />
                <p className="text-muted-foreground">No quiz data available</p>
                <Button variant="outline" onClick={() => setCurrentStage('quiz')}>
                  Go to Quiz
                </Button>
              </div>
            )}
          </div>
        );
      
      case 'onboard_upload':
        return (
          <div className="space-y-6">
            {/* Display Previously Uploaded Onboarding Transcripts */}
            {uploadedOnboardingTranscripts.length > 0 && (
              <Card className="bg-muted/30">
                <Collapsible open={isOnboardingDocumentsOpen} onOpenChange={setIsOnboardingDocumentsOpen}>
                  <CardHeader className="pb-3 !cursor-pointer">
                    <CollapsibleTrigger className="flex items-center justify-between w-full hover:opacity-80 transition-opacity [&]:!cursor-pointer [&_*]:!cursor-pointer">
                      <div className="flex items-center gap-2">
                        <CheckCircle className="w-5 h-5 text-green-500" />
                        <CardTitle className="text-lg">Previously Uploaded Documents</CardTitle>
                      </div>
                      <ChevronDown className={`w-5 h-5 transition-transform duration-200 ${isOnboardingDocumentsOpen ? 'rotate-180' : ''}`} />
                    </CollapsibleTrigger>
                    <CardDescription className="!cursor-pointer">
                      Onboarding call transcripts that have been uploaded for this client
                    </CardDescription>
                  </CardHeader>
                  <CollapsibleContent>
                    <CardContent className="space-y-4 pt-0">
                      {uploadedOnboardingTranscripts.map((t) => (
                        <div key={t.id} className="border rounded-lg p-4 bg-background">
                          <div className="flex items-center justify-between mb-2">
                            <Label className="font-semibold">Onboarding Transcript {t.upload_order}</Label>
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
                    </CardContent>
                  </CollapsibleContent>
                </Collapsible>
              </Card>
            )}

            <div className="space-y-4">
              {/* Transcript Text Areas */}
              {(['transcript_1', 'transcript_2', 'transcript_3'] as const).map((key, index) => (
                <div key={key} className="space-y-2">
                  <Label>
                    Onboarding Transcript {index + 1}
                    {index === 2 && <span className="ml-2 text-sm text-muted-foreground">(Optional)</span>}
                  </Label>
                  <Textarea
                    value={onboardingTranscripts[key]}
                    onChange={(e) => handleOnboardingTranscriptChange(key, e.target.value)}
                    placeholder={`Paste or type onboarding transcript ${index + 1} here...`}
                    className="min-h-[150px] font-mono text-sm"
                    disabled={isProcessing}
                  />
                </div>
              ))}
            </div>

            <Button 
              onClick={handleOnboardingUploadAndProcess} 
              disabled={isProcessing || (!onboardingTranscripts.transcript_1.trim() || !onboardingTranscripts.transcript_2.trim())}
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
      
      case 'onboarding_consolidation':
        return (
          <div className="space-y-6">
            {isProcessing ? (
              <div className="flex flex-col items-center justify-center py-12 space-y-4">
                <Loader2 className="w-12 h-12 animate-spin text-primary" />
                <p className="text-muted-foreground">Consolidating transcripts...</p>
                <p className="text-sm text-muted-foreground">This may take a few moments</p>
              </div>
            ) : (
              <>
                {onboardingConsolidation ? (
                  <div className="space-y-6">
                    <div className="flex items-center justify-between">
                      <div>
                        <h2 className="text-2xl font-bold mb-2">Review Consolidated Onboarding Transcript</h2>
                        <p className="text-muted-foreground">
                          Review and edit the consolidated transcript, and resolve any conflicts identified
                        </p>
                      </div>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setIsEditingOnboardingTranscript(!isEditingOnboardingTranscript)}
                      >
                        <Pencil className="w-4 h-4 mr-2" />
                        {isEditingOnboardingTranscript ? 'View Mode' : 'Edit Mode'}
                      </Button>
                    </div>

                    {/* Consolidated Text */}
                    <Card>
                      <CardHeader>
                        <CardTitle>Consolidated Onboarding Transcript</CardTitle>
                        <CardDescription>
                  {isEditingOnboardingTranscript 
                    ? 'You can edit the consolidated transcript directly' 
                    : 'Click Edit Mode to make changes'
                  }
                </CardDescription>
              </CardHeader>
              <CardContent>
                {isEditingOnboardingTranscript ? (
                  <Textarea
                    value={onboardingConsolidatedText}
                    onChange={(e) => setOnboardingConsolidatedText(e.target.value)}
                    className="h-[500px] min-h-[300px] max-h-[500px] overflow-y-auto border rounded-md p-4 bg-muted/30 font-mono text-sm leading-relaxed whitespace-pre-wrap resize-none focus-visible:ring-0 focus-visible:ring-offset-0"
                    placeholder="Edit consolidated transcript..."
                  />
                ) : (
                  <div className="min-h-[300px] max-h-[500px] overflow-y-auto border rounded-md p-4 bg-muted/30">
                    <pre className="whitespace-pre-wrap font-mono text-sm leading-relaxed">
                      {(() => {
                        const text = onboardingConsolidatedText;
                        const conflicts = onboardingConsolidation?.inconsistencies || [];
                        
                        if (conflicts.length === 0) {
                          return text;
                        }

                        // Match conflict placeholders like CONFLICT-1, CONFLICT-2, etc.
                        const pattern = /\b(CONFLICT-\d+)\b/g;
                        const parts: Array<{ text: string; isConflict: boolean; conflictId?: string }> = [];
                        let lastIndex = 0;
                        
                        let match;
                        while ((match = pattern.exec(text)) !== null) {
                          const conflictId = match[1];
                          // Only highlight if this conflict is actually unresolved
                          const isUnresolved = !onboardingResolvedConflicts[conflictId] && 
                                               conflicts.some((c: any) => c.id === conflictId);
                          
                          if (match.index > lastIndex) {
                            parts.push({ text: text.slice(lastIndex, match.index), isConflict: false });
                          }
                          
                          if (isUnresolved) {
                            parts.push({ text: match[0], isConflict: true, conflictId: match[0] });
                          } else {
                            // If resolved, just show as regular text
                            parts.push({ text: onboardingResolvedConflicts[conflictId] || match[0], isConflict: false });
                          }
                          
                          lastIndex = match.index + match[0].length;
                        }
                        
                        if (lastIndex < text.length) {
                          parts.push({ text: text.slice(lastIndex), isConflict: false });
                        }
                        
                        if (parts.length === 0) {
                          return text;
                        }
                          
                        return parts.map((part, index) => 
                          part.isConflict ? (
                            <span 
                              key={index} 
                              className="inline-flex items-center gap-1 bg-yellow-200 dark:bg-yellow-900/50 text-yellow-900 dark:text-yellow-100 px-2 py-1 rounded font-semibold border border-yellow-400 dark:border-yellow-700 mx-0.5"
                              title={`Unresolved conflict: ${part.conflictId} - Please resolve below`}
                            >
                              <AlertCircle className="w-3 h-3" />
                              {part.text}
                            </span>
                          ) : (
                            <span key={index}>{part.text}</span>
                          )
                        );
                      })()}
                    </pre>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Conflict Resolution */}
            <ConflictResolver
              conflicts={onboardingConsolidation?.inconsistencies || []}
              onResolve={(category, value) => {
                setOnboardingResolvedConflicts(prev => ({
                  ...prev,
                  [category]: value
                }));
              }}
              resolvedConflicts={onboardingResolvedConflicts}
            />

                    {/* Action Buttons */}
                    <div className="flex gap-4">
                      <Button 
                        variant="outline" 
                        onClick={() => setCurrentStage('onboard_upload')}
                        className="flex-1"
                      >
                        Back to Upload
                      </Button>
                      <Button 
                        onClick={async () => {
                          setIsProcessing(true);
                          try {
                            // Update consolidation in database
                            const { error: updateError } = await supabase
                              .from('transcript_consolidations' as any)
                              .update({
                                consolidated_text: onboardingConsolidatedText,
                                resolved_conflicts: onboardingResolvedConflicts,
                                status: 'confirmed',
                                reviewed_at: new Date().toISOString(),
                                reviewed_by: (await supabase.auth.getUser()).data.user?.id
                              })
                              .eq('id', onboardingConsolidation.id);

                            if (updateError) throw updateError;

                            toast({
                              title: 'Success',
                              description: 'Onboarding consolidation confirmed. Proceeding to script input quiz...',
                            });
                            
                            // Move to script input quiz step
                            setCurrentStage('script_input_quiz');
                          } catch (error: any) {
                            console.error('Error confirming consolidation:', error);
                            toast({
                              title: 'Error',
                              description: error.message || 'Failed to confirm consolidation',
                              variant: 'destructive',
                            });
                          } finally {
                            setIsProcessing(false);
                          }
                        }}
                        disabled={
                          isProcessing || 
                          (onboardingConsolidation.inconsistencies && 
                           onboardingConsolidation.inconsistencies.length > 0 && 
                           Object.keys(onboardingResolvedConflicts).length < onboardingConsolidation.inconsistencies.length)
                        }
                        className="flex-1"
                      >
                        {isProcessing ? (
                          <>
                            <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                            Saving...
                          </>
                        ) : (
                          <>
                            <CheckCircle className="w-4 h-4 mr-2" />
                            Complete Onboarding
                          </>
                        )}
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col items-center justify-center py-12 space-y-4">
                    <AlertCircle className="w-12 h-12 text-muted-foreground" />
                    <p className="text-muted-foreground">No consolidation data available</p>
                    <Button variant="outline" onClick={() => setCurrentStage('onboard_upload')}>
                      Back to Upload
                    </Button>
                  </div>
                )}
              </>
            )}
          </div>
        );
      
      case 'script_input_quiz':
        return (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-2xl font-bold mb-2">Script Input Quiz</h2>
                <p className="text-muted-foreground">
                  Review AI-extracted answers from the onboarding call transcript. Extra questions generated from the conversation are marked with an "AI Extra" badge.
                </p>
              </div>
              {!isExtractingAnswers && scriptInputResponses && Object.keys(scriptInputResponses).length === 0 && (
                <Button
                  onClick={async () => {
                    if (!quizTemplate || !onboardingConsolidation) {
                      toast({
                        title: 'Error',
                        description: 'Missing quiz template or onboarding consolidation',
                        variant: 'destructive',
                      });
                      return;
                    }

                    setIsExtractingAnswers(true);
                    try {
                      const { data, error } = await supabase.functions.invoke('extract-quiz-answers', {
                        body: {
                          userId: clientId,
                          templateId: quizTemplate.id,
                          consolidatedTranscript: onboardingConsolidatedText
                        }
                      });

                      if (error) throw error;

                      console.log('[script_input_quiz] Extraction result:', data);

                      // Reload quiz questions to include extra questions
                      const { data: blocks, error: blocksError } = await supabase
                        .from('question_blocks')
                        .select('*')
                        .eq('quiz_template_id', quizTemplate.id)
                        .order('order_index', { ascending: true });

                      if (blocksError) throw blocksError;

                      if (blocks) {
                        setQuizBlocks(blocks);

                        const { data: questions, error: questionsError } = await supabase
                          .from('questions')
                          .select('*')
                          .in('block_id', blocks.map((b: any) => b.id))
                          .order('order_index', { ascending: true });

                        if (questionsError) throw questionsError;

                        if (questions) {
                          setQuizQuestions(questions);
                          setExtraQuestionsGenerated(data.extraQuestionsCreated || []);

                          // Build responses map from extracted answers
                          const responsesMap: Record<string, { value: string; status: 'answered' | 'skipped' | 'answer_later' | 'auto_answered' }> = {};
                          
                          data.extractedAnswers?.forEach((answer: any) => {
                            responsesMap[answer.questionId] = {
                              value: answer.answer,
                              status: 'auto_answered'
                            };
                          });

                          data.extraQuestionsCreated?.forEach((extra: any) => {
                            responsesMap[extra.questionId] = {
                              value: extra.answer,
                              status: 'auto_answered'
                            };
                          });

                          setScriptInputResponses(responsesMap);

                          toast({
                            title: 'Success',
                            description: `Extracted ${data.totalAnswers} answers${data.extraQuestionsCreated?.length ? ` and generated ${data.extraQuestionsCreated.length} extra questions` : ''}`,
                          });
                        }
                      }
                    } catch (error: any) {
                      console.error('[script_input_quiz] Error:', error);
                      toast({
                        title: 'Error',
                        description: error.message || 'Failed to extract answers',
                        variant: 'destructive',
                      });
                    } finally {
                      setIsExtractingAnswers(false);
                    }
                  }}
                >
                  {isExtractingAnswers ? (
                    <>
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                      Extracting Answers...
                    </>
                  ) : (
                    <>
                      <Brain className="w-4 h-4 mr-2" />
                      Extract Answers with AI
                    </>
                  )}
                </Button>
              )}
            </div>

            {isExtractingAnswers ? (
              <div className="flex flex-col items-center justify-center py-12 space-y-4">
                <Loader2 className="w-12 h-12 animate-spin text-primary" />
                <p className="text-muted-foreground">Extracting answers from transcript...</p>
                <p className="text-sm text-muted-foreground">This may take a few moments</p>
              </div>
            ) : scriptInputResponses && Object.keys(scriptInputResponses).length > 0 ? (
              <div className="space-y-6">
                {quizBlocks.map((block: any) => {
                  const blockQuestions = quizQuestions.filter((q: any) => q.block_id === block.id);
                  
                  return (
                    <Card key={block.id}>
                      <CardHeader>
                        <CardTitle className="text-accent">{block.title}</CardTitle>
                        {block.description && (
                          <CardDescription>{block.description}</CardDescription>
                        )}
                      </CardHeader>
                      <CardContent className="space-y-6">
                        {blockQuestions.map((question: any, index: number) => (
                          <div key={question.id}>
                            <div className="space-y-2">
                              <div className="flex items-start justify-between gap-2">
                                <Label className="text-base font-medium">
                                  {question.question_text}
                                  {question.is_required && <span className="text-destructive ml-1">*</span>}
                                </Label>
                                <div className="flex gap-2">
                                  {question.question_source === 'ai_extra' && (
                                    <Badge variant="secondary" className="bg-purple-100 text-purple-700 dark:bg-purple-900 dark:text-purple-100">
                                      AI Extra
                                    </Badge>
                                  )}
                                  {question.question_source && question.question_source !== 'preset' && question.question_source !== 'ai_extra' && (
                                    <QuestionSourceBadge source={question.question_source} />
                                  )}
                                </div>
                              </div>
                              <Textarea
                                value={scriptInputResponses[question.id]?.value || ''}
                                onChange={(e) => {
                                  setScriptInputResponses(prev => ({
                                    ...prev,
                                    [question.id]: {
                                      value: e.target.value,
                                      status: 'answered'
                                    }
                                  }));
                                }}
                                placeholder="Answer extracted from transcript..."
                                className="min-h-[80px]"
                              />
                            </div>
                            {index < blockQuestions.length - 1 && (
                              <Separator className="mt-6" />
                            )}
                          </div>
                        ))}
                      </CardContent>
                    </Card>
                  );
                })}

                <div className="flex gap-4">
                  <Button 
                    variant="outline" 
                    onClick={() => setCurrentStage('onboarding_consolidation')}
                    className="flex-1"
                  >
                    Back to Consolidation
                  </Button>
                  <Button 
                    onClick={async () => {
                      setIsProcessing(true);
                      try {
                        // Save all responses to database
                        const responsesToSave = Object.entries(scriptInputResponses).map(([questionId, response]) => ({
                          user_id: clientId,
                          question_id: questionId,
                          response_value: response.value,
                          response_status: response.status
                        }));

                        const { error: saveError } = await supabase
                          .from('user_responses')
                          .upsert(responsesToSave, {
                            onConflict: 'user_id,question_id'
                          });

                        if (saveError) throw saveError;

                        toast({
                          title: 'Success',
                          description: 'Script input quiz completed successfully!',
                        });
                      } catch (error: any) {
                        console.error('[script_input_quiz] Save error:', error);
                        toast({
                          title: 'Error',
                          description: error.message || 'Failed to save responses',
                          variant: 'destructive',
                        });
                      } finally {
                        setIsProcessing(false);
                      }
                    }}
                    disabled={isProcessing}
                    className="flex-1"
                  >
                    {isProcessing ? (
                      <>
                        <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                        Saving...
                      </>
                    ) : (
                      <>
                        <CheckCircle className="w-4 h-4 mr-2" />
                        Complete Setup
                      </>
                    )}
                  </Button>
                </div>
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center py-12 space-y-4">
                <Brain className="w-12 h-12 text-muted-foreground" />
                <p className="text-muted-foreground">Click "Extract Answers with AI" to begin</p>
              </div>
            )}
          </div>
        );

      default:
        return null;
    }
  };

  const progress = (getStageNumber(currentStage) / 7) * 100;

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
