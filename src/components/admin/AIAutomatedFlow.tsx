import { useState, useEffect, useRef } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import { Loader2, Upload, FileText, CheckCircle, AlertCircle, Pencil, Trash2, Plus } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { ConflictResolver } from './ConflictResolver';
import QuestionSourceBadge from './QuestionSourceBadge';
import { Badge } from '@/components/ui/badge';
import { StepNavigation } from './StepNavigation';
import QuestionField from '@/components/quiz/QuestionField';
import { Separator } from '@/components/ui/separator';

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
  const [quizQuestions, setQuizQuestions] = useState<any[]>([]);
  const [quizResponses, setQuizResponses] = useState<Record<string, { value: string; status: 'answered' | 'skipped' | 'answer_later' | 'auto_answered' }>>({});
  const [editingBlockId, setEditingBlockId] = useState<string | null>(null);
  const [editingQuestionId, setEditingQuestionId] = useState<string | null>(null);
  const [editBlockTitle, setEditBlockTitle] = useState('');
  const [editBlockDescription, setEditBlockDescription] = useState('');
  const [editQuestionText, setEditQuestionText] = useState('');
  
  // Quiz generation loader state
  const [isGeneratingQuiz, setIsGeneratingQuiz] = useState(false);
  const [generationMessage, setGenerationMessage] = useState('Generating quiz and auto-filling answers...');
  
  // Debounce timer for saving responses
  const saveTimeoutRef = useRef<Record<string, NodeJS.Timeout>>({});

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

            // Set to quiz stage since we have a complete quiz
            console.log('[AIAutomatedFlow] Setting stage to quiz');
            setCurrentStage('quiz');
          }
        }
      } else {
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
                        <CardContent className="space-y-6">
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
                              <div className="flex items-center gap-2 mb-2">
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
                              <QuestionField
                                question={{...question, question_type: 'textarea'}}
                                value={quizResponses[question.id]?.value || ''}
                                status={quizResponses[question.id]?.status || 'answered'}
                                onChange={(value, status) => handleQuizResponseChange(question.id, value, status)}
                                hideLaterButton={true}
                                userId={clientId}
                                showEditButtons={editingQuestionId !== question.id}
                                onEdit={() => handleStartEditQuestion(question)}
                                onDelete={() => handleDeleteQuestion(question.id)}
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
                    onClick={handleSubmitQuiz}
                    disabled={isProcessing}
                  >
                    {isProcessing ? (
                      <>
                        <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                        Saving...
                      </>
                    ) : (
                      'Save & Complete Quiz'
                    )}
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
