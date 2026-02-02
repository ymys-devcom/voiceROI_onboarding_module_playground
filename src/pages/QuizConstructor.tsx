import { useState, useEffect } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { useRole } from '@/hooks/useRole';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ArrowLeft, LogOut } from 'lucide-react';
import IndustriesManager from '@/components/quiz-constructor/IndustriesManager';
import UnifiedQuizManager from '@/components/quiz-constructor/UnifiedQuizManager';
import { supabase } from '@/integrations/supabase/client';

const QuizConstructor = () => {
  const { user, loading: authLoading } = useAuth();
  const { role, loading: roleLoading } = useRole();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState(() => {
    return localStorage.getItem('quizConstructorActiveTab') || 'industries';
  });

  const handleTabChange = (value: string) => {
    setActiveTab(value);
    localStorage.setItem('quizConstructorActiveTab', value);
  };

  const handleSignOut = async () => {
    await user?.user_metadata ? supabase.auth.signOut() : null;
    navigate('/auth');
  };

  // Redirect if not admin
  useEffect(() => {
    if (!authLoading && !roleLoading) {
      if (!user) {
        navigate('/auth');
      } else if (role !== 'admin') {
        navigate('/admin');
      }
    }
  }, [authLoading, roleLoading, user, role, navigate]);

  if (authLoading || roleLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-16 w-16 border-b-2 border-primary mx-auto mb-4"></div>
          <p className="text-muted-foreground">Loading quiz constructor...</p>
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
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <Button 
                variant="ghost" 
                size="sm" 
                onClick={() => navigate('/admin')}
                className="flex items-center gap-2"
              >
                <ArrowLeft className="w-4 h-4" />
                Back to Admin
              </Button>
              <div className="flex items-center gap-4">
                <img 
                  src="/lovable-uploads/voiceroi-logo.jpg" 
                  alt="VoiceROI" 
                  className="h-12 w-auto"
                />
                <h1 className="text-2xl font-bold text-foreground">Quiz Constructor</h1>
              </div>
            </div>
            <Button variant="outline" onClick={handleSignOut}>
              <LogOut className="w-4 h-4 mr-2" />
              Sign Out
            </Button>
          </div>
        </div>
      </header>

      <main className="container mx-auto px-4 py-8">
        <Card>
          <CardHeader>
            <CardTitle>Quiz System Management</CardTitle>
          </CardHeader>
          <CardContent>
            <Tabs value={activeTab} onValueChange={handleTabChange}>
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="industries">Industries</TabsTrigger>
                <TabsTrigger value="quiz-builder">Quiz Builder</TabsTrigger>
              </TabsList>
              
              <TabsContent value="industries" className="mt-6">
                <IndustriesManager />
              </TabsContent>
              
              <TabsContent value="quiz-builder" className="mt-6">
                <UnifiedQuizManager />
              </TabsContent>
            </Tabs>
          </CardContent>
        </Card>
      </main>
    </div>
  );
};

export default QuizConstructor;