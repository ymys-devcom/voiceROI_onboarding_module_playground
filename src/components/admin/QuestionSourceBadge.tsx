import { Badge } from '@/components/ui/badge';
import { BookOpen, Sparkles } from 'lucide-react';

interface QuestionSourceBadgeProps {
  source: 'preset' | 'ai_generated';
}

const QuestionSourceBadge = ({ source }: QuestionSourceBadgeProps) => {
  return (
    <Badge variant={source === 'preset' ? 'secondary' : 'default'}>
      {source === 'preset' ? (
        <>
          <BookOpen className="w-3 h-3 mr-1" />
          From Library
        </>
      ) : (
        <>
          <Sparkles className="w-3 h-3 mr-1" />
          AI Generated
        </>
      )}
    </Badge>
  );
};

export default QuestionSourceBadge;
