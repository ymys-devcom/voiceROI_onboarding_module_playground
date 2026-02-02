import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Separator } from '@/components/ui/separator';
import { Loader2 } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useNavigate } from 'react-router-dom';

interface Industry {
  id: string;
  name: string;
}

interface CreateClientModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onClientCreated?: () => void;
}

export const CreateClientModal = ({ open, onOpenChange, onClientCreated }: CreateClientModalProps) => {
  const { toast } = useToast();
  const navigate = useNavigate();
  const [creating, setCreating] = useState(false);
  const [clientName, setClientName] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [clientEmail, setClientEmail] = useState('');
  const [industryId, setIndustryId] = useState('');
  const [industries, setIndustries] = useState<Industry[]>([]);
  const [onboardingFlow, setOnboardingFlow] = useState<'manual' | 'ai_automated'>('ai_automated');

  useEffect(() => {
    if (open) {
      fetchIndustries();
    }
  }, [open]);

  const fetchIndustries = async () => {
    const { data, error } = await supabase
      .from('industries')
      .select('id, name')
      .eq('is_active', true)
      .order('name');

    if (error) {
      console.error('Error fetching industries:', error);
      toast({
        title: 'Error',
        description: 'Failed to load industries',
        variant: 'destructive',
      });
    } else {
      setIndustries(data || []);
    }
  };

  const resetForm = () => {
    setClientName('');
    setCompanyName('');
    setClientEmail('');
    setIndustryId('');
    setOnboardingFlow('ai_automated');
  };

  const handleCreateClient = async () => {
    if (!clientName.trim() || !companyName.trim() || !clientEmail.trim()) {
      toast({
        title: 'Error',
        description: 'Please fill in all required fields',
        variant: 'destructive',
      });
      return;
    }

    if (onboardingFlow === 'manual' && !industryId) {
      toast({
        title: 'Error',
        description: 'Industry is required for manual onboarding flow',
        variant: 'destructive',
      });
      return;
    }

    setCreating(true);
    try {
      const { data, error } = await supabase.functions.invoke('create-client', {
        body: {
          clientName,
          companyName,
          clientEmail,
          industryId: onboardingFlow === 'manual' ? industryId : null,
          onboardingFlow
        }
      });

      if (error) throw error;
      if (data.error) throw new Error(data.error);

      toast({
        title: 'Success',
        description: 'Client created successfully',
      });

      resetForm();
      onOpenChange(false);
      onClientCreated?.();
      
      // Navigate to client review page
      navigate(`/admin/client/${data.userId}`);
    } catch (error: any) {
      console.error('Error creating client:', error);
      toast({
        title: 'Error',
        description: error.message || 'Failed to create client',
        variant: 'destructive',
      });
    } finally {
      setCreating(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle>Create New Client</DialogTitle>
          <DialogDescription>
            Enter the basic information about the client
          </DialogDescription>
        </DialogHeader>
        
        <Separator />
        
        <div className="space-y-4 py-4">
          <div className="space-y-2">
            <Label htmlFor="clientName">Client Name *</Label>
            <Input
              id="clientName"
              placeholder="Enter client's full name"
              value={clientName}
              onChange={(e) => setClientName(e.target.value)}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="companyName">Company Name *</Label>
            <Input
              id="companyName"
              placeholder="Enter company name"
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="clientEmail">Client Email *</Label>
            <Input
              id="clientEmail"
              type="email"
              placeholder="Enter client's email address"
              value={clientEmail}
              onChange={(e) => setClientEmail(e.target.value)}
            />
          </div>

          <div className="space-y-2">
            <Label>Onboarding Flow *</Label>
            <RadioGroup value={onboardingFlow} onValueChange={(value: 'manual' | 'ai_automated') => setOnboardingFlow(value)}>
              <div className="flex items-center space-x-2">
                <RadioGroupItem value="ai_automated" id="ai_automated" />
                <Label htmlFor="ai_automated" className="font-normal cursor-pointer">
                  AI Automated Flow (Recommended)
                </Label>
              </div>
              <div className="flex items-center space-x-2">
                <RadioGroupItem value="manual" id="manual" />
                <Label htmlFor="manual" className="font-normal cursor-pointer">
                  Manual Flow
                </Label>
              </div>
            </RadioGroup>
            <p className="text-xs text-muted-foreground">
              {onboardingFlow === 'ai_automated' 
                ? 'Upload transcripts and contract to automatically generate a customized quiz'
                : 'Manually select industry and template'}
            </p>
          </div>

          {onboardingFlow === 'manual' && (
            <div className="space-y-2">
              <Label htmlFor="industry">Industry *</Label>
              <Select value={industryId} onValueChange={setIndustryId}>
                <SelectTrigger>
                  <SelectValue placeholder="Select industry" />
                </SelectTrigger>
                <SelectContent>
                  {industries.map((industry) => (
                    <SelectItem key={industry.id} value={industry.id}>
                      {industry.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
        </div>

        <div className="flex justify-end gap-3">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={handleCreateClient} disabled={creating}>
            {creating ? (
              <>
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                Creating...
              </>
            ) : (
              'Create Client'
            )}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};
