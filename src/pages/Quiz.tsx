import { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { useToast } from '@/hooks/use-toast';
import QuestionBlock from '@/components/quiz/QuestionBlock';
import QuizSummary from '@/components/quiz/QuizSummary';
import SegmentedProgressBar from '@/components/quiz/SegmentedProgressBar';
import { ScrapingStatusProvider } from '@/hooks/useScrapingStatus';

interface QuestionBlock {
  id: string;
  title: string;
  description: string | null;
  order_index: number;
  template_id?: string;
  template_name?: string;
}

interface Question {
  id: string;
  block_id: string;
  question_text: string;
  question_type: string;
  options: any;
  is_required: boolean;
  order_index: number;
  is_conditional?: boolean;
  conditional_parent_id?: string;
  conditional_trigger_value?: string;
  conditional_trigger_operator?: 'equals' | 'contains' | 'not_equals' | 'any_of';
}

interface UserResponse {
  question_id: string;
  response_value: string;
  response_status: 'answered' | 'skipped' | 'answer_later' | 'auto_answered';
}

const Quiz = () => {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { toast } = useToast();
  
  const [questionBlocks, setQuestionBlocks] = useState<QuestionBlock[]>([]);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [responses, setResponses] = useState<Record<string, { value: string; status: 'answered' | 'skipped' | 'answer_later' | 'auto_answered' }>>({});
  const [currentBlockIndex, setCurrentBlockIndex] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [templateId, setTemplateId] = useState<string | null>(null);
  const [isFinishing, setIsFinishing] = useState(false);
  const [isCompleted, setIsCompleted] = useState(false);
  const [progressSegments, setProgressSegments] = useState<Array<{
    id: string;
    title: string;
    answered: number;
    total: number;
    index: number;
    completed: boolean;
  }>>([]);
  const [visitedSections, setVisitedSections] = useState<Set<number>>(new Set());
  const [isAutoSaving, setIsAutoSaving] = useState(false);
  const [industryName, setIndustryName] = useState<string | undefined>(undefined);
  
  // Refs for auto-save functionality
  const autoSaveTimeoutRef = useRef<NodeJS.Timeout>();
  const periodicSaveIntervalRef = useRef<NodeJS.Timeout>();

  useEffect(() => {
    if (!loading && !user) {
      navigate('/auth');
      return;
    }
    
    if (user) {
      loadQuizData();
    }
  }, [user, loading, navigate]);

  // Handle URL section parameter
  useEffect(() => {
    const sectionParam = searchParams.get('section');
    const completedParam = searchParams.get('completed');
    
    // Preserve template ID from URL if available
    const urlTemplateId = searchParams.get('template');
    if (urlTemplateId && !templateId) {
      setTemplateId(urlTemplateId);
    }
    
    if (completedParam === 'true') {
      setIsCompleted(true);
      return;
    }
    
    if (sectionParam && questionBlocks.length > 0) {
      const sectionIndex = parseInt(sectionParam, 10);
      if (!isNaN(sectionIndex) && sectionIndex >= 0 && sectionIndex < questionBlocks.length) {
        setCurrentBlockIndex(sectionIndex);
        setIsCompleted(false);
      }
    }
  }, [searchParams, questionBlocks.length]);

  const findLastIncompleteBlock = (blocks: QuestionBlock[], questions: Question[], responses: Record<string, { value: string; status: 'answered' | 'skipped' | 'answer_later' | 'auto_answered' }>) => {
    for (let i = 0; i < blocks.length; i++) {
      const blockQuestions = questions.filter(q => q.block_id === blocks[i].id);
      const requiredQuestions = blockQuestions.filter(q => q.is_required);
      
      // Check if all required questions in this block are answered or have a status
    const hasUnansweredRequired = requiredQuestions.some(q => {
      const r = responses[q.id];
      return !r || (!r.value?.trim() && r.status !== 'skipped' && r.status !== 'answer_later');
    });
      
      if (hasUnansweredRequired) {
        return i; // Return the first incomplete block
      }
    }
    return 0; // If all blocks are complete, start from beginning
  };

  const loadQuizData = async () => {
    try {
      const industryId = searchParams.get('industry');
      const templateId = searchParams.get('template');
      
      // Preserve template ID in state
      if (templateId) {
        setTemplateId(templateId);
      }
      
      // Fetch industry name if industryId is provided
      if (industryId) {
        const { data: industryData, error: industryError } = await supabase
          .from('industries')
          .select('name')
          .eq('id', industryId)
          .single();
        
        if (!industryError && industryData) {
          setIndustryName(industryData.name);
        }
      }
      
      let blocksData: any[] = [];

      if (templateId) {
        // Load question blocks for a specific template
        const { data: templatesData, error: templatesError } = await supabase
          .from('quiz_templates')
          .select(`
            id,
            name,
            question_blocks(*)
          `)
          .eq('id', templateId)
          .eq('is_active', true)
          .single();

        if (templatesError) throw templatesError;

        if (templatesData?.question_blocks) {
          // Sort blocks by their order_index
          const sortedBlocks = templatesData.question_blocks.sort((a: any, b: any) => a.order_index - b.order_index);
          
          blocksData = sortedBlocks.map((block: any, index: number) => ({
            ...block,
            order_index: index,
            template_name: templatesData.name,
            template_id: templatesData.id
          }));
        }
      } else if (industryId) {
        // Load question blocks based on industry's directly stored template IDs (backward compatibility)
        const { data: industryData, error: industryError } = await supabase
          .from('industries')
          .select('assigned_template_ids')
          .eq('id', industryId)
          .single();

        if (industryError) throw industryError;

        if (industryData?.assigned_template_ids && industryData.assigned_template_ids.length > 0) {
          // Get templates and their question blocks
          const { data: templatesData, error: templatesError } = await supabase
            .from('quiz_templates')
            .select(`
              id,
              name,
              question_blocks(*)
            `)
            .in('id', industryData.assigned_template_ids)
            .eq('is_active', true);

          if (templatesError) throw templatesError;

          // Flatten the question blocks from all templates, maintaining order
          let blockOrderIndex = 0;
          blocksData = [];
          
          // Process templates in the order they were assigned to the industry
          industryData.assigned_template_ids.forEach(templateId => {
            const template = templatesData?.find(t => t.id === templateId);
            if (template?.question_blocks) {
              // Sort blocks within the template by their original order_index
              const sortedBlocks = template.question_blocks.sort((a: any, b: any) => a.order_index - b.order_index);
              
              sortedBlocks.forEach((block: any) => {
                blocksData.push({
                  ...block,
                  order_index: blockOrderIndex++,
                  template_name: template.name,
                  template_id: template.id
                });
              });
            }
          });
        }
      } else {
        // Fallback: Load all question blocks (for backward compatibility)
        const { data, error: blocksError } = await supabase
          .from('question_blocks')
          .select('*')
          .order('order_index');

        if (blocksError) throw blocksError;
        blocksData = data || [];
      }

      // Load questions only for the loaded question blocks
      const blockIds = blocksData.map(block => block.id);
      const { data: questionsData, error: questionsError } = await supabase
        .from('questions')
        .select('*')
        .in('block_id', blockIds)
        .order('block_id, order_index');

      if (questionsError) throw questionsError;

      // Load existing responses only for questions in the current template/blocks
      const questionIds = (questionsData || []).map(q => q.id);
      
      const { data: responsesData, error: responsesError } = await supabase
        .from('user_responses')
        .select('question_id, response_value, response_status')
        .eq('user_id', user?.id)
        .in('question_id', questionIds);

      if (responsesError) throw responsesError;

      setQuestionBlocks(blocksData || []);
      setQuestions((questionsData || []) as Question[]);
      
      // Convert responses to a map
      const responseMap: Record<string, { value: string; status: 'answered' | 'skipped' | 'answer_later' | 'auto_answered' }> = {};
      responsesData?.forEach(response => {
        responseMap[response.question_id] = {
          value: response.response_value || '',
          status: (response.response_status as 'answered' | 'skipped' | 'answer_later' | 'auto_answered') || 'answered'
        };
      });
      setResponses(responseMap);

      // Set current block to resume from where user left off
      if (blocksData && questionsData) {
        const resumeBlockIndex = findLastIncompleteBlock(blocksData, questionsData as Question[], responseMap);
        
        // Prefer section from URL if valid; otherwise use resume index
        const sectionParam = searchParams.get('section');
        let initialIndex = resumeBlockIndex;
        if (sectionParam) {
          const sectionIndex = parseInt(sectionParam, 10);
          if (!isNaN(sectionIndex) && sectionIndex >= 0 && sectionIndex < blocksData.length) {
            initialIndex = sectionIndex;
          }
        }
        setCurrentBlockIndex(initialIndex);
        
        // Create progress segments
        const segments = blocksData.map((block, index) => {
          const blockQuestions = questionsData.filter(q => q.block_id === block.id);
          const answeredQuestions = blockQuestions.filter(q => {
            const response = responseMap[q.id];
            return response && response.value && response.value.trim() !== '';
          });

          // Check if block is complete (all required questions have any response)
          const requiredQuestions = blockQuestions.filter(q => q.is_required);
          // If no questions are marked as required, treat all questions as required
          const questionsToCheck = requiredQuestions.length > 0 ? requiredQuestions : blockQuestions;
          const isComplete = questionsToCheck.every(q => {
            const response = responseMap[q.id];
            return response && (
              (response.status === 'answered' && response.value.trim() !== '') ||
              response.status === 'skipped' ||
              response.status === 'answer_later'
            );
          });

          return {
            id: block.id,
            title: block.title,
            answered: answeredQuestions.length,
            total: blockQuestions.length,
            index,
            completed: isComplete
          };
        });
        
        setProgressSegments(segments);
      }

    } catch (error) {
      console.error('Error loading quiz data:', error);
      toast({
        title: "Error",
        description: "Failed to load quiz data",
        variant: "destructive"
      });
    } finally {
      setIsLoading(false);
    }
  };

  // Auto-save functionality
  const autoSaveResponses = useCallback(async (responsesToSave: Record<string, { value: string; status: 'answered' | 'skipped' | 'answer_later' | 'auto_answered' }>) => {
    if (!user) return;

    setIsAutoSaving(true);
    try {
      const responsesToUpsert = Object.entries(responsesToSave)
        .filter(([_, response]) => response && (response.value.trim() || response.status !== 'answered'))
        .map(([questionId, response]) => ({
          user_id: user.id,
          question_id: questionId,
          response_value: response.value,
          response_status: response.status
        }));

      if (responsesToUpsert.length > 0) {
        const { error } = await supabase
          .from('user_responses')
          .upsert(responsesToUpsert, {
            onConflict: 'user_id,question_id'
          });

        if (error) throw error;
      }
    } catch (error) {
      console.error('Auto-save error:', error);
    } finally {
      setIsAutoSaving(false);
    }
  }, [user]);

  // Debounced auto-save (triggered 2 seconds after user stops typing)
  const debouncedAutoSave = useCallback((responsesToSave: Record<string, { value: string; status: 'answered' | 'skipped' | 'answer_later' | 'auto_answered' }>) => {
    if (autoSaveTimeoutRef.current) {
      clearTimeout(autoSaveTimeoutRef.current);
    }
    
    autoSaveTimeoutRef.current = setTimeout(() => {
      autoSaveResponses(responsesToSave);
    }, 2000);
  }, [autoSaveResponses]);

  // Set up periodic auto-save (every 30 seconds)
  useEffect(() => {
    if (user && Object.keys(responses).length > 0) {
      periodicSaveIntervalRef.current = setInterval(() => {
        autoSaveResponses(responses);
      }, 30000);
    }

    return () => {
      if (periodicSaveIntervalRef.current) {
        clearInterval(periodicSaveIntervalRef.current);
      }
    };
  }, [user, responses, autoSaveResponses]);

  // Clean up timeouts on unmount
  useEffect(() => {
    return () => {
      if (autoSaveTimeoutRef.current) {
        clearTimeout(autoSaveTimeoutRef.current);
      }
      if (periodicSaveIntervalRef.current) {
        clearInterval(periodicSaveIntervalRef.current);
      }
    };
  }, []);

  // Update progress segments when visited sections change
  useEffect(() => {
    updateProgressSegments();
  }, [visitedSections, questionBlocks, questions, responses]);

  const shouldShowQuestion = (question: Question, currentResponses: Record<string, { value: string; status: string }>) => {
    // Non-conditional questions are always visible
    if (!question.is_conditional || !question.conditional_parent_id) {
      return true;
    }

    // Conditional questions require parent to be answered
    const parentResponse = currentResponses[question.conditional_parent_id];
    if (!parentResponse || !parentResponse.value || !parentResponse.value.trim()) {
      return false;
    }

    // Only 'equals' operator is used for conditional questions
    const triggerValue = question.conditional_trigger_value || '';
    return parentResponse.value.trim() === triggerValue.trim();
  };

  const handleResponseChange = (questionId: string, value: string, status: 'answered' | 'skipped' | 'answer_later' | 'auto_answered') => {
    const newResponses = {
      ...responses,
      [questionId]: { value, status }
    };
    
    // Find and clear dependent conditional questions
    const dependentQuestions = questions.filter(q => 
      q.is_conditional && q.conditional_parent_id === questionId
    );
    
    dependentQuestions.forEach(depQ => {
      // Check if this question should still be visible
      if (!shouldShowQuestion(depQ, newResponses)) {
        delete newResponses[depQ.id];
      }
    });
    
    setResponses(newResponses);
    
    // Update progress segments with the new responses
    updateProgressSegments(newResponses);
    
    // Trigger debounced auto-save
    debouncedAutoSave(newResponses);
  };

  const updateProgressSegments = (currentResponses = responses) => {
    if (questionBlocks.length === 0 || questions.length === 0) return;
    
    const segments = questionBlocks.map((block, index) => {
      const allBlockQuestions = questions.filter(q => q.block_id === block.id);
      // Filter to only visible questions (non-conditional or conditional that meet criteria)
      const blockQuestions = allBlockQuestions.filter(q => shouldShowQuestion(q, currentResponses));
      
      const answeredQuestions = blockQuestions.filter(q => {
        const response = currentResponses[q.id];
        return response && response.value && response.value.trim() !== '';
      });

      // Check if block is complete
      const requiredQuestions = blockQuestions.filter(q => q.is_required);
      // If no questions are marked as required, treat all questions as required
      const questionsToCheck = requiredQuestions.length > 0 ? requiredQuestions : blockQuestions;
      
      // A block is complete when all required/all questions have any response (answered/skipped/answer_later)
      const isComplete = questionsToCheck.every(q => {
        const response = currentResponses[q.id];
        return response && (
          (response.value && response.value.trim() !== '') ||
          response.status === 'skipped' ||
          response.status === 'answer_later'
        );
      });

      return {
        id: block.id,
        title: block.title,
        answered: answeredQuestions.length,
        total: blockQuestions.length,
        index,
        completed: isComplete
      };
    });
    
    setProgressSegments(segments);
  };

  const saveCurrentBlock = async () => {
    if (!user) return;

    setIsSaving(true);
    const currentBlock = questionBlocks[currentBlockIndex];
    const blockQuestions = questions.filter(q => q.block_id === currentBlock.id);

    try {
      // Check validation for each question that should be visible
      for (const question of blockQuestions) {
        // Skip validation for conditional questions that shouldn't be shown
        if (!shouldShowQuestion(question, responses)) {
          continue;
        }
        
        const response = responses[question.id];
        
        // Required questions must have a response
        if (question.is_required && !response) {
          toast({
            title: "Required field missing",
            description: `Please answer, skip, or mark for later: ${question.question_text}`,
            variant: "destructive"
          });
          setIsSaving(false);
          return false;
        }

        // Required questions with "answered" status must have a value
        if (question.is_required && response?.status === 'answered' && !response.value.trim()) {
          toast({
            title: "Required field missing",
            description: `Please provide an answer for: ${question.question_text}`,
            variant: "destructive"
          });
          setIsSaving(false);
          return false;
        }

        // Save the response only if it exists
        if (response) {
          const { error } = await supabase
            .from('user_responses')
            .upsert({
              user_id: user.id,
              question_id: question.id,
              response_value: response.value,
              response_status: response.status
            }, {
              onConflict: 'user_id,question_id'
            });

          if (error) throw error;
        }
      }

      return true;
    } catch (error) {
      console.error('Error saving responses:', error);
      toast({
        title: "Error",
        description: "Failed to save responses",
        variant: "destructive"
      });
      return false;
    } finally {
      setIsSaving(false);
    }
  };

  const handleNext = async () => {
    const success = await saveCurrentBlock();
    if (success) {
      // Mark current section as visited when moving away from it
      setVisitedSections(prev => new Set(prev).add(currentBlockIndex));
      
      if (currentBlockIndex < questionBlocks.length - 1) {
        const nextIndex = currentBlockIndex + 1;
        setCurrentBlockIndex(nextIndex);
        // Update URL with section parameter
        navigate(`?section=${nextIndex}${templateId ? `&template=${templateId}` : ''}`, { replace: true });
        // Scroll to top when moving to next section
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else {
        // Before showing summary, validate all sections are complete
        const incompleteBlocks = questionBlocks.filter((block, index) => {
          const blockQuestions = questions.filter(q => q.block_id === block.id);
          // Only check questions that should be visible
          const visibleQuestions = blockQuestions.filter(q => shouldShowQuestion(q, responses));
          const requiredQuestions = visibleQuestions.filter(q => q.is_required);
          const questionsToCheck = requiredQuestions.length > 0 ? requiredQuestions : visibleQuestions;
          
          const isComplete = questionsToCheck.every(q => {
            const response = responses[q.id];
            return response && (
              (response.value && response.value.trim() !== '') ||
              response.status === 'skipped' ||
              response.status === 'answer_later'
            );
          });
          
          return !isComplete;
        });
        
        if (incompleteBlocks.length > 0) {
          toast({
            title: "Cannot proceed to review",
            description: `Please complete all sections before reviewing. ${incompleteBlocks.length} section(s) remaining: ${incompleteBlocks.map(b => b.title).join(', ')}`,
            variant: "destructive"
          });
          return;
        }
        
        // Quiz completed - show summary
        setIsCompleted(true);
        navigate(`?completed=true${templateId ? `&template=${templateId}` : ''}`, { replace: true });
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    }
  };

  const handleFinishQuiz = async () => {
    if (!user) return;
    
    setIsFinishing(true);
    
    try {
      // Prepare all responses for bulk upsert
      const responsesToSave = Object.entries(responses)
        .filter(([_, response]) => response && (response.value.trim() || response.status !== 'answered'))
        .map(([questionId, response]) => {
          // Convert 'answer_later' with values to 'answered' when finishing
          const finalStatus = response.status === 'answer_later' && response.value.trim() 
            ? 'answered' 
            : response.status;
          
          return {
            user_id: user.id,
            question_id: questionId,
            response_value: response.value,
            response_status: finalStatus
          };
        });

      if (responsesToSave.length > 0) {
        // Use bulk upsert for better performance
        const { error } = await supabase
          .from('user_responses')
          .upsert(responsesToSave, {
            onConflict: 'user_id,question_id'
          });

        if (error) throw error;
      }
      
      // Calculate total and answered questions before saving
      const totalQuestions = questions.length;
      const answeredQuestions = Object.values(responses).filter(r => 
        r.value && r.value.trim()
      ).length;

      // Use preserved template ID instead of URL params; derive from blocks as fallback
      const effectiveTemplateId = templateId || questionBlocks[0]?.template_id || null;
      if (!effectiveTemplateId) {
        throw new Error('Template ID not available - quiz may need to be restarted');
      }
      
      // Mark quiz as completed using upsert with the new composite unique constraint
      const { error: completionError } = await supabase
        .from('quiz_completions')
        .upsert({
          user_id: user.id,
          template_id: effectiveTemplateId,
          completed_at: new Date().toISOString(),
          total_questions: totalQuestions,
          answered_questions: answeredQuestions
        }, {
          onConflict: 'user_id,template_id'
        });

      if (completionError) {
        throw completionError;
      }
      
      // Reset admin confirmation status when quiz is retaken
      // This ensures the quiz needs admin confirmation again after changes
      try {
        const { error: resetError } = await supabase.rpc(
          'reset_template_confirmation',
          { _template_id: effectiveTemplateId }
        );
        
        if (resetError) {
          console.error('Error resetting template confirmation:', resetError);
          // Don't throw - this is not critical to quiz completion
        }
      } catch (error) {
        console.error('Error calling reset function:', error);
        // Continue with quiz completion even if reset fails
      }
      
      toast({
        title: "Quiz completed!",
        description: "Thank you for completing this quiz template."
      });
      
      // Navigate back to template selection using industry from URL or profile
      let targetIndustryId = searchParams.get('industry');
      if (!targetIndustryId) {
        const { data: profile } = await supabase
          .from('profiles')
          .select('industry_id')
          .eq('user_id', user.id)
          .maybeSingle();
        targetIndustryId = profile?.industry_id || null;
      }

      if (targetIndustryId) {
        navigate(`/templates?industry=${targetIndustryId}`);
      } else {
        navigate('/');
      }
    } catch (error) {
      console.error('Error saving final responses:', error);
      toast({
        title: "Error saving responses",
        description: "There was an issue saving your responses. Please try again.",
        variant: "destructive"
      });
    } finally {
      setIsFinishing(false);
    }
  };

  const handleBackToQuiz = () => {
    setIsCompleted(false);
    navigate(`?section=${currentBlockIndex}${templateId ? `&template=${templateId}` : ''}`, { replace: true });
  };

  const handleGoToSection = (sectionIndex: number) => {
    setCurrentBlockIndex(sectionIndex);
    setIsCompleted(false);
    navigate(`?section=${sectionIndex}${templateId ? `&template=${templateId}` : ''}`, { replace: true });
  };

  const handleProgressSegmentClick = (segmentIndex: number) => {
    setCurrentBlockIndex(segmentIndex);
    setIsCompleted(false);
    // Update URL with section parameter
    navigate(`?section=${segmentIndex}${templateId ? `&template=${templateId}` : ''}`, { replace: true });
    // Scroll to top when jumping to different section
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handlePrevious = () => {
    if (currentBlockIndex > 0) {
      const prevIndex = currentBlockIndex - 1;
      setCurrentBlockIndex(prevIndex);
      // Update URL with section parameter
      navigate(`?section=${prevIndex}${templateId ? `&template=${templateId}` : ''}`, { replace: true });
      // Scroll to top when moving to previous section
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  if (loading || isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-32 w-32 border-b-2 border-orange-500 mx-auto"></div>
          <p className="mt-4 text-muted-foreground">Loading quiz...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return null;
  }

  if (questionBlocks.length === 0) {
    return (
      <div className="min-h-screen bg-background">
        <header className="border-b">
          <div className="container mx-auto px-2 py-2 flex justify-between items-center">
            <div className="flex items-center space-x-4">
              <img 
                src="/lovable-uploads/voiceroi-logo.jpg" 
                alt="VoiceROI" 
                className="h-[2.9rem] w-auto"
              />
              <h1 className="text-xl font-semibold hidden sm:block">AI Onboarding Module</h1>
            </div>
            <Button variant="outline" onClick={() => navigate('/')} className="hover:bg-accent hover:text-accent-foreground">
              Back to Dashboard
            </Button>
          </div>
        </header>

        <main className="container mx-auto px-4 py-8">
          <div className="max-w-2xl mx-auto">
            <Card>
              <CardHeader>
                <CardTitle>Quiz Not Available</CardTitle>
                <CardDescription>
                  The quiz is being prepared. Please check back later.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Button variant="outline" onClick={() => navigate('/')} className="hover:bg-accent hover:text-accent-foreground">
                  Return to Dashboard
                </Button>
              </CardContent>
            </Card>
          </div>
        </main>
      </div>
    );
  }

  const currentBlock = questionBlocks[currentBlockIndex];
  const blockQuestions = questions.filter(q => q.block_id === currentBlock.id);
  const progress = isCompleted ? 100 : (currentBlockIndex / questionBlocks.length) * 100;

  return (
    <ScrapingStatusProvider>
      <div className="min-h-screen bg-background">
        <header className="border-b">
          <div className="container mx-auto px-2 py-2 flex justify-between items-center">
            <div className="flex items-center space-x-4">
                <img 
                  src="/lovable-uploads/voiceroi-logo.jpg" 
                  alt="VoiceROI" 
                  className="h-[2.9rem] w-auto"
                />
              <h1 className="text-xl font-semibold hidden sm:block">AI Onboarding Module</h1>
            </div>
            <Button variant="outline" onClick={() => navigate('/')} className="hover:bg-accent hover:text-accent-foreground">
              Back to Dashboard
            </Button>
          </div>
        </header>

        <main className="container mx-auto px-4 py-8">
          <div className="max-w-4xl mx-auto">
            <div className="mb-8">
              <div className="flex justify-between items-center mb-2">
                <h2 className="text-sm font-medium text-muted-foreground">
                  {isCompleted ? "Quiz Summary" : `Section ${currentBlockIndex + 1} of ${questionBlocks.length}`}
                </h2>
                {isAutoSaving && (
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <div className="animate-spin rounded-full h-3 w-3 border-b border-orange-500"></div>
                    Auto-saving...
                  </div>
                )}
              </div>
              <SegmentedProgressBar
                segments={progressSegments}
                onSegmentClick={handleProgressSegmentClick}
                currentSegmentIndex={isCompleted ? undefined : currentBlockIndex}
                showLabels={true}
              />
            </div>

            {isCompleted ? (
              <QuizSummary
                questionBlocks={questionBlocks}
                questions={questions}
                responses={responses}
                onResponseChange={handleResponseChange}
                onFinish={handleFinishQuiz}
                onBack={handleBackToQuiz}
                onGoToSection={handleGoToSection}
                isFinishing={isFinishing}
                industryName={industryName}
                userId={user?.id}
              />
            ) : (
              <>
                <QuestionBlock
                  block={currentBlock}
                  questions={blockQuestions}
                  responses={responses}
                  onResponseChange={handleResponseChange}
                  industryName={industryName}
                  userId={user?.id}
                  allQuestions={questions}
                  shouldShowQuestion={shouldShowQuestion}
                />

                <div className="flex justify-between mt-8">
                  <div className="flex gap-2">
                    <Button 
                      variant="outline"
                      onClick={handlePrevious}
                      disabled={currentBlockIndex === 0}
                      className="hover:bg-accent hover:text-accent-foreground"
                    >
                      Previous
                    </Button>
                    
                    {/* Show View Summary button if all required questions are answered across all blocks */}
                    {progressSegments.every(segment => segment.completed) && (
                      <Button 
                        variant="outline"
                        onClick={() => {
                          setIsCompleted(true);
                          navigate('?completed=true', { replace: true });
                        }}
                        className="hover:bg-accent hover:text-accent-foreground"
                      >
                        View Summary
                      </Button>
                    )}
                  </div>
                  
                  <Button 
                    onClick={handleNext}
                    disabled={isSaving}
                    className="bg-primary hover:bg-primary/90 disabled:opacity-50 !cursor-pointer [&_*]:!cursor-pointer"
                  >
                    {isSaving ? "Saving..." : (currentBlockIndex === questionBlocks.length - 1 ? (
                      <>
                        <span className="sm:hidden !cursor-pointer">Complete</span>
                        <span className="hidden sm:inline !cursor-pointer">Review & Complete</span>
                      </>
                    ) : "Next")}
                  </Button>
                </div>
              </>
            )}
          </div>
        </main>
      </div>
    </ScrapingStatusProvider>
  );
};

export default Quiz;