import { useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { AlertCircle, CheckCircle } from 'lucide-react';
import { cn } from '@/lib/utils';

interface ConflictOption {
  transcriptNumber: number;
  value: string;
}

interface Conflict {
  id: string;
  position: number;
  text: string;
  options: ConflictOption[];
  severity: 'high' | 'medium' | 'low';
  description: string;
  context?: string;
}

interface ConflictResolverProps {
  conflicts: Conflict[];
  onResolve: (conflictId: string, selectedValue: string) => void;
  resolvedConflicts: Record<string, string>;
}

export const ConflictResolver = ({ conflicts, onResolve, resolvedConflicts }: ConflictResolverProps) => {
  const [manualValues, setManualValues] = useState<Record<string, string>>({});
  const getSeverityColor = (severity: string) => {
    switch (severity) {
      case 'high':
        return 'destructive';
      case 'medium':
        return 'warning';
      case 'low':
        return 'secondary';
      default:
        return 'secondary';
    }
  };

  const getSeverityLabel = (severity: string) => {
    switch (severity) {
      case 'high':
        return 'High Priority';
      case 'medium':
        return 'Medium';
      case 'low':
        return 'Low Priority';
      default:
        return 'Unknown';
    }
  };

  if (conflicts.length === 0) {
    return (
      <Card className="border-green-500/20 bg-green-500/5">
        <CardContent className="pt-6">
          <div className="flex items-center gap-2 text-green-600">
            <CheckCircle className="w-5 h-5" />
            <p className="font-medium">No conflicts found - transcripts are consistent!</p>
          </div>
        </CardContent>
      </Card>
    );
  }

  const unresolvedCount = conflicts.filter(c => !resolvedConflicts[c.id]).length;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <AlertCircle className="w-5 h-5 text-destructive" />
          <h3 className="text-lg font-semibold">
            Resolve Conflicts ({unresolvedCount} of {conflicts.length} remaining)
          </h3>
        </div>
      </div>

      <div className="space-y-4">
        {conflicts.map((conflict) => {
          const isResolved = !!resolvedConflicts[conflict.id];
          const selectedValue = resolvedConflicts[conflict.id];
          
          // Extract conflict number from ID (e.g., "CONFLICT-1" -> "1")
          const conflictNumber = conflict.id.match(/\d+$/)?.[0] || '?';

          return (
            <Card 
              key={conflict.id}
              className={cn(
                "transition-all",
                isResolved && "opacity-60 border-green-500/30"
              )}
            >
              <CardHeader>
                <div className="flex items-start justify-between gap-4">
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-2">
                      <Badge variant="outline" className="font-mono font-semibold">
                        #{conflictNumber}
                      </Badge>
                      <CardTitle className="text-base">{conflict.text}</CardTitle>
                      <Badge variant={getSeverityColor(conflict.severity) as any}>
                        {getSeverityLabel(conflict.severity)}
                      </Badge>
                      {isResolved && (
                        <Badge variant="outline" className="border-green-500 text-green-600">
                          <CheckCircle className="w-3 h-3 mr-1" />
                          Resolved
                        </Badge>
                      )}
                    </div>
                    <CardDescription>{conflict.description}</CardDescription>
                    {conflict.context && (
                      <p className="text-xs text-muted-foreground mt-2 font-mono bg-muted/50 p-2 rounded">
                        Context: "{conflict.context}"
                      </p>
                    )}
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                <div className="space-y-2">
                  {Array.isArray(conflict.options) && conflict.options.length > 0 ? (
                    <div className="space-y-3">
                      <p className="text-sm font-medium">Choose the correct version:</p>
                      <Select
                        value={selectedValue}
                        onValueChange={(value) => onResolve(conflict.id, value)}
                      >
                        <SelectTrigger className="w-full bg-background border-border">
                          <SelectValue placeholder="Select the correct option..." />
                        </SelectTrigger>
                        <SelectContent className="bg-popover border-border z-50">
                          {(conflict.options ?? []).map((option, idx) => (
                            <SelectItem 
                              key={idx} 
                              value={option.value}
                              className="cursor-pointer hover:bg-accent"
                            >
                              <div className="flex items-center gap-2">
                                <Badge variant="secondary" className="text-xs">
                                  T{option.transcriptNumber}
                                </Badge>
                                <span className="text-sm">{option.value}</span>
                              </div>
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <p className="text-sm font-medium">Enter the correct value:</p>
                      <div className="flex gap-2">
                        <Input
                          placeholder="Type the correct value"
                          value={manualValues[conflict.id] ?? ''}
                          onChange={(e) => setManualValues((prev) => ({ ...prev, [conflict.id]: e.target.value }))}
                          className="bg-background border-border"
                        />
                        <Button
                          variant="default"
                          onClick={() => manualValues[conflict.id] && onResolve(conflict.id, manualValues[conflict.id])}
                          disabled={!manualValues[conflict.id]}
                        >
                          Confirm
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
};
