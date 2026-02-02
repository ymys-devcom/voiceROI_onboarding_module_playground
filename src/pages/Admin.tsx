import { useEffect, useState, useRef } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { useRole } from '@/hooks/useRole';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { LogOut, Users, CheckCircle, Clock, FileText, Settings, Search, Filter, Calendar as CalendarIcon, UserPlus } from 'lucide-react';
import { CreateClientModal } from '@/components/admin/CreateClientModal';
import { Calendar } from '@/components/ui/calendar';
import { format } from 'date-fns';
import type { DateRange } from 'react-day-picker';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from '@/components/ui/pagination';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';

interface ClientData {
  id: string;
  full_name: string;
  company_name: string;
  email: string;
  created_at: string;
  completed_quizzes: number;
  total_quizzes: number;
  industry: string;
  confirmation_status: 'need_confirmation' | 'confirmed' | 'nothing_to_confirm';
  has_prompt_data: boolean;
}

const Admin = () => {
  const { user, signOut, loading: authLoading } = useAuth();
  const { role, loading: roleLoading } = useRole();
  const navigate = useNavigate();
  const [clients, setClients] = useState<ClientData[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);
  
  // Search and filter states
  const [nameSearch, setNameSearch] = useState('');
  const [emailSearch, setEmailSearch] = useState('');
  const [industryFilter, setIndustryFilter] = useState<string[]>([]);
  const [statusFilter, setStatusFilter] = useState<string[]>([]);
  const [dateRange, setDateRange] = useState<DateRange | undefined>();
  const hasFetchedRef = useRef(false);
  const [createClientModalOpen, setCreateClientModalOpen] = useState(false);

  // Redirect if not admin
  useEffect(() => {
    if (!authLoading && !roleLoading && (!user || role !== 'admin')) {
      navigate('/');
    }
  }, [user, role, authLoading, roleLoading, navigate]);

  useEffect(() => {
    if (user && role === 'admin') {
      if (hasFetchedRef.current) return;
      hasFetchedRef.current = true;
      // Fetch only once on initial mount for this session
      fetchClientsData();
    }
  }, [user, role]);

  const fetchClientsData = async () => {
    try {
      setLoading(true);

      // Get all profiles (clients) with their industry information - exclude admin users
      const { data: profiles, error: profilesError } = await supabase
        .from('profiles')
        .select(`
          id, 
          user_id, 
          full_name, 
          email, 
          company_name, 
          created_at,
          industry_id,
          industries(name, assigned_template_ids)
        `);

      if (profilesError) throw profilesError;

      // Get admin user IDs to filter them out
      const { data: adminRoles, error: adminError } = await supabase
        .from('user_roles')
        .select('user_id')
        .eq('role', 'admin');

      if (adminError) throw adminError;

      const adminUserIds = adminRoles?.map(role => role.user_id) || [];
      
      // Filter out admin users from the profiles
      const clientProfiles = profiles?.filter(profile => !adminUserIds.includes(profile.user_id)) || [];

      if (profilesError) throw profilesError;

      // Get all unique industry template IDs to fetch their active status
      const allIndustryTemplateIds = new Set<string>();
      clientProfiles.forEach(profile => {
        const templateIds = (profile.industries?.assigned_template_ids || []) as string[];
        templateIds.forEach(id => allIndustryTemplateIds.add(id));
      });

      // Fetch active templates to count only active ones
      const { data: activeTemplates, error: templatesError } = await supabase
        .from('quiz_templates')
        .select('id')
        .in('id', Array.from(allIndustryTemplateIds))
        .eq('is_active', true);

      if (templatesError) throw templatesError;

      const activeTemplateIds = new Set((activeTemplates || []).map(t => t.id));

      // Get user-specific quiz templates (from call transcriptions)
      const { data: userTemplates, error: userTemplatesError } = await supabase
        .from('quiz_templates')
        .select('id, user_id')
        .not('user_id', 'is', null)
        .eq('is_active', true);

      if (userTemplatesError) throw userTemplatesError;

      // Create a map of user_id to their custom template count
      const userTemplateCountMap = new Map<string, number>();
      (userTemplates || []).forEach(template => {
        if (template.user_id) {
          userTemplateCountMap.set(
            template.user_id, 
            (userTemplateCountMap.get(template.user_id) || 0) + 1
          );
        }
      });

      // Get quiz completions for all users with template information
      const { data: completions, error: completionsError } = await supabase
        .from('quiz_completions')
        .select('user_id, completed_at, template_id');

      if (completionsError) throw completionsError;

      // Get template confirmations for all users
      const { data: confirmations, error: confirmationsError } = await supabase
        .from('template_confirmations')
        .select('user_id, template_id');

      if (confirmationsError) throw confirmationsError;

      // Process data - count completed templates per user
      const clientsData: ClientData[] = clientProfiles.map((profile) => {
        const userCompletions = completions?.filter(c => c.user_id === profile.user_id) || [];
        
        // Count completed quizzes (unique templates with completion records)
        const uniqueTemplateCompletions = new Set(userCompletions.map(c => c.template_id).filter(Boolean));
        const completedQuizzes = uniqueTemplateCompletions.size;
        
        // Get total ACTIVE quizzes from industry's assigned template IDs
        let selectedIndustry = profile.industries?.name || 'No Industry Selected';
        const industryTemplateIds = (profile.industries?.assigned_template_ids || []) as string[];
        const activeIndustryTemplates = industryTemplateIds.filter(id => activeTemplateIds.has(id));
        
        // Add user-specific templates (from call transcriptions) to the total
        const userCustomTemplates = userTemplateCountMap.get(profile.user_id) || 0;
        let totalQuizzes = activeIndustryTemplates.length + userCustomTemplates;
        
        // Ensure we never show 0 total quizzes (minimum 1)
        if (totalQuizzes === 0) {
          totalQuizzes = 1;
        }
        
         // Check confirmation status using template_confirmations
         const confirmedCount = (confirmations || []).filter(c => c.user_id === profile.user_id).length;
         
         let confirmation_status: 'need_confirmation' | 'confirmed' | 'nothing_to_confirm';
         if (completedQuizzes === 0) {
           confirmation_status = 'nothing_to_confirm';
         } else if (confirmedCount >= completedQuizzes) {
           confirmation_status = 'confirmed';
         } else {
           confirmation_status = 'need_confirmation';
         }

        return {
          id: profile.user_id,
          full_name: profile.full_name || 'No name',
          company_name: profile.company_name || 'No company',
          email: profile.email || 'No email',
          created_at: profile.created_at,
          completed_quizzes: completedQuizzes,
          total_quizzes: totalQuizzes,
          industry: selectedIndustry,
          confirmation_status,
          has_prompt_data: confirmedCount > 0
        };
      });

      // Sort clients by creation date (newest first)
      const sortedClientsData = clientsData.sort((a, b) => 
        new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      );

      setClients(sortedClientsData);
    } catch (error) {
      console.error('Error fetching clients data:', error);
    } finally {
      setLoading(false);
    }
  };


  const getConfirmationStatusBadge = (status: string) => {
    switch (status) {
      case 'confirmed':
        return <Badge className="bg-green-100 text-green-800 hover:bg-green-100 pointer-events-none"><CheckCircle className="w-3 h-3 mr-1" />Confirmed</Badge>;
      case 'need_confirmation':
        return <Badge className="bg-orange-100 text-orange-800 hover:bg-orange-100 pointer-events-none"><Clock className="w-3 h-3 mr-1" />Needs Confirmation</Badge>;
      case 'nothing_to_confirm':
        return <Badge variant="secondary" className="hover:bg-secondary pointer-events-none">Nothing to Confirm</Badge>;
      default:
        return <Badge variant="secondary" className="hover:bg-secondary pointer-events-none">Unknown</Badge>;
    }
  };

  // Get unique industries and statuses for filtering
  const uniqueIndustries = Array.from(new Set(clients.map(c => c.industry))).sort();
  const uniqueStatuses = Array.from(new Set(clients.map(c => c.confirmation_status))).sort();

  // Filter and search logic
  const filteredClients = clients.filter(client => {
    // Name search
    const nameMatch = client.full_name.toLowerCase().includes(nameSearch.toLowerCase());
    
    // Email search  
    const emailMatch = client.email.toLowerCase().includes(emailSearch.toLowerCase());
    
    // Industry filter
    const industryMatch = industryFilter.length === 0 || industryFilter.includes(client.industry);
    
    // Status filter
    const statusMatch = statusFilter.length === 0 || statusFilter.includes(client.confirmation_status);
    
    // Date range filter
    let dateMatch = true;
    if (dateRange?.from) {
      const clientDate = new Date(client.created_at);
      const fromDate = new Date(dateRange.from);
      fromDate.setHours(0, 0, 0, 0);
      
      if (dateRange.to) {
        const toDate = new Date(dateRange.to);
        toDate.setHours(23, 59, 59, 999);
        dateMatch = clientDate >= fromDate && clientDate <= toDate;
      } else {
        dateMatch = clientDate >= fromDate;
      }
    }
    
    return nameMatch && emailMatch && industryMatch && statusMatch && dateMatch;
  });

  const handleIndustryFilter = (industry: string, checked: boolean) => {
    if (checked) {
      setIndustryFilter([...industryFilter, industry]);
    } else {
      setIndustryFilter(industryFilter.filter(i => i !== industry));
    }
    setCurrentPage(1); // Reset to first page when filtering
  };

  const handleStatusFilter = (status: string, checked: boolean) => {
    if (checked) {
      setStatusFilter([...statusFilter, status]);
    } else {
      setStatusFilter(statusFilter.filter(s => s !== status));
    }
    setCurrentPage(1); // Reset to first page when filtering
  };

  const clearAllFilters = () => {
    setNameSearch('');
    setEmailSearch('');
    setIndustryFilter([]);
    setStatusFilter([]);
    setDateRange(undefined);
    setCurrentPage(1);
  };

  const handleSignOut = async () => {
    await signOut();
    navigate('/auth');
  };

  if (authLoading || roleLoading || loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-16 w-16 border-b-2 border-primary mx-auto mb-4"></div>
          <p className="text-muted-foreground">Loading admin dashboard...</p>
        </div>
      </div>
    );
  }

  if (!user || role !== 'admin') {
    return null; // Will redirect via useEffect
  }

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="border-b shrink-0">
        <div className="container mx-auto px-2 py-2 flex justify-between items-center">
          <div className="flex items-center space-x-3">
            <img 
              src="/lovable-uploads/voiceroi-logo.jpg" 
              alt="VoiceROI" 
              className="h-[2.9rem] w-auto"
            />
            <h1 className="text-xl font-semibold hidden sm:block">Admin Dashboard</h1>
            <Badge variant="destructive" className="hover:bg-destructive pointer-events-none hidden sm:inline-flex">Admin</Badge>
          </div>
          <div className="flex items-center space-x-4">
            <span className="text-sm text-muted-foreground hidden sm:inline">
              Welcome, {user.email}
            </span>
            <Button variant="outline" onClick={() => navigate('/admin/quiz-constructor')}>
              <Settings className="w-4 h-4 mr-2" />
              Quiz Constructor
            </Button>
            <Button variant="outline" onClick={handleSignOut}>
              <LogOut className="w-4 h-4 mr-2" />
              Sign Out
            </Button>
          </div>
        </div>
      </header>

      <main className="container mx-auto px-4 py-8">
        {/* Stats Cards */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Total Clients</CardTitle>
              <Users className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{clients.length}</div>
            </CardContent>
          </Card>
          
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Total Quizzes Completed</CardTitle>
              <CheckCircle className="h-4 w-4 text-green-600" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-green-600">
                {clients.reduce((total, c) => total + c.completed_quizzes, 0)}
              </div>
            </CardContent>
          </Card>
          
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Needs Confirmation</CardTitle>
              <Clock className="h-4 w-4 text-orange-600" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-orange-600">
                {clients.filter(c => c.confirmation_status === 'need_confirmation').length}
              </div>
            </CardContent>
          </Card>
          
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Fully Confirmed</CardTitle>
              <CheckCircle className="h-4 w-4 text-green-600" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-green-600">
                {clients.filter(c => c.confirmation_status === 'confirmed').length}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Clients Table */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Client Overview</CardTitle>
            <div className="flex items-center gap-2">
              {(nameSearch || emailSearch || industryFilter.length > 0 || statusFilter.length > 0 || dateRange) && (
                <Button variant="outline" size="sm" onClick={clearAllFilters}>
                  Clear Filters
                </Button>
              )}
              <Button onClick={() => setCreateClientModalOpen(true)} size="sm">
                <UserPlus className="w-4 h-4 mr-2" />
                Create Client
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>
                    <div className="flex items-center space-x-2">
                      <span>Client Name</span>
                      <Popover>
                        <PopoverTrigger asChild>
                          <Button variant="ghost" size="sm" className="h-6 w-6 p-0">
                            <Search className="h-3 w-3" />
                          </Button>
                        </PopoverTrigger>
                        <PopoverContent className="w-64" align="start">
                          <div className="space-y-2">
                            <label className="text-sm font-medium">Search by name</label>
                            <Input
                              placeholder="Enter client name..."
                              value={nameSearch}
                              onChange={(e) => {
                                setNameSearch(e.target.value);
                                setCurrentPage(1);
                              }}
                            />
                          </div>
                        </PopoverContent>
                      </Popover>
                    </div>
                  </TableHead>
                  <TableHead>
                    <div className="flex items-center space-x-2">
                      <span>Email</span>
                      <Popover>
                        <PopoverTrigger asChild>
                          <Button variant="ghost" size="sm" className="h-6 w-6 p-0">
                            <Search className="h-3 w-3" />
                          </Button>
                        </PopoverTrigger>
                        <PopoverContent className="w-64" align="start">
                          <div className="space-y-2">
                            <label className="text-sm font-medium">Search by email</label>
                            <Input
                              placeholder="Enter email address..."
                              value={emailSearch}
                              onChange={(e) => {
                                setEmailSearch(e.target.value);
                                setCurrentPage(1);
                              }}
                            />
                          </div>
                        </PopoverContent>
                      </Popover>
                    </div>
                  </TableHead>
                  <TableHead>
                    <div className="flex items-center space-x-2">
                      <span>Industry</span>
                      <Popover>
                        <PopoverTrigger asChild>
                          <Button variant="ghost" size="sm" className="h-6 w-6 p-0">
                            <Filter className="h-3 w-3" />
                          </Button>
                        </PopoverTrigger>
                        <PopoverContent className="w-64" align="start">
                          <div className="space-y-2">
                            <label className="text-sm font-medium">Filter by industry</label>
                            <div className="space-y-2 max-h-48 overflow-y-auto">
                              {uniqueIndustries.map((industry) => (
                                <div key={industry} className="flex items-center space-x-2">
                                  <Checkbox
                                    id={`industry-${industry}`}
                                    checked={industryFilter.includes(industry)}
                                    onCheckedChange={(checked) => 
                                      handleIndustryFilter(industry, checked as boolean)
                                    }
                                  />
                                  <label
                                    htmlFor={`industry-${industry}`}
                                    className="text-sm cursor-pointer flex-1"
                                  >
                                    {industry}
                                  </label>
                                </div>
                              ))}
                            </div>
                          </div>
                        </PopoverContent>
                      </Popover>
                    </div>
                  </TableHead>
                  <TableHead>Completed Quizzes</TableHead>
                  <TableHead>
                    <div className="flex items-center space-x-2">
                      <span>Confirmation Status</span>
                      <Popover>
                        <PopoverTrigger asChild>
                          <Button variant="ghost" size="sm" className="h-6 w-6 p-0">
                            <Filter className="h-3 w-3" />
                          </Button>
                        </PopoverTrigger>
                        <PopoverContent className="w-64" align="start">
                          <div className="space-y-2">
                            <label className="text-sm font-medium">Filter by status</label>
                            <div className="space-y-2">
                              {uniqueStatuses.map((status) => (
                                <div key={status} className="flex items-center space-x-2">
                                  <Checkbox
                                    id={`status-${status}`}
                                    checked={statusFilter.includes(status)}
                                    onCheckedChange={(checked) => 
                                      handleStatusFilter(status, checked as boolean)
                                    }
                                  />
                                  <label
                                    htmlFor={`status-${status}`}
                                    className="text-sm cursor-pointer flex-1"
                                  >
                                    {status === 'confirmed' ? 'Confirmed' : 
                                     status === 'need_confirmation' ? 'Needs Confirmation' : 
                                     'Nothing to Confirm'}
                                  </label>
                                </div>
                              ))}
                            </div>
                          </div>
                        </PopoverContent>
                      </Popover>
                    </div>
                  </TableHead>
                  <TableHead>
                    <div className="flex items-center space-x-2">
                      <span>Joined Date</span>
                      <Popover>
                        <PopoverTrigger asChild>
                          <Button variant="ghost" size="sm" className="h-6 w-6 p-0">
                            <CalendarIcon className={`h-3 w-3 ${dateRange ? 'text-primary' : 'text-muted-foreground'}`} />
                          </Button>
                        </PopoverTrigger>
                        <PopoverContent className="w-auto p-0 max-w-[calc(100vw-2rem)]" align="end" side="bottom" sideOffset={4}>
                          <div className="p-2 space-y-2">
                            <label className="text-sm font-medium px-1">Filter by date range</label>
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
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredClients
                  .slice((currentPage - 1) * pageSize, currentPage * pageSize)
                  .map((client) => (
                  <TableRow 
                    key={client.id}
                    onClick={() => navigate(`/admin/client/${client.id}`)}
                    className="transition-colors hover:cursor-pointer group"
                  >
                    <TableCell className="group-hover:cursor-pointer">
                      <div>
                        <div className="font-medium">{client.full_name}</div>
                        <div className="text-sm text-muted-foreground">{client.company_name}</div>
                      </div>
                    </TableCell>
                    <TableCell className="group-hover:cursor-pointer">
                      {client.email}
                    </TableCell>
                    <TableCell className="group-hover:cursor-pointer">
                      <Badge variant="outline" className="bg-white hover:bg-white pointer-events-none">
                        {client.industry}
                      </Badge>
                    </TableCell>
                    <TableCell className="group-hover:cursor-pointer">
                      <div className="text-center">
                        <span className="text-lg font-semibold">{client.completed_quizzes}</span>
                        {client.industry !== 'No Industry Selected' && (
                          <span className="text-muted-foreground"> / {client.total_quizzes}</span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="group-hover:cursor-pointer">{getConfirmationStatusBadge(client.confirmation_status)}</TableCell>
                    <TableCell className="group-hover:cursor-pointer">
                      {new Date(client.created_at).toLocaleDateString()}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            
            {filteredClients.length === 0 && clients.length > 0 && (
              <div className="text-center py-8 text-muted-foreground">
                No clients match your search criteria. <button onClick={clearAllFilters} className="text-primary underline">Clear filters</button>
              </div>
            )}
            
            {clients.length === 0 && (
              <div className="text-center py-8 text-muted-foreground">
                No clients found. Users will appear here after they sign up.
              </div>
            )}

            {/* Pagination */}
            {filteredClients.length > 0 && (
              <div className="flex items-center justify-between mt-6">
                <div className="flex items-center gap-2">
                  <span className="text-sm text-muted-foreground whitespace-nowrap">Items per page:</span>
                  <Select
                    value={pageSize.toString()}
                    onValueChange={(value) => {
                      setPageSize(Number(value));
                      setCurrentPage(1); // Reset to first page when changing page size
                    }}
                  >
                    <SelectTrigger className="w-20 cursor-pointer [&>svg]:cursor-pointer">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="10" className="cursor-pointer">10</SelectItem>
                      <SelectItem value="20" className="cursor-pointer">20</SelectItem>
                      <SelectItem value="50" className="cursor-pointer">50</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                
                <div className="flex-1 flex justify-center">
                  <Pagination>
                    <PaginationContent>
                    <PaginationItem>
                      <PaginationPrevious 
                        href="#"
                        onClick={(e) => {
                          e.preventDefault();
                          if (currentPage > 1) setCurrentPage(currentPage - 1);
                        }}
                        className={currentPage === 1 ? "pointer-events-none opacity-50" : ""}
                      />
                    </PaginationItem>
                    
                    {Array.from({ length: Math.ceil(filteredClients.length / pageSize) }, (_, i) => i + 1)
                      .filter(page => {
                        // Show first page, last page, current page, and pages around current page
                        const totalPages = Math.ceil(filteredClients.length / pageSize);
                        return page === 1 || 
                               page === totalPages || 
                               Math.abs(page - currentPage) <= 1;
                      })
                      .map((page, index, visiblePages) => {
                        // Add ellipsis if there's a gap
                        const items = [];
                        if (index > 0 && visiblePages[index - 1] !== page - 1) {
                          items.push(
                            <PaginationItem key={`ellipsis-${page}`}>
                              <PaginationEllipsis />
                            </PaginationItem>
                          );
                        }
                        
                        items.push(
                          <PaginationItem key={page}>
                            <PaginationLink
                              href="#"
                              onClick={(e) => {
                                e.preventDefault();
                                setCurrentPage(page);
                              }}
                              isActive={currentPage === page}
                            >
                              {page}
                            </PaginationLink>
                          </PaginationItem>
                        );
                        
                        return items;
                      })}
                    
                    <PaginationItem>
                      <PaginationNext 
                        href="#"
                        onClick={(e) => {
                          e.preventDefault();
                          if (currentPage < Math.ceil(filteredClients.length / pageSize)) {
                            setCurrentPage(currentPage + 1);
                          }
                        }}
                        className={currentPage >= Math.ceil(filteredClients.length / pageSize) ? "pointer-events-none opacity-50" : ""}
                      />
                    </PaginationItem>
                    </PaginationContent>
                  </Pagination>
                </div>
                
                <div className="w-[120px]"></div> {/* Spacer to balance the layout */}
              </div>
            )}
          </CardContent>
        </Card>
      </main>

      <CreateClientModal 
        open={createClientModalOpen} 
        onOpenChange={setCreateClientModalOpen}
        onClientCreated={fetchClientsData}
      />
    </div>
  );
};

export default Admin;