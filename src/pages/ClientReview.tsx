import { useEffect, useState, useCallback, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { useRole } from '@/hooks/useRole';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { AIAutomatedFlow } from '@/components/admin/AIAutomatedFlow';
import { ArrowLeft, User, Building, Mail, Calendar, FileText, LogOut, CheckCircle, Clock, Edit, Upload } from 'lucide-react';
import jsPDF from 'jspdf';
import QuestionField from '@/components/quiz/QuestionField';
import { Separator } from '@/components/ui/separator';
import { useToast } from '@/hooks/use-toast';
import { TranscriptUpload } from '@/components/admin/TranscriptUpload';
import { StepNavigation } from '@/components/admin/StepNavigation';

interface ClientProfile {
  id: string;
  user_id: string;
  full_name: string;
  email: string;
  company_name: string;
  created_at: string;
}

interface CompletedTemplate {
  id: string;
  name: string;
  description: string | null;
  is_basic_template: boolean;
  completed_at: string;
  has_confirmation: boolean;
  user_id: string | null;
}

interface AvailableTemplate {
  id: string;
  name: string;
  description: string | null;
  is_basic_template: boolean;
  user_id: string | null;
}

const ClientReview = () => {
  const { clientId } = useParams<{ clientId: string }>();
  const navigate = useNavigate();
  const { user, loading: authLoading } = useAuth();
  const { role, loading: roleLoading } = useRole();
  const { toast } = useToast();

  const handleSignOut = async () => {
    await user?.user_metadata ? supabase.auth.signOut() : null;
    navigate('/auth');
  };
  
  const [client, setClient] = useState<ClientProfile | null>(null);
  const [completedTemplates, setCompletedTemplates] = useState<CompletedTemplate[]>([]);
  const [availableTemplates, setAvailableTemplates] = useState<AvailableTemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const [onboardingFlow, setOnboardingFlow] = useState<'manual' | 'ai_automated'>('manual');
  const [currentStep, setCurrentStep] = useState<string>('upload');
  const [completedSteps, setCompletedSteps] = useState<string[]>([]);

  const hasFetchedRef = useRef(false);
  const initializedRef = useRef(false);

  // Redirect if not admin
  useEffect(() => {
    if (!authLoading && !roleLoading && (!user || role !== 'admin')) {
      navigate('/admin');
    }
  }, [user, role, authLoading, roleLoading, navigate]);

  useEffect(() => {
    if (user && role === 'admin' && clientId && !hasFetchedRef.current) {
      hasFetchedRef.current = true;
      fetchClientData();
    }
  }, [user, role, clientId]);

  const fetchClientData = async () => {
    if (!clientId) return;
    
    try {
      setLoading(true);

      // Fetch client profile
      const { data: profileData, error: profileError } = await supabase
        .from('profiles')
        .select('*')
        .eq('user_id', clientId)
        .maybeSingle();

      if (profileError) throw profileError;
      setClient(profileData);
      setOnboardingFlow((profileData as any)?.onboarding_flow || 'manual');

      // Fetch completed quiz templates for this client
      const { data: completionsData, error: completionsError } = await supabase
        .from('quiz_completions')
        .select('template_id, completed_at')
        .eq('user_id', clientId)
        .order('completed_at', { ascending: false });

      if (completionsError) throw completionsError;

      // Fetch template confirmations for this client
      const { data: confirmationsData, error: confirmationsError } = await supabase
        .from('template_confirmations')
        .select('template_id')
        .eq('user_id', clientId);

      if (confirmationsError) throw confirmationsError;

      // Fetch only the templates that the client actually completed
      const templateIds = (completionsData || [])
        .map(c => c.template_id)
        .filter((id): id is string => Boolean(id));

      const { data: templatesData, error: templatesError } = await supabase
        .from('quiz_templates')
        .select('id, name, description, is_basic_template, user_id')
        .in('id', templateIds);

      if (templatesError) throw templatesError;

      // Build templates list matched by template_id
      const templateMap = new Map((templatesData || []).map(t => [t.id, t]));

      // Check which templates are confirmed using template_confirmations table
      const confirmedTemplateIds = new Set(
        (confirmationsData || []).map(c => c.template_id)
      );

      const templates: CompletedTemplate[] = (completionsData || []).map((completion) => {
        const tpl = templateMap.get(completion.template_id as string);
        // A template is confirmed if there's a corresponding entry in template_confirmations
        const isConfirmed = confirmedTemplateIds.has(completion.template_id as string);
        
        return {
          id: tpl?.id || (completion.template_id as string) || 'unknown-template',
          name: tpl?.name || 'Quiz Template',
          description: tpl?.description || 'Completed quiz template',
          is_basic_template: tpl?.is_basic_template || false,
          completed_at: completion.completed_at,
          has_confirmation: isConfirmed,
          user_id: tpl?.user_id || null
        };
      });

      setCompletedTemplates(templates);

      // Fetch available templates for the client's industry
      if (profileData?.industry_id) {
        // Get the industry with its assigned template IDs
        const { data: industryData, error: industryError } = await supabase
          .from('industries')
          .select('assigned_template_ids')
          .eq('id', profileData.industry_id)
          .maybeSingle();

        if (industryError) throw industryError;

        const industryTemplateIds = (industryData?.assigned_template_ids || []) as string[];

        // Get the actual template details (only if there are industry templates)
        if (industryTemplateIds.length > 0) {
          const { data: allIndustryTemplates, error: allIndustryTemplatesError } = await supabase
            .from('quiz_templates')
            .select('id, name, description, is_basic_template, user_id')
            .in('id', industryTemplateIds)
            .eq('is_active', true);

          if (allIndustryTemplatesError) throw allIndustryTemplatesError;

          // Filter out completed templates
          const completedTemplateIds = new Set(templateIds);
          const available = (allIndustryTemplates || [])
            .filter(t => !completedTemplateIds.has(t.id))
            .map(t => ({
              id: t.id,
              name: t.name,
              description: t.description,
              is_basic_template: t.is_basic_template,
              user_id: t.user_id
            }));

          setAvailableTemplates(available);
        }
      }

    } catch (error) {
      console.error('Error fetching client data:', error);
      toast({
        title: "Error",
        description: "Failed to load client data",
        variant: "destructive",
      });
    } finally {
      initializedRef.current = true;
      setLoading(false);
    }
  };



  const showLoading = (!initializedRef.current) && (authLoading || roleLoading || loading);
  if (showLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-16 w-16 border-b-2 border-primary mx-auto mb-4"></div>
          <p className="text-muted-foreground">Loading client data...</p>
        </div>
      </div>
    );
  }

  if (!user || role !== 'admin') {
    return null;
  }

  return (
    <div className="min-h-screen bg-background">

      {/* Header */}
      <header className="border-b border-border bg-card">
        <div className="container mx-auto px-4 py-4">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-4">
              <Button variant="outline" onClick={() => navigate('/admin')}>
                <ArrowLeft className="w-4 h-4 mr-2" />
                Back to Admin
              </Button>
              <h1 className="text-2xl font-bold text-foreground">Client Review</h1>
              <Badge variant="destructive" className="hover:bg-destructive pointer-events-none">Admin</Badge>
            </div>
            <Button variant="outline" onClick={handleSignOut}>
              <LogOut className="w-4 h-4 mr-2" />
              Sign Out
            </Button>
          </div>
          
          {/* Client Info */}
          {client && (
            <Card>
              <CardContent className="pt-6">
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="flex items-center gap-2">
                    <User className="h-4 w-4 text-muted-foreground" />
                    <div>
                      <p className="text-sm text-muted-foreground">Name</p>
                      <p className="font-medium">{client.full_name || 'No name'}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Mail className="h-4 w-4 text-muted-foreground" />
                    <div>
                      <p className="text-sm text-muted-foreground">Email</p>
                      <p className="font-medium">{client.email || 'No email'}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Building className="h-4 w-4 text-muted-foreground" />
                    <div>
                      <p className="text-sm text-muted-foreground">Company</p>
                      <p className="font-medium">{client.company_name || 'No company'}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Calendar className="h-4 w-4 text-muted-foreground" />
                    <div>
                      <p className="text-sm text-muted-foreground">Joined</p>
                      <p className="font-medium">{new Date(client.created_at).toLocaleDateString()}</p>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      </header>

      <main className="container mx-auto px-4 py-8">
        <Tabs defaultValue={onboardingFlow} className="w-full">
          <TabsList className="grid w-full grid-cols-2 mb-6">
            <TabsTrigger value="manual">Manual Flow</TabsTrigger>
            <TabsTrigger value="ai_automated">AI Automated Flow</TabsTrigger>
          </TabsList>

          <TabsContent value="manual">
            <div className="flex items-center justify-between mb-6">
              <div>
                <h2 className="text-2xl font-bold">Quiz Templates</h2>
                <p className="text-muted-foreground">Review completed templates and upload call transcripts</p>
              </div>
              <Button onClick={() => navigate(`/admin/client/${clientId}/transcript-upload`)}>
                <Upload className="w-4 h-4 mr-2" />
                Upload Call Transcript
              </Button>
            </div>

            {/* Completed Quiz Templates */}
            <Card>
          <CardHeader>
            <CardTitle>Completed Quiz Templates</CardTitle>
            <p className="text-muted-foreground">
              Review and confirm individual quiz templates completed by the client
            </p>
          </CardHeader>
          <CardContent>
            {completedTemplates.length > 0 ? (
              <div className="grid gap-4">
                {completedTemplates.map((template) => (
                  <Card key={template.id} className={`border-l-4 ${template.has_confirmation ? 'border-l-green-600 bg-green-50/80' : 'border-l-orange-600 bg-orange-50/40'}`}>
                    <CardContent className="pt-6">
                      <div className="flex items-center justify-between">
                        <div className="flex-1">
                          <div className="flex items-center gap-2 mb-2">
                            <h3 className="text-lg font-semibold">{template.name}</h3>
                            {template.is_basic_template && (
                              <Badge className="bg-primary text-primary-foreground">Required</Badge>
                            )}
                            {template.user_id && (
                              <Badge variant="secondary">From Call</Badge>
                            )}
                          </div>
                          {template.description && (
                            <p className="text-muted-foreground mb-2">{template.description}</p>
                          )}
                          <div className="flex items-center gap-4 text-sm text-muted-foreground">
                            <div className="flex items-center gap-1">
                              <Calendar className="w-4 h-4" />
                              Completed: {new Date(template.completed_at).toLocaleDateString()}
                            </div>
                            <div className="flex items-center gap-1">
                              {template.has_confirmation ? (
                                <>
                                  <CheckCircle className="w-4 h-4 text-green-600" />
                                  Confirmed
                                </>
                              ) : (
                                <>
                                  <Clock className="w-4 h-4 text-orange-600" />
                                  Needs Confirmation
                                </>
                              )}
                            </div>
                          </div>
                        </div>
                        <div className="flex gap-2">
                          <Button 
                            onClick={() => navigate(`/admin/template/${template.id}/client/${clientId}`)}
                            variant="outline"
                          >
                            <FileText className="w-4 h-4 mr-2" />
                            Review
                          </Button>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            ) : (
              <div className="text-center py-8 text-muted-foreground">
                <FileText className="w-12 h-12 mx-auto mb-4 opacity-50" />
                <p className="text-lg font-medium mb-2">No Completed Quizzes</p>
                <p>This client hasn't completed any quiz templates yet.</p>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Available Quiz Templates */}
        <Card className="mt-6">
          <CardHeader>
            <CardTitle>Available Quiz Templates</CardTitle>
            <p className="text-muted-foreground">
              Quiz templates available for this client's industry that haven't been completed yet
            </p>
          </CardHeader>
          <CardContent>
            {availableTemplates.length > 0 ? (
              <div className="grid gap-4">
                {availableTemplates.map((template) => (
                  <Card key={template.id} className="border-l-4 border-l-muted-foreground/30 bg-muted/10">
                    <CardContent className="pt-6">
                      <div className="flex items-center justify-between">
                        <div className="flex-1">
                          <div className="flex items-center gap-2 mb-2">
                            <h3 className="text-lg font-semibold">{template.name}</h3>
                            {template.is_basic_template && (
                              <Badge className="bg-primary text-primary-foreground">Required</Badge>
                            )}
                            {template.user_id && (
                              <Badge variant="secondary">From Call</Badge>
                            )}
                          </div>
                          {template.description && (
                            <p className="text-muted-foreground mb-2">{template.description}</p>
                          )}
                        </div>
                        <div className="flex gap-2">
                          <Button 
                            onClick={() => navigate(`/admin/template/${template.id}/client/${clientId}`)}
                            variant="outline"
                          >
                            <Edit className="w-4 h-4 mr-2" />
                            Fill Out
                          </Button>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            ) : (
              <div className="text-center py-8 text-muted-foreground">
                <FileText className="w-12 h-12 mx-auto mb-4 opacity-50" />
                <p className="text-lg font-medium mb-2">No Available Templates</p>
                <p>All templates for this client's industry have been completed, or no industry is assigned.</p>
              </div>
            )}
          </CardContent>
        </Card>
          </TabsContent>

          <TabsContent value="ai_automated">
            <AIAutomatedFlow 
              clientId={clientId!}
              clientName={client?.full_name || ''}
              companyName={client?.company_name || ''}
            />
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
};

export default ClientReview;