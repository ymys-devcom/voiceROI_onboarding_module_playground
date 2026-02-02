import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import IndustrySelector from '@/components/quiz/IndustrySelector';

const Index = () => {
  const { user, userProfile, userRole, loading, signOut } = useAuth();
  const navigate = useNavigate();
  const [selectedIndustryId, setSelectedIndustryId] = useState<string>('');
  const [showIndustrySelector, setShowIndustrySelector] = useState(false);
  const [loadingProgress, setLoadingProgress] = useState(true);

  useEffect(() => {
    // Don't do anything if still loading auth or user state
    if (loading) {
      return;
    }
    
    // Redirect to auth if no user
    if (!user) {
      navigate('/auth');
      return;
    }
    
    // Wait for role to be loaded before making decisions
    if (userRole === null) {
      return; // Still loading role, don't redirect yet
    }
    
    if (userRole === 'admin') {
      navigate('/admin');
      return;
    }
    
    if (userRole === 'user') {
      // Wait for userProfile to be loaded as well to avoid race conditions
      if (userProfile === null) {
        return; // Still loading profile, don't redirect yet
      }
      checkIndustrySelection();
    }
  }, [user, userRole, loading, navigate, userProfile]);

  const checkIndustrySelection = async () => {
    if (!user) return;
    
    try {
      // Check if user has already selected an industry in their profile
      if (userProfile?.industry_id) {
        // User has already selected industry, redirect to templates
        navigate(`/templates?industry=${userProfile.industry_id}`);
        return;
      }
      
      // No industry selected yet, show industry selector
      setShowIndustrySelector(true);
      setLoadingProgress(false);
    } catch (error) {
      console.error('Error checking industry selection:', error);
      setLoadingProgress(false);
    }
  };

  const handleIndustrySelect = (industryId: string) => {
    setSelectedIndustryId(industryId);
  };

  const handleStartQuiz = async () => {
    if (selectedIndustryId && user) {
      try {
        // Save the industry selection to the user's profile
        const { error } = await supabase
          .from('profiles')
          .update({ industry_id: selectedIndustryId })
          .eq('user_id', user.id);

        if (error) {
          console.error('Error saving industry selection:', error);
        }

        // Store the industry selection in localStorage for progress tracking
        localStorage.setItem('selectedIndustryId', selectedIndustryId);
        navigate(`/templates?industry=${selectedIndustryId}`);
      } catch (error) {
        console.error('Error updating profile:', error);
        // Continue with navigation even if profile update fails
        localStorage.setItem('selectedIndustryId', selectedIndustryId);
        navigate(`/templates?industry=${selectedIndustryId}`);
      }
    }
  };

  if (loading || (user && userRole === null) || (user && userProfile === null)) {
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
                Select your industry
              </h1>
              <p className="text-muted-foreground text-[16px]">
                Choose your industry to get started with a customized onboarding experience
              </p>
              <div className="mt-4 bg-card border rounded-lg p-4 max-w-3xl mx-auto">
                <p className="text-xs text-muted-foreground/80 italic">
                  💡 <strong>Tip:</strong> Please be as thorough as possible in your responses. Detailed information about your business, processes, and goals will help us create an AI agent that truly understands and serves your needs.
                </p>
              </div>
            </div>

            {/* Industry Selection */}
            {showIndustrySelector && (
              <div className="animate-scale-in mt-12">
                <IndustrySelector 
                  onIndustrySelect={handleIndustrySelect}
                  selectedIndustryId={selectedIndustryId}
                />
                {selectedIndustryId && (
                  <div className="flex justify-center mt-[60px]">
                    <Button 
                      onClick={handleStartQuiz}
                      size="lg"
                      className="bg-gradient-to-r from-primary to-primary/80 hover:from-primary/90 hover:to-primary/70 text-primary-foreground shadow-lg hover:shadow-xl transition-all duration-300 transform hover:scale-105"
                    >
                      <svg className="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
                      </svg>
                      Continue to quizzes
                    </Button>
                  </div>
                )}
              </div>
            )}
            
            {/* Loading state */}
            {!showIndustrySelector && loadingProgress && (
              <div className="flex justify-center items-center py-12">
                <div className="animate-spin rounded-full h-16 w-16 border-b-2 border-primary"></div>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
};

export default Index;