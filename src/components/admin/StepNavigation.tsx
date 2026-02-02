import { Button } from '@/components/ui/button';
import { ChevronLeft, ChevronRight, Upload, FileText, Brain, ClipboardCheck, Phone, FileUp } from 'lucide-react';
import { cn } from '@/lib/utils';

interface Step {
  id: string;
  label: string;
  icon: React.ReactNode;
}

interface StepNavigationProps {
  currentStep: string;
  onStepChange: (step: string) => void;
  completedSteps?: string[];
}

const steps: Step[] = [
  { id: 'upload', label: 'Upload', icon: <Upload className="h-4 w-4" /> },
  { id: 'consolidation', label: 'Consolidation', icon: <FileText className="h-4 w-4" /> },
  { id: 'quiz', label: 'Quiz', icon: <ClipboardCheck className="h-4 w-4" /> },
  { id: 'onboarding_call', label: 'Onboarding Call', icon: <Phone className="h-4 w-4" /> },
  { id: 'onboard_upload', label: 'Onboard Upload', icon: <FileUp className="h-4 w-4" /> },
  { id: 'onboarding_consolidation', label: 'Onboard Consolidation', icon: <FileText className="h-4 w-4" /> },
  { id: 'script_input_quiz', label: 'Script Input Quiz', icon: <Brain className="h-4 w-4" /> },
];

export function StepNavigation({ currentStep, onStepChange, completedSteps = [] }: StepNavigationProps) {
  const currentIndex = steps.findIndex(s => s.id === currentStep);
  const canGoPrevious = currentIndex > 0;
  const canGoNext = currentIndex < steps.length - 1;

  const handlePrevious = () => {
    if (canGoPrevious) {
      onStepChange(steps[currentIndex - 1].id);
    }
  };

  const handleNext = () => {
    if (canGoNext) {
      onStepChange(steps[currentIndex + 1].id);
    }
  };

  return (
    <div className="space-y-4">
      {/* Step indicators */}
      <div className="flex items-center justify-between gap-2">
        {steps.map((step, index) => {
          const isActive = step.id === currentStep;
          const isCompleted = completedSteps.includes(step.id);
          const isPast = index < currentIndex;

          return (
            <div key={step.id} className="flex items-center flex-1">
              <button
                onClick={() => onStepChange(step.id)}
                className={cn(
                  "flex items-center gap-2 px-4 py-2 rounded-lg transition-all w-full !cursor-pointer [&_*]:!cursor-pointer",
                  isActive && "bg-primary text-primary-foreground shadow-lg",
                  !isActive && isCompleted && "bg-muted hover:bg-muted/80",
                  !isActive && !isCompleted && isPast && "bg-muted/50 hover:bg-muted/70",
                  !isActive && !isCompleted && !isPast && "bg-secondary hover:bg-secondary/80"
                )}
              >
                {step.icon}
                <span className="text-sm font-medium">{step.label}</span>
                {isCompleted && !isActive && (
                  <span className="ml-auto text-green-500">✓</span>
                )}
              </button>
              {index < steps.length - 1 && (
                <ChevronRight className="h-4 w-4 mx-1 text-muted-foreground flex-shrink-0" />
              )}
            </div>
          );
        })}
      </div>

      {/* Navigation buttons */}
      <div className="flex justify-between">
        <Button
          onClick={handlePrevious}
          disabled={!canGoPrevious}
          variant="outline"
          size="sm"
        >
          <ChevronLeft className="h-4 w-4 mr-1" />
          Previous
        </Button>
        <Button
          onClick={handleNext}
          disabled={!canGoNext}
          variant="outline"
          size="sm"
        >
          Next
          <ChevronRight className="h-4 w-4 ml-1" />
        </Button>
      </div>
    </div>
  );
}
