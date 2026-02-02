import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Plus, Trash2, Edit3, Save, GripVertical } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

interface QuizTemplate {
  id: string;
  name: string;
  is_basic_template: boolean;
  description?: string;
  is_active?: boolean;
  created_at?: string;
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
}

const QuizBuilder = () => {
  const [templates, setTemplates] = useState<QuizTemplate[]>([]);
  const [selectedTemplate, setSelectedTemplate] = useState<string>('');
  const [blocks, setBlocks] = useState<QuestionBlock[]>([]);
  const [questions, setQuestions] = useState<Record<string, Question[]>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetchTemplates();
  }, []);

  useEffect(() => {
    if (selectedTemplate) {
      fetchQuizData();
    }
  }, [selectedTemplate]);

  const fetchTemplates = async () => {
    try {
      const { data, error } = await supabase
        .from('quiz_templates')
        .select('id, name, is_basic_template, description, is_active, created_at')
        .eq('is_active', true)
        .order('is_basic_template', { ascending: false });

      if (error) throw error;
      setTemplates(data || []);
    } catch (error) {
      console.error('Error fetching templates:', error);
      toast.error('Failed to load quiz templates');
    } finally {
      setLoading(false);
    }
  };

  const fetchQuizData = async () => {
    try {
      setLoading(true);
      
      // Fetch blocks for selected template
      const { data: blocksData, error: blocksError } = await supabase
        .from('question_blocks')
        .select('*')
        .eq('quiz_template_id', selectedTemplate)
        .order('order_index');

      if (blocksError) throw blocksError;

      // Fetch questions for all blocks
      const { data: questionsData, error: questionsError } = await supabase
        .from('questions')
        .select('*')
        .in('block_id', (blocksData || []).map(b => b.id))
        .order('order_index');

      if (questionsError) throw questionsError;

      // Group questions by block_id
      const groupedQuestions: Record<string, Question[]> = {};
      questionsData?.forEach(q => {
        if (!groupedQuestions[q.block_id]) {
          groupedQuestions[q.block_id] = [];
        }
        groupedQuestions[q.block_id].push({
          ...q,
          question_type: q.question_type as string,
        });
      });

      setBlocks(blocksData || []);
      setQuestions(groupedQuestions);
    } catch (error) {
      console.error('Error fetching quiz data:', error);
      toast.error('Failed to load quiz data');
    } finally {
      setLoading(false);
    }
  };

  const addBlock = () => {
    const newBlock: QuestionBlock = {
      title: 'New Block',
      description: '',
      order_index: blocks.length,
      quiz_template_id: selectedTemplate,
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
  };

  const updateQuestionOptions = (blockId: string, questionIndex: number, options: string[]) => {
    const updatedQuestions = { ...questions };
    updatedQuestions[blockId][questionIndex].options = options;
    setQuestions(updatedQuestions);
  };

  const deleteQuestion = (blockId: string, questionIndex: number) => {
    const updatedQuestions = { ...questions };
    updatedQuestions[blockId] = updatedQuestions[blockId].filter((_, i) => i !== questionIndex);
    setQuestions(updatedQuestions);
  };

  const saveQuiz = async () => {
    if (!selectedTemplate) {
      toast.error('Please select a quiz template');
      return;
    }

    setSaving(true);
    try {
      // Save blocks first
      for (let i = 0; i < blocks.length; i++) {
        const block = blocks[i];
        block.order_index = i;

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

      // Save questions
      for (const blockId in questions) {
        const blockQuestions = questions[blockId];
        for (let i = 0; i < blockQuestions.length; i++) {
          const question = blockQuestions[i];
          question.order_index = i;

          if (question.id) {
            // Update existing question
            const { error } = await supabase
              .from('questions')
              .update({
                question_text: question.question_text,
                question_type: question.question_type,
                options: question.options,
                is_required: question.is_required,
                order_index: question.order_index,
                accepts_documents: question.accepts_documents || false,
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
                question_type: question.question_type,
                options: question.options,
                is_required: question.is_required,
                order_index: question.order_index,
                accepts_documents: question.accepts_documents || false,
              }])
              .select()
              .single();
            
            if (error) throw error;
            
            // Update question with new ID
            blockQuestions[i].id = data.id;
          }
        }
      }

      toast.success('Quiz saved successfully');
      fetchQuizData(); // Refresh data
    } catch (error) {
      console.error('Error saving quiz:', error);
      toast.error('Failed to save quiz');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center p-8">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-xl font-semibold">Quiz Builder</h2>
          <p className="text-sm text-muted-foreground">
            Build and customize quiz questions for different templates
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Select value={selectedTemplate} onValueChange={setSelectedTemplate}>
            <SelectTrigger className="w-[300px]">
              <SelectValue placeholder="Select a quiz template" />
            </SelectTrigger>
            <SelectContent>
              {templates.map((template) => (
                <SelectItem key={template.id} value={template.id}>
                  {template.name} {template.is_basic_template && '(Required)'}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {selectedTemplate && (
            <Button onClick={saveQuiz} disabled={saving}>
              <Save className="w-4 h-4 mr-2" />
              {saving ? 'Saving...' : 'Save Quiz'}
            </Button>
          )}
        </div>
      </div>

      {selectedTemplate ? (
        <div className="space-y-4">
          <div className="flex justify-between items-center">
            <h3 className="text-lg font-medium">Question Blocks</h3>
            <Button onClick={addBlock} variant="outline">
              <Plus className="w-4 h-4 mr-2" />
              Add Block
            </Button>
          </div>

          {blocks.map((block, blockIndex) => (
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
                <Textarea
                  value={block.description || ''}
                  onChange={(e) => updateBlock(blockIndex, 'description', e.target.value)}
                  placeholder="Block description (optional)"
                  rows={2}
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
                              <SelectTrigger className="w-32">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="text">Text</SelectItem>
                                <SelectItem value="textarea">Textarea</SelectItem>
                                <SelectItem value="radio">Radio</SelectItem>
                                <SelectItem value="select">Select</SelectItem>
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
                              id={`required-${blockIndex}-${qIndex}`}
                              checked={question.is_required}
                              onCheckedChange={(checked) => updateQuestion(
                                block.id || `temp-${blockIndex}`, 
                                qIndex, 
                                'is_required', 
                                checked
                              )}
                            />
                            <Label htmlFor={`required-${blockIndex}-${qIndex}`}>Required</Label>
                          </div>

                          <div className="flex items-center space-x-2">
                            <Checkbox
                              id={`accepts-docs-${blockIndex}-${qIndex}`}
                              checked={question.accepts_documents || false}
                              onCheckedChange={(checked) => updateQuestion(
                                block.id || `temp-${blockIndex}`, 
                                qIndex, 
                                'accepts_documents', 
                                checked
                              )}
                            />
                            <Label htmlFor={`accepts-docs-${blockIndex}-${qIndex}`}>Accept Documents</Label>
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

                {!(questions[block.id || `temp-${blockIndex}`] || []).length && (
                  <div className="text-center py-4 text-muted-foreground text-sm">
                    No questions in this block. Add some questions to get started.
                  </div>
                )}
              </CardContent>
            </Card>
          ))}

          {!blocks.length && (
            <Card>
              <CardContent className="text-center py-8">
                <p className="text-muted-foreground">
                  No blocks in this quiz template. Add some blocks to get started.
                </p>
              </CardContent>
            </Card>
          )}
          
          {/* Bottom Save Button for convenience */}
          {blocks.length > 0 && (
            <div className="flex justify-center pt-6 border-t">
              <Button onClick={saveQuiz} disabled={saving} size="lg">
                <Save className="w-4 h-4 mr-2" />
                {saving ? 'Saving...' : 'Save Quiz'}
              </Button>
            </div>
          )}
        </div>
      ) : (
        <Card>
          <CardContent className="text-center py-8">
            <p className="text-muted-foreground">
              Select a quiz template to start building questions.
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  );
};

export default QuizBuilder;