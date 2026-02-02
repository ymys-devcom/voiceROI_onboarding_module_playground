import { useState, useEffect } from 'react';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Building, Check, ChevronsUpDown } from 'lucide-react';
import { cn } from '@/lib/utils';
import { supabase } from '@/integrations/supabase/client';

interface Industry {
  id: string;
  name: string;
  description: string;
  templateCount: number;
}

interface IndustrySelectorProps {
  onIndustrySelect: (industryId: string) => void;
  selectedIndustryId?: string;
}

const IndustrySelector = ({ onIndustrySelect, selectedIndustryId }: IndustrySelectorProps) => {
  const [industries, setIndustries] = useState<Industry[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    fetchIndustries();
  }, []);

  const fetchIndustries = async () => {
    try {
      // Fetch industries with their assigned template counts
      const { data: industriesData, error: industriesError } = await supabase
        .from('industries')
        .select(`
          id,
          name,
          description,
          assigned_template_count
        `)
        .eq('is_active', true)
        .order('name');

      if (industriesError) throw industriesError;

      const industriesWithCounts = industriesData?.map(industry => ({
        id: industry.id,
        name: industry.name,
        description: industry.description || '',
        templateCount: industry.assigned_template_count || 0
      })) || [];

      setIndustries(industriesWithCounts);
    } catch (error) {
      console.error('Error fetching industries:', error);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center p-8">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    );
  }

  if (industries.length === 0) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>No Industries Available</CardTitle>
          <CardDescription>
            Industries are being configured. Please check back later.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  const selectedIndustry = industries.find((industry) => industry.id === selectedIndustryId);

  return (
    <div className="max-w-md mx-auto">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            role="combobox"
            aria-expanded={open}
            className="w-full h-12 justify-between text-base border-2 cursor-pointer hover:bg-accent/20 hover:text-foreground"
          >
            {selectedIndustry ? (
              <div className="flex items-center gap-2">
                <div className="p-1 bg-primary/10 rounded-full">
                  <Building className="w-3.5 h-3.5 text-primary" />
                </div>
                <span className="truncate">{selectedIndustry.name}</span>
              </div>
            ) : (
              "Select your industry..."
            )}
            <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-[--radix-popover-trigger-width] p-0 bg-popover border-2" align="start">
          <Command>
            <CommandInput placeholder="Search industry..." className="h-10" />
            <CommandList>
              <CommandEmpty>No industry found.</CommandEmpty>
              <CommandGroup>
                {industries.map((industry) => (
                  <CommandItem
                    key={industry.id}
                    value={industry.name}
                    onSelect={() => {
                      onIndustrySelect(industry.id);
                      setOpen(false);
                    }}
                    className="cursor-pointer py-3"
                  >
                    <Check
                      className={cn(
                        "mr-2 h-4 w-4",
                        selectedIndustryId === industry.id ? "opacity-100" : "opacity-0"
                      )}
                    />
                    <div className="flex items-start gap-3 flex-1">
                      <div className="p-1.5 bg-primary/10 rounded-full mt-0.5 shrink-0">
                        <Building className="w-4 h-4 text-primary" />
                      </div>
                      <div className="flex flex-col">
                        <span className="font-medium">{industry.name}</span>
                        <span className="text-xs text-muted-foreground">
                          {industry.description || 'Specialized onboarding for this industry'}
                        </span>
                      </div>
                    </div>
                  </CommandItem>
                ))}
              </CommandGroup>
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
    </div>
  );
};

export default IndustrySelector;