import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Checkbox } from '@/components/ui/checkbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { VoiceInput } from '@/components/ui/voice-input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Clock, X, XCircle, Sparkles, Check, X as XIcon, Brain, Loader2, FileUp, Pencil, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useScrapingStatus } from '@/hooks/useScrapingStatus';

interface QuestionFieldProps {
  question: {
    id: string;
    question_text: string;
    question_type: string;
    options: any;
    is_required: boolean;
    validation_type?: string;
    accepts_documents?: boolean;
  };
  value: string;
  status: 'answered' | 'skipped' | 'answer_later' | 'auto_answered';
  onChange: (value: string, status: 'answered' | 'skipped' | 'answer_later' | 'auto_answered') => void;
  hideLaterButton?: boolean;
  industryName?: string;
  userId?: string;
  showEditButtons?: boolean;
  onEdit?: () => void;
  onDelete?: () => void;
  hideQuestionText?: boolean;
}

const QuestionField = ({ question, value, status, onChange, hideLaterButton = false, industryName, userId, showEditButtons = false, onEdit, onDelete, hideQuestionText = false }: QuestionFieldProps) => {
  const [isEnhancing, setIsEnhancing] = useState(false);
  const [enhancedAnswer, setEnhancedAnswer] = useState<string | null>(null);
  const [showEnhancedDialog, setShowEnhancedDialog] = useState(false);
  const [isPredicting, setIsPredicting] = useState(false);
  const [predictedAnswer, setPredictedAnswer] = useState<string | null>(null);
  const [showPredictedDialog, setShowPredictedDialog] = useState(false);
  const [validationError, setValidationError] = useState<string>('');
  const [isExtractingText, setIsExtractingText] = useState(false);
  const [uploadedDocument, setUploadedDocument] = useState<string | null>(null);
  const { loading: isCheckingScraping, hasCompleted: hasSuccessfulScraping } = useScrapingStatus();
  const { toast } = useToast();


  const validateInput = (inputValue: string): boolean => {
    if (!question.validation_type || question.validation_type === 'free_text') {
      setValidationError('');
      return true;
    }

    if (question.validation_type === 'email') {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(inputValue)) {
        setValidationError('Please enter a valid email address');
        return false;
      }
    }

    if (question.validation_type === 'phone_number') {
      const phoneRegex = /^[\d\s\-\+\(\)]+$/;
      if (!phoneRegex.test(inputValue) || inputValue.replace(/\D/g, '').length < 10) {
        setValidationError('Please enter a valid phone number (at least 10 digits)');
        return false;
      }
    }

    if (question.validation_type === 'digits_only') {
      const digitsRegex = /^\d+$/;
      if (!digitsRegex.test(inputValue)) {
        setValidationError('Please enter only digits (numbers)');
        return false;
      }
    }

    setValidationError('');
    return true;
  };

  const handleInputChange = (newValue: string) => {
    onChange(newValue, 'answered');
    if (newValue) {
      validateInput(newValue);
    } else {
      setValidationError('');
    }
  };

  const handleEnhanceAnswer = async () => {
    if (!value || value.trim() === '') {
      toast({
        title: "Cannot enhance",
        description: "Please enter an answer first",
        variant: "destructive",
      });
      return;
    }

    setIsEnhancing(true);
    try {
      const { data, error } = await supabase.functions.invoke('enhance-answer', {
        body: { answer: value, industryName }
      });

      if (error) throw error;

      if (data?.error) {
        throw new Error(data.error);
      }

      setEnhancedAnswer(data.enhancedAnswer);
      setShowEnhancedDialog(true);
    } catch (error) {
      console.error('Error enhancing answer:', error);
      toast({
        title: "Enhancement failed",
        description: error instanceof Error ? error.message : "Failed to enhance answer. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsEnhancing(false);
    }
  };

  const handleAcceptEnhanced = () => {
    if (enhancedAnswer) {
      onChange(enhancedAnswer, 'answered');
      setEnhancedAnswer(null);
      setShowEnhancedDialog(false);
    }
  };

  const handleRejectEnhanced = () => {
    setEnhancedAnswer(null);
    setShowEnhancedDialog(false);
  };

  const handlePredictAnswer = async () => {
    setIsPredicting(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      
      if (!user) {
        throw new Error('You must be logged in to use predictions');
      }

      const { data, error } = await supabase.functions.invoke('predict-answer', {
        body: { 
          questionText: question.question_text,
          userId: user.id,
          industryName 
        }
      });

      if (error) throw error;

      if (data?.error) {
        throw new Error(data.error);
      }

      setPredictedAnswer(data.predictedAnswer);
      setShowPredictedDialog(true);
    } catch (error) {
      console.error('Error predicting answer:', error);
      toast({
        title: "Prediction failed",
        description: error instanceof Error ? error.message : "Failed to predict answer. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsPredicting(false);
    }
  };

  const handleAcceptPredicted = () => {
    if (predictedAnswer) {
      // Validate the predicted answer before accepting
      const isValid = validateInput(predictedAnswer);
      if (!isValid && question.validation_type && question.validation_type !== 'free_text') {
        toast({
          title: "Validation Error",
          description: `The predicted answer doesn't match the required format for ${question.validation_type.replace('_', ' ')}. Please edit it manually.`,
          variant: "destructive",
        });
        return;
      }
      onChange(predictedAnswer, 'answered');
      setPredictedAnswer(null);
      setShowPredictedDialog(false);
    }
  };

  const handleRejectPredicted = () => {
    setPredictedAnswer(null);
    setShowPredictedDialog(false);
  };

  const handleDocumentUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    console.log('File object:', file);
    console.log('File name:', file.name, 'File type:', file.type, 'File size:', file.size);

    // Check file type (text documents only)
    const allowedTypes = ['text/plain', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'];
    if (!allowedTypes.includes(file.type)) {
      toast({
        title: "Invalid file type",
        description: "Please upload a text document (.txt, .doc, .docx)",
        variant: "destructive",
      });
      return;
    }

    // Check file size (max 10MB)
    if (file.size > 10 * 1024 * 1024) {
      toast({
        title: "File too large",
        description: "Please upload a file smaller than 10MB",
        variant: "destructive",
      });
      return;
    }

    // Immediately mark document as uploaded and set status to answered
    setUploadedDocument(file.name);
    onChange(value || '[Document uploaded]', 'answered');
    
    toast({
      title: "Document uploaded",
      description: "Text extraction is processing in the background",
    });

    // Reset file input
    event.target.value = '';

    // Extract text in background (don't await)
    ;(async () => {
      try {
        setIsExtractingText(true);

        const isDocx = file.type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' || file.name.toLowerCase().endsWith('.docx');
        const isDoc = file.type === 'application/msword' || file.name.toLowerCase().endsWith('.doc');

        if (isDoc) {
          setIsExtractingText(false);
          toast({
            title: 'Unsupported file format',
            description: 'Legacy .doc is not supported. Please upload a .docx or .txt file.',
            variant: 'destructive',
          });
          return;
        }

        let payload: any;
        if (file.type === 'text/plain') {
          const textContent = await file.text();
          console.log('Text file content read, length:', textContent.length, 'content:', textContent);
          payload = { name: file.name, type: file.type, content: textContent };
          console.log('Payload prepared:', JSON.stringify(payload).substring(0, 200));
        } else if (isDocx) {
          const arrayBuffer = await file.arrayBuffer();
          const bytes = new Uint8Array(arrayBuffer);
          let binary = '';
          for (let i = 0; i < bytes.length; i++) {
            binary += String.fromCharCode(bytes[i]);
          }
          const base64 = btoa(binary);
          payload = { name: file.name, type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', contentBase64: base64 };
        } else {
          setIsExtractingText(false);
          toast({
            title: 'Invalid file type',
            description: 'Please upload a text document (.txt or .docx)',
            variant: 'destructive',
          });
          return;
        }

        const { data, error } = await supabase.functions.invoke('extract-document-text', {
          body: payload,
        });

        setIsExtractingText(false);

        if (error || data?.error) {
          console.error('Error extracting document text:', error || data?.error);
          toast({
            title: 'Extraction completed with issues',
            description: 'Document was uploaded but text extraction encountered an error',
            variant: 'destructive',
          });
          return;
        }

        const extractedText: string = data.extractedText ?? '';
        const currentValue = value || '';
        let newValue = currentValue;

        if (currentValue === '[Document uploaded]') {
          // Replace placeholder even if extracted text is empty (to avoid showing placeholder to admins)
          newValue = extractedText;
        } else if (extractedText && extractedText.trim()) {
          newValue = currentValue ? `${currentValue}\n\n${extractedText}` : extractedText;
        } else {
          // Nothing to append and no placeholder to replace
          toast({
            title: 'No text found',
            description: 'The uploaded document did not contain extractable text.',
          });
          return;
        }

        handleInputChange(newValue);

        // Immediately save the extracted text to database (even if empty to clear placeholder)
        if (userId !== undefined) {
          supabase
            .from('user_responses')
            .upsert({
              user_id: userId,
              question_id: question.id,
              response_value: newValue,
              response_status: 'answered',
            }, { onConflict: 'user_id,question_id' })
            .then(({ error }) => {
              if (error) {
                console.error('Error saving extracted text:', error);
              }
            });
        }

        if (extractedText && extractedText.trim()) {
          toast({
            title: 'Text extracted successfully',
            description: 'The document text has been added to your answer',
          });
        }
      } catch (error) {
        setIsExtractingText(false);
        console.error('Error extracting document text:', error);
        toast({
          title: 'Extraction failed',
          description: 'Document was uploaded but text extraction failed',
          variant: 'destructive',
        });
      }
    })();
  };

  const isTextBasedQuestion = question.question_type === 'text' || question.question_type === 'textarea';

  const renderField = () => {
    switch (question.question_type) {
      case 'text':
        return (
          <div className="space-y-2">
            <div className="flex space-x-2">
              <Input
                value={value}
                onChange={(e) => handleInputChange(e.target.value)}
                placeholder={
                  question.validation_type === 'email' 
                    ? 'Enter your email...' 
                    : question.validation_type === 'phone_number'
                    ? 'Enter your phone number...'
                    : question.validation_type === 'digits_only'
                    ? 'Enter numbers only...'
                    : 'Enter your answer...'
                }
                type={question.validation_type === 'email' ? 'email' : 'text'}
                disabled={status === 'skipped' || status === 'answer_later'}
                className="flex-1"
              />
              {(status === 'answered' || status === 'auto_answered') && (
                <div className="flex items-center gap-1">
                  <VoiceInput onTranscript={(text) => handleInputChange(value + (value ? ' ' : '') + text)} />
                  {question.accepts_documents && (
                    <>
                      <input
                        type="file"
                        id={`file-upload-${question.id}`}
                        accept=".txt,.doc,.docx,text/plain,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                        onChange={handleDocumentUpload}
                        className="hidden"
                      />
                      <Button
                        type="button"
                        variant={uploadedDocument ? "default" : "outline"}
                        size="icon"
                        onClick={() => document.getElementById(`file-upload-${question.id}`)?.click()}
                        disabled={isExtractingText}
                        className="h-10 w-10 shrink-0"
                        title={uploadedDocument ? `Document uploaded: ${uploadedDocument}` : 'Upload document to extract text'}
                      >
                        {isExtractingText ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : uploadedDocument ? (
                          <Check className="h-4 w-4" />
                        ) : (
                          <FileUp className="h-4 w-4" />
                        )}
                      </Button>
                    </>
                  )}
                  {!isCheckingScraping && hasSuccessfulScraping && (
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      onClick={handlePredictAnswer}
                      disabled={isPredicting}
                      className="h-10 w-10 shrink-0"
                      title={isPredicting ? 'Predicting...' : 'Predict answer using company data'}
                    >
                      {isPredicting ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Brain className="h-4 w-4" />
                      )}
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    onClick={handleEnhanceAnswer}
                    disabled={isEnhancing || !value}
                    className="h-10 w-10 shrink-0"
                    title={isEnhancing ? 'Enhancing...' : 'Enhance answer with AI'}
                  >
                    {isEnhancing ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Sparkles className="h-4 w-4" />
                    )}
                  </Button>
                </div>
              )}
            </div>
            {validationError && (
              <p className="text-sm text-destructive">{validationError}</p>
            )}
          </div>
        );

      case 'textarea':
        return (
          <div className="space-y-2">
            <div className="flex space-x-2">
              <Textarea
                value={value}
                onChange={(e) => handleInputChange(e.target.value)}
                placeholder={
                  question.validation_type === 'email' 
                    ? 'Enter your email...' 
                    : question.validation_type === 'phone_number'
                    ? 'Enter your phone number...'
                    : question.validation_type === 'digits_only'
                    ? 'Enter numbers only...'
                    : 'Enter your detailed answer...'
                }
                rows={4}
                disabled={status === 'skipped' || status === 'answer_later'}
                className="flex-1"
              />
              {(status === 'answered' || status === 'auto_answered') && (
                <div className="flex flex-col gap-1">
                  <VoiceInput onTranscript={(text) => handleInputChange(value + (value ? ' ' : '') + text)} />
                  {question.accepts_documents && (
                    <>
                      <input
                        type="file"
                        id={`file-upload-textarea-${question.id}`}
                        accept=".txt,.doc,.docx,text/plain,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                        onChange={handleDocumentUpload}
                        className="hidden"
                      />
                      <Button
                        type="button"
                        variant={uploadedDocument ? "default" : "outline"}
                        size="icon"
                        onClick={() => document.getElementById(`file-upload-textarea-${question.id}`)?.click()}
                        disabled={isExtractingText}
                        className="h-10 w-10 shrink-0"
                        title={uploadedDocument ? `Document uploaded: ${uploadedDocument}` : 'Upload document to extract text'}
                      >
                        {isExtractingText ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : uploadedDocument ? (
                          <Check className="h-4 w-4" />
                        ) : (
                          <FileUp className="h-4 w-4" />
                        )}
                      </Button>
                    </>
                  )}
                  {!isCheckingScraping && hasSuccessfulScraping && (
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      onClick={handlePredictAnswer}
                      disabled={isPredicting}
                      className="h-10 w-10 shrink-0"
                      title={isPredicting ? 'Predicting...' : 'Predict answer using company data'}
                    >
                      {isPredicting ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Brain className="h-4 w-4" />
                      )}
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    onClick={handleEnhanceAnswer}
                    disabled={isEnhancing || !value}
                    className="h-10 w-10 shrink-0"
                    title={isEnhancing ? 'Enhancing...' : 'Enhance answer with AI'}
                  >
                    {isEnhancing ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Sparkles className="h-4 w-4" />
                    )}
                  </Button>
                </div>
              )}
            </div>
            {validationError && (
              <p className="text-sm text-destructive">{validationError}</p>
            )}
          </div>
        );

      case 'select':
        return (
          <Select 
            value={value} 
            onValueChange={(val) => onChange(val, status === 'auto_answered' ? 'answered' : status)}
            disabled={status === 'skipped' || status === 'answer_later'}
          >
            <SelectTrigger>
              <SelectValue placeholder="Select an option..." />
            </SelectTrigger>
            <SelectContent>
              {question.options?.map((option: string, index: number) => (
                <SelectItem key={index} value={option}>
                  {option}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        );

      case 'radio':
        return (
          <RadioGroup 
            value={value} 
            onValueChange={(val) => onChange(val, status === 'auto_answered' ? 'answered' : status)}
            disabled={status === 'skipped' || status === 'answer_later'}
          >
            {question.options?.map((option: string, index: number) => (
              <div key={index} className="flex items-center space-x-2">
                <RadioGroupItem 
                  value={option} 
                  id={`${question.id}-${index}`}
                  disabled={status === 'skipped' || status === 'answer_later'}
                />
                <Label htmlFor={`${question.id}-${index}`}>{option}</Label>
              </div>
            ))}
          </RadioGroup>
        );

      case 'checkbox':
        const selectedValues = value ? value.split(',') : [];
        
        const handleCheckboxChange = (option: string, checked: boolean) => {
          let newValues = [...selectedValues];
          if (checked) {
            if (!newValues.includes(option)) {
              newValues.push(option);
            }
          } else {
            newValues = newValues.filter(v => v !== option);
          }
          onChange(newValues.join(','), status === 'auto_answered' ? 'answered' : status);
        };

        return (
          <div className="space-y-2">
            {question.options?.map((option: string, index: number) => (
              <div key={index} className="flex items-center space-x-2">
                <Checkbox
                  id={`${question.id}-${index}`}
                  checked={selectedValues.includes(option)}
                  onCheckedChange={(checked) => handleCheckboxChange(option, checked as boolean)}
                  disabled={status === 'skipped' || status === 'answer_later'}
                />
                <Label htmlFor={`${question.id}-${index}`}>{option}</Label>
              </div>
            ))}
          </div>
        );

      default:
        return (
          <div className="flex space-x-2">
            <Input
              value={value}
              onChange={(e) => onChange(e.target.value, status === 'auto_answered' ? 'answered' : status)}
              placeholder="Enter your answer..."
              disabled={status === 'skipped' || status === 'answer_later'}
              className="flex-1"
            />
            {(status === 'answered' || status === 'auto_answered') && (
              <div className="flex items-end">
                <VoiceInput onTranscript={(text) => onChange(value + (value ? ' ' : '') + text, status === 'auto_answered' ? 'answered' : status)} />
              </div>
            )}
          </div>
        );
    }
  };

  return (
    <>
      <Dialog open={showEnhancedDialog} onOpenChange={setShowEnhancedDialog}>
        <DialogContent className="sm:max-w-[500px] max-h-[90vh] flex flex-col">
          <DialogHeader className="shrink-0">
            <DialogTitle className="flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-primary" />
              AI Enhanced Version
            </DialogTitle>
            <DialogDescription>
              Review the AI-enhanced version of your answer below
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 flex flex-col min-h-0">
            <div className="overflow-y-auto flex-1 pr-2">
              <p className="text-sm leading-relaxed whitespace-pre-wrap">{enhancedAnswer}</p>
            </div>
            <div className="flex gap-2 shrink-0 pt-2 border-t">
              <Button
                type="button"
                onClick={handleAcceptEnhanced}
                className="flex-1"
              >
                <Check className="h-4 w-4 mr-2" />
                Accept
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={handleRejectEnhanced}
                className="flex-1"
              >
                <XIcon className="h-4 w-4 mr-2" />
                Reject
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={showPredictedDialog} onOpenChange={setShowPredictedDialog}>
        <DialogContent className="sm:max-w-[500px] max-h-[90vh] flex flex-col">
          <DialogHeader className="shrink-0">
            <DialogTitle className="flex items-center gap-2">
              <Brain className="h-5 w-5 text-primary" />
              AI Predicted Answer
            </DialogTitle>
            <DialogDescription>
              Based on your company website data and industry
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 flex flex-col min-h-0">
            <div className="overflow-y-auto flex-1 pr-2">
              <p className="text-sm leading-relaxed whitespace-pre-wrap">{predictedAnswer}</p>
            </div>
            <div className="flex gap-2 shrink-0 pt-2 border-t">
              <Button
                type="button"
                onClick={handleAcceptPredicted}
                className="flex-1"
              >
                <Check className="h-4 w-4 mr-2" />
                Use This
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={handleRejectPredicted}
                className="flex-1"
              >
                <XIcon className="h-4 w-4 mr-2" />
                Cancel
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <div className="space-y-4">
        <div className="flex items-start justify-between">
        {!hideQuestionText && (
          <div className="space-y-2">
            <Label className="text-base font-medium leading-6 flex items-center gap-2">
              {question.question_text}
              {question.is_required && <span className="text-destructive ml-1">*</span>}
              {status === 'auto_answered' && (
                <Badge variant="secondary" className="text-xs font-normal">
                  <Sparkles className="h-3 w-3 mr-1" />
                  Auto-filled
                </Badge>
              )}
            </Label>
          </div>
        )}
        
        {/* Action buttons positioned top-right - all same size in one line */}
        <div className="flex gap-1 ml-4">
          {!hideQuestionText && showEditButtons && onEdit && onDelete && (
            <>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={onEdit}
                className="h-7 px-3 text-xs"
                title="Edit question"
              >
                <Pencil className="h-3 w-3 mr-1" />
                Edit
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={onDelete}
                className="h-7 px-3 text-xs"
                title="Delete question"
              >
                <Trash2 className="h-3 w-3 mr-1" />
                Delete
              </Button>
            </>
          )}
          {!hideQuestionText && (status === 'answered' || status === 'auto_answered') && (
            <>
              {!hideLaterButton && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => onChange('', 'answer_later')}
                  className="h-7 px-3 text-xs"
                  title="Answer this question later"
                >
                  <Clock className="h-3 w-3 mr-1" />
                  Later
                </Button>
              )}
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => onChange('', 'skipped')}
                className="h-7 px-3 text-xs"
                title="Skip this question"
              >
                <X className="h-3 w-3 mr-1" />
                Ignore
              </Button>
            </>
          )}
          
          {(status === 'skipped' || status === 'answer_later') && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => onChange('', 'answered')}
              className="h-7 px-3 text-xs"
              title="Answer this question now"
            >
              Answer
            </Button>
          )}
        </div>
      </div>
      
      {/* Status indicators */}
      {status === 'skipped' && (
        <div className="flex items-center gap-2 p-3 bg-destructive/10 text-destructive rounded-md">
          <XCircle className="h-4 w-4" />
          <span className="text-sm font-medium">Question skipped</span>
        </div>
      )}
      
      {status === 'answer_later' && (
        <div className="flex items-center gap-2 p-3 bg-amber-100 dark:bg-amber-900/20 text-amber-700 dark:text-amber-400 rounded-md">
          <Clock className="h-4 w-4" />
          <span className="text-sm font-medium">Will answer later</span>
        </div>
      )}
      
      {/* Question input field */}
      {(status === 'answered' || status === 'auto_answered') && (
        <div className="mt-3">
          {renderField()}
        </div>
      )}
      </div>
    </>
  );
};

export default QuestionField;