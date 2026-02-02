import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';

interface ProgressSegment {
  id: string;
  title: string;
  answered: number;
  total: number;
  index: number;
  completed?: boolean;
}

interface SegmentedProgressBarProps {
  segments: ProgressSegment[];
  onSegmentClick?: (segmentIndex: number) => void;
  className?: string;
  showLabels?: boolean;
  currentSegmentIndex?: number;
}

const SegmentedProgressBar = ({ 
  segments, 
  onSegmentClick, 
  className,
  showLabels = true,
  currentSegmentIndex 
}: SegmentedProgressBarProps) => {
  const completedSections = segments.filter(segment => segment.completed).length;
  const totalSections = segments.length;
  const overallProgress = totalSections > 0 ? (completedSections / totalSections) * 100 : 0;

  return (
    <div className={cn("space-y-2", className)}>
      {showLabels && (
        <div className="flex justify-between items-center text-sm">
          <span className="font-medium">Quiz Progress</span>
          <span className="text-muted-foreground">
            {Math.round(overallProgress)}% completed
          </span>
        </div>
      )}
      
      <div className="relative h-3 bg-muted rounded-full overflow-hidden">
        {/* Individual section fills and clickable areas combined */}
        {segments.map((segment, index) => {
          const sectorWidth = 100 / segments.length;
          const leftPosition = index * sectorWidth;
          const isCurrentSegment = currentSegmentIndex !== undefined && currentSegmentIndex === segment.index;
          
          return (
            <div
              key={segment.id}
              className={cn(
                "absolute inset-y-0 transition-all duration-500 ease-in-out",
                isCurrentSegment 
                  ? "bg-accent/80 shadow-md" 
                  : segment.completed 
                    ? "bg-primary" 
                    : "bg-muted",
                onSegmentClick && "cursor-pointer",
                onSegmentClick && "hover:brightness-110"
              )}
              style={{ 
                left: `${leftPosition}%`, 
                width: `${sectorWidth}%`
              }}
              onClick={() => onSegmentClick?.(segment.index)}
              title={`${segment.title}${isCurrentSegment ? ' (current)' : ''}`}
            >
              {/* Sector divider lines - thicker */}
              {index > 0 && (
                <div className="absolute left-0 inset-y-0 w-0.5 bg-background z-10" />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default SegmentedProgressBar;