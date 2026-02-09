import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';
import { supabase } from '@/integrations/supabase/client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Users, Plus, Loader2, X, Search, Upload, CheckCircle2, Clock, AlertCircle, UserX } from 'lucide-react';
import { format } from 'date-fns';

interface Lead {
  id: string;
  phone_number: string;
  name: string | null;
  status: 'new' | 'active' | 'closed';
}

interface Enrollment {
  id: string;
  lead_id: string;
  status: 'active' | 'completed' | 'stopped' | 'opted_out';
  current_step: number;
  enrolled_at: string;
  last_message_sent_at: string | null;
  leads: Lead;
}

interface CampaignLeadsManagerProps {
  campaignId: string;
  campaignName: string;
  campaignStatus: 'draft' | 'active' | 'paused' | 'archived';
  campaignStarted?: boolean;
}

export function CampaignLeadsManager({ campaignId, campaignName, campaignStatus, campaignStarted = false }: CampaignLeadsManagerProps) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [bulkDialogOpen, setBulkDialogOpen] = useState(false);
  const [selectedLeads, setSelectedLeads] = useState<string[]>([]);
  const [search, setSearch] = useState('');
  const [bulkInput, setBulkInput] = useState('');

  // Fetch current enrollments for this campaign
  const { data: enrollments = [], isLoading: enrollmentsLoading } = useQuery({
    queryKey: ['campaign-enrollments', campaignId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('campaign_enrollments')
        .select(`
          id,
          lead_id,
          status,
          current_step,
          enrolled_at,
          last_message_sent_at,
          leads (
            id,
            phone_number,
            name,
            status
          )
        `)
        .eq('campaign_id', campaignId)
        .order('enrolled_at', { ascending: false });

      if (error) throw error;
      return data as Enrollment[];
    },
  });

  // Fetch all leads for selection
  const { data: allLeads = [] } = useQuery({
    queryKey: ['all-leads'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('leads')
        .select('id, phone_number, name, status')
        .order('name');

      if (error) throw error;
      return data as Lead[];
    },
  });

  // Get leads not already enrolled
  const enrolledLeadIds = enrollments.map(e => e.lead_id);
  const availableLeads = allLeads.filter(l => 
    !enrolledLeadIds.includes(l.id) &&
    (search === '' || 
      l.name?.toLowerCase().includes(search.toLowerCase()) ||
      l.phone_number.includes(search))
  );

  // Enroll leads mutation
  const enrollMutation = useMutation({
    mutationFn: async (leadIds: string[]) => {
      // Get the first step to calculate next_message_at
      const { data: firstStep } = await supabase
        .from('campaign_steps')
        .select('delay_days')
        .eq('campaign_id', campaignId)
        .eq('step_number', 1)
        .single();

      const nextMessageAt = new Date();
      if (firstStep?.delay_days) {
        nextMessageAt.setDate(nextMessageAt.getDate() + firstStep.delay_days);
      }

      const enrollments = leadIds.map(leadId => ({
        campaign_id: campaignId,
        lead_id: leadId,
        status: 'active' as const,
        current_step: 0,
        next_message_at: nextMessageAt.toISOString(),
      }));

      const { data: insertedEnrollments, error } = await supabase
        .from('campaign_enrollments')
        .insert(enrollments)
        .select('id');

      if (error) throw error;
      
      // If campaign has started, send first message immediately
      if (campaignStarted && insertedEnrollments && insertedEnrollments.length > 0) {
        const { data: session } = await supabase.auth.getSession();
        if (session.session?.access_token) {
          const response = await fetch(
            `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/send-campaign-message`,
            {
              method: 'POST',
              headers: {
                'Authorization': `Bearer ${session.session.access_token}`,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({ 
                enrollmentIds: insertedEnrollments.map(e => e.id) 
              }),
            }
          );

          const result = await response.json();
          if (!response.ok) {
            console.error('Failed to send campaign messages:', result);
          }
          return { enrolled: leadIds.length, sent: result.sent || 0 };
        }
      }
      
      return { enrolled: leadIds.length, sent: 0 };
    },
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ['campaign-enrollments', campaignId] });
      let message = `${result.enrolled} lead(s) enrolled!`;
      if (result.sent > 0) {
        message += ` ${result.sent} message(s) sent.`;
      }
      toast({ title: message });
      setDialogOpen(false);
      setSelectedLeads([]);
      setSearch('');
    },
    onError: (error: any) => {
      toast({
        title: 'Failed to enroll leads',
        description: error.message,
        variant: 'destructive',
      });
    },
  });

  // Remove lead mutation
  const removeMutation = useMutation({
    mutationFn: async (enrollmentId: string) => {
      const { error } = await supabase
        .from('campaign_enrollments')
        .update({
          status: 'stopped',
          stopped_reason: 'Removed from campaign by admin',
        })
        .eq('id', enrollmentId);

      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['campaign-enrollments', campaignId] });
      toast({ title: 'Lead removed from campaign' });
    },
    onError: (error: any) => {
      toast({
        title: 'Failed to remove lead',
        description: error.message,
        variant: 'destructive',
      });
    },
  });

  // Helper to normalize phone numbers for matching
  const normalizePhoneNumber = (phone: string): string[] => {
    // Remove all non-digit characters
    const digitsOnly = phone.replace(/\D/g, '');
    
    // Generate multiple variants to match against
    const variants: string[] = [
      phone, // Original
      digitsOnly, // Digits only
      `+${digitsOnly}`, // With + prefix
    ];
    
    // If starts with country code patterns, also try without
    if (digitsOnly.startsWith('91') && digitsOnly.length > 10) {
      variants.push(digitsOnly.slice(2)); // Without country code
    }
    if (digitsOnly.startsWith('1') && digitsOnly.length === 11) {
      variants.push(digitsOnly.slice(1)); // US without country code
    }
    
    return [...new Set(variants)]; // Remove duplicates
  };

  // Bulk enroll from phone numbers
  const bulkEnrollMutation = useMutation({
    mutationFn: async (phoneNumbers: string[]) => {
      // Generate all possible phone number variants for matching
      const allVariants: string[] = [];
      phoneNumbers.forEach(phone => {
        allVariants.push(...normalizePhoneNumber(phone));
      });
      
      // Find leads by phone number (checking all variants)
      const { data: matchedLeads, error: findError } = await supabase
        .from('leads')
        .select('id, phone_number')
        .in('phone_number', allVariants);

      if (findError) throw findError;

      if (!matchedLeads || matchedLeads.length === 0) {
        throw new Error('No matching leads found. Try entering numbers without + or country code.');
      }

      const leadIds = matchedLeads.map(l => l.id);
      
      // Filter out already enrolled
      const newLeadIds = leadIds.filter(id => !enrolledLeadIds.includes(id));

      if (newLeadIds.length === 0) {
        throw new Error('All matching leads are already enrolled');
      }

      // Get the first step
      const { data: firstStep } = await supabase
        .from('campaign_steps')
        .select('delay_days')
        .eq('campaign_id', campaignId)
        .eq('step_number', 1)
        .single();

      const nextMessageAt = new Date();
      if (firstStep?.delay_days) {
        nextMessageAt.setDate(nextMessageAt.getDate() + firstStep.delay_days);
      }

      const enrollments = newLeadIds.map(leadId => ({
        campaign_id: campaignId,
        lead_id: leadId,
        status: 'active' as const,
        current_step: 0,
        next_message_at: nextMessageAt.toISOString(),
      }));

      const { data: insertedEnrollments, error } = await supabase
        .from('campaign_enrollments')
        .insert(enrollments)
        .select('id');

      if (error) throw error;
      
      let sent = 0;
      
      // If campaign has started, send first message immediately
      if (campaignStarted && insertedEnrollments && insertedEnrollments.length > 0) {
        const { data: session } = await supabase.auth.getSession();
        if (session.session?.access_token) {
          const response = await fetch(
            `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/send-campaign-message`,
            {
              method: 'POST',
              headers: {
                'Authorization': `Bearer ${session.session.access_token}`,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({ 
                enrollmentIds: insertedEnrollments.map(e => e.id) 
              }),
            }
          );

          const result = await response.json();
          if (!response.ok) {
            console.error('Failed to send campaign messages:', result);
          }
          sent = result.sent || 0;
        }
      }
      
      return { 
        enrolled: newLeadIds.length, 
        notFound: phoneNumbers.length - matchedLeads.length,
        alreadyEnrolled: leadIds.length - newLeadIds.length,
        sent
      };
    },
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ['campaign-enrollments', campaignId] });
      let message = `${result.enrolled} lead(s) enrolled!`;
      if (result.sent > 0) message += ` ${result.sent} message(s) sent.`;
      if (result.notFound > 0) message += ` ${result.notFound} not found.`;
      if (result.alreadyEnrolled > 0) message += ` ${result.alreadyEnrolled} already enrolled.`;
      toast({ title: message });
      setBulkDialogOpen(false);
      setBulkInput('');
    },
    onError: (error: any) => {
      toast({
        title: 'Bulk enrollment failed',
        description: error.message,
        variant: 'destructive',
      });
    },
  });

  const handleBulkEnroll = () => {
    const phoneNumbers = bulkInput
      .split(/[\n,;]+/)
      .map(p => p.trim())
      .filter(p => p.length > 0);

    if (phoneNumbers.length === 0) {
      toast({ title: 'Enter at least one phone number', variant: 'destructive' });
      return;
    }

    bulkEnrollMutation.mutate(phoneNumbers);
  };

  const toggleLeadSelection = (leadId: string) => {
    setSelectedLeads(prev => 
      prev.includes(leadId) 
        ? prev.filter(id => id !== leadId)
        : [...prev, leadId]
    );
  };

  const selectAllVisible = () => {
    setSelectedLeads(availableLeads.map(l => l.id));
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'active':
        return <Clock className="w-3 h-3 text-status-new" />;
      case 'completed':
        return <CheckCircle2 className="w-3 h-3 text-accent" />;
      case 'stopped':
        return <UserX className="w-3 h-3 text-muted-foreground" />;
      case 'opted_out':
        return <AlertCircle className="w-3 h-3 text-destructive" />;
      default:
        return null;
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'active':
        return 'bg-status-new/10 text-status-new border-status-new/30';
      case 'completed':
        return 'bg-accent/10 text-accent border-accent/30';
      case 'stopped':
        return 'bg-muted text-muted-foreground';
      case 'opted_out':
        return 'bg-destructive/10 text-destructive border-destructive/30';
      default:
        return 'bg-muted text-muted-foreground';
    }
  };

  const activeCount = enrollments.filter(e => e.status === 'active').length;
  const completedCount = enrollments.filter(e => e.status === 'completed').length;
  const stoppedCount = enrollments.filter(e => e.status === 'stopped' || e.status === 'opted_out').length;

  return (
    <div className="space-y-3">
      {/* Stats */}
      <div className="flex items-center gap-4 text-sm">
        <span className="text-muted-foreground">
          <Users className="w-4 h-4 inline mr-1" />
          {enrollments.length} enrolled
        </span>
        <span className="text-status-new">{activeCount} active</span>
        <span className="text-accent">{completedCount} completed</span>
        <span className="text-muted-foreground">{stoppedCount} stopped</span>
      </div>

      {/* Action Buttons */}
      <div className="flex gap-2">
        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogTrigger asChild>
            <Button variant="outline" size="sm" disabled={campaignStatus === 'archived'}>
              <Plus className="w-4 h-4 mr-1" />
              Add Leads
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-lg">
            <DialogHeader>
              <DialogTitle>Add Leads to {campaignName}</DialogTitle>
            </DialogHeader>
            <div className="space-y-4 pt-2">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <Input
                  placeholder="Search leads..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="pl-9"
                />
              </div>

              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">
                  {selectedLeads.length} selected
                </span>
                <Button variant="ghost" size="sm" onClick={selectAllVisible}>
                  Select all ({availableLeads.length})
                </Button>
              </div>

              <ScrollArea className="h-[300px] border rounded-md">
                <div className="p-2 space-y-1">
                  {availableLeads.length === 0 ? (
                    <p className="text-center text-muted-foreground py-4">
                      No available leads
                    </p>
                  ) : (
                    availableLeads.map((lead) => (
                      <div
                        key={lead.id}
                        className="flex items-center gap-3 p-2 rounded hover:bg-muted/50 cursor-pointer"
                        onClick={() => toggleLeadSelection(lead.id)}
                      >
                        <Checkbox
                          checked={selectedLeads.includes(lead.id)}
                          onCheckedChange={() => toggleLeadSelection(lead.id)}
                        />
                        <div className="flex-1 min-w-0">
                          <p className="font-medium truncate">
                            {lead.name || lead.phone_number}
                          </p>
                          <p className="text-sm text-muted-foreground">
                            {lead.phone_number}
                          </p>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </ScrollArea>

              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => setDialogOpen(false)}>
                  Cancel
                </Button>
                <Button
                  onClick={() => enrollMutation.mutate(selectedLeads)}
                  disabled={selectedLeads.length === 0 || enrollMutation.isPending}
                >
                  {enrollMutation.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                  Enroll {selectedLeads.length} Lead(s)
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>

        <Dialog open={bulkDialogOpen} onOpenChange={setBulkDialogOpen}>
          <DialogTrigger asChild>
            <Button variant="outline" size="sm" disabled={campaignStatus === 'archived'}>
              <Upload className="w-4 h-4 mr-1" />
              Bulk Upload
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Bulk Enroll by Phone Numbers</DialogTitle>
            </DialogHeader>
            <div className="space-y-4 pt-2">
              <p className="text-sm text-muted-foreground">
                Enter phone numbers (one per line, or comma/semicolon separated):
              </p>
              <textarea
                value={bulkInput}
                onChange={(e) => setBulkInput(e.target.value)}
                placeholder={"+1234567890\n+0987654321"}
                className="w-full h-32 p-3 border rounded-md text-sm font-mono resize-none focus:outline-none focus:ring-2 focus:ring-ring"
              />
              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => setBulkDialogOpen(false)}>
                  Cancel
                </Button>
                <Button
                  onClick={handleBulkEnroll}
                  disabled={!bulkInput.trim() || bulkEnrollMutation.isPending}
                >
                  {bulkEnrollMutation.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                  Enroll
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      {/* Enrolled Leads List */}
      {enrollmentsLoading ? (
        <div className="flex justify-center py-4">
          <Loader2 className="w-5 h-5 animate-spin" />
        </div>
      ) : enrollments.length === 0 ? (
        <p className="text-sm text-muted-foreground py-4 text-center">
          No leads enrolled yet
        </p>
      ) : (
        <ScrollArea className="h-[200px]">
          <div className="space-y-1">
            {enrollments.map((enrollment) => (
              <div
                key={enrollment.id}
                className="flex items-center justify-between p-2 rounded border text-sm"
              >
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  {getStatusIcon(enrollment.status)}
                  <span className="font-medium truncate">
                    {enrollment.leads?.name || enrollment.leads?.phone_number}
                  </span>
                  <Badge variant="outline" className={`text-xs ${getStatusColor(enrollment.status)}`}>
                    Step {enrollment.current_step}/3
                  </Badge>
                </div>
                <div className="flex items-center gap-2">
                  {enrollment.last_message_sent_at && (
                    <span className="text-xs text-muted-foreground">
                      Last: {format(new Date(enrollment.last_message_sent_at), 'MMM d')}
                    </span>
                  )}
                  {enrollment.status === 'active' && (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-6 w-6"
                      onClick={() => removeMutation.mutate(enrollment.id)}
                      title="Remove from campaign"
                    >
                      <X className="w-3 h-3" />
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </ScrollArea>
      )}
    </div>
  );
}
