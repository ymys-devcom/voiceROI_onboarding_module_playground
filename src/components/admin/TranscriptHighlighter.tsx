import { Textarea } from '@/components/ui/textarea';
import { HoverCard, HoverCardContent, HoverCardTrigger } from '@/components/ui/hover-card';
import { AlertCircle } from 'lucide-react';

interface Inconsistency {
  position: number;
  text: string;
  sourceTranscripts: number[];
  severity: 'high' | 'medium' | 'low';
  description: string;
}

interface TranscriptHighlighterProps {
  text: string;
  inconsistencies: Inconsistency[];
  onTextChange: (text: string) => void;
}

const TranscriptHighlighter = ({ text, inconsistencies, onTextChange }: TranscriptHighlighterProps) => {
  const getSeverityColor = (severity: string) => {
    switch (severity) {
      case 'high':
        return 'bg-destructive/20 border-destructive';
      case 'medium':
        return 'bg-yellow-500/20 border-yellow-500';
      case 'low':
        return 'bg-green-500/20 border-green-500';
      default:
        return 'bg-muted';
    }
  };

  const getSeverityBadge = (severity: string) => {
    switch (severity) {
      case 'high':
        return 'High Priority';
      case 'medium':
        return 'Medium Priority';
      case 'low':
        return 'Low Priority';
      default:
        return 'Unknown';
    }
  };

  if (inconsistencies.length === 0) {
    return (
      <Textarea
        value={text}
        onChange={(e) => onTextChange(e.target.value)}
        className="min-h-[400px] font-mono text-sm"
        placeholder="Consolidated transcript will appear here..."
      />
    );
  }

  return (
    <div className="space-y-4">
      <Textarea
        value={text}
        onChange={(e) => onTextChange(e.target.value)}
        className="min-h-[400px] font-mono text-sm"
        placeholder="Consolidated transcript will appear here..."
      />
      
      {inconsistencies.length > 0 && (
        <div className="space-y-2">
          <h4 className="text-sm font-medium flex items-center gap-2">
            <AlertCircle className="w-4 h-4" />
            Inconsistencies Found ({inconsistencies.length})
          </h4>
          <div className="space-y-2">
            {inconsistencies.map((inc, index) => (
              <HoverCard key={index}>
                <HoverCardTrigger>
                  <div
                    className={`p-3 rounded-md border-l-4 cursor-help ${getSeverityColor(inc.severity)}`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium">{inc.text}</span>
                      <span className="text-xs px-2 py-1 rounded bg-background/50">
                        {getSeverityBadge(inc.severity)}
                      </span>
                    </div>
                  </div>
                </HoverCardTrigger>
                <HoverCardContent className="w-80">
                  <div className="space-y-2">
                    <h5 className="font-semibold">Inconsistency Details</h5>
                    <p className="text-sm text-muted-foreground">{inc.description}</p>
                    <div className="text-xs text-muted-foreground">
                      Found in transcripts: {inc.sourceTranscripts.join(', ')}
                    </div>
                  </div>
                </HoverCardContent>
              </HoverCard>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default TranscriptHighlighter;
