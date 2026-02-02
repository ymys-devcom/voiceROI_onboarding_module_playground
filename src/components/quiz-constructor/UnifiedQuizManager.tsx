import { useState, useEffect, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Calendar } from '@/components/ui/calendar';
import { format } from 'date-fns';
import type { DateRange } from 'react-day-picker';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { Plus, Trash2, Edit3, Save, GripVertical, FileText, ArrowLeft, Loader2, Search, Filter, X, ChevronLeft, ChevronRight, Calendar as CalendarIcon, Copy } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

interface QuizTemplate {
  id: string;
  name: string;
  description: string;
  is_basic_template: boolean;
  is_active: boolean;
  created_at: string;
}

interface QuestionBlock {
  id?: string;
  title: string;
  description: string;
  order_index: number;
  quiz_template_id: string;
  is_basic_block: boolean;
}

interface Question {
  id?: string;
  block_id: string;
  question_text: string;
  question_type: string;
  options: any;
  is_required: boolean;
  order_index: number;
  accepts_documents?: boolean;
  validation_type?: string;
  is_conditional?: boolean;
  conditional_parent_id?: string;
  conditional_trigger_value?: string;
  conditional_trigger_operator?: 'equals' | 'contains' | 'not_equals' | 'any_of';
}

type ViewMode = 'list' | 'builder';

const UnifiedQuizManager = () => {
  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const [templates, setTemplates] = useState<QuizTemplate[]>([]);
  const [selectedTemplate, setSelectedTemplate] = useState<QuizTemplate | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const autoSaveTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const skipNextQuizFetchRef = useRef<boolean>(false);

  // Search and filter states
  const [nameSearch, setNameSearch] = useState('');
  const [typeFilters, setTypeFilters] = useState<string[]>([]);
  const [statusFilters, setStatusFilters] = useState<string[]>([]);
  const [dateRange, setDateRange] = useState<DateRange | undefined>();
  
  // Pagination states
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);

  // Template form data
  const [templateForm, setTemplateForm] = useState({
    name: '',
    description: '',
    is_basic_template: false,
    is_active: true,
  });

  // Quiz builder data
  const [blocks, setBlocks] = useState<QuestionBlock[]>([]);
  const [questions, setQuestions] = useState<Record<string, Question[]>>({});

  // Helper functions to convert between UI and DB representations
  const getUIQuestionType = (dbQuestionType: string, validationType?: string): string => {
    if (dbQuestionType === 'text') {
      if (validationType === 'email') return 'email';
      if (validationType === 'phone_number') return 'phone';
      if (validationType === 'digits_only') return 'digits';
      return 'text';
    }
    return dbQuestionType;
  };

  const getDBQuestionType = (uiType: string): { question_type: string; validation_type?: string } => {
    switch (uiType) {
      case 'email':
        return { question_type: 'text', validation_type: 'email' };
      case 'phone':
        return { question_type: 'text', validation_type: 'phone_number' };
      case 'digits':
        return { question_type: 'text', validation_type: 'digits_only' };
      case 'text':
        return { question_type: 'text', validation_type: 'free_text' };
      default:
        return { question_type: uiType };
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  useEffect(() => {
    if (selectedTemplate) {
      if (skipNextQuizFetchRef.current) {
        // Skip one fetch triggered by selectedTemplate change (e.g., after create)
        skipNextQuizFetchRef.current = false;
        return;
      }
      fetchQuizData();
    }
  }, [selectedTemplate]);

  const fetchData = async () => {
    try {
      // Fetch templates - exclude user-specific templates created from transcripts
      const { data: templatesData, error: templatesError } = await supabase
        .from('quiz_templates')
        .select('*')
        .is('user_id', null)
        .order('created_at', { ascending: false });

      if (templatesError) throw templatesError;

      setTemplates(templatesData || []);
    } catch (error) {
      console.error('Error fetching data:', error);
      toast.error('Failed to load data');
    } finally {
      setLoading(false);
    }
  };

  const fetchQuizData = async () => {
    if (!selectedTemplate) return;

    try {
      setLoading(true);
      
      // Fetch blocks for selected template
      const { data: blocksData, error: blocksError } = await supabase
        .from('question_blocks')
        .select('*')
        .eq('quiz_template_id', selectedTemplate.id)
        .order('order_index');

      if (blocksError) throw blocksError;

      // Fetch questions for all blocks
      const { data: questionsData, error: questionsError } = await supabase
        .from('questions')
        .select('*')
        .in('block_id', (blocksData || []).map(b => b.id))
        .order('order_index');

      if (questionsError) throw questionsError;

      // Group questions by block_id and convert to UI format
      const groupedQuestions: Record<string, Question[]> = {};
      console.log('Loading questions from database:', questionsData?.length || 0);
      
      questionsData?.forEach(q => {
        if (!groupedQuestions[q.block_id]) {
          groupedQuestions[q.block_id] = [];
        }
        const uiQuestionType = getUIQuestionType(q.question_type as string, q.validation_type);
        console.log(`  Loaded question: ${q.question_text?.substring(0, 30)}... type=${q.question_type}, validation=${q.validation_type} -> UI type=${uiQuestionType}`);
        
        const { validation_type, ...questionWithoutValidationType } = q;
        groupedQuestions[q.block_id].push({
          ...questionWithoutValidationType,
          question_type: uiQuestionType,
        } as Question);
      });

      console.log('Grouped questions by block:', Object.keys(groupedQuestions).map(blockId => `${blockId}: ${groupedQuestions[blockId].length} questions`));
      setBlocks(blocksData || []);
      setQuestions(groupedQuestions);
    } catch (error) {
      console.error('Error fetching quiz data:', error);
      toast.error('Failed to load quiz data');
    } finally {
      setLoading(false);
    }
  };

  const handleCreateTemplate = () => {
    setSelectedTemplate(null);
    setTemplateForm({
      name: '',
      description: '',
      is_basic_template: false,
      is_active: true,
    });
    setBlocks([]);
    setQuestions({});
    setViewMode('builder');
  };

  const handleEditTemplate = (template: QuizTemplate) => {
    setSelectedTemplate(template);
    setTemplateForm({
      name: template.name,
      description: template.description || '',
      is_basic_template: template.is_basic_template,
      is_active: template.is_active,
    });
    setViewMode('builder');
  };

  const handleDeleteTemplate = async (id: string) => {
    if (!confirm('Are you sure you want to delete this quiz template?')) return;
    
    try {
      const { error } = await supabase
        .from('quiz_templates')
        .delete()
        .eq('id', id);
      
      if (error) throw error;
      toast.success('Quiz template deleted successfully');
      fetchData();
    } catch (error) {
      console.error('Error deleting template:', error);
      toast.error('Failed to delete quiz template');
    }
  };

  const handleDuplicateTemplate = async (template: QuizTemplate) => {
    try {
      setLoading(true);
      
      // Create duplicate template
      const { data: newTemplate, error: templateError } = await supabase
        .from('quiz_templates')
        .insert([{
          name: `${template.name} (Copy)`,
          description: template.description,
          is_basic_template: template.is_basic_template,
          is_active: false, // Set to inactive by default
        }])
        .select()
        .single();
      
      if (templateError) throw templateError;
      
      // Fetch all blocks from original template
      const { data: originalBlocks, error: blocksError } = await supabase
        .from('question_blocks')
        .select('*')
        .eq('quiz_template_id', template.id)
        .order('order_index');
      
      if (blocksError) throw blocksError;
      
      if (originalBlocks && originalBlocks.length > 0) {
        // Create new blocks for duplicated template
        const newBlocks = originalBlocks.map(block => ({
          title: block.title,
          description: block.description,
          order_index: block.order_index,
          quiz_template_id: newTemplate.id,
          is_basic_block: block.is_basic_block,
        }));
        
        const { data: createdBlocks, error: createBlocksError } = await supabase
          .from('question_blocks')
          .insert(newBlocks)
          .select();
        
        if (createBlocksError) throw createBlocksError;
        
        // Create a mapping from old block IDs to new block IDs
        const blockIdMap: Record<string, string> = {};
        originalBlocks.forEach((oldBlock, index) => {
          blockIdMap[oldBlock.id] = createdBlocks[index].id;
        });
        
        // Fetch all questions from original blocks
        const { data: originalQuestions, error: questionsError } = await supabase
          .from('questions')
          .select('*')
          .in('block_id', originalBlocks.map(b => b.id))
          .order('order_index');
        
        if (questionsError) throw questionsError;
        
        if (originalQuestions && originalQuestions.length > 0) {
          // First pass: Create new questions without conditional_parent_id
          const newQuestions = originalQuestions.map(question => ({
            block_id: blockIdMap[question.block_id],
            question_text: question.question_text,
            question_type: question.question_type,
            options: question.options,
            is_required: question.is_required,
            order_index: question.order_index,
            validation_type: question.validation_type,
            accepts_documents: (question as any).accepts_documents || false,
            is_conditional: (question as any).is_conditional || false,
            conditional_trigger_value: (question as any).conditional_trigger_value || null,
            conditional_trigger_operator: (question as any).conditional_trigger_operator || 'equals',
          }));
          
          const { data: createdQuestions, error: createQuestionsError } = await supabase
            .from('questions')
            .insert(newQuestions)
            .select();
          
          if (createQuestionsError) throw createQuestionsError;
          
          // Create a mapping from old question IDs to new question IDs
          const questionIdMap: Record<string, string> = {};
          originalQuestions.forEach((oldQuestion, index) => {
            if (createdQuestions && createdQuestions[index]) {
              questionIdMap[oldQuestion.id] = createdQuestions[index].id;
            }
          });
          
          // Second pass: Update conditional_parent_id references
          const questionsToUpdate = createdQuestions?.filter((q, index) => {
            const originalQuestion = originalQuestions[index];
            return originalQuestion.conditional_parent_id && questionIdMap[originalQuestion.conditional_parent_id];
          }).map((q, index) => {
            const originalQuestion = originalQuestions[index];
            return {
              id: q.id,
              conditional_parent_id: questionIdMap[originalQuestion.conditional_parent_id],
            };
          });
          
          if (questionsToUpdate && questionsToUpdate.length > 0) {
            for (const update of questionsToUpdate) {
              await supabase
                .from('questions')
                .update({ conditional_parent_id: update.conditional_parent_id })
                .eq('id', update.id);
            }
          }
        }
      }
      
      toast.success('Quiz template duplicated successfully');
      fetchData();
    } catch (error) {
      console.error('Error duplicating template:', error);
      toast.error('Failed to duplicate quiz template');
    } finally {
      setLoading(false);
    }
  };

  const saveTemplate = async () => {
    try {
      const templateData = {
        ...templateForm,
      };

      let templateId: string;

      if (selectedTemplate) {
        // Update existing template
        const { error } = await supabase
          .from('quiz_templates')
          .update(templateData)
          .eq('id', selectedTemplate.id);
        
        if (error) throw error;
        templateId = selectedTemplate.id;
        toast.success('Quiz template updated successfully');
      } else {
        // Create new template
        const { data, error } = await supabase
          .from('quiz_templates')
          .insert([templateData])
          .select()
          .single();
        
        if (error) throw error;
        templateId = data.id;
        skipNextQuizFetchRef.current = true;
        setSelectedTemplate(data);
        toast.success('Quiz template created successfully');
      }

      // Update all blocks to have the correct template ID
      const updatedBlocks = blocks.map(block => ({
        ...block,
        quiz_template_id: templateId,
      }));
      setBlocks(updatedBlocks);

      return templateId;

    } catch (error) {
      console.error('Error saving template:', error);
      toast.error('Failed to save quiz template');
      throw error;
    }
  };

  // Quiz builder functions
  const addBlock = () => {
    const newBlock: QuestionBlock = {
      title: 'New Block',
      description: '',
      order_index: blocks.length,
      quiz_template_id: selectedTemplate?.id || '',
      is_basic_block: false,
    };
    setBlocks([...blocks, newBlock]);
  };

  const updateBlock = (index: number, field: keyof QuestionBlock, value: any) => {
    const updatedBlocks = [...blocks];
    updatedBlocks[index] = { ...updatedBlocks[index], [field]: value };
    setBlocks(updatedBlocks);
  };

  const deleteBlock = (index: number) => {
    const blockToDelete = blocks[index];
    if (blockToDelete.id && blockToDelete.is_basic_block) {
      toast.error('Cannot delete required blocks');
      return;
    }
    
    const updatedBlocks = blocks.filter((_, i) => i !== index);
    setBlocks(updatedBlocks);
    
    // Remove questions for this block
    if (blockToDelete.id) {
      const { [blockToDelete.id]: removed, ...remainingQuestions } = questions;
      setQuestions(remainingQuestions);
    }
  };

  const autoSaveQuiz = async () => {
    if (!selectedTemplate) return;

    try {
      const templateId = selectedTemplate.id;
      
      // Save blocks
      for (let i = 0; i < blocks.length; i++) {
        const block = blocks[i];
        block.order_index = i;
        block.quiz_template_id = templateId;

        if (block.id) {
          await supabase
            .from('question_blocks')
            .update({
              title: block.title,
              description: block.description,
              order_index: block.order_index,
            })
            .eq('id', block.id);
        } else {
          const { data, error } = await supabase
            .from('question_blocks')
            .insert([{
              title: block.title,
              description: block.description,
              order_index: block.order_index,
              quiz_template_id: block.quiz_template_id,
              is_basic_block: block.is_basic_block,
            }])
            .select()
            .single();
          
          if (!error && data) {
            blocks[i].id = data.id;
            const tempBlockId = `temp-${i}`;
            if (questions[tempBlockId]) {
              questions[data.id] = questions[tempBlockId].map(q => ({ ...q, block_id: data.id }));
              delete questions[tempBlockId];
            }
          }
        }
      }

      // Get all current question IDs in state
      const currentQuestionIds = Object.values(questions)
        .flat()
        .filter(q => q.id)
        .map(q => q.id);

      // Get all existing question IDs from database for this template
      const { data: existingQuestions } = await supabase
        .from('questions')
        .select('id')
        .in('block_id', blocks.filter(b => b.id).map(b => b.id!));

      // Delete questions that are in database but not in current state
      if (existingQuestions && existingQuestions.length > 0) {
        const questionsToDelete = existingQuestions
          .filter(q => !currentQuestionIds.includes(q.id))
          .map(q => q.id);

        if (questionsToDelete.length > 0) {
          await supabase
            .from('questions')
            .delete()
            .in('id', questionsToDelete);
        }
      }

      // Create a mapping for temporary IDs to real IDs
      const idMapping: Record<string, string> = {};

      // First pass: Save all non-conditional questions to get their IDs
      for (const blockId in questions) {
        const blockQuestions = questions[blockId];
        for (let i = 0; i < blockQuestions.length; i++) {
          const question = blockQuestions[i];
          question.order_index = i;

          // Skip conditional questions in first pass
          if (question.is_conditional) continue;

          const dbTypes = getDBQuestionType(question.question_type);

          if (question.id) {
            await supabase
              .from('questions')
              .update({
                question_text: question.question_text,
                question_type: dbTypes.question_type,
                options: question.options,
                is_required: question.is_required,
                order_index: question.order_index,
                validation_type: dbTypes.validation_type || 'free_text',
                accepts_documents: question.accepts_documents || false,
                is_conditional: false,
                conditional_parent_id: null,
                conditional_trigger_value: null,
                conditional_trigger_operator: 'equals',
              })
              .eq('id', question.id);
          } else {
            const tempId = `${blockId}-${i}`;
            const { data, error } = await supabase
              .from('questions')
              .insert([{
                block_id: question.block_id,
                question_text: question.question_text,
                question_type: dbTypes.question_type,
                options: question.options,
                is_required: question.is_required,
                order_index: question.order_index,
                validation_type: dbTypes.validation_type || 'free_text',
                accepts_documents: question.accepts_documents || false,
                is_conditional: false,
                conditional_parent_id: null,
                conditional_trigger_value: null,
                conditional_trigger_operator: 'equals',
              }])
              .select()
              .single();
            
            if (!error && data) {
              blockQuestions[i].id = data.id;
              idMapping[tempId] = data.id;
            }
          }
        }
      }

      // Second pass: Save conditional questions with correct parent IDs
      for (const blockId in questions) {
        const blockQuestions = questions[blockId];
        for (let i = 0; i < blockQuestions.length; i++) {
          const question = blockQuestions[i];

          // Only process conditional questions
          if (!question.is_conditional) continue;

          const dbTypes = getDBQuestionType(question.question_type);

          // Map parent ID if it was a temp ID
          let parentId = question.conditional_parent_id;
          if (parentId && !parentId.includes('-')) {
            // Already a real UUID, keep it
          } else if (parentId) {
            // It might be a temp ID, check mapping
            parentId = idMapping[parentId] || parentId;
          }

          if (question.id) {
            await supabase
              .from('questions')
              .update({
                question_text: question.question_text,
                question_type: dbTypes.question_type,
                options: question.options,
                is_required: question.is_required,
                order_index: question.order_index,
                validation_type: dbTypes.validation_type || 'free_text',
                accepts_documents: question.accepts_documents || false,
                is_conditional: question.is_conditional || false,
                conditional_parent_id: parentId || null,
                conditional_trigger_value: question.conditional_trigger_value || null,
                conditional_trigger_operator: question.conditional_trigger_operator || 'equals',
              })
              .eq('id', question.id);
          } else {
            const { data, error } = await supabase
              .from('questions')
              .insert([{
                block_id: question.block_id,
                question_text: question.question_text,
                question_type: dbTypes.question_type,
                options: question.options,
                is_required: question.is_required,
                order_index: question.order_index,
                validation_type: dbTypes.validation_type || 'free_text',
                accepts_documents: question.accepts_documents || false,
                is_conditional: question.is_conditional || false,
                conditional_parent_id: parentId || null,
                conditional_trigger_value: question.conditional_trigger_value || null,
                conditional_trigger_operator: question.conditional_trigger_operator || 'equals',
              }])
              .select()
              .single();
            
            if (!error && data) {
              blockQuestions[i].id = data.id;
            }
          }
        }
      }
      // Force UI update after auto-save to reflect assigned IDs
      setBlocks([...blocks]);
      setQuestions({ ...questions });
    } catch (error) {
      console.error('Auto-save error:', error);
    }
  };

  const addQuestion = (blockIndex: number) => {
    const block = blocks[blockIndex];
    const blockId = block.id || `temp-${blockIndex}`;
    
    const newQuestion: Question = {
      block_id: blockId,
      question_text: 'New Question',
      question_type: 'text',
      options: null,
      is_required: true,
      order_index: (questions[blockId] || []).length,
      accepts_documents: false,
    };

    setQuestions({
      ...questions,
      [blockId]: [...(questions[blockId] || []), newQuestion],
    });

    // Auto-save after adding question
    if (autoSaveTimeoutRef.current) clearTimeout(autoSaveTimeoutRef.current);
    autoSaveTimeoutRef.current = setTimeout(() => autoSaveQuiz(), 500);
  };

  const updateQuestion = (blockId: string, questionIndex: number, field: keyof Question, value: any) => {
    const updatedQuestions = { ...questions };
    if (!updatedQuestions[blockId]) updatedQuestions[blockId] = [];
    
    updatedQuestions[blockId][questionIndex] = {
      ...updatedQuestions[blockId][questionIndex],
      [field]: value,
    };

    // Handle options for radio and select types
    if (field === 'question_type') {
      if (value === 'radio' || value === 'select') {
        updatedQuestions[blockId][questionIndex].options = ['Option 1', 'Option 2'];
      } else {
        updatedQuestions[blockId][questionIndex].options = null;
      }
    }

    setQuestions(updatedQuestions);

    // Auto-save after updating question
    if (autoSaveTimeoutRef.current) clearTimeout(autoSaveTimeoutRef.current);
    autoSaveTimeoutRef.current = setTimeout(() => autoSaveQuiz(), 500);
  };

  const updateQuestionOptions = (blockId: string, questionIndex: number, options: string[]) => {
    const updatedQuestions = { ...questions };
    updatedQuestions[blockId][questionIndex].options = options;
    setQuestions(updatedQuestions);

    // Auto-save after updating options
    if (autoSaveTimeoutRef.current) clearTimeout(autoSaveTimeoutRef.current);
    autoSaveTimeoutRef.current = setTimeout(() => autoSaveQuiz(), 500);
  };

  const deleteQuestion = (blockId: string, questionIndex: number) => {
    const updatedQuestions = { ...questions };
    updatedQuestions[blockId] = updatedQuestions[blockId].filter((_, i) => i !== questionIndex);
    setQuestions(updatedQuestions);

    // Auto-save after deleting question
    if (autoSaveTimeoutRef.current) clearTimeout(autoSaveTimeoutRef.current);
    autoSaveTimeoutRef.current = setTimeout(() => autoSaveQuiz(), 500);
  };

  const saveQuiz = async () => {
    if (!selectedTemplate && !templateForm.name) {
      toast.error('Please provide a template name');
      return;
    }

    // Clear any pending auto-save to prevent conflicts
    if (autoSaveTimeoutRef.current) {
      clearTimeout(autoSaveTimeoutRef.current);
      autoSaveTimeoutRef.current = null;
    }

    setSaving(true);
    try {
      // First save the template if it's new or updated
      const templateId = await saveTemplate();
      
      if (!templateId) return;

      // Save blocks
      for (let i = 0; i < blocks.length; i++) {
        const block = blocks[i];
        block.order_index = i;
        block.quiz_template_id = templateId;

        if (block.id) {
          // Update existing block
          const { error } = await supabase
            .from('question_blocks')
            .update({
              title: block.title,
              description: block.description,
              order_index: block.order_index,
            })
            .eq('id', block.id);
          
          if (error) throw error;
        } else {
          // Create new block
          const { data, error } = await supabase
            .from('question_blocks')
            .insert([{
              title: block.title,
              description: block.description,
              order_index: block.order_index,
              quiz_template_id: block.quiz_template_id,
              is_basic_block: block.is_basic_block,
            }])
            .select()
            .single();
          
          if (error) throw error;
          
          // Update block with new ID and update questions
          blocks[i].id = data.id;
          const tempBlockId = `temp-${i}`;
          if (questions[tempBlockId]) {
            questions[data.id] = questions[tempBlockId].map(q => ({ ...q, block_id: data.id }));
            delete questions[tempBlockId];
          }
        }
      }

      // Get all current question IDs in state
      const currentQuestionIds = Object.values(questions)
        .flat()
        .filter(q => q.id)
        .map(q => q.id);

      // Get all existing question IDs from database for this template
      const { data: existingQuestions } = await supabase
        .from('questions')
        .select('id')
        .in('block_id', blocks.filter(b => b.id).map(b => b.id!));

      // Delete questions that are in database but not in current state
      if (existingQuestions && existingQuestions.length > 0) {
        const questionsToDelete = existingQuestions
          .filter(q => !currentQuestionIds.includes(q.id))
          .map(q => q.id);

        if (questionsToDelete.length > 0) {
          await supabase
            .from('questions')
            .delete()
            .in('id', questionsToDelete);
        }
      }

      // Save questions - First pass: Save parent questions and map temp IDs to real IDs
      const tempIdToRealIdMap: { [tempId: string]: string } = {};
      console.log('Starting question save process. Question blocks:', Object.keys(questions));
      
      for (const blockId in questions) {
        const blockQuestions = questions[blockId];
        console.log(`Processing block ${blockId}: ${blockQuestions.length} questions`);
        
        // Determine block index - handle both real IDs and temp IDs
        let blockIndex = blocks.findIndex(b => b.id === blockId);
        if (blockIndex === -1 && blockId.startsWith('temp-')) {
          // If it's a temp ID, extract the index from the ID
          blockIndex = parseInt(blockId.split('-')[1]);
        }
        
        for (let i = 0; i < blockQuestions.length; i++) {
          const question = blockQuestions[i];
          question.order_index = i;
          
          // Generate temp ID for mapping
          const tempId = `temp-${blockIndex}-${i}`;

          const dbTypes = getDBQuestionType(question.question_type);
          console.log(`  Question ${i}: "${question.question_text?.substring(0, 30)}..." type=${question.question_type} -> DB: ${dbTypes.question_type}/${dbTypes.validation_type}`);

          if (question.id) {
            // Update existing question
            const conditionalParentIdForDB = (question.conditional_parent_id && typeof question.conditional_parent_id === 'string' && question.conditional_parent_id.startsWith('temp-'))
              ? null
              : (question.conditional_parent_id || null);

            const { error } = await supabase
              .from('questions')
              .update({
                question_text: question.question_text,
                question_type: dbTypes.question_type,
                options: question.options,
                is_required: question.is_required,
                order_index: question.order_index,
                validation_type: dbTypes.validation_type || 'free_text',
                accepts_documents: question.accepts_documents || false,
                is_conditional: question.is_conditional || false,
                conditional_parent_id: conditionalParentIdForDB,
                conditional_trigger_value: question.conditional_trigger_value || null,
                conditional_trigger_operator: question.conditional_trigger_operator || 'equals',
              })
              .eq('id', question.id);
            
            if (error) throw error;
          } else {
            // Create new question
            const { data, error } = await supabase
              .from('questions')
              .insert([{
                block_id: question.block_id,
                question_text: question.question_text,
                question_type: dbTypes.question_type,
                options: question.options,
                is_required: question.is_required,
                order_index: question.order_index,
                validation_type: dbTypes.validation_type || 'free_text',
                accepts_documents: question.accepts_documents || false,
                is_conditional: question.is_conditional || false,
                conditional_parent_id: (question.conditional_parent_id && typeof question.conditional_parent_id === 'string' && question.conditional_parent_id.startsWith('temp-'))
                  ? null
                  : (question.conditional_parent_id || null),
                conditional_trigger_value: question.conditional_trigger_value || null,
                conditional_trigger_operator: question.conditional_trigger_operator || 'equals',
              }])
              .select()
              .single();
            
            if (error) throw error;
            
            // Map temp ID to real ID
            tempIdToRealIdMap[tempId] = data.id;
            
            // Update question with new ID
            blockQuestions[i].id = data.id;
          }
        }
      }
      
      // Second pass: Update conditional questions that have temp parent IDs
      for (const blockId in questions) {
        const blockQuestions = questions[blockId];
        for (const question of blockQuestions) {
          if (question.is_conditional && question.conditional_parent_id && question.conditional_parent_id.startsWith('temp-')) {
            // This conditional question has a temp parent ID, update it
            const realParentId = tempIdToRealIdMap[question.conditional_parent_id];
            if (realParentId) {
              const { error } = await supabase
                .from('questions')
                .update({
                  conditional_parent_id: realParentId,
                })
                .eq('id', question.id);
              
              if (error) throw error;
              
              // Update in state too
              question.conditional_parent_id = realParentId;
            }
          }
        }
      }

      // Force state update so UI reflects newly assigned IDs without refetch
      setBlocks([...blocks]);
      setQuestions({ ...questions });

      toast.success('Quiz template and questions saved successfully');
      // Keep current state; avoid extra reload after save to prevent flicker
      // IDs for new blocks/questions are already merged into state above.

    } catch (error) {
      console.error('Error saving quiz:', error);
      
      // Provide more specific error message
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      toast.error(`Failed to save quiz: ${errorMessage}`);
      
      // Don't switch views on error - keep user in builder so they don't lose work
      console.error('Save error details:', error);
    } finally {
      setSaving(false);
    }
  };

  // Filter and search logic
  const filteredTemplates = templates.filter((template) => {
    // Name search
    if (nameSearch && !template.name.toLowerCase().includes(nameSearch.toLowerCase())) {
      return false;
    }

    // Type filter
    if (typeFilters.length > 0) {
      const type = template.is_basic_template ? 'Basic' : 'Custom';
      if (!typeFilters.includes(type)) {
        return false;
      }
    }

    // Status filter
    if (statusFilters.length > 0) {
      const status = template.is_active ? 'Active' : 'Inactive';
      if (!statusFilters.includes(status)) {
        return false;
      }
    }

    // Date range filter
    if (dateRange?.from) {
      const templateDate = new Date(template.created_at);
      const fromDate = new Date(dateRange.from);
      fromDate.setHours(0, 0, 0, 0);
      
      if (dateRange.to) {
        const toDate = new Date(dateRange.to);
        toDate.setHours(23, 59, 59, 999);
        if (!(templateDate >= fromDate && templateDate <= toDate)) {
          return false;
        }
      } else {
        if (!(templateDate >= fromDate)) {
          return false;
        }
      }
    }

    return true;
  });

  // Pagination logic
  const totalTemplates = filteredTemplates.length;
  const totalPages = Math.ceil(totalTemplates / pageSize);
  const startIndex = (currentPage - 1) * pageSize;
  const endIndex = startIndex + pageSize;
  const currentTemplates = filteredTemplates.slice(startIndex, endIndex);

  const clearFilters = () => {
    setNameSearch('');
    setTypeFilters([]);
    setStatusFilters([]);
    setDateRange(undefined);
    setCurrentPage(1);
  };

  const hasActiveFilters = nameSearch || typeFilters.length > 0 || statusFilters.length > 0 || dateRange;

  const handleTypeFilterChange = (type: string, checked: boolean) => {
    if (checked) {
      setTypeFilters([...typeFilters, type]);
    } else {
      setTypeFilters(typeFilters.filter(t => t !== type));
    }
    setCurrentPage(1);
  };

  const handleStatusFilterChange = (status: string, checked: boolean) => {
    if (checked) {
      setStatusFilters([...statusFilters, status]);
    } else {
      setStatusFilters(statusFilters.filter(s => s !== status));
    }
    setCurrentPage(1);
  };

  const handlePageSizeChange = (newPageSize: string) => {
    setPageSize(Number(newPageSize));
    setCurrentPage(1);
  };

  const handlePreviousPage = () => {
    setCurrentPage(Math.max(1, currentPage - 1));
  };

  const handleNextPage = () => {
    setCurrentPage(Math.min(totalPages, currentPage + 1));
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center p-8">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    );
  }

  if (viewMode === 'builder') {
    return (
      <div className="space-y-6">
        {/* Header with back button */}
        <div className="flex justify-between items-center">
          <div className="flex items-center gap-4">
            <Button 
              variant="ghost" 
              size="sm" 
              onClick={() => {
                setViewMode('list');
                fetchData();
              }}
              className="flex items-center gap-2"
            >
              <ArrowLeft className="w-4 h-4" />
              Back to Templates
            </Button>
            <div>
              <h2 className="text-xl font-semibold">
                {selectedTemplate ? 'Edit Template' : 'Create New Template'}
              </h2>
              <p className="text-sm text-muted-foreground">
                Configure template details and build quiz questions
              </p>
            </div>
          </div>
          <Button onClick={saveQuiz} disabled={saving}>
            {saving ? (
              <Loader2 className="w-6 h-6 mr-2 animate-spin" />
            ) : (
              <Save className="w-4 h-4 mr-2" />
            )}
            {saving ? 'Saving...' : 'Save Template'}
          </Button>
        </div>

        {/* Template Configuration */}
        <Card>
          <CardHeader>
            <CardTitle>Template Configuration</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="template-name">Template Name</Label>
                <Input
                  id="template-name"
                  value={templateForm.name}
                  onChange={(e) => setTemplateForm({ ...templateForm, name: e.target.value })}
                  placeholder="e.g., Technology Industry Quiz"
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="quiz-type">Quiz Type</Label>
                <Select
                  value={templateForm.is_basic_template ? 'basic' : 'custom'}
                  onValueChange={(value) => setTemplateForm({ ...templateForm, is_basic_template: value === 'basic' })}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select quiz type" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="custom">Optional Quiz</SelectItem>
                    <SelectItem value="basic">Required Quiz</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="description">Description</Label>
              <Textarea
                id="description"
                value={templateForm.description}
                onChange={(e) => setTemplateForm({ ...templateForm, description: e.target.value })}
                placeholder="Brief description of this quiz template"
                rows={3}
              />
            </div>
            <div className="flex items-center space-x-2">
              <Switch
                id="is_active"
                checked={templateForm.is_active}
                onCheckedChange={(checked) => setTemplateForm({ ...templateForm, is_active: checked })}
              />
              <Label htmlFor="is_active">Active</Label>
            </div>
          </CardContent>
        </Card>

        {/* Quiz Builder */}
        <Card>
          <CardHeader>
            <div className="flex justify-between items-center">
              <CardTitle>Quiz Questions</CardTitle>
              <Button onClick={addBlock} variant="outline">
                <Plus className="w-4 h-4 mr-2" />
                Add Block
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            {blocks.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground">
                No question blocks yet. Add your first block to get started.
              </div>
            ) : (
              blocks.map((block, blockIndex) => (
                <Card key={blockIndex} className="relative">
                  <CardHeader className="pb-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <GripVertical className="w-4 h-4 text-muted-foreground" />
                        <Input
                          value={block.title}
                          onChange={(e) => updateBlock(blockIndex, 'title', e.target.value)}
                          className="font-medium border-0 p-0 h-auto bg-transparent"
                          placeholder="Block title"
                        />
                        {block.is_basic_block && (
                          <Badge variant="destructive">Required</Badge>
                        )}
                      </div>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => deleteBlock(blockIndex)}
                        disabled={block.is_basic_block}
                      >
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </div>
                    <Input
                      value={block.description || ''}
                      onChange={(e) => updateBlock(blockIndex, 'description', e.target.value)}
                      placeholder="Block description (optional)"
                    />
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="flex justify-between items-center">
                      <h4 className="font-medium">Questions</h4>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => addQuestion(blockIndex)}
                      >
                        <Plus className="w-4 h-4 mr-2" />
                        Add Question
                      </Button>
                    </div>

                    {(questions[block.id || `temp-${blockIndex}`] || []).map((question, qIndex) => (
                      <Card key={qIndex} className="bg-muted/30">
                        <CardContent className="p-4 space-y-3">
                          <div className="flex justify-between items-start gap-2">
                            <div className="flex-1 space-y-3">
                              <div className="flex gap-2">
                                <Input
                                  value={question.question_text}
                                  onChange={(e) => updateQuestion(
                                    block.id || `temp-${blockIndex}`, 
                                    qIndex, 
                                    'question_text', 
                                    e.target.value
                                  )}
                                  placeholder="Question text"
                                  className="flex-1"
                                />
                                <Select
                                  value={question.question_type}
                                  onValueChange={(value: any) => updateQuestion(
                                    block.id || `temp-${blockIndex}`, 
                                    qIndex, 
                                    'question_type', 
                                    value
                                  )}
                                >
                                  <SelectTrigger className="w-40">
                                    <SelectValue />
                                  </SelectTrigger>
                                  <SelectContent>
                                    <SelectItem value="text">Text</SelectItem>
                                    <SelectItem value="textarea">Textarea</SelectItem>
                                    <SelectItem value="radio">Radio</SelectItem>
                                    <SelectItem value="select">Select</SelectItem>
                                    <SelectItem value="email">Email</SelectItem>
                                    <SelectItem value="phone">Phone</SelectItem>
                                    <SelectItem value="digits">Digits Only</SelectItem>
                                  </SelectContent>
                                </Select>
                              </div>

                              {(question.question_type === 'radio' || question.question_type === 'select') && (
                                <div className="space-y-2">
                                  <Label className="text-sm">Options:</Label>
                                  {(question.options || []).map((option: string, optIndex: number) => (
                                    <div key={optIndex} className="flex gap-2">
                                      <Input
                                        value={option}
                                        onChange={(e) => {
                                          const newOptions = [...(question.options || [])];
                                          newOptions[optIndex] = e.target.value;
                                          updateQuestionOptions(
                                            block.id || `temp-${blockIndex}`, 
                                            qIndex, 
                                            newOptions
                                          );
                                        }}
                                        placeholder={`Option ${optIndex + 1}`}
                                      />
                                      <Button
                                        variant="ghost"
                                        size="sm"
                                        onClick={() => {
                                          const newOptions = (question.options || []).filter((_: any, i: number) => i !== optIndex);
                                          updateQuestionOptions(
                                            block.id || `temp-${blockIndex}`, 
                                            qIndex, 
                                            newOptions
                                          );
                                        }}
                                      >
                                        <Trash2 className="w-4 h-4" />
                                      </Button>
                                    </div>
                                  ))}
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => {
                                      const newOptions = [...(question.options || []), `Option ${(question.options || []).length + 1}`];
                                      updateQuestionOptions(
                                        block.id || `temp-${blockIndex}`, 
                                        qIndex, 
                                        newOptions
                                      );
                                    }}
                                  >
                                    <Plus className="w-4 h-4 mr-2" />
                                    Add Option
                                  </Button>
                                </div>
                              )}

                              <div className="flex items-center space-x-2">
                                <Switch
                                  id={`required-${qIndex}`}
                                  checked={question.is_required}
                                  onCheckedChange={(checked) => updateQuestion(
                                    block.id || `temp-${blockIndex}`, 
                                    qIndex, 
                                    'is_required', 
                                    checked
                                  )}
                                />
                                <Label htmlFor={`required-${qIndex}`} className="text-sm">Required</Label>
                              </div>

                              <div className="flex items-center space-x-2">
                                <Checkbox
                                  id={`accepts-docs-${blockIndex}-${qIndex}`}
                                  checked={question.accepts_documents || false}
                                  onCheckedChange={(checked) => updateQuestion(
                                    block.id || `temp-${blockIndex}`,
                                    qIndex,
                                    'accepts_documents',
                                    checked as boolean
                                  )}
                                />
                                <Label htmlFor={`accepts-docs-${blockIndex}-${qIndex}`} className="text-sm">Accept Documents</Label>
                              </div>

                              {/* Conditional Question Configuration */}
                              <div className="border-t pt-3 mt-3 space-y-3">
                                <div className="flex items-center space-x-2">
                                  <Switch
                                    id={`conditional-${blockIndex}-${qIndex}`}
                                    checked={question.is_conditional || false}
                                    onCheckedChange={(checked) => {
                                      updateQuestion(
                                        block.id || `temp-${blockIndex}`,
                                        qIndex,
                                        'is_conditional',
                                        checked
                                      );
                                      // Reset conditional fields if turning off
                                      if (!checked) {
                                        updateQuestion(block.id || `temp-${blockIndex}`, qIndex, 'conditional_parent_id', undefined);
                                        updateQuestion(block.id || `temp-${blockIndex}`, qIndex, 'conditional_trigger_value', '');
                                        updateQuestion(block.id || `temp-${blockIndex}`, qIndex, 'conditional_trigger_operator', 'equals');
                                      }
                                    }}
                                  />
                                  <Label htmlFor={`conditional-${blockIndex}-${qIndex}`} className="text-sm font-medium">
                                    Conditional Question
                                  </Label>
                                </div>

                                {question.is_conditional && (
                                  <div className="space-y-3 pl-6 border-l-2 border-muted">
                                    <div className="space-y-2">
                                      <Label className="text-xs text-muted-foreground">Parent Question</Label>
                                       <Select
                                        value={question.conditional_parent_id || ''}
                                        onValueChange={(value) => {
                                          const currentQuestions = questions[block.id || `temp-${blockIndex}`] || [];
                                          currentQuestions[qIndex].conditional_parent_id = value;
                                          currentQuestions[qIndex].conditional_trigger_operator = 'equals';
                                          currentQuestions[qIndex].conditional_trigger_value = '';
                                          updateQuestion(
                                            block.id || `temp-${blockIndex}`,
                                            qIndex,
                                            'conditional_parent_id',
                                            value
                                          );
                                          updateQuestion(
                                            block.id || `temp-${blockIndex}`,
                                            qIndex,
                                            'conditional_trigger_operator',
                                            'equals'
                                          );
                                          updateQuestion(
                                            block.id || `temp-${blockIndex}`,
                                            qIndex,
                                            'conditional_trigger_value',
                                            ''
                                          );
                                        }}
                                      >
                                        <SelectTrigger className="w-full h-9">
                                          <SelectValue placeholder="Select parent question..." />
                                        </SelectTrigger>
                                        <SelectContent>
                                          {/* Get all radio/select questions that come before this one */}
                                          {blocks.flatMap((b, bIdx) => {
                                            const blockQuestions = questions[b.id || `temp-${bIdx}`] || [];
                                            return blockQuestions
                                              .map((q, qIdx) => ({ question: q, blockIndex: bIdx, questionIndex: qIdx }))
                                              .filter(({ question: q, blockIndex: bIdx, questionIndex: qIdx }) => {
                                                // Must be radio type only
                                                if (q.question_type !== 'radio') return false;
                                                // Must be from earlier block OR same block but earlier position
                                                if (bIdx < blockIndex) return true;
                                                if (bIdx === blockIndex && qIdx < qIndex) return true;
                                                return false;
                                              })
                                              .map(({ question: q, blockIndex: bIdx, questionIndex: qIdx }) => (
                                                <SelectItem key={q.id || `temp-${bIdx}-${qIdx}`} value={q.id || `temp-${bIdx}-${qIdx}`}>
                                                  {blocks[bIdx]?.title}: {q.question_text || 'Untitled'}
                                                </SelectItem>
                                              ));
                                          })}
                                        </SelectContent>
                                      </Select>
                                    </div>

                                    {question.conditional_parent_id && (
                                      <div className="space-y-2">
                                        <Label className="text-xs text-muted-foreground">Show this question when answer is</Label>
                                        <Select
                                          value={question.conditional_trigger_value || ''}
                                          onValueChange={(value) => updateQuestion(
                                            block.id || `temp-${blockIndex}`,
                                            qIndex,
                                            'conditional_trigger_value',
                                            value
                                          )}
                                        >
                                          <SelectTrigger className="w-full h-9">
                                            <SelectValue placeholder="Select trigger value..." />
                                          </SelectTrigger>
                                          <SelectContent>
                                            {(() => {
                                              // Find the parent question to get its options
                                              let parentQuestion = null;
                                              
                                              blocks.forEach((b, bIdx) => {
                                                const blockQuestions = questions[b.id || `temp-${bIdx}`] || [];
                                                blockQuestions.forEach((q, qIdx) => {
                                                  const tempId = `temp-${bIdx}-${qIdx}`;
                                                  if (q.id === question.conditional_parent_id || tempId === question.conditional_parent_id) {
                                                    parentQuestion = q;
                                                  }
                                                });
                                              });
                                              
                                              if (!parentQuestion?.options) return null;
                                              
                                              const options = Array.isArray(parentQuestion.options) 
                                                ? parentQuestion.options 
                                                : [];
                                              
                                              return options.map((option: string, idx: number) => (
                                                <SelectItem key={idx} value={option}>
                                                  {option}
                                                </SelectItem>
                                              ));
                                            })()}
                                          </SelectContent>
                                        </Select>
                                      </div>
                                    )}
                                  </div>
                                )}
                              </div>
                            </div>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => deleteQuestion(block.id || `temp-${blockIndex}`, qIndex)}
                            >
                              <Trash2 className="w-4 h-4" />
                            </Button>
                          </div>
                        </CardContent>
                      </Card>
                    ))}

                    {(questions[block.id || `temp-${blockIndex}`] || []).length === 0 && (
                      <div className="text-center py-4 text-muted-foreground text-sm">
                        No questions in this block yet. Add your first question.
                      </div>
                    )}

                    {/* Bottom Add Question Button */}
                    {(questions[block.id || `temp-${blockIndex}`] || []).length > 0 && (
                      <div className="flex justify-center pt-2 border-t mt-4">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => addQuestion(blockIndex)}
                        >
                          <Plus className="w-4 h-4 mr-2" />
                          Add Question
                        </Button>
                      </div>
                    )}
                  </CardContent>
                </Card>
              ))
            )}

            {/* Bottom Add Block Button */}
            {blocks.length > 0 && (
              <div className="flex justify-center pt-4">
                <Button onClick={addBlock} variant="outline" size="lg">
                  <Plus className="w-4 h-4 mr-2" />
                  Add Block
                </Button>
              </div>
            )}
            
            {/* Bottom Save Button */}
            {blocks.length > 0 && (
              <div className="flex justify-end pt-4 border-t">
                <Button onClick={saveQuiz} disabled={saving}>
                  {saving ? (
                    <Loader2 className="w-6 h-6 mr-2 animate-spin" />
                  ) : (
                    <Save className="w-4 h-4 mr-2" />
                  )}
                  {saving ? 'Saving...' : 'Save Template'}
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    );
  }

  // List view
  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-xl font-semibold">Quiz Templates</h2>
          <p className="text-sm text-muted-foreground">
            Manage quiz templates and their questions
          </p>
        </div>
        <Button onClick={handleCreateTemplate}>
          <Plus className="w-4 h-4 mr-2" />
          Add Template
        </Button>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle>Templates ({currentTemplates.length} of {totalTemplates})</CardTitle>
            {hasActiveFilters && (
              <Button variant="outline" size="sm" onClick={clearFilters}>
                <X className="w-4 h-4 mr-2" />
                Clear Filters
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent>
          {templates.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              No quiz templates found. Create your first template to get started.
            </div>
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>
                      <div className="flex items-center gap-2">
                        Name
                        <Popover>
                          <PopoverTrigger asChild>
                            <Button variant="ghost" size="sm" className="h-6 w-6 p-0 hover:bg-muted cursor-pointer">
                              <Search className={`w-3 h-3 ${nameSearch ? 'text-primary' : 'text-muted-foreground'}`} />
                            </Button>
                          </PopoverTrigger>
                          <PopoverContent className="w-64 p-3" align="start">
                            <div className="space-y-2">
                              <Label className="text-xs font-medium">Search by name</Label>
                              <Input
                                placeholder="Search templates..."
                                value={nameSearch}
                                onChange={(e) => {
                                  setNameSearch(e.target.value);
                                  setCurrentPage(1);
                                }}
                                className="h-8"
                              />
                            </div>
                          </PopoverContent>
                        </Popover>
                      </div>
                    </TableHead>
                    <TableHead>
                      <div className="flex items-center gap-2">
                        Type
                        <Popover>
                          <PopoverTrigger asChild>
                            <Button variant="ghost" size="sm" className="h-6 w-6 p-0 hover:bg-muted cursor-pointer">
                              <Filter className={`w-3 h-3 ${typeFilters.length > 0 ? 'text-primary' : 'text-muted-foreground'}`} />
                            </Button>
                          </PopoverTrigger>
                          <PopoverContent className="w-48 p-3" align="start">
                            <div className="space-y-2">
                              <Label className="text-xs font-medium">Filter by type</Label>
                              <div className="space-y-2">
                                {['Required', 'Optional'].map((type) => (
                                  <div key={type} className="flex items-center space-x-2">
                                    <Checkbox
                                      id={`type-${type}`}
                                      checked={typeFilters.includes(type)}
                                      onCheckedChange={(checked) => handleTypeFilterChange(type, checked as boolean)}
                                      className="cursor-pointer"
                                    />
                                    <Label htmlFor={`type-${type}`} className="text-sm cursor-pointer">{type}</Label>
                                  </div>
                                ))}
                              </div>
                            </div>
                          </PopoverContent>
                        </Popover>
                      </div>
                    </TableHead>
                    <TableHead>
                      <div className="flex items-center gap-2">
                        Status
                        <Popover>
                          <PopoverTrigger asChild>
                            <Button variant="ghost" size="sm" className="h-6 w-6 p-0 hover:bg-muted cursor-pointer">
                              <Filter className={`w-3 h-3 ${statusFilters.length > 0 ? 'text-primary' : 'text-muted-foreground'}`} />
                            </Button>
                          </PopoverTrigger>
                          <PopoverContent className="w-48 p-3" align="start">
                            <div className="space-y-2">
                              <Label className="text-xs font-medium">Filter by status</Label>
                              <div className="space-y-2">
                                {['Active', 'Inactive'].map((status) => (
                                  <div key={status} className="flex items-center space-x-2">
                                    <Checkbox
                                      id={`status-${status}`}
                                      checked={statusFilters.includes(status)}
                                      onCheckedChange={(checked) => handleStatusFilterChange(status, checked as boolean)}
                                      className="cursor-pointer"
                                    />
                                    <Label htmlFor={`status-${status}`} className="text-sm cursor-pointer">{status}</Label>
                                  </div>
                                ))}
                              </div>
                            </div>
                          </PopoverContent>
                        </Popover>
                      </div>
                    </TableHead>
                    <TableHead>
                      <div className="flex items-center gap-2">
                        Created
                        <Popover>
                          <PopoverTrigger asChild>
                            <Button variant="ghost" size="sm" className="h-6 w-6 p-0 hover:bg-muted cursor-pointer">
                              <CalendarIcon className={`w-3 h-3 ${dateRange ? 'text-primary' : 'text-muted-foreground'}`} />
                            </Button>
                          </PopoverTrigger>
                          <PopoverContent className="w-auto p-0" align="start">
                            <div className="p-2 space-y-2">
                              <Label className="text-xs font-medium px-1">Filter by date range</Label>
                              <Calendar
                                mode="range"
                                selected={dateRange}
                                onSelect={setDateRange}
                                numberOfMonths={1}
                                className="pointer-events-auto"
                              />
                              {dateRange?.from && (
                                <div className="text-xs text-muted-foreground border-t pt-2">
                                  {dateRange.to ? (
                                    <>
                                      {format(dateRange.from, 'MMM dd, yyyy')} - {format(dateRange.to, 'MMM dd, yyyy')}
                                    </>
                                  ) : (
                                    <>From: {format(dateRange.from, 'MMM dd, yyyy')}</>
                                  )}
                                </div>
                              )}
                            </div>
                          </PopoverContent>
                        </Popover>
                      </div>
                    </TableHead>
                    <TableHead>Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {currentTemplates.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} className="text-center py-8 text-muted-foreground">
                        {hasActiveFilters ? 'No templates match the current filters.' : 'No templates found.'}
                      </TableCell>
                    </TableRow>
                  ) : (
                    currentTemplates.map((template) => (
                  <TableRow key={template.id}>
                    <TableCell className="font-medium">{template.name}</TableCell>
                    <TableCell>
                      <Badge variant={template.is_basic_template ? 'destructive' : 'default'}>
                        {template.is_basic_template ? 'Required' : 'Optional'}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <Badge variant={template.is_active ? 'default' : 'secondary'}>
                        {template.is_active ? 'Active' : 'Inactive'}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      {new Date(template.created_at).toLocaleDateString()}
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center space-x-2">
                        <TooltipProvider>
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Button
                                variant="outline"
                                size="icon"
                                onClick={() => handleEditTemplate(template)}
                              >
                                <FileText className="w-4 h-4" />
                              </Button>
                            </TooltipTrigger>
                            <TooltipContent>
                              <p>Build Questions</p>
                            </TooltipContent>
                          </Tooltip>
                        </TooltipProvider>
                        <TooltipProvider>
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Button
                                variant="outline"
                                size="icon"
                                onClick={() => handleDuplicateTemplate(template)}
                              >
                                <Copy className="w-4 h-4" />
                              </Button>
                            </TooltipTrigger>
                            <TooltipContent>
                              <p>Duplicate</p>
                            </TooltipContent>
                          </Tooltip>
                        </TooltipProvider>
                        <TooltipProvider>
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Button
                                variant="outline"
                                size="icon"
                                onClick={() => handleDeleteTemplate(template.id)}
                              >
                                <Trash2 className="w-4 h-4" />
                              </Button>
                            </TooltipTrigger>
                            <TooltipContent>
                              <p>Delete</p>
                            </TooltipContent>
                          </Tooltip>
                        </TooltipProvider>
                      </div>
                    </TableCell>
                  </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>

              {/* Pagination */}
              {totalTemplates > 0 && (
                <div className="flex items-center justify-between mt-4 pt-4 border-t">
                  <div className="flex items-center gap-2">
                    <Label className="text-sm whitespace-nowrap">Items per page:</Label>
                    <Select value={pageSize.toString()} onValueChange={handlePageSizeChange}>
                      <SelectTrigger className="w-20 cursor-pointer">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="10" className="cursor-pointer">10</SelectItem>
                        <SelectItem value="25" className="cursor-pointer">25</SelectItem>
                        <SelectItem value="50" className="cursor-pointer">50</SelectItem>
                        <SelectItem value="100" className="cursor-pointer">100</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  
                  <div className="flex-1 flex justify-center">
                    <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={handlePreviousPage}
                      disabled={currentPage === 1}
                      className="cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" />
                      Previous
                    </Button>
                    
                    <span className="text-sm text-muted-foreground">
                      Page {currentPage} of {totalPages}
                    </span>
                    
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={handleNextPage}
                      disabled={currentPage === totalPages}
                      className="cursor-pointer"
                    >
                      Next
                      <ChevronRight className="w-4 h-4" />
                    </Button>
                    </div>
                  </div>
                  
                  <div className="w-[120px]"></div> {/* Spacer to balance the layout */}
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default UnifiedQuizManager;