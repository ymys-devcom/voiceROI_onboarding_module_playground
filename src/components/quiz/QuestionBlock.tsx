import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import QuestionField from './QuestionField';

interface QuestionBlockProps {
  block: {
    id: string;
    title: string;
    description: string | null;
    order_index: number;
  };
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
  industryName?: string;
  userId?: string;
  allQuestions?: Array<any>;
  shouldShowQuestion?: (question: any, responses: any) => boolean;
}

const QuestionBlock = ({ block, questions, responses, onResponseChange, industryName, userId, allQuestions, shouldShowQuestion }: QuestionBlockProps) => {
  // Filter questions to only show those that meet conditional criteria
  const visibleQuestions = questions.filter(question => {
    if (!shouldShowQuestion) return true;
    return shouldShowQuestion(question, responses);
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-accent">{block.title}</CardTitle>
        {block.description && (
          <CardDescription>{block.description}</CardDescription>
        )}
      </CardHeader>
      <CardContent className="space-y-6">
        {visibleQuestions.map((question, index) => (
          <div key={question.id}>
            <QuestionField
              question={question}
              value={responses[question.id]?.value || ''}
              status={responses[question.id]?.status || 'answered'}
              onChange={(value, status) => onResponseChange(question.id, value, status)}
              industryName={industryName}
              userId={userId}
            />
            {index < visibleQuestions.length - 1 && (
              <Separator className="mt-6" />
            )}
          </div>
        ))}
      </CardContent>
    </Card>
  );
};

export default QuestionBlock;