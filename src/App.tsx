import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { AuthProvider } from "@/hooks/useAuth";
import Index from "./pages/Index";
import Auth from "./pages/Auth";
import Quiz from "./pages/Quiz";
import Admin from "./pages/Admin";
import ClientReview from "./pages/ClientReview";
import PromptGeneration from "./pages/PromptGeneration";
import PromptReview from "./pages/PromptReview";
import QuizConstructor from "./pages/QuizConstructor";
import TemplateSelection from "./pages/TemplateSelection";
import TemplateReview from "./pages/TemplateReview";
import TranscriptUploadPage from "./pages/TranscriptUploadPage";
import NotFound from "./pages/NotFound";

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <AuthProvider>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<Index />} />
            <Route path="/auth" element={<Auth />} />
            <Route path="/quiz" element={<Quiz />} />
            <Route path="/templates" element={<TemplateSelection />} />
            <Route path="/admin" element={<Admin />} />
            <Route path="/admin/quiz-constructor" element={<QuizConstructor />} />
            <Route path="/admin/client/:clientId" element={<ClientReview />} />
            <Route path="/admin/client/:clientId/transcript-upload" element={<TranscriptUploadPage />} />
            <Route path="/admin/template/:templateId/client/:clientId" element={<TemplateReview />} />
            <Route path="/admin/client/:clientId/prompt" element={<PromptGeneration />} />
            <Route path="/admin/client/:clientId/prompt-review" element={<PromptReview />} />
            {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
            <Route path="*" element={<NotFound />} />
          </Routes>
        </BrowserRouter>
      </TooltipProvider>
    </AuthProvider>
  </QueryClientProvider>
);

export default App;
