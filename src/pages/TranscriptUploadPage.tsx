import { useNavigate, useParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { ArrowLeft } from "lucide-react";
import { TranscriptUpload } from "@/components/admin/TranscriptUpload";

const TranscriptUploadPage = () => {
  const navigate = useNavigate();
  const { clientId } = useParams<{ clientId: string }>();

  const handleTemplateCreated = () => {
    // Navigate back to client review page after template is created
    navigate(`/admin/client/${clientId}`);
  };

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b">
        <div className="container mx-auto px-4 py-4">
          <Button
            variant="ghost"
            onClick={() => navigate(`/admin/client/${clientId}`)}
            className="mb-2"
          >
            <ArrowLeft className="w-4 h-4 mr-2" />
            Back to Client Review
          </Button>
          <h1 className="text-3xl font-bold">Upload Call Transcript</h1>
          <p className="text-muted-foreground mt-2">
            Upload and process call transcripts to generate custom quiz
          </p>
        </div>
      </header>

      <main className="container mx-auto px-4 py-8">
        <TranscriptUpload clientId={clientId!} onTemplateCreated={handleTemplateCreated} />
      </main>
    </div>
  );
};

export default TranscriptUploadPage;
