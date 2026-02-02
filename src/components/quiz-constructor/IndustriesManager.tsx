import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Checkbox } from '@/components/ui/checkbox';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Calendar } from '@/components/ui/calendar';
import { format } from 'date-fns';
import type { DateRange } from 'react-day-picker';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Plus, Edit, Trash2, Search, Filter, X, ChevronLeft, ChevronRight, Calendar as CalendarIcon, Download, BookOpen, Loader2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import jsPDF from 'jspdf';

interface Industry {
  id: string;
  name: string;
  description: string;
  is_active: boolean;
  created_at: string;
  assigned_template_names: string[];
  assigned_template_count: number;
  assigned_template_ids: string[];
  source_urls: string[];
  knowledge_base: any;
  kb_crawling_status: string;
  kb_crawling_error: string | null;
  kb_last_updated: string | null;
}

interface QuizTemplate {
  id: string;
  name: string;
  description: string;
  is_active: boolean;
  is_basic_template: boolean;
}

interface IndustryWithTemplates extends Industry {
  // Remove assignedTemplates since we now store names directly
}

const IndustriesManager = () => {
  const [industries, setIndustries] = useState<IndustryWithTemplates[]>([]);
  const [quizTemplates, setQuizTemplates] = useState<QuizTemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingIndustry, setEditingIndustry] = useState<Industry | null>(null);
  const [selectedTemplateIds, setSelectedTemplateIds] = useState<string[]>([]);
  const [sourceUrls, setSourceUrls] = useState<string[]>(['']);
  const [buildingKB, setBuildingKB] = useState<{ [key: string]: boolean }>({});
  const [reviewDialogOpen, setReviewDialogOpen] = useState(false);
  const [reviewingIndustry, setReviewingIndustry] = useState<Industry | null>(null);
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    is_active: true,
  });

  // Search and filter states
  const [nameSearch, setNameSearch] = useState('');
  const [statusFilters, setStatusFilters] = useState<string[]>([]);
  const [templateFilters, setTemplateFilters] = useState<string[]>([]);
  const [dateRange, setDateRange] = useState<DateRange | undefined>();
  
  // Pagination states
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      // Fetch industries with all fields including KB data
      const { data: industriesData, error: industriesError } = await supabase
        .from('industries')
        .select('*')
        .order('created_at', { ascending: false });

      if (industriesError) throw industriesError;

      setIndustries((industriesData || []) as unknown as IndustryWithTemplates[]);

      // Fetch all active quiz templates for selection
      const { data: templatesData, error: templatesError } = await supabase
        .from('quiz_templates')
        .select('id, name, description, is_active, is_basic_template')
        .eq('is_active', true)
        .order('name');

      if (templatesError) throw templatesError;
      setQuizTemplates(templatesData || []);
    } catch (error) {
      console.error('Error fetching data:', error);
      toast.error('Failed to load data');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    try {
      // Get selected template names and IDs for storage
      const selectedTemplateNames = selectedTemplateIds
        .map(id => quizTemplates.find(t => t.id === id)?.name)
        .filter(Boolean);

      // Filter out empty URLs
      const validUrls = sourceUrls.filter(url => url.trim() !== '');

      const industryData = {
        ...formData,
        assigned_template_names: selectedTemplateNames,
        assigned_template_count: selectedTemplateNames.length,
        assigned_template_ids: selectedTemplateIds,
        source_urls: validUrls
      };

      let shouldBuildKB = false;
      let industryIdForKB = '';

      if (editingIndustry) {
        // Check if source URLs have changed
        const oldUrls = (editingIndustry.source_urls || []).filter(url => url.trim() !== '').sort();
        const newUrls = validUrls.sort();
        const urlsChanged = JSON.stringify(oldUrls) !== JSON.stringify(newUrls);
        
        // Only trigger KB build if URLs changed and there are valid URLs
        if (urlsChanged && validUrls.length > 0) {
          shouldBuildKB = true;
          industryIdForKB = editingIndustry.id;
        }

        // Update existing industry
        const { error } = await supabase
          .from('industries')
          .update(industryData)
          .eq('id', editingIndustry.id);
        
        if (error) throw error;
        
        // Clean up old junction table entries for this industry
        await supabase
          .from('industry_quiz_templates')
          .delete()
          .eq('industry_id', editingIndustry.id);
      } else {
        // Create new industry
        const { data: newIndustry, error } = await supabase
          .from('industries')
          .insert([industryData])
          .select()
          .single();
        
        if (error) throw error;
        
        // Trigger KB build for new industry if URLs provided
        if (validUrls.length > 0 && newIndustry) {
          shouldBuildKB = true;
          industryIdForKB = newIndustry.id;
        }
      }
      
      toast.success(editingIndustry ? 'Industry updated successfully' : 'Industry created successfully');
      setDialogOpen(false);
      resetForm();
      fetchData();
      
      // Auto-trigger KB build if URLs changed or new industry with URLs
      if (shouldBuildKB && industryIdForKB) {
        const industryName = formData.name;
        toast.info(`Building knowledge base for ${industryName}...`);
        // Use setTimeout to avoid blocking the UI
        setTimeout(() => {
          handleBuildKB(industryIdForKB, industryName);
        }, 500);
      }
    } catch (error) {
      console.error('Error saving industry:', error);
      toast.error('Failed to save industry');
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Are you sure you want to delete this industry?')) return;
    
    try {
      // First check if any profiles are using this industry
      const { data: profilesUsingIndustry, error: checkError } = await supabase
        .from('profiles')
        .select('id, full_name, email')
        .eq('industry_id', id);
      
      if (checkError) throw checkError;
      
      if (profilesUsingIndustry && profilesUsingIndustry.length > 0) {
        const userCount = profilesUsingIndustry.length;
        const userNames = profilesUsingIndustry
          .slice(0, 3)
          .map(p => p.full_name || p.email || 'Unknown user')
          .join(', ');
        
        const message = userCount > 3 
          ? `${userCount} users are currently assigned to this industry (${userNames} and ${userCount - 3} others). Please reassign them to another industry first.`
          : `${userCount} user${userCount > 1 ? 's' : ''} currently assigned to this industry (${userNames}). Please reassign them to another industry first.`;
        
        toast.error(message);
        return;
      }
      
      // If no profiles are using this industry, proceed with deletion
      const { error } = await supabase
        .from('industries')
        .delete()
        .eq('id', id);
      
      if (error) throw error;
      toast.success('Industry deleted successfully');
      fetchData();
    } catch (error) {
      console.error('Error deleting industry:', error);
      toast.error('Failed to delete industry');
    }
  };

  const handleEdit = (industry: IndustryWithTemplates) => {
    setEditingIndustry(industry);
    setFormData({
      name: industry.name,
      description: industry.description || '',
      is_active: industry.is_active,
    });
    
    // Find template IDs from stored IDs (primary) or by matching stored names with current templates (fallback)
    let templateIds: string[] = [];
    
    if (industry.assigned_template_ids && industry.assigned_template_ids.length > 0) {
      // Use stored template IDs (new approach)
      templateIds = industry.assigned_template_ids;
    } else if (industry.assigned_template_names && industry.assigned_template_names.length > 0) {
      // Fallback: match names to current templates
      templateIds = industry.assigned_template_names
        .map(name => quizTemplates.find(t => t.name === name)?.id)
        .filter(Boolean);
    }
    
    setSelectedTemplateIds(templateIds);
    setSourceUrls(industry.source_urls && industry.source_urls.length > 0 ? industry.source_urls : ['']);
    setDialogOpen(true);
  };

  const resetForm = () => {
    setFormData({ name: '', description: '', is_active: true });
    setSelectedTemplateIds([]);
    setSourceUrls(['']);
    setEditingIndustry(null);
  };

  const handleBuildKB = async (industryId: string, industryName: string) => {
    setBuildingKB(prev => ({ ...prev, [industryId]: true }));
    
    try {
      const { data, error } = await supabase.functions.invoke('build-industry-kb', {
        body: { industryId }
      });

      if (error) throw error;

      if (data.success) {
        toast.success(`Knowledge Base built successfully for ${industryName}`);
        fetchData(); // Refresh to show updated status
      } else {
        throw new Error(data.error || 'Failed to build knowledge base');
      }
    } catch (error) {
      console.error('Error building KB:', error);
      toast.error(error instanceof Error ? error.message : 'Failed to build knowledge base');
    } finally {
      setBuildingKB(prev => ({ ...prev, [industryId]: false }));
    }
  };

  const handleReviewKB = (industry: Industry) => {
    if (!industry.knowledge_base) {
      toast.error('No knowledge base available to review');
      return;
    }
    setReviewingIndustry(industry);
    setReviewDialogOpen(true);
  };

  const handleDownloadPDF = (industry: Industry) => {
    if (!industry.knowledge_base) {
      toast.error('No knowledge base available to download');
      return;
    }

    try {
      const doc = new jsPDF();
      const pageWidth = doc.internal.pageSize.getWidth();
      const pageHeight = doc.internal.pageSize.getHeight();
      const margin = 20;
      const maxWidth = pageWidth - (margin * 2);
      let yPosition = margin;

      // Title
      doc.setFontSize(20);
      doc.setFont('helvetica', 'bold');
      doc.text(`${industry.name} - Knowledge Base`, margin, yPosition);
      yPosition += 15;

      // Date
      doc.setFontSize(10);
      doc.setFont('helvetica', 'normal');
      if (industry.kb_last_updated) {
        doc.text(`Generated: ${new Date(industry.kb_last_updated).toLocaleDateString()}`, margin, yPosition);
        yPosition += 10;
      }

      // Add line separator
      doc.setLineWidth(0.5);
      doc.line(margin, yPosition, pageWidth - margin, yPosition);
      yPosition += 10;

      // Function to add text with page breaks
      const addText = (text: string, fontSize: number = 11, isBold: boolean = false) => {
        doc.setFontSize(fontSize);
        doc.setFont('helvetica', isBold ? 'bold' : 'normal');
        const lines = doc.splitTextToSize(text, maxWidth);
        
        lines.forEach((line: string) => {
          if (yPosition > pageHeight - margin) {
            doc.addPage();
            yPosition = margin;
          }
          doc.text(line, margin, yPosition);
          yPosition += fontSize * 0.5;
        });
        yPosition += 5;
      };

      // Process knowledge base content
      const kb = industry.knowledge_base;
      
      if (kb.overview) {
        addText('Overview', 14, true);
        addText(kb.overview);
      }

      if (kb.key_concepts && Array.isArray(kb.key_concepts)) {
        addText('Key Concepts', 14, true);
        kb.key_concepts.forEach((concept: any) => {
          addText(`• ${concept.title || concept.name || concept}`, 12, true);
          if (concept.description) {
            addText(`  ${concept.description}`);
          }
        });
      }

      if (kb.industry_trends && Array.isArray(kb.industry_trends)) {
        addText('Industry Trends', 14, true);
        kb.industry_trends.forEach((trend: any) => {
          addText(`• ${trend.title || trend.name || trend}`, 12, true);
          if (trend.description) {
            addText(`  ${trend.description}`);
          }
        });
      }

      if (kb.best_practices && Array.isArray(kb.best_practices)) {
        addText('Best Practices', 14, true);
        kb.best_practices.forEach((practice: any) => {
          addText(`• ${practice.title || practice.name || practice}`, 12, true);
          if (practice.description) {
            addText(`  ${practice.description}`);
          }
        });
      }

      if (kb.challenges && Array.isArray(kb.challenges)) {
        addText('Challenges', 14, true);
        kb.challenges.forEach((challenge: any) => {
          addText(`• ${challenge.title || challenge.name || challenge}`, 12, true);
          if (challenge.description) {
            addText(`  ${challenge.description}`);
          }
        });
      }

      if (kb.opportunities && Array.isArray(kb.opportunities)) {
        addText('Opportunities', 14, true);
        kb.opportunities.forEach((opportunity: any) => {
          addText(`• ${opportunity.title || opportunity.name || opportunity}`, 12, true);
          if (opportunity.description) {
            addText(`  ${opportunity.description}`);
          }
        });
      }

      // Add sources at the end
      if (industry.source_urls && industry.source_urls.length > 0) {
        yPosition += 10;
        addText('Sources', 14, true);
        industry.source_urls.forEach((url: string) => {
          addText(`• ${url}`, 9);
        });
      }

      // Save the PDF
      doc.save(`${industry.name.replace(/\s+/g, '_')}_Knowledge_Base.pdf`);
      toast.success('PDF downloaded successfully');
    } catch (error) {
      console.error('Error generating PDF:', error);
      toast.error('Failed to generate PDF');
    }
  };

  const handleOpenChange = (open: boolean) => {
    setDialogOpen(open);
    if (!open) {
      resetForm();
    }
  };

  // Filter and search logic
  const filteredIndustries = industries.filter((industry) => {
    // Name search
    if (nameSearch && !industry.name.toLowerCase().includes(nameSearch.toLowerCase())) {
      return false;
    }

    // Status filter
    if (statusFilters.length > 0) {
      const status = industry.is_active ? 'Active' : 'Inactive';
      if (!statusFilters.includes(status)) {
        return false;
      }
    }

    // Template filter
    if (templateFilters.length > 0) {
      if (!industry.assigned_template_names || industry.assigned_template_names.length === 0) {
        if (!templateFilters.includes('No templates')) {
          return false;
        }
      } else {
        const hasMatchingTemplate = industry.assigned_template_names.some(templateName =>
          templateFilters.includes(templateName)
        );
        if (!hasMatchingTemplate) {
          return false;
        }
      }
    }

    // Date range filter
    if (dateRange?.from) {
      const industryDate = new Date(industry.created_at);
      const fromDate = new Date(dateRange.from);
      fromDate.setHours(0, 0, 0, 0);
      
      if (dateRange.to) {
        const toDate = new Date(dateRange.to);
        toDate.setHours(23, 59, 59, 999);
        if (!(industryDate >= fromDate && industryDate <= toDate)) {
          return false;
        }
      } else {
        if (!(industryDate >= fromDate)) {
          return false;
        }
      }
    }

    return true;
  });

  // Pagination logic
  const totalIndustries = filteredIndustries.length;
  const totalPages = Math.ceil(totalIndustries / pageSize);
  const startIndex = (currentPage - 1) * pageSize;
  const endIndex = startIndex + pageSize;
  const currentIndustries = filteredIndustries.slice(startIndex, endIndex);

  const clearFilters = () => {
    setNameSearch('');
    setStatusFilters([]);
    setTemplateFilters([]);
    setDateRange(undefined);
    setCurrentPage(1);
  };

  const hasActiveFilters = nameSearch || statusFilters.length > 0 || templateFilters.length > 0 || dateRange;

  // Get unique template names for filter options
  const uniqueTemplateNames = Array.from(
    new Set(
      industries.flatMap(industry => industry.assigned_template_names || [])
    )
  ).sort();

  const handleStatusFilterChange = (status: string, checked: boolean) => {
    if (checked) {
      setStatusFilters([...statusFilters, status]);
    } else {
      setStatusFilters(statusFilters.filter(s => s !== status));
    }
    setCurrentPage(1);
  };

  const handleTemplateFilterChange = (templateName: string, checked: boolean) => {
    if (checked) {
      setTemplateFilters([...templateFilters, templateName]);
    } else {
      setTemplateFilters(templateFilters.filter(t => t !== templateName));
    }
    setCurrentPage(1);
  };

  const handlePageSizeChange = (newPageSize: string) => {
    setPageSize(Number(newPageSize));
    setCurrentPage(1);
  };

  const handlePreviousPage = () => {
    setCurrentPage(Math.max(1, currentPage - 1));
  };

  const handleNextPage = () => {
    setCurrentPage(Math.min(totalPages, currentPage + 1));
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center p-8">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Knowledge Base Review Dialog */}
      <Dialog open={reviewDialogOpen} onOpenChange={setReviewDialogOpen}>
        <DialogContent className="max-w-4xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{reviewingIndustry?.name} - Knowledge Base</DialogTitle>
          </DialogHeader>
          {reviewingIndustry?.knowledge_base && (
            <div className="space-y-6 py-4">
              {reviewingIndustry.kb_last_updated && (
                <p className="text-sm text-muted-foreground">
                  Last updated: {new Date(reviewingIndustry.kb_last_updated).toLocaleDateString()}
                </p>
              )}
              
              {reviewingIndustry.knowledge_base.overview && (
                <div>
                  <h3 className="text-lg font-semibold mb-2">Overview</h3>
                  <p className="text-sm">{reviewingIndustry.knowledge_base.overview}</p>
                </div>
              )}

              {reviewingIndustry.knowledge_base.key_concepts && Array.isArray(reviewingIndustry.knowledge_base.key_concepts) && (
                <div>
                  <h3 className="text-lg font-semibold mb-2">Key Concepts</h3>
                  <div className="space-y-3">
                    {reviewingIndustry.knowledge_base.key_concepts.map((concept: any, index: number) => (
                      <div key={index} className="border-l-2 border-primary pl-4">
                        <h4 className="font-medium text-sm">{concept.title || concept.name || concept}</h4>
                        {concept.description && (
                          <p className="text-sm text-muted-foreground mt-1">{concept.description}</p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {reviewingIndustry.knowledge_base.industry_trends && Array.isArray(reviewingIndustry.knowledge_base.industry_trends) && (
                <div>
                  <h3 className="text-lg font-semibold mb-2">Industry Trends</h3>
                  <div className="space-y-3">
                    {reviewingIndustry.knowledge_base.industry_trends.map((trend: any, index: number) => (
                      <div key={index} className="border-l-2 border-primary pl-4">
                        <h4 className="font-medium text-sm">{trend.title || trend.name || trend}</h4>
                        {trend.description && (
                          <p className="text-sm text-muted-foreground mt-1">{trend.description}</p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {reviewingIndustry.knowledge_base.best_practices && Array.isArray(reviewingIndustry.knowledge_base.best_practices) && (
                <div>
                  <h3 className="text-lg font-semibold mb-2">Best Practices</h3>
                  <div className="space-y-3">
                    {reviewingIndustry.knowledge_base.best_practices.map((practice: any, index: number) => (
                      <div key={index} className="border-l-2 border-primary pl-4">
                        <h4 className="font-medium text-sm">{practice.title || practice.name || practice}</h4>
                        {practice.description && (
                          <p className="text-sm text-muted-foreground mt-1">{practice.description}</p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {reviewingIndustry.knowledge_base.challenges && Array.isArray(reviewingIndustry.knowledge_base.challenges) && (
                <div>
                  <h3 className="text-lg font-semibold mb-2">Challenges</h3>
                  <div className="space-y-3">
                    {reviewingIndustry.knowledge_base.challenges.map((challenge: any, index: number) => (
                      <div key={index} className="border-l-2 border-primary pl-4">
                        <h4 className="font-medium text-sm">{challenge.title || challenge.name || challenge}</h4>
                        {challenge.description && (
                          <p className="text-sm text-muted-foreground mt-1">{challenge.description}</p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {reviewingIndustry.knowledge_base.opportunities && Array.isArray(reviewingIndustry.knowledge_base.opportunities) && (
                <div>
                  <h3 className="text-lg font-semibold mb-2">Opportunities</h3>
                  <div className="space-y-3">
                    {reviewingIndustry.knowledge_base.opportunities.map((opportunity: any, index: number) => (
                      <div key={index} className="border-l-2 border-primary pl-4">
                        <h4 className="font-medium text-sm">{opportunity.title || opportunity.name || opportunity}</h4>
                        {opportunity.description && (
                          <p className="text-sm text-muted-foreground mt-1">{opportunity.description}</p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {reviewingIndustry.source_urls && reviewingIndustry.source_urls.length > 0 && (
                <div>
                  <h3 className="text-lg font-semibold mb-2">Sources</h3>
                  <ul className="space-y-1">
                    {reviewingIndustry.source_urls.map((url: string, index: number) => (
                      <li key={index} className="text-xs text-muted-foreground">
                        • <a href={url} target="_blank" rel="noopener noreferrer" className="hover:underline">{url}</a>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-xl font-semibold">Industries Management</h2>
          <p className="text-sm text-muted-foreground">
            Manage industries that users can select for specialized quizzes
          </p>
        </div>
        <Dialog open={dialogOpen} onOpenChange={handleOpenChange}>
          <DialogTrigger asChild>
            <Button>
              <Plus className="w-4 h-4 mr-2" />
              Add Industry
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>
                {editingIndustry ? 'Edit Industry' : 'Add New Industry'}
              </DialogTitle>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="name">Industry Name</Label>
                <Input
                  id="name"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder="e.g., Technology, Healthcare, Finance"
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="description">Description</Label>
                <Textarea
                  id="description"
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  placeholder="Brief description of this industry"
                  rows={3}
                />
              </div>
              <div className="space-y-2">
                <Label>Assigned Quiz Templates</Label>
                <div className="space-y-2 max-h-40 overflow-y-auto border rounded-md p-3">
                  {quizTemplates.length === 0 ? (
                    <p className="text-sm text-muted-foreground">No quiz templates available</p>
                  ) : (
                    quizTemplates.map((template) => (
                      <div key={template.id} className="flex items-center space-x-2">
                        <Checkbox
                          id={`template-${template.id}`}
                          checked={selectedTemplateIds.includes(template.id)}
                          onCheckedChange={(checked) => {
                            if (checked) {
                              setSelectedTemplateIds([...selectedTemplateIds, template.id]);
                            } else {
                              setSelectedTemplateIds(selectedTemplateIds.filter(id => id !== template.id));
                            }
                          }}
                        />
                        <Label htmlFor={`template-${template.id}`} className="text-sm">
                          {template.name}
                        </Label>
                      </div>
                    ))
                  )}
                </div>
                <p className="text-xs text-muted-foreground">
                  Select quiz templates that users will complete when choosing this industry
                </p>
              </div>
              <div className="space-y-2">
                <Label>Knowledge Base Source URLs</Label>
                <div className="space-y-2">
                  {sourceUrls.map((url, index) => (
                    <div key={index} className="flex gap-2">
                      <Input
                        value={url}
                        onChange={(e) => {
                          const newUrls = [...sourceUrls];
                          newUrls[index] = e.target.value;
                          setSourceUrls(newUrls);
                        }}
                        placeholder="https://example.com/industry-info"
                        type="url"
                      />
                      {sourceUrls.length > 1 && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            const newUrls = sourceUrls.filter((_, i) => i !== index);
                            setSourceUrls(newUrls);
                          }}
                        >
                          <X className="w-4 h-4" />
                        </Button>
                      )}
                    </div>
                  ))}
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setSourceUrls([...sourceUrls, ''])}
                  >
                    <Plus className="w-4 h-4 mr-2" />
                    Add URL
                  </Button>
                </div>
                <p className="text-xs text-muted-foreground">
                  Add URLs to websites with industry information. The system will crawl these sources to build a comprehensive knowledge base.
                </p>
              </div>
              <div className="flex items-center space-x-2">
                <Switch
                  id="is_active"
                  checked={formData.is_active}
                  onCheckedChange={(checked) => setFormData({ ...formData, is_active: checked })}
                />
                <Label htmlFor="is_active">Active</Label>
              </div>
              <div className="flex justify-end space-x-2">
                <Button type="button" variant="outline" onClick={() => handleOpenChange(false)}>
                  Cancel
                </Button>
                <Button type="submit">
                  {editingIndustry ? 'Update' : 'Create'}
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle>Industries ({currentIndustries.length} of {totalIndustries})</CardTitle>
            {hasActiveFilters && (
              <Button variant="outline" size="sm" onClick={clearFilters}>
                <X className="w-4 h-4 mr-2" />
                Clear Filters
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent>
          {industries.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              No industries found. Create your first industry to get started.
            </div>
          ) : (
            <>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>
                    <div className="flex items-center gap-2">
                      Name
                      <Popover>
                        <PopoverTrigger asChild>
                          <Button variant="ghost" size="sm" className="h-6 w-6 p-0 hover:bg-muted cursor-pointer">
                            <Search className={`w-3 h-3 ${nameSearch ? 'text-primary' : 'text-muted-foreground'}`} />
                          </Button>
                        </PopoverTrigger>
                        <PopoverContent className="w-64 p-3" align="start">
                          <div className="space-y-2">
                            <Label className="text-xs font-medium">Search by name</Label>
                              <Input
                                placeholder="Search industries..."
                                value={nameSearch}
                                onChange={(e) => {
                                  setNameSearch(e.target.value);
                                  setCurrentPage(1);
                                }}
                                className="h-8"
                              />
                          </div>
                        </PopoverContent>
                      </Popover>
                    </div>
                  </TableHead>
                  <TableHead>Description</TableHead>
                  <TableHead>
                    <div className="flex items-center gap-2">
                      Assigned Templates
                      <Popover>
                        <PopoverTrigger asChild>
                          <Button variant="ghost" size="sm" className="h-6 w-6 p-0 hover:bg-muted cursor-pointer">
                            <Filter className={`w-3 h-3 ${templateFilters.length > 0 ? 'text-primary' : 'text-muted-foreground'}`} />
                          </Button>
                        </PopoverTrigger>
                        <PopoverContent className="w-64 p-3" align="start">
                          <div className="space-y-2">
                            <Label className="text-xs font-medium">Filter by templates</Label>
                            <div className="space-y-2 max-h-40 overflow-y-auto">
                              <div className="flex items-center space-x-2">
                                <Checkbox
                                  id="no-templates"
                                  checked={templateFilters.includes('No templates')}
                                  onCheckedChange={(checked) => handleTemplateFilterChange('No templates', checked as boolean)}
                                  className="cursor-pointer"
                                />
                                <Label htmlFor="no-templates" className="text-sm cursor-pointer">No templates</Label>
                              </div>
                              {uniqueTemplateNames.map((templateName) => (
                                <div key={templateName} className="flex items-center space-x-2">
                                  <Checkbox
                                    id={`template-filter-${templateName}`}
                                    checked={templateFilters.includes(templateName)}
                                    onCheckedChange={(checked) => handleTemplateFilterChange(templateName, checked as boolean)}
                                    className="cursor-pointer"
                                  />
                                  <Label htmlFor={`template-filter-${templateName}`} className="text-sm cursor-pointer">{templateName}</Label>
                                </div>
                              ))}
                            </div>
                          </div>
                        </PopoverContent>
                      </Popover>
                    </div>
                  </TableHead>
                  <TableHead>
                    <div className="flex items-center gap-2">
                      Status
                      <Popover>
                        <PopoverTrigger asChild>
                          <Button variant="ghost" size="sm" className="h-6 w-6 p-0 hover:bg-muted cursor-pointer">
                            <Filter className={`w-3 h-3 ${statusFilters.length > 0 ? 'text-primary' : 'text-muted-foreground'}`} />
                          </Button>
                        </PopoverTrigger>
                        <PopoverContent className="w-48 p-3" align="start">
                          <div className="space-y-2">
                            <Label className="text-xs font-medium">Filter by status</Label>
                            <div className="space-y-2">
                              {['Active', 'Inactive'].map((status) => (
                                <div key={status} className="flex items-center space-x-2">
                                  <Checkbox
                                    id={`status-${status}`}
                                    checked={statusFilters.includes(status)}
                                    onCheckedChange={(checked) => handleStatusFilterChange(status, checked as boolean)}
                                    className="cursor-pointer"
                                  />
                                  <Label htmlFor={`status-${status}`} className="text-sm cursor-pointer">{status}</Label>
                                </div>
                              ))}
                            </div>
                          </div>
                        </PopoverContent>
                      </Popover>
                    </div>
                  </TableHead>
                  <TableHead>
                    <div className="flex items-center gap-2">
                      Created
                      <Popover>
                        <PopoverTrigger asChild>
                          <Button variant="ghost" size="sm" className="h-6 w-6 p-0 hover:bg-muted cursor-pointer">
                            <CalendarIcon className={`w-3 h-3 ${dateRange ? 'text-primary' : 'text-muted-foreground'}`} />
                          </Button>
                        </PopoverTrigger>
                        <PopoverContent className="w-auto p-0" align="start">
                          <div className="p-2 space-y-2">
                            <Label className="text-xs font-medium px-1">Filter by date range</Label>
                            <Calendar
                              mode="range"
                              selected={dateRange}
                              onSelect={(range) => {
                                setDateRange(range);
                                setCurrentPage(1);
                              }}
                              numberOfMonths={1}
                              className="pointer-events-auto"
                            />
                            {dateRange?.from && (
                              <div className="text-xs text-muted-foreground border-t pt-2">
                                {dateRange.to ? (
                                  <>
                                    {format(dateRange.from, 'MMM dd, yyyy')} - {format(dateRange.to, 'MMM dd, yyyy')}
                                  </>
                                ) : (
                                  <>From: {format(dateRange.from, 'MMM dd, yyyy')}</>
                                )}
                              </div>
                            )}
                          </div>
                        </PopoverContent>
                      </Popover>
                    </div>
                  </TableHead>
                  <TableHead>Knowledge Base</TableHead>
                  <TableHead>Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {currentIndustries.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center py-8 text-muted-foreground">
                      {hasActiveFilters ? 'No industries match the current filters.' : 'No industries found.'}
                    </TableCell>
                  </TableRow>
                ) : (
                  currentIndustries.map((industry) => (
                  <TableRow key={industry.id}>
                    <TableCell className="font-medium">{industry.name}</TableCell>
                    <TableCell className="max-w-xs truncate">
                      {industry.description || 'No description'}
                    </TableCell>
                     <TableCell className="max-w-xs">
                       {industry.assigned_template_names && industry.assigned_template_names.length > 0 ? (
                         <div className="flex flex-wrap gap-1">
                           {industry.assigned_template_names.map((templateName, index) => {
                             const template = quizTemplates.find(t => t.name === templateName);
                             const isBasicTemplate = template?.is_basic_template || false;
                             return (
                               <Badge 
                                 key={index} 
                                 variant="outline" 
                                 className={`text-xs ${isBasicTemplate ? 'bg-orange-100 border-orange-300 text-orange-800' : ''}`}
                               >
                                 {templateName}
                               </Badge>
                             );
                           })}
                         </div>
                       ) : (
                         <span className="text-muted-foreground text-sm">No templates assigned</span>
                       )}
                     </TableCell>
                    <TableCell>
                      <Badge variant={industry.is_active ? 'default' : 'secondary'}>
                        {industry.is_active ? 'Active' : 'Inactive'}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      {new Date(industry.created_at).toLocaleDateString()}
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-col gap-2">
                        {industry.source_urls && industry.source_urls.length > 0 ? (
                          <>
                            {industry.kb_crawling_status === 'in_progress' ? (
                              <span className="text-xs text-muted-foreground">KB generating...</span>
                            ) : industry.knowledge_base && industry.kb_crawling_status === 'completed' ? (
                              <div className="flex gap-1 justify-center">
                                <TooltipProvider>
                                  <Tooltip>
                                    <TooltipTrigger asChild>
                                      <Button
                                        variant="outline"
                                        size="icon"
                                        onClick={() => handleReviewKB(industry)}
                                      >
                                        <BookOpen className="w-4 h-4" />
                                      </Button>
                                    </TooltipTrigger>
                                    <TooltipContent>
                                      <p>Review Knowledge Base</p>
                                    </TooltipContent>
                                  </Tooltip>
                                </TooltipProvider>
                                <TooltipProvider>
                                  <Tooltip>
                                    <TooltipTrigger asChild>
                                      <Button
                                        variant="outline"
                                        size="icon"
                                        onClick={() => handleDownloadPDF(industry)}
                                      >
                                        <Download className="w-4 h-4" />
                                      </Button>
                                    </TooltipTrigger>
                                    <TooltipContent>
                                      <p>Download Knowledge Base PDF</p>
                                    </TooltipContent>
                                  </Tooltip>
                                </TooltipProvider>
                              </div>
                            ) : (
                              <span className="text-xs text-muted-foreground">KB not built</span>
                            )}
                          </>
                        ) : (
                          <span className="text-xs text-muted-foreground">No KB URLs provided</span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center space-x-2">
                        <TooltipProvider>
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Button
                                variant="outline"
                                size="icon"
                                onClick={() => handleEdit(industry)}
                              >
                                <Edit className="w-4 h-4" />
                              </Button>
                            </TooltipTrigger>
                            <TooltipContent>
                              <p>Edit</p>
                            </TooltipContent>
                          </Tooltip>
                        </TooltipProvider>
                        <TooltipProvider>
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Button
                                variant="outline"
                                size="icon"
                                onClick={() => handleDelete(industry.id)}
                              >
                                <Trash2 className="w-4 h-4" />
                              </Button>
                            </TooltipTrigger>
                            <TooltipContent>
                              <p>Delete</p>
                            </TooltipContent>
                          </Tooltip>
                        </TooltipProvider>
                      </div>
                    </TableCell>
                  </TableRow>
                  ))
                )}
              </TableBody>
            </Table>

            {/* Pagination */}
            {totalIndustries > 0 && (
              <div className="flex items-center justify-between mt-4 pt-4 border-t">
                <div className="flex items-center gap-2">
                  <Label className="text-sm whitespace-nowrap">Items per page:</Label>
                  <Select value={pageSize.toString()} onValueChange={handlePageSizeChange}>
                    <SelectTrigger className="w-20 cursor-pointer">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="10" className="cursor-pointer">10</SelectItem>
                      <SelectItem value="25" className="cursor-pointer">25</SelectItem>
                      <SelectItem value="50" className="cursor-pointer">50</SelectItem>
                      <SelectItem value="100" className="cursor-pointer">100</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                
                <div className="flex-1 flex justify-center">
                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={handlePreviousPage}
                      disabled={currentPage === 1}
                      className="cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" />
                      Previous
                    </Button>
                    
                    <span className="text-sm text-muted-foreground">
                      Page {currentPage} of {totalPages}
                    </span>
                    
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={handleNextPage}
                      disabled={currentPage === totalPages}
                      className="cursor-pointer"
                    >
                      Next
                      <ChevronRight className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
                
                <div className="w-[120px]"></div> {/* Spacer to balance the layout */}
               </div>
             )}
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default IndustriesManager;