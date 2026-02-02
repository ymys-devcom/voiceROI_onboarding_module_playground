import { useEffect, useState, useCallback, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { useRole } from '@/hooks/useRole';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ArrowLeft, User, Building, Mail, Calendar, FileText, LogOut, Loader2, Pencil, Trash2, Plus } from 'lucide-react';
import jsPDF from 'jspdf';
import QuestionField from '@/components/quiz/QuestionField';
import { Separator } from '@/components/ui/separator';
import { useToast } from '@/hooks/use-toast';
import { CustomTemplateEditor } from '@/components/admin/CustomTemplateEditor';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';

interface ClientProfile {
  id: string;
  user_id: string;
  full_name: string;
  email: string;
  company_name: string;
  created_at: string;
}

interface QuestionBlock {
  id: string;
  title: string;
  description: string | null;
  order_index: number;
  is_basic_block: boolean;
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
  conditional_trigger_operator?: string;
}

interface UserResponse {
  id: string;
  question_id: string;
  response_value: string;
  response_status: 'answered' | 'skipped' | 'answer_later' | 'auto_answered';
}

const TemplateReview = () => {
  const { templateId, clientId } = useParams<{ templateId: string; clientId: string }>();
  const navigate = useNavigate();
  const { user, loading: authLoading } = useAuth();
  const { role, loading: roleLoading } = useRole();
  const { toast } = useToast();

  const handleSignOut = async () => {
    await user?.user_metadata ? supabase.auth.signOut() : null;
    navigate('/auth');
  };
  
  const [client, setClient] = useState<ClientProfile | null>(null);
  const [questionBlocks, setQuestionBlocks] = useState<QuestionBlock[]>([]);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [responses, setResponses] = useState<Record<string, { value: string; status: 'answered' | 'skipped' | 'answer_later' | 'auto_answered' }>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [isConfirming, setIsConfirming] = useState(false);
  const [isCustomTemplate, setIsCustomTemplate] = useState(false);
  const [editingBlockId, setEditingBlockId] = useState<string | null>(null);
  const [editingQuestionId, setEditingQuestionId] = useState<string | null>(null);
  const [editBlockTitle, setEditBlockTitle] = useState('');
  const [editBlockDescription, setEditBlockDescription] = useState('');
  const [editQuestionText, setEditQuestionText] = useState('');
  
  // Debouncing refs for saving responses
  const saveTimeoutRef = useRef<Record<string, NodeJS.Timeout>>({});
  const pendingChangesRef = useRef<Record<string, { value: string; status: 'answered' | 'skipped' | 'answer_later' | 'auto_answered' }>>({});

  // Redirect if not admin
  useEffect(() => {
    if (!authLoading && !roleLoading && (!user || role !== 'admin')) {
      navigate('/admin');
    }
  }, [user, role, authLoading, roleLoading, navigate]);

  useEffect(() => {
    if (clientId && templateId && !authLoading && !roleLoading) {
      fetchClientData();
    }
  }, [clientId, templateId, authLoading, roleLoading]);

  const fetchClientData = async () => {
    if (!clientId || !templateId) return;
    
    try {
      setLoading(true);

      // Fetch client profile
      const { data: profileData, error: profileError } = await supabase
        .from('profiles')
        .select('*')
        .eq('user_id', clientId)
        .maybeSingle();

      if (profileError) throw profileError;
      setClient(profileData);

      // Check if this is a custom template (has user_id)
      const { data: templateData } = await supabase
        .from('quiz_templates')
        .select('user_id')
        .eq('id', templateId)
        .single();
      
      setIsCustomTemplate(!!templateData?.user_id);

      // First, fetch question blocks for the specific template only
      const { data: blocksData, error: blocksError } = await supabase
        .from('question_blocks')
        .select('*')
        .eq('quiz_template_id', templateId)
        .order('order_index');

      if (blocksError) throw blocksError;
      setQuestionBlocks(blocksData || []);

      if (!blocksData || blocksData.length === 0) {
        // If no blocks for this template, show empty state
        setQuestions([]);
        setResponses({});
        setLoading(false);
        return;
      }

      // Get block IDs for this specific template
      const templateBlockIds = blocksData.map(block => block.id);

      // Fetch questions for this template's blocks only
      const { data: questionsData, error: questionsError } = await supabase
        .from('questions')
        .select('*')
        .in('block_id', templateBlockIds)
        .order('order_index');

      if (questionsError) throw questionsError;
      setQuestions(questionsData || []);

      if (!questionsData || questionsData.length === 0) {
        // If no questions for this template, show empty state
        setResponses({});
        setLoading(false);
        return;
      }

      // Get question IDs for this template only
      const templateQuestionIds = questionsData.map(q => q.id);

      // Fetch user responses only for questions in this specific template
      const { data: responsesData, error: responsesError } = await supabase
        .from('user_responses')
        .select('question_id, response_value, response_status')
        .eq('user_id', clientId)
        .in('question_id', templateQuestionIds);

      if (responsesError) throw responsesError;

      // Convert responses to the format expected by components
      const responsesMap: Record<string, { value: string; status: 'answered' | 'skipped' | 'answer_later' | 'auto_answered' }> = {};
      responsesData?.forEach((response) => {
        responsesMap[response.question_id] = {
          value: response.response_value || '',
          status: response.response_status as 'answered' | 'skipped' | 'answer_later' | 'auto_answered'
        };
      });
      setResponses(responsesMap);

    } catch (error) {
      console.error('Error fetching client data:', error);
      toast({
        title: "Error",
        description: "Failed to load client data",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  // Cleanup timeouts on unmount
  useEffect(() => {
    return () => {
      Object.values(saveTimeoutRef.current).forEach(timeout => clearTimeout(timeout));
    };
  }, []);

  // Debounced save function
  const debouncedSave = useCallback(async (questionId: string, value: string, status: 'answered' | 'skipped' | 'answer_later' | 'auto_answered') => {
    if (!clientId) return;

    try {
      setSaving(true);

      // Update in database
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

      // Remove from pending changes
      delete pendingChangesRef.current[questionId];

      // Only show success message if no more pending changes
      if (Object.keys(pendingChangesRef.current).length === 0) {
        toast({
          title: "Changes saved",
          description: "All responses have been updated",
        });
      }

    } catch (error) {
      console.error('Error updating response:', error);
      toast({
        title: "Error",
        description: "Failed to update response",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  }, [clientId, toast]);

  const shouldShowQuestion = (question: Question, currentResponses: Record<string, { value: string; status: string }>) => {
    // Non-conditional questions are always visible
    if (!question.is_conditional || !question.conditional_parent_id) {
      return true;
    }

    // Conditional questions require parent to be answered
    const parentResponse = currentResponses[question.conditional_parent_id];
    if (!parentResponse || parentResponse.status !== 'answered' || !parentResponse.value) {
      return false;
    }

    // Only 'equals' operator is used for conditional questions
    const triggerValue = question.conditional_trigger_value || '';
    return parentResponse.value.trim() === triggerValue.trim();
  };

  const handleResponseChange = (questionId: string, value: string, status: 'answered' | 'skipped' | 'answer_later' | 'auto_answered') => {
    // Update local state immediately for responsiveness
    setResponses(prev => ({
      ...prev,
      [questionId]: { value, status }
    }));

    // Store pending change
    pendingChangesRef.current[questionId] = { value, status };

    // Clear existing timeout for this question
    if (saveTimeoutRef.current[questionId]) {
      clearTimeout(saveTimeoutRef.current[questionId]);
    }

    // Set new timeout for debounced save
    saveTimeoutRef.current[questionId] = setTimeout(() => {
      debouncedSave(questionId, value, status);
      delete saveTimeoutRef.current[questionId];
    }, 1000); // Save after 1 second of inactivity
  };

  const handleAddBlock = async () => {
    if (!templateId) return;
    
    try {
      const newOrderIndex = questionBlocks.length;
      const { data, error } = await supabase
        .from('question_blocks')
        .insert({
          quiz_template_id: templateId,
          title: 'New Block',
          description: null,
          order_index: newOrderIndex,
          is_basic_block: false
        })
        .select()
        .single();

      if (error) throw error;
      
      setQuestionBlocks([...questionBlocks, data]);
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
      
      setQuestionBlocks(questionBlocks.filter(b => b.id !== blockId));
      setQuestions(questions.filter(q => q.block_id !== blockId));
      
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

  const handleStartEditBlock = (block: QuestionBlock) => {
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
      
      setQuestionBlocks(questionBlocks.map(b => 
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

  const handleAddQuestion = async (blockId: string) => {
    try {
      const blockQuestions = questions.filter(q => q.block_id === blockId);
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
      
      setQuestions([...questions, data]);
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
      
      setQuestions(questions.filter(q => q.id !== questionId));
      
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

  const handleStartEditQuestion = (question: Question) => {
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
      
      setQuestions(questions.map(q => 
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

  const generatePDF = () => {
    const doc = new jsPDF();
    const pageWidth = doc.internal.pageSize.width;
    const pageHeight = doc.internal.pageSize.height;
    const margin = 20;
    let yPosition = margin;
    
    // Title
    doc.setFontSize(18);
    doc.setFont(undefined, 'bold');
    doc.text('Client Quiz Responses', pageWidth / 2, yPosition, { align: 'center' });
    yPosition += 15;
    
    // Client Info Section
    doc.setFontSize(14);
    doc.setFont(undefined, 'bold');
    doc.text('Client Information', margin, yPosition);
    yPosition += 8;
    
    // Client info details
    doc.setFontSize(10);
    doc.setFont(undefined, 'normal');
    doc.text(`Name: ${client?.full_name || 'No name'}`, margin, yPosition);
    yPosition += 5;
    doc.text(`Email: ${client?.email || 'No email'}`, margin, yPosition);
    yPosition += 5;
    doc.text(`Company: ${client?.company_name || 'No company'}`, margin, yPosition);
    yPosition += 5;
    doc.text(`Date: ${new Date().toLocaleDateString()}`, margin, yPosition);
    yPosition += 15;
    
    // Questions and answers
    questionBlocks.forEach((block, blockIndex) => {
      const allBlockQuestions = questions.filter(q => q.block_id === block.id);
      // Filter to only include visible questions based on conditional logic
      const blockQuestions = allBlockQuestions.filter(q => shouldShowQuestion(q, responses));
      
      // Check if we need a new page for block title
      if (yPosition > pageHeight - 50) {
        doc.addPage();
        yPosition = margin;
      }
      
      // Block title
      doc.setFontSize(14);
      doc.setFont(undefined, 'bold');
      doc.text(`${blockIndex + 1}. ${block.title}`, margin, yPosition);
      yPosition += 8;
      
      if (block.description) {
        doc.setFontSize(10);
        doc.setFont(undefined, 'normal');
        const splitDescription = doc.splitTextToSize(block.description, pageWidth - 2 * margin);
        doc.text(splitDescription, margin, yPosition);
        yPosition += splitDescription.length * 4 + 5;
      }
      
      blockQuestions.forEach((question, questionIndex) => {
        // Skip conditional questions that shouldn't be shown
        if (!shouldShowQuestion(question, responses)) {
          return;
        }

        // Check if we need a new page
        if (yPosition > pageHeight - 25) {
          doc.addPage();
          yPosition = margin;
        }
        
        const response = responses[question.id];
        const answerText = response?.value || '[No answer provided]';
        
        // Question text (bold)
        doc.setFontSize(10);
        doc.setFont(undefined, 'bold');
        const questionLabel = `${question.question_text}:`;
        doc.text(questionLabel, margin + 5, yPosition);
        yPosition += 5;
        
        // Answer text (normal) - on next line with indentation
        doc.setFont(undefined, 'normal');
        const answerStartX = margin + 10; // Indented answer
        const availableWidth = pageWidth - answerStartX - margin;
        
        const splitAnswer = doc.splitTextToSize(answerText, availableWidth);
        doc.text(splitAnswer, answerStartX, yPosition);
        yPosition += Math.max(splitAnswer.length * 4, 4) + 3;
      });
      
      yPosition += 8;
    });
    
    // Save the PDF
    const fileName = `${client?.full_name || 'Client'}_Quiz_Responses_${new Date().toISOString().split('T')[0]}.pdf`;
    doc.save(fileName);
    
    toast({
      title: "PDF Generated",
      description: "Client responses have been exported to PDF",
    });
  };

  const handleConfirm = async () => {
    if (!clientId) return;

    setIsConfirming(true);

    try {
      // Build the JSON structure for quiz answers - basic blocks first, then additional blocks
      const basicBlocks = questionBlocks.filter(block => block.is_basic_block);
      const additionalBlocks = questionBlocks.filter(block => !block.is_basic_block);
      
      // Process blocks in order: basic first, then additional
      const orderedBlocks = [...basicBlocks, ...additionalBlocks];
      
      const categories = orderedBlocks.map(block => {
        const allBlockQuestions = questions.filter(q => q.block_id === block.id);
        // Filter to only include visible questions based on conditional logic
        const blockQuestions = allBlockQuestions.filter(q => shouldShowQuestion(q, responses));
        const answers = blockQuestions.map(question => ({
          question: question.question_text,
          answer: responses[question.id]?.value || ""
        }));

        return {
          name: block.title,
          answers
        };
      });

      // Fetch additional data needed for the request
      let industryName = '';
      let quizName = '';

      // Fetch client profile with industry info
      const { data: fullProfile } = await supabase
        .from('profiles')
        .select('industry_id')
        .eq('user_id', clientId)
        .single();

      // Fetch industry name if industry_id exists
      if (fullProfile?.industry_id) {
        const { data: industryData } = await supabase
          .from('industries')
          .select('name')
          .eq('id', fullProfile.industry_id)
          .single();
        industryName = industryData?.name || '';
      }

      // Fetch quiz template name and basic status
      let isBasicQuiz = false;
      if (templateId) {
        const { data: templateData } = await supabase
          .from('quiz_templates')
          .select('name, is_basic_template')
          .eq('id', templateId)
          .single();
        quizName = templateData?.name || '';
        isBasicQuiz = templateData?.is_basic_template || false;
      }

      const requestData = {
        categories,
        industry: industryName,
        email: client?.email || '',
        companyName: client?.company_name || '',
        quizName,
        customerId: client?.user_id || clientId,
        quizId: templateId,
        isBasicQuiz
      };

      // Call existing Edge Function to generate the prompt
      const { data: result, error: functionError } = await supabase.functions.invoke('generatePrompt', {
        body: requestData
      });

      if (functionError) {
        console.error('Edge function error:', functionError);
        throw new Error(`Edge function error: ${functionError.message}`);
      }

      // Try to extract the generated prompt from the response
      let generated = '';
      try {
        generated = result?.generatedPrompt || result?.body?.prompt || result?.prompt || '';
      } catch (e) {
        console.warn('Could not parse prompt from response, proceeding without it');
      }

      // Persist confirmation to template_confirmations (authoritative source)
      if (!templateId) {
        throw new Error('Missing templateId for confirmation');
      }

      const placeholderMock = 'Auto-generated via Template Review confirmation';

      // Calculate stats for quiz completion - only count visible questions
      const visibleQuestions = questions.filter(q => shouldShowQuestion(q, responses));
      const totalQuestions = visibleQuestions.length;
      const answeredQuestions = visibleQuestions.filter(q => {
        const response = responses[q.id];
        return response && response.status === 'answered' && response.value.trim() !== '';
      }).length;

      // Check if quiz completion already exists
      const { data: existingCompletion } = await supabase
        .from('quiz_completions')
        .select('id')
        .eq('user_id', clientId)
        .eq('template_id', templateId)
        .maybeSingle();

      // Create or update quiz completion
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
            template_id: templateId,
            total_questions: totalQuestions,
            answered_questions: answeredQuestions
          });
      }

      // Upsert-like behavior for template confirmation
      const { data: existingConfirmation } = await supabase
        .from('template_confirmations')
        .select('id')
        .eq('user_id', clientId)
        .eq('template_id', templateId)
        .maybeSingle();

      if (existingConfirmation?.id) {
        await supabase
          .from('template_confirmations')
          .update({
            prompt_mock: placeholderMock,
            generated_prompt: generated || 'Generated',
            confirmed_by: user?.id || null
          })
          .eq('id', existingConfirmation.id);
      } else {
        await supabase
          .from('template_confirmations')
          .insert({
            user_id: clientId,
            template_id: templateId,
            confirmed_by: user?.id || null,
            prompt_mock: placeholderMock,
            generated_prompt: generated || 'Generated'
          });
      }
      
      toast({
        title: 'Success',
        description: 'Quiz confirmed and saved successfully',
      });

      // Navigate back to client review
      navigate(`/admin/client/${clientId}`);
      
    } catch (error) {
      console.error('Error submitting quiz answers:', error);
      toast({
        title: 'Error',
        description: 'Failed to submit quiz answers. Please try again.',
        variant: 'destructive',
      });
    } finally {
      setIsConfirming(false);
    }
  };

  if (authLoading || roleLoading || loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-16 w-16 border-b-2 border-primary mx-auto mb-4"></div>
          <p className="text-muted-foreground">Loading quiz data...</p>
        </div>
      </div>
    );
  }

  if (!user || role !== 'admin' || !client) {
    return null;
  }

  const totalQuestions = questions.length;
  const answeredCount = Object.values(responses).filter(r => r.status === 'answered' && r.value.trim()).length;
  const completionPercentage = totalQuestions > 0 ? Math.round((answeredCount / totalQuestions) * 100) : 0;

  return (
    <div className="min-h-screen bg-background">
      {/* Full page loader overlay */}
      {isConfirming && (
        <div className="fixed inset-0 bg-background/80 backdrop-blur-sm flex items-center justify-center z-50">
          <div className="text-center">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto mb-4"></div>
            <p className="text-lg font-medium text-foreground">Submitting Quiz Answers...</p>
            <p className="text-sm text-muted-foreground">This may take a moment</p>
          </div>
        </div>
      )}

      {/* Header */}
      <header className="border-b border-border bg-card">
        <div className="container mx-auto px-4 py-4">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-4">
              <Button variant="outline" onClick={() => navigate(`/admin/client/${clientId}`)}>
                <ArrowLeft className="w-4 h-4 mr-2" />
                Back to Client
              </Button>
              <h1 className="text-2xl font-bold text-foreground">Quiz Review</h1>
              <Badge variant="destructive" className="hover:bg-destructive pointer-events-none">Admin</Badge>
            </div>
            <Button variant="outline" onClick={handleSignOut}>
              <LogOut className="w-4 h-4 mr-2" />
              Sign Out
            </Button>
          </div>
          
          {/* Client Info */}
          <Card>
            <CardContent className="pt-6">
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="flex items-center gap-2">
                  <User className="h-4 w-4 text-muted-foreground" />
                  <div>
                    <p className="text-sm text-muted-foreground">Name</p>
                    <p className="font-medium">{client.full_name || 'No name'}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Mail className="h-4 w-4 text-muted-foreground" />
                  <div>
                    <p className="text-sm text-muted-foreground">Email</p>
                    <p className="font-medium">{client.email || 'No email'}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Building className="h-4 w-4 text-muted-foreground" />
                  <div>
                    <p className="text-sm text-muted-foreground">Company</p>
                    <p className="font-medium">{client.company_name || 'No company'}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Calendar className="h-4 w-4 text-muted-foreground" />
                  <div>
                    <p className="text-sm text-muted-foreground">Joined</p>
                    <p className="font-medium">{new Date(client.created_at).toLocaleDateString()}</p>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </header>

      <main className="container mx-auto px-4 py-8">
        {/* Question Blocks */}
        <div className="space-y-8">
          {questionBlocks.map((block, blockIndex) => {
            const allBlockQuestions = questions.filter(q => q.block_id === block.id);
            // Filter to only show visible questions based on conditional logic
            const blockQuestions = allBlockQuestions.filter(q => shouldShowQuestion(q, responses));
            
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
                    {isCustomTemplate && editingBlockId !== block.id && (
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
                  {blockQuestions.map((question, questionIndex) => (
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
                      <QuestionField
                        question={question}
                        value={responses[question.id]?.value || ''}
                        status={responses[question.id]?.status || 'answered'}
                        onChange={(value, status) => handleResponseChange(question.id, value, status)}
                        userId={clientId}
                        showEditButtons={isCustomTemplate && editingQuestionId !== question.id}
                        onEdit={() => handleStartEditQuestion(question)}
                        onDelete={() => handleDeleteQuestion(question.id)}
                        hideQuestionText={editingQuestionId === question.id}
                      />
                      {questionIndex < blockQuestions.length - 1 && (
                        <Separator className="mt-6" />
                      )}
                    </div>
                  ))}
                  
                  {/* Add Question Button - only for custom templates */}
                  {isCustomTemplate && (
                    <div className="flex justify-center">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleAddQuestion(block.id)}
                      >
                        <Plus className="w-4 h-4 mr-2" />
                        Add Question
                      </Button>
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>

        {/* Add Block Button - only for custom templates */}
        {isCustomTemplate && (
          <div className="mt-6 flex justify-center">
            <Button onClick={handleAddBlock} variant="outline">
              <Plus className="w-4 h-4 mr-2" />
              Add Block
            </Button>
          </div>
        )}

        {questionBlocks.length === 0 && (
          <Card>
            <CardContent className="text-center py-8">
              <p className="text-muted-foreground">No questions available.</p>
            </CardContent>
          </Card>
        )}

        {/* Action Buttons */}
        {questionBlocks.length > 0 && (
          <div className="flex justify-center gap-4 mt-8">
            <Dialog>
              <DialogTrigger asChild>
                <Button 
                  variant="outline"
                  size="lg" 
                  className="px-8"
                >
                  <FileText className="w-4 h-4 mr-2" />
                  View Responses
                </Button>
              </DialogTrigger>
              <DialogContent className="max-w-4xl max-h-[80vh] overflow-y-auto">
                <DialogHeader>
                  <DialogTitle>Client Quiz Responses</DialogTitle>
                </DialogHeader>
                <div className="space-y-6">
                  {/* Client Info Summary */}
                  <div className="bg-muted p-4 rounded-lg">
                    <h3 className="font-semibold mb-2">Client Information</h3>
                    <div className="grid grid-cols-2 gap-2 text-sm">
                      <div><strong>Name:</strong> {client?.full_name || 'No name'}</div>
                      <div><strong>Email:</strong> {client?.email || 'No email'}</div>
                      <div><strong>Company:</strong> {client?.company_name || 'No company'}</div>
                      <div><strong>Date:</strong> {new Date().toLocaleDateString()}</div>
                    </div>
                  </div>

                  {/* Q&A Content */}
                  <div className="space-y-6">
                    {questionBlocks.map((block, blockIndex) => {
                      const allBlockQuestions = questions.filter(q => q.block_id === block.id);
                      // Filter to only show visible questions based on conditional logic
                      const blockQuestions = allBlockQuestions.filter(q => shouldShowQuestion(q, responses));
                      
                      return (
                        <div key={block.id} className="border rounded-lg p-4">
                          <h3 className="text-lg font-semibold mb-2">
                            {blockIndex + 1}. {block.title}
                          </h3>
                          {block.description && (
                            <p className="text-muted-foreground mb-4">{block.description}</p>
                          )}
                          
                          <div className="space-y-4">
                            {blockQuestions.map((question, questionIndex) => {
                              const response = responses[question.id];
                              const answerText = response?.value || '[No answer provided]';
                              
                              return (
                                <div key={question.id} className="border-l-2 border-primary/20 pl-4">
                                  <div className="text-sm mb-1">
                                    <strong>{question.question_text}:</strong> {answerText}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* PDF Export Button */}
                  <div className="flex justify-center pt-4 border-t">
                    <Button onClick={generatePDF} className="px-8">
                      <FileText className="w-4 h-4 mr-2" />
                      Export as PDF
                    </Button>
                  </div>
                </div>
              </DialogContent>
            </Dialog>
            
            <Button 
              size="lg" 
              onClick={handleConfirm}
              className="px-8"
              disabled={isConfirming}
            >
              {isConfirming ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Submitting...
                </>
              ) : (
                'Confirm'
              )}
            </Button>
          </div>
        )}
      </main>
    </div>
  );
};

export default TemplateReview;