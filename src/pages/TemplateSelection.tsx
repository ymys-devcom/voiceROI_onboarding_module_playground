import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { CheckCircle2, Lock, PlayCircle, ArrowLeft } from 'lucide-react';

interface Template {
  id: string;
  name: string;
  description: string;
  is_basic_template: boolean;
  is_active: boolean;
}

interface TemplateWithCompletion extends Template {
  is_completed: boolean;
  is_started: boolean;
  completion_id?: string;
}

const TemplateSelection = () => {
  const { user, userProfile, loading, signOut } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const industryId = searchParams.get('industry');
  
  const [templates, setTemplates] = useState<TemplateWithCompletion[]>([]);
  const [industryName, setIndustryName] = useState<string>('');
  const [loadingTemplates, setLoadingTemplates] = useState(true);
  const [basicTemplateCompleted, setBasicTemplateCompleted] = useState(false);

  useEffect(() => {
    if (loading) return;
    
    if (!user) {
      navigate('/auth');
      return;
    }
    
    loadTemplates();
  }, [user, loading, navigate]);

  const loadTemplates = async () => {
    if (!user) return;
    
    try {
      // First, get the user's selected industry from their profile
      const { data: profileData, error: profileError } = await supabase
        .from('profiles')
        .select('industry_id')
        .eq('user_id', user.id)
        .single();

      if (profileError) throw profileError;

      const userIndustryId = profileData?.industry_id;
      
      // If user has no industry selected, redirect to home
      if (!userIndustryId) {
        navigate('/');
        return;
      }

      // Get industry details using the user's selected industry
      const { data: industryData, error: industryError } = await supabase
        .from('industries')
        .select('name, assigned_template_ids')
        .eq('id', userIndustryId)
        .single();

      if (industryError) throw industryError;

      setIndustryName(industryData.name);

      if (!industryData.assigned_template_ids || industryData.assigned_template_ids.length === 0) {
        setLoadingTemplates(false);
        return;
      }

      // Get templates for this industry
      const { data: templatesData, error: templatesError } = await supabase
        .from('quiz_templates')
        .select('*')
        .in('id', industryData.assigned_template_ids)
        .eq('is_active', true)
        .order('is_basic_template', { ascending: false }); // Basic templates first

      if (templatesError) throw templatesError;

      // Get user's quiz completions to check which templates are completed
      const { data: completionsData, error: completionsError } = await supabase
        .from('quiz_completions')
        .select('id, template_id')
        .eq('user_id', user.id);

      if (completionsError) throw completionsError;

      const completionMap = new Map(completionsData?.map(c => [c.template_id, c.id]) || []);

      // Get user responses to check which templates have been started
      const { data: responsesData, error: responsesError } = await supabase
        .from('user_responses')
        .select(`
          question_id,
          questions!inner(
            block_id,
            question_blocks!inner(
              quiz_template_id
            )
          )
        `)
        .eq('user_id', user.id);

      if (responsesError) throw responsesError;

      // Extract template IDs that have responses
      const startedTemplateIds = new Set<string>();
      responsesData?.forEach((response: any) => {
        const templateId = response.questions?.question_blocks?.quiz_template_id;
        if (templateId) {
          startedTemplateIds.add(templateId);
        }
      });

      // Combine templates with completion status
      const templatesWithCompletion: TemplateWithCompletion[] = (templatesData || []).map(template => ({
        ...template,
        is_completed: completionMap.has(template.id),
        is_started: startedTemplateIds.has(template.id) && !completionMap.has(template.id),
        completion_id: completionMap.get(template.id)
      }));

      setTemplates(templatesWithCompletion);
      
      // Check if basic template is completed
      const basicCompleted = templatesWithCompletion.some(t => t.is_basic_template && t.is_completed);
      setBasicTemplateCompleted(basicCompleted);

    } catch (error) {
      console.error('Error loading templates:', error);
    } finally {
      setLoadingTemplates(false);
    }
  };

  const handleTemplateSelect = async (template: TemplateWithCompletion) => {
    // If it's not the basic template and basic is not completed, show warning
    if (!template.is_basic_template && !basicTemplateCompleted) {
      return; // Don't allow access
    }

    // Get the user's industry from their profile
    const { data: profileData } = await supabase
      .from('profiles')
      .select('industry_id')
      .eq('user_id', user!.id)
      .single();

    const userIndustryId = profileData?.industry_id;
    if (!userIndustryId) {
      navigate('/');
      return;
    }

    // Navigate to quiz with specific template
    navigate(`/quiz?industry=${userIndustryId}&template=${template.id}`);
  };

  const handleChangeIndustry = async () => {
    if (!user) return;
    
    try {
      // Clear the industry selection from user's profile
      await supabase
        .from('profiles')
        .update({ industry_id: null })
        .eq('user_id', user.id);
      
      // Clear from localStorage as well
      localStorage.removeItem('selectedIndustryId');
      
      // Navigate to home
      navigate('/');
    } catch (error) {
      console.error('Error clearing industry selection:', error);
      // Navigate anyway
      navigate('/');
    }
  };

  const isTemplateAccessible = (template: TemplateWithCompletion) => {
    return template.is_basic_template || basicTemplateCompleted;
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-32 w-32 border-b-2 border-primary mx-auto"></div>
          <p className="mt-4 text-muted-foreground">Loading...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return null; // Will redirect to auth
  }

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <header className="border-b shrink-0">
        <div className="container mx-auto px-2 py-2 flex justify-between items-center">
          <div className="flex items-center space-x-3">
            <img 
              src="/lovable-uploads/voiceroi-logo.jpg" 
              alt="VoiceROI" 
              className="h-[2.9rem] w-auto"
            />
            <h1 className="text-xl font-semibold hidden sm:block">AI Onboarding Module</h1>
          </div>
          <div className="flex items-center space-x-4">
            <span className="text-sm text-muted-foreground hidden sm:inline">
              Welcome, {userProfile?.full_name || user?.email}
            </span>
            <Button variant="outline" onClick={signOut}>
              Sign Out
            </Button>
          </div>
        </div>
      </header>

      <main className="flex-1">
        <div className="container mx-auto px-4 pt-4">
          <div className="max-w-4xl mx-auto w-full">
            {/* Header Section */}
            <div className="text-center mb-[60px] animate-fade-in pt-[20px]">
               <h1 className="text-[28px] font-bold bg-gradient-to-r from-primary to-accent bg-clip-text text-transparent leading-tight mb-0">
                 Select Quiz Templates
               </h1>
               <div className="flex items-center justify-center gap-2 text-muted-foreground text-[16px]">
                 <span>Choose a quiz template for <span className="font-semibold text-primary">{industryName}</span></span>
                 <Button 
                   variant="ghost" 
                   size="sm" 
                   type="button"
                   onClick={handleChangeIndustry}
                   className="h-7 px-2 text-xs"
                 >
                   <ArrowLeft className="h-3 w-3 mr-1" />
                   Change Industry
                 </Button>
               </div>
              <div className="mt-4 bg-card border rounded-lg p-4 max-w-3xl mx-auto">
                <p className="text-xs text-muted-foreground/80 italic">
                  💡 <strong>Note:</strong> You must complete the required template before accessing other specialized templates.
                </p>
              </div>
            </div>

            {/* Templates Grid */}
            {loadingTemplates ? (
              <div className="text-center py-12">
                <div className="animate-spin rounded-full h-16 w-16 border-b-2 border-primary mx-auto"></div>
                <p className="mt-4 text-muted-foreground">Loading templates...</p>
              </div>
            ) : templates.length === 0 ? (
              <Card className="text-center py-12">
                <CardContent>
                  <p className="text-muted-foreground mb-4">No quiz templates available for this industry.</p>
                  <Button asChild>
                    <Link to="/">Back to Home</Link>
                  </Button>
                </CardContent>
              </Card>
            ) : (
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {templates.map((template) => {
                  const isAccessible = isTemplateAccessible(template);
                  const isBasic = template.is_basic_template;
                  
                  return (
                     <Card 
                      key={template.id}
                      className={`relative transition-all duration-300 transform hover:scale-105 cursor-pointer flex flex-col ${
                        !isAccessible 
                          ? 'opacity-50 cursor-not-allowed' 
                          : 'hover:shadow-lg'
                      } ${
                        template.is_completed 
                          ? 'border-primary/50 bg-green-50/80' 
                          : isBasic 
                            ? 'ring-2 ring-primary/20 bg-gradient-to-br from-card via-card to-primary/5'
                            : ''
                      }`}
                      onClick={() => isAccessible && handleTemplateSelect(template)}
                    >
                      <CardHeader className="pb-2">
                        <div className="flex items-start justify-between">
                          <div className="space-y-2">
                            <CardTitle className="text-base flex items-center gap-2">
                              {template.name}
                            </CardTitle>
                            {template.description && (
                              <CardDescription className="text-xs">
                                {template.description}
                              </CardDescription>
                            )}
                          </div>
                          <div className="flex flex-col items-center gap-2">
                            {template.is_completed ? (
                              <CheckCircle2 className="h-5 w-5 text-primary" />
                            ) : !isAccessible ? (
                              <Lock className="h-5 w-5 text-muted-foreground" />
                            ) : (
                              <PlayCircle className="h-5 w-5 text-muted-foreground" />
                            )}
                          </div>
                        </div>
                      </CardHeader>
                      <CardContent className="flex-1 flex flex-col">
                        <div className="space-y-2 flex-1">
                          <div className="flex justify-between items-center text-sm">
                            <span className="text-muted-foreground">Status:</span>
                            <Badge 
                              variant={template.is_completed ? "default" : template.is_started ? "warning" : "outline"} 
                              className="hover:bg-current pointer-events-none"
                            >
                              {template.is_completed ? "Completed" : template.is_started ? "Started" : "Not Started"}
                            </Badge>
                          </div>
                          
                          {!isAccessible && (
                            <div className="text-xs text-muted-foreground bg-muted/50 p-2 rounded">
                              Complete the required template first to unlock this quiz.
                            </div>
                          )}
                        </div>

                        <Button 
                          className="w-full mt-3" 
                          disabled={!isAccessible}
                          variant={template.is_completed ? "outline" : "default"}
                          size="sm"
                        >
                          {template.is_completed ? "Retake Quiz" : "Start Quiz"}
                        </Button>
                      </CardContent>
                      
                      {isBasic && (
                        <div className="absolute -top-3 -right-3">
                          <div className="bg-accent text-accent-foreground text-xs px-2 py-1 rounded-full shadow-lg pointer-events-none">
                            Required
                          </div>
                        </div>
                      )}
                    </Card>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
};

export default TemplateSelection;