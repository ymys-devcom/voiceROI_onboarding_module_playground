import { useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Separator } from '@/components/ui/separator';
import { Plus, Save, Trash2 } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';

interface Block {
  id: string;
  title: string;
  description: string | null;
  order_index: number;
  isNew?: boolean;
}

interface Question {
  id: string;
  block_id: string;
  question_text: string;
  order_index: number;
  isNew?: boolean;
}

interface CustomTemplateEditorProps {
  templateId: string;
  userId: string;
  onSave: () => void;
}

export const CustomTemplateEditor = ({ templateId, userId, onSave }: CustomTemplateEditorProps) => {
  const { toast } = useToast();
  const [isOpen, setIsOpen] = useState(false);
  const [blocks, setBlocks] = useState<Block[]>([]);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [responses, setResponses] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const loadTemplateData = async () => {
    setLoading(true);
    try {
      // Fetch blocks
      const { data: blocksData, error: blocksError } = await supabase
        .from('question_blocks')
        .select('*')
        .eq('quiz_template_id', templateId)
        .order('order_index');

      if (blocksError) throw blocksError;
      setBlocks(blocksData || []);

      // Fetch questions
      if (blocksData && blocksData.length > 0) {
        const blockIds = blocksData.map(b => b.id);
        const { data: questionsData, error: questionsError } = await supabase
          .from('questions')
          .select('*')
          .in('block_id', blockIds)
          .order('order_index');

        if (questionsError) throw questionsError;
        setQuestions(questionsData || []);

        // Fetch existing responses
        const questionIds = (questionsData || []).map(q => q.id);
        if (questionIds.length > 0) {
          const { data: responsesData, error: responsesError } = await supabase
            .from('user_responses')
            .select('question_id, response_value')
            .eq('user_id', userId)
            .in('question_id', questionIds);

          if (responsesError) throw responsesError;

          const responsesMap: Record<string, string> = {};
          (responsesData || []).forEach(r => {
            responsesMap[r.question_id] = r.response_value || '';
          });
          setResponses(responsesMap);
        }
      }
    } catch (error) {
      console.error('Error loading template data:', error);
      toast({
        title: "Error",
        description: "Failed to load template data",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleOpen = () => {
    setIsOpen(true);
    loadTemplateData();
  };

  const addBlock = () => {
    const newBlock: Block = {
      id: `new-${Date.now()}`,
      title: '',
      description: null,
      order_index: blocks.length,
      isNew: true,
    };
    setBlocks([...blocks, newBlock]);
  };

  const updateBlock = (blockId: string, field: 'title' | 'description', value: string) => {
    setBlocks(blocks.map(b => 
      b.id === blockId ? { ...b, [field]: value } : b
    ));
  };

  const deleteBlock = (blockId: string) => {
    setBlocks(blocks.filter(b => b.id !== blockId));
    setQuestions(questions.filter(q => q.block_id !== blockId));
  };

  const addQuestion = (blockId: string) => {
    const blockQuestions = questions.filter(q => q.block_id === blockId);
    const newQuestion: Question = {
      id: `new-${Date.now()}`,
      block_id: blockId,
      question_text: '',
      order_index: blockQuestions.length,
      isNew: true,
    };
    setQuestions([...questions, newQuestion]);
  };

  const updateQuestion = (questionId: string, value: string) => {
    setQuestions(questions.map(q => 
      q.id === questionId ? { ...q, question_text: value } : q
    ));
  };

  const updateResponse = (questionId: string, value: string) => {
    setResponses({ ...responses, [questionId]: value });
  };

  const deleteQuestion = (questionId: string) => {
    setQuestions(questions.filter(q => q.id !== questionId));
    const newResponses = { ...responses };
    delete newResponses[questionId];
    setResponses(newResponses);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      // Create a mapping of old block IDs to new block IDs
      const blockIdMap: Record<string, string> = {};

      // Save blocks
      for (const block of blocks) {
        if (!block.title.trim()) {
          toast({
            title: "Validation Error",
            description: "All blocks must have a title",
            variant: "destructive",
          });
          setSaving(false);
          return;
        }

        if (block.isNew) {
          const { data: newBlock, error } = await supabase
            .from('question_blocks')
            .insert({
              quiz_template_id: templateId,
              title: block.title,
              description: block.description,
              order_index: block.order_index,
            })
            .select()
            .single();

          if (error) throw error;

          // Map old temporary ID to new real ID
          blockIdMap[block.id] = newBlock.id;
        } else {
          const { error } = await supabase
            .from('question_blocks')
            .update({
              title: block.title,
              description: block.description,
              order_index: block.order_index,
            })
            .eq('id', block.id);

          if (error) throw error;
        }
      }

      // Save questions with mapped block IDs
      const questionIdMap: Record<string, string> = {};
      
      for (const question of questions) {
        if (!question.question_text.trim()) {
          toast({
            title: "Validation Error",
            description: "All questions must have text",
            variant: "destructive",
          });
          setSaving(false);
          return;
        }

        // Use mapped block ID if block was new
        const finalBlockId = blockIdMap[question.block_id] || question.block_id;

        if (question.isNew) {
          const { data: newQuestion, error } = await supabase
            .from('questions')
            .insert({
              block_id: finalBlockId,
              question_text: question.question_text,
              question_type: 'textarea',
              is_required: false,
              order_index: question.order_index,
            })
            .select()
            .single();

          if (error) throw error;

          // Map old temporary question ID to new real ID
          questionIdMap[question.id] = newQuestion.id;

          // Upsert response with new question ID if exists
          if (responses[question.id]) {
            await supabase
              .from('user_responses')
              .upsert({
                user_id: userId,
                question_id: newQuestion.id,
                response_value: responses[question.id],
                response_status: 'answered',
              }, {
                onConflict: 'user_id,question_id'
              });
          }
        } else {
          const { error } = await supabase
            .from('questions')
            .update({
              question_text: question.question_text,
              order_index: question.order_index,
            })
            .eq('id', question.id);

          if (error) throw error;

          // Update or insert response
          if (responses[question.id] !== undefined) {
            const { error: responseError } = await supabase
              .from('user_responses')
              .upsert({
                user_id: userId,
                question_id: question.id,
                response_value: responses[question.id],
                response_status: 'answered',
              }, {
                onConflict: 'user_id,question_id'
              });

            if (responseError) throw responseError;
          }
        }
      }

      toast({
        title: "Success",
        description: "Custom quiz updated successfully",
      });

      setIsOpen(false);
      onSave();
    } catch (error) {
      console.error('Error saving template:', error);
      toast({
        title: "Error",
        description: "Failed to save changes",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <Button onClick={handleOpen} variant="outline">
        <Plus className="w-4 h-4 mr-2" />
        Edit Custom Quiz
      </Button>

      <Dialog open={isOpen} onOpenChange={setIsOpen}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Edit Custom Quiz Template</DialogTitle>
            <DialogDescription>
              Add blocks and questions to this custom quiz, and provide responses
            </DialogDescription>
          </DialogHeader>

          <Separator />

          {loading ? (
            <div className="text-center py-8">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto mb-2"></div>
              <p className="text-muted-foreground">Loading...</p>
            </div>
          ) : (
            <div className="space-y-6">
              {blocks.map((block, blockIndex) => (
                <Card key={block.id}>
                  <CardHeader>
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex-1 space-y-2">
                        <Label>Block Title</Label>
                        <Input
                          value={block.title}
                          onChange={(e) => updateBlock(block.id, 'title', e.target.value)}
                          placeholder="Enter block title"
                        />
                        <Label>Block Description (Optional)</Label>
                        <Input
                          value={block.description || ''}
                          onChange={(e) => updateBlock(block.id, 'description', e.target.value)}
                          placeholder="Enter block description"
                        />
                      </div>
                      <Button
                        variant="destructive"
                        size="sm"
                        onClick={() => deleteBlock(block.id)}
                      >
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    {questions
                      .filter(q => q.block_id === block.id)
                      .map((question, questionIndex) => (
                        <div key={question.id} className="space-y-2 p-4 border rounded-lg">
                          <div className="flex items-start justify-between gap-4">
                            <div className="flex-1 space-y-2">
                              <Label>Question {questionIndex + 1}</Label>
                              <Textarea
                                value={question.question_text}
                                onChange={(e) => updateQuestion(question.id, e.target.value)}
                                placeholder="Enter question text"
                                rows={2}
                              />
                              <Label>Response</Label>
                              <Textarea
                                value={responses[question.id] || ''}
                                onChange={(e) => updateResponse(question.id, e.target.value)}
                                placeholder="Enter response"
                                rows={3}
                              />
                            </div>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => deleteQuestion(question.id)}
                            >
                              <Trash2 className="w-4 h-4" />
                            </Button>
                          </div>
                        </div>
                      ))}
                    
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => addQuestion(block.id)}
                    >
                      <Plus className="w-4 h-4 mr-2" />
                      Add Question
                    </Button>
                  </CardContent>
                </Card>
              ))}

              <Button onClick={addBlock} variant="outline" className="w-full">
                <Plus className="w-4 h-4 mr-2" />
                Add Block
              </Button>

              <div className="flex justify-end gap-2 pt-4">
                <Button variant="outline" onClick={() => setIsOpen(false)}>
                  Cancel
                </Button>
                <Button onClick={handleSave} disabled={saving}>
                  {saving ? (
                    <>
                      <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-background mr-2"></div>
                      Saving...
                    </>
                  ) : (
                    <>
                      <Save className="w-4 h-4 mr-2" />
                      Save Changes
                    </>
                  )}
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
};
