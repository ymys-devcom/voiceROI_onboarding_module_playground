import { Badge } from '@/components/ui/badge';
import { BookOpen, Sparkles } from 'lucide-react';

interface QuestionSourceBadgeProps {
  source: 'preset' | 'ai_generated';
}

const QuestionSourceBadge = ({ source }: QuestionSourceBadgeProps) => {
  return (
    <Badge 
      variant={source === 'preset' ? 'secondary' : 'default'}
      className={source === 'ai_generated' ? 'bg-green-500 hover:bg-green-600 text-white' : ''}
    >
      {source === 'preset' ? (
        <BookOpen className="w-3 h-3" />
      ) : (
        <Sparkles className="w-3 h-3" />
      )}
    </Badge>
  );
};

export default QuestionSourceBadge;
