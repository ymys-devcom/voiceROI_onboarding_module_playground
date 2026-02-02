import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { CheckCircle, Clock, XCircle, FileText } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import QuestionField from './QuestionField';

interface QuizSummaryProps {
  questionBlocks: Array<{
    id: string;
    title: string;
    description: string | null;
    order_index: number;
  }>;
  questions: Array<{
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
  }>;
  responses: Record<string, { value: string; status: 'answered' | 'skipped' | 'answer_later' | 'auto_answered' }>;
  onResponseChange: (questionId: string, value: string, status: 'answered' | 'skipped' | 'answer_later' | 'auto_answered') => void;
  onFinish: () => void;
  onBack: () => void;
  onGoToSection: (sectionIndex: number) => void;
  isFinishing?: boolean;
  industryName?: string;
  userId?: string;
}

const QuizSummary = ({ 
  questionBlocks, 
  questions, 
  responses, 
  onResponseChange, 
  onFinish, 
  onBack,
  onGoToSection,
  isFinishing = false,
  industryName,
  userId
}: QuizSummaryProps) => {
  const { toast } = useToast();
  
  // Helper to check if a question should be visible based on conditional logic
  const shouldShowQuestion = (question: any, currentResponses: Record<string, { value: string; status: string }>) => {
    if (!question.is_conditional || !question.conditional_parent_id) {
      return true;
    }
    const parentResponse = currentResponses[question.conditional_parent_id];
    if (!parentResponse || !parentResponse.value || !parentResponse.value.trim()) {
      return false;
    }
    const triggerValue = question.conditional_trigger_value || '';
    return parentResponse.value.trim() === triggerValue.trim();
  };
  
  // Filter to only visible questions (excluding hidden conditional questions)
  const visibleQuestions = questions.filter(q => shouldShowQuestion(q, responses));
  
  // Keep stable list of "answer later" questions that should be visible
  const answerLaterQuestions = visibleQuestions.filter(q => 
    responses[q.id]?.status === 'answer_later'
  );
  
  // Handle finish with validation
  const handleFinish = () => {
    const unansweredLaterQuestions = answerLaterQuestions.filter(q => 
      responses[q.id]?.status === 'answer_later' && (!responses[q.id]?.value?.trim() || responses[q.id]?.value?.trim() === '')
    );
    
    if (unansweredLaterQuestions.length > 0) {
      toast({
        title: "Please answer all questions",
        description: `You still have ${unansweredLaterQuestions.length} unanswered question(s) in the "Questions to Answer" section.`,
        variant: "destructive"
      });
      return;
    }
    
    onFinish();
  };
  
  // Handle response change for answer later questions - allow ignore/skip to work
  const handleAnswerLaterChange = (questionId: string, value: string, status: 'answered' | 'skipped' | 'answer_later' | 'auto_answered') => {
    // If user clicked ignore/skip, respect that status, otherwise keep as answer_later
    const finalStatus = status === 'skipped' ? 'skipped' : 'answer_later';
    onResponseChange(questionId, value, finalStatus);
  };

  // Calculate stats based on visible questions only
  const totalQuestions = visibleQuestions.length;
  const answeredCount = visibleQuestions.filter(q => 
    responses[q.id]?.value && responses[q.id]?.value.trim()
  ).length;
  const skippedCount = visibleQuestions.filter(q => 
    responses[q.id]?.status === 'skipped'
  ).length;
  const answerLaterCount = answerLaterQuestions.length;

  const blockStats = questionBlocks.map(block => {
    const blockQuestions = visibleQuestions.filter(q => q.block_id === block.id);
    const blockAnswered = blockQuestions.filter(q => 
      responses[q.id]?.status === 'answered' && responses[q.id]?.value.trim()
    ).length;
    const blockSkipped = blockQuestions.filter(q => 
      responses[q.id]?.status === 'skipped'
    ).length;
    const blockAnswerLater = blockQuestions.filter(q => 
      responses[q.id]?.status === 'answer_later'
    ).length;

    return {
      ...block,
      total: blockQuestions.length,
      answered: blockAnswered,
      skipped: blockSkipped,
      answerLater: blockAnswerLater
    };
  });

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileText className="h-5 w-5" />
            Quiz Summary
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-6">
          {/* Overall Statistics */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="text-center p-4 bg-primary/10 rounded-lg">
              <div className="text-2xl font-bold text-primary">{totalQuestions}</div>
              <div className="text-sm text-muted-foreground">Total Questions</div>
            </div>
            <div className="text-center p-4 bg-green-100 dark:bg-green-900/20 rounded-lg">
              <div className="flex items-center justify-center gap-1 text-green-600 dark:text-green-400">
                <CheckCircle className="h-4 w-4" />
                <span className="text-2xl font-bold">{answeredCount}</span>
              </div>
              <div className="text-sm text-muted-foreground">Answered</div>
            </div>
            <div className="text-center p-4 bg-yellow-100 dark:bg-yellow-900/20 rounded-lg">
              <div className="flex items-center justify-center gap-1 text-yellow-600 dark:text-yellow-400">
                <Clock className="h-4 w-4" />
                <span className="text-2xl font-bold">{answerLaterCount}</span>
              </div>
              <div className="text-sm text-muted-foreground">Answer Later</div>
            </div>
            <div className="text-center p-4 bg-red-100 dark:bg-red-900/20 rounded-lg">
              <div className="flex items-center justify-center gap-1 text-red-600 dark:text-red-400">
                <XCircle className="h-4 w-4" />
                <span className="text-2xl font-bold">{skippedCount}</span>
              </div>
              <div className="text-sm text-muted-foreground">Skipped</div>
            </div>
          </div>

          {/* Section Breakdown */}
          <div>
            <h3 className="text-lg font-semibold mb-4">Section Breakdown</h3>
            <div className="space-y-3">
              {blockStats.map((block, index) => (
                <div 
                  key={block.id} 
                  className={`flex items-center justify-between p-3 border rounded-lg hover:bg-accent/5 !cursor-pointer transition-colors [&_*]:!cursor-pointer ${
                    block.answerLater > 0 ? 'border-orange-500' : ''
                  }`}
                  onClick={() => onGoToSection(index)}
                  title="Click to review this section"
                >
                  <div>
                    <h4 className="font-medium text-primary hover:text-primary/80">{block.title}</h4>
                    {block.description && (
                      <p className="text-sm text-muted-foreground">{block.description}</p>
                    )}
                  </div>
                  <div className="flex gap-2">
                    <Badge variant="outline" className="bg-green-50 dark:bg-green-900/20">
                      <CheckCircle className="h-3 w-3 mr-1" />
                      {block.answered}
                    </Badge>
                    {block.answerLater > 0 && (
                      <Badge variant="outline" className="bg-yellow-50 dark:bg-yellow-900/20">
                        <Clock className="h-3 w-3 mr-1" />
                        {block.answerLater}
                      </Badge>
                    )}
                    {block.skipped > 0 && (
                      <Badge variant="outline" className="bg-red-50 dark:bg-red-900/20">
                        <XCircle className="h-3 w-3 mr-1" />
                        {block.skipped}
                      </Badge>
                    )}
                    <Badge variant="secondary" className="hidden sm:flex">{block.total} total</Badge>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Answer Later Questions */}
      {answerLaterQuestions.length > 0 && (
        <Card className="bg-orange-500/5">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-orange-500">
              <Clock className="h-5 w-5 text-orange-500" />
              Questions to Answer ({answerLaterQuestions.length})
            </CardTitle>
            <p className="text-sm text-orange-500 mt-2">
              These are questions you marked to answer later. Please provide your answers below to complete the quiz.
            </p>
          </CardHeader>
          <CardContent className="space-y-6">
            {answerLaterQuestions.map((question) => {
              const block = questionBlocks.find(b => b.id === question.block_id);
              return (
                <div key={question.id} className="space-y-2">
                  <div className="text-sm text-muted-foreground">
                    From section: {block?.title}
                  </div>
                  <QuestionField
                    question={question}
                    value={responses[question.id]?.value || ''}
                    status='answered'
                    onChange={(value, status) => handleAnswerLaterChange(question.id, value, status)}
                    hideLaterButton={true}
                    industryName={industryName}
                    userId={userId}
                  />
                  {answerLaterQuestions.indexOf(question) < answerLaterQuestions.length - 1 && (
                    <Separator className="mt-4" />
                  )}
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}

      {/* Action Buttons */}
      <div className="flex justify-between">
        <Button variant="outline" onClick={onBack}>
          Back to Quiz
        </Button>
        <Button 
          onClick={handleFinish} 
          disabled={isFinishing}
          className="bg-primary hover:bg-primary/90 disabled:opacity-50"
        >
          {isFinishing ? (
            <>
              <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
              Saving Results...
            </>
          ) : (
            'Finish Quiz'
          )}
        </Button>
      </div>
    </div>
  );
};

export default QuizSummary;