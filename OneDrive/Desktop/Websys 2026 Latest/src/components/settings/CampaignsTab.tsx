import { useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { useToast } from '@/hooks/use-toast';
import { supabase } from '@/integrations/supabase/client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Megaphone, Plus, Loader2, Trash2, Play, Pause, Archive, Users, ChevronDown, Rocket, Eye, Clock, Send, CalendarIcon, Contact2, Pencil } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { usePhoneNumber } from '@/contexts/PhoneNumberContext';
import { CampaignLeadsManager } from './CampaignLeadsManager';
import { TemplateMultiSelect } from './TemplateMultiSelect';
import { ScheduleDialog } from '@/components/campaigns/ScheduleDialog';
import { ContactSelector } from '@/components/campaigns/ContactSelector';
import { format } from 'date-fns';

interface Template {
  id: string;
  name: string;
  language: string;
  status: string;
  category: string | null;
  components: any[] | null;
}

interface CampaignStep {
  id: string;
  step_number: number;
  delay_days: number;
  template_id: string;
  whatsapp_templates: Template;
}

interface Campaign {
  id: string;
  name: string;
  description: string | null;
  status: 'draft' | 'active' | 'paused' | 'archived';
  started_at: string | null;
  scheduled_at: string | null;
  send_option: string | null;
  created_at: string;
  assign_to_all_agents: boolean;
  campaign_steps: CampaignStep[];
}

interface Agent {
  user_id: string;
  full_name: string;
}

export function CampaignsTab() {
  const { toast } = useToast();
  const { user } = useAuth();
  const { selectedPhoneNumberId } = usePhoneNumber();
  const queryClient = useQueryClient();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingCampaign, setEditingCampaign] = useState<Campaign | null>(null);
  const [previewCampaign, setPreviewCampaign] = useState<Campaign | null>(null);
  const [scheduleDialogOpen, setScheduleDialogOpen] = useState(false);
  const [contactSelectorOpen, setContactSelectorOpen] = useState(false);
  const [selectedCampaignForContacts, setSelectedCampaignForContacts] = useState<string | null>(null);
  
  // Form state
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [step1Templates, setStep1Templates] = useState<string[]>([]);
  const [step2Templates, setStep2Templates] = useState<string[]>([]);
  const [step3Templates, setStep3Templates] = useState<string[]>([]);
  const [assignToAllAgents, setAssignToAllAgents] = useState(true);
  const [selectedAgents, setSelectedAgents] = useState<string[]>([]);
  const [sendOption, setSendOption] = useState<'now' | 'scheduled'>('now');
  const [scheduledAt, setScheduledAt] = useState<Date | null>(null);
  const [scheduleTime, setScheduleTime] = useState('');

  // Fetch approved marketing templates
  const { data: templates = [] } = useQuery({
    queryKey: ['marketing-templates', selectedPhoneNumberId],
    queryFn: async () => {
      let query = supabase
        .from('whatsapp_templates')
        .select('*')
        .eq('status', 'APPROVED')
        .eq('category', 'MARKETING')
        .order('name');
      
      if (selectedPhoneNumberId) {
        query = query.eq('phone_number_id', selectedPhoneNumberId);
      }
      
      const { data, error } = await query;
      if (error) throw error;
      return data as Template[];
    },
  });

  // Fetch agents
  const { data: agents = [] } = useQuery({
    queryKey: ['agents'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('user_roles')
        .select(`
          user_id,
          profiles!inner (
            full_name
          )
        `)
        .eq('role', 'agent');
      
      if (error) throw error;
      return (data || []).map((d: any) => ({
        user_id: d.user_id,
        full_name: d.profiles?.full_name || 'Unknown',
      })) as Agent[];
    },
  });

  // Fetch campaigns with steps - filtered by phone number for isolation
  const { data: campaigns = [], isLoading } = useQuery({
    queryKey: ['marketing-campaigns', selectedPhoneNumberId],
    queryFn: async () => {
      let query = supabase
        .from('marketing_campaigns')
        .select(`
          *,
          campaign_steps (
            id,
            step_number,
            delay_days,
            template_id,
            whatsapp_templates (
              id,
              name,
              language,
              status,
              category,
              components
            )
          )
        `)
        .order('created_at', { ascending: false });
      
      // Filter by selected phone number for isolation
      if (selectedPhoneNumberId) {
        query = query.eq('phone_number_id', selectedPhoneNumberId);
      }
      
      const { data, error } = await query;
      if (error) throw error;
      return data as Campaign[];
    },
  });

  // Fetch enrollment count per campaign
  const { data: enrollmentCounts = {} } = useQuery({
    queryKey: ['campaign-enrollment-counts'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('campaign_enrollments')
        .select('campaign_id, status');
      
      if (error) throw error;
      
      const counts: Record<string, { total: number; active: number }> = {};
      (data || []).forEach((e: any) => {
        if (!counts[e.campaign_id]) {
          counts[e.campaign_id] = { total: 0, active: 0 };
        }
        counts[e.campaign_id].total++;
        if (e.status === 'active') {
          counts[e.campaign_id].active++;
        }
      });
      return counts;
    },
  });

  const createMutation = useMutation({
    mutationFn: async () => {
      if (!user) throw new Error('Not authenticated');
      if (!name || step1Templates.length === 0) throw new Error('Name and at least one template for step 1 are required');

      // Calculate scheduled_at if scheduled
      let scheduledAtValue: string | null = null;
      if (sendOption === 'scheduled' && scheduledAt && scheduleTime) {
        const [hours, minutes] = scheduleTime.split(':').map(Number);
        const scheduled = new Date(scheduledAt);
        scheduled.setHours(hours, minutes, 0, 0);
        scheduledAtValue = scheduled.toISOString();
      }

      // Create campaign with draft status (inactive until started)
      const { data: campaign, error: campaignError } = await supabase
        .from('marketing_campaigns')
        .insert({
          name,
          description: description || null,
          created_by: user.id,
          status: 'draft',
          started_at: null,
          assign_to_all_agents: assignToAllAgents,
          phone_number_id: selectedPhoneNumberId || null,
          send_option: sendOption,
          scheduled_at: scheduledAtValue,
        })
        .select()
        .single();

      if (campaignError) throw campaignError;

      // Create steps with primary template
      const steps = [
        { campaign_id: campaign.id, step_number: 1, template_id: step1Templates[0], delay_days: 0 },
      ];

      if (step2Templates.length > 0) {
        steps.push({ campaign_id: campaign.id, step_number: 2, template_id: step2Templates[0], delay_days: 7 });
      }

      if (step3Templates.length > 0) {
        steps.push({ campaign_id: campaign.id, step_number: 3, template_id: step3Templates[0], delay_days: 14 });
      }

      const { data: createdSteps, error: stepsError } = await supabase
        .from('campaign_steps')
        .insert(steps)
        .select();

      if (stepsError) throw stepsError;

      // Create A/B templates for each step
      const stepTemplateInserts: { step_id: string; template_id: string }[] = [];
      
      createdSteps.forEach((step) => {
        let templates: string[] = [];
        if (step.step_number === 1) templates = step1Templates;
        else if (step.step_number === 2) templates = step2Templates;
        else if (step.step_number === 3) templates = step3Templates;

        templates.forEach((templateId) => {
          stepTemplateInserts.push({ step_id: step.id, template_id: templateId });
        });
      });

      if (stepTemplateInserts.length > 0) {
        const { error: abError } = await supabase
          .from('campaign_step_templates')
          .insert(stepTemplateInserts);
        if (abError) console.error('Error creating A/B templates:', abError);
      }

      // Create agent assignments if not assigning to all
      if (!assignToAllAgents && selectedAgents.length > 0) {
        const assignments = selectedAgents.map(agentId => ({
          campaign_id: campaign.id,
          agent_id: agentId,
        }));

        const { error: assignError } = await supabase
          .from('campaign_agent_assignments')
          .insert(assignments);

        if (assignError) console.error('Error creating agent assignments:', assignError);
      }

      return campaign;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['marketing-campaigns'] });
      toast({ title: 'Campaign created! Add contacts and click Start to begin.' });
      setDialogOpen(false);
      resetForm();
    },
    onError: (error: any) => {
      toast({
        title: 'Failed to create campaign',
        description: error.message,
        variant: 'destructive',
      });
    },
  });

  const startCampaignMutation = useMutation({
    mutationFn: async (campaignId: string) => {
      const { data: session } = await supabase.auth.getSession();
      if (!session.session?.access_token) {
        throw new Error('Not authenticated');
      }

      const response = await fetch(
        `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/start-campaign`,
        {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${session.session.access_token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ campaignId }),
        }
      );

      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.error || 'Failed to start campaign');
      }
      return result;
    },
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ['marketing-campaigns'] });
      queryClient.invalidateQueries({ queryKey: ['campaign-enrollments'] });
      toast({ 
        title: 'Campaign started!',
        description: result.message || `Sent ${result.sent} messages.`
      });
    },
    onError: (error: any) => {
      toast({
        title: 'Failed to start campaign',
        description: error.message,
        variant: 'destructive',
      });
    },
  });

  // Add contacts from selector to campaign
  const addContactsToCampaignMutation = useMutation({
    mutationFn: async ({ campaignId, contactIds }: { campaignId: string; contactIds: string[] }) => {
      // First get the contacts with their lead_id or create leads for them
      const { data: contacts, error: contactsError } = await supabase
        .from('contacts')
        .select('id, phone_number, name, lead_id')
        .in('id', contactIds);

      if (contactsError) throw contactsError;

      // For each contact, create or get lead and enroll
      for (const contact of contacts || []) {
        let leadId = contact.lead_id;

        // If contact doesn't have a lead, create one
        if (!leadId) {
          const { data: newLead, error: leadError } = await supabase
            .from('leads')
            .insert({
              phone_number: contact.phone_number,
              name: contact.name,
              phone_number_id: selectedPhoneNumberId || '',
              status: 'new',
            })
            .select()
            .single();

          if (leadError) {
            // Lead might already exist, try to find it
            const { data: existingLead } = await supabase
              .from('leads')
              .select('id')
              .eq('phone_number', contact.phone_number)
              .eq('phone_number_id', selectedPhoneNumberId || '')
              .single();

            if (existingLead) {
              leadId = existingLead.id;
            } else {
              throw leadError;
            }
          } else {
            leadId = newLead.id;
          }

          // Update contact with lead_id
          await supabase
            .from('contacts')
            .update({ lead_id: leadId })
            .eq('id', contact.id);
        }

        // Check if lead is already enrolled
        const { data: existingEnrollment } = await supabase
          .from('campaign_enrollments')
          .select('id')
          .eq('campaign_id', campaignId)
          .eq('lead_id', leadId)
          .single();

        if (!existingEnrollment && leadId) {
          // Enroll lead
          await supabase.from('campaign_enrollments').insert({
            campaign_id: campaignId,
            lead_id: leadId,
            status: 'active',
            current_step: 0,
          });
        }
      }

      return { added: contacts?.length || 0 };
    },
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ['campaign-enrollments'] });
      queryClient.invalidateQueries({ queryKey: ['campaign-enrollment-counts'] });
      toast({ 
        title: 'Contacts added!',
        description: `Added ${result.added} contacts to campaign`
      });
      setContactSelectorOpen(false);
      setSelectedCampaignForContacts(null);
    },
    onError: (error: any) => {
      toast({
        title: 'Failed to add contacts',
        description: error.message,
        variant: 'destructive',
      });
    },
  });

  const updateStatusMutation = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: 'active' | 'paused' | 'archived' }) => {
      const updateData: any = { status };
      
      // Track pause time for resume logic
      if (status === 'paused') {
        updateData.paused_at = new Date().toISOString();
      } else if (status === 'active') {
        updateData.paused_at = null;
      }

      const { error } = await supabase
        .from('marketing_campaigns')
        .update(updateData)
        .eq('id', id);
      
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['marketing-campaigns'] });
      toast({ title: 'Campaign status updated!' });
    },
    onError: (error: any) => {
      toast({
        title: 'Failed to update campaign',
        description: error.message,
        variant: 'destructive',
      });
    },
  });

  const updateMutation = useMutation({
    mutationFn: async () => {
      if (!editingCampaign) throw new Error('No campaign selected for editing');
      if (!name || step1Templates.length === 0) throw new Error('Name and at least one template for step 1 are required');

      // Calculate scheduled_at if scheduled
      let scheduledAtValue: string | null = null;
      if (sendOption === 'scheduled' && scheduledAt && scheduleTime) {
        const [hours, minutes] = scheduleTime.split(':').map(Number);
        const scheduled = new Date(scheduledAt);
        scheduled.setHours(hours, minutes, 0, 0);
        scheduledAtValue = scheduled.toISOString();
      }

      // Update campaign
      const { error: campaignError } = await supabase
        .from('marketing_campaigns')
        .update({
          name,
          description: description || null,
          assign_to_all_agents: assignToAllAgents,
          send_option: sendOption,
          scheduled_at: scheduledAtValue,
        })
        .eq('id', editingCampaign.id);

      if (campaignError) throw campaignError;

      // Delete existing steps (cascade will delete campaign_step_templates)
      const { error: deleteStepsError } = await supabase
        .from('campaign_steps')
        .delete()
        .eq('campaign_id', editingCampaign.id);

      if (deleteStepsError) throw deleteStepsError;

      // Create new steps
      const steps = [
        { campaign_id: editingCampaign.id, step_number: 1, template_id: step1Templates[0], delay_days: 0 },
      ];

      if (step2Templates.length > 0) {
        steps.push({ campaign_id: editingCampaign.id, step_number: 2, template_id: step2Templates[0], delay_days: 7 });
      }

      if (step3Templates.length > 0) {
        steps.push({ campaign_id: editingCampaign.id, step_number: 3, template_id: step3Templates[0], delay_days: 14 });
      }

      const { data: createdSteps, error: stepsError } = await supabase
        .from('campaign_steps')
        .insert(steps)
        .select();

      if (stepsError) throw stepsError;

      // Create A/B templates for each step
      const stepTemplateInserts: { step_id: string; template_id: string }[] = [];
      
      createdSteps.forEach((step) => {
        let templates: string[] = [];
        if (step.step_number === 1) templates = step1Templates;
        else if (step.step_number === 2) templates = step2Templates;
        else if (step.step_number === 3) templates = step3Templates;

        templates.forEach((templateId) => {
          stepTemplateInserts.push({ step_id: step.id, template_id: templateId });
        });
      });

      if (stepTemplateInserts.length > 0) {
        const { error: abError } = await supabase
          .from('campaign_step_templates')
          .insert(stepTemplateInserts);
        if (abError) throw abError;
      }

      // Delete existing agent assignments
      const { error: deleteAssignmentsError } = await supabase
        .from('campaign_agent_assignments')
        .delete()
        .eq('campaign_id', editingCampaign.id);

      if (deleteAssignmentsError) throw deleteAssignmentsError;

      // Create new agent assignments if not assigning to all
      if (!assignToAllAgents && selectedAgents.length > 0) {
        const assignments = selectedAgents.map(agentId => ({
          campaign_id: editingCampaign.id,
          agent_id: agentId,
        }));

        const { error: assignError } = await supabase
          .from('campaign_agent_assignments')
          .insert(assignments);

        if (assignError) throw assignError;
      }

      return editingCampaign.id;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['marketing-campaigns'] });
      toast({ title: 'Campaign updated successfully!' });
      setDialogOpen(false);
      resetForm();
    },
    onError: (error: any) => {
      toast({
        title: 'Failed to update campaign',
        description: error.message,
        variant: 'destructive',
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from('marketing_campaigns')
        .delete()
        .eq('id', id);
      
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['marketing-campaigns'] });
      toast({ title: 'Campaign deleted!' });
    },
    onError: (error: any) => {
      toast({
        title: 'Failed to delete campaign',
        description: error.message,
        variant: 'destructive',
      });
    },
  });

  const resetForm = () => {
    setName('');
    setDescription('');
    setStep1Templates([]);
    setStep2Templates([]);
    setStep3Templates([]);
    setAssignToAllAgents(true);
    setSelectedAgents([]);
    setSendOption('now');
    setScheduledAt(null);
    setScheduleTime('');
    setEditingCampaign(null);
  };

  const loadCampaignForEdit = async (campaign: Campaign) => {
    setEditingCampaign(campaign);
    setName(campaign.name);
    setDescription(campaign.description || '');
    
    // Load step templates (including A/B test templates)
    const step1 = campaign.campaign_steps?.find(s => s.step_number === 1);
    const step2 = campaign.campaign_steps?.find(s => s.step_number === 2);
    const step3 = campaign.campaign_steps?.find(s => s.step_number === 3);
    
    // Fetch A/B test templates for each step
    const loadStepTemplates = async (step: CampaignStep | undefined) => {
      if (!step) return [];
      
      const { data } = await supabase
        .from('campaign_step_templates')
        .select('template_id')
        .eq('step_id', step.id);
      
      if (data && data.length > 0) {
        return data.map(st => st.template_id);
      }
      // Fallback to primary template if no A/B templates
      return step ? [step.template_id] : [];
    };
    
    const [step1TemplatesData, step2TemplatesData, step3TemplatesData] = await Promise.all([
      loadStepTemplates(step1),
      loadStepTemplates(step2),
      loadStepTemplates(step3),
    ]);
    
    setStep1Templates(step1TemplatesData);
    setStep2Templates(step2TemplatesData);
    setStep3Templates(step3TemplatesData);
    
    setAssignToAllAgents(campaign.assign_to_all_agents);
    
    // Load agent assignments if not all agents
    if (!campaign.assign_to_all_agents) {
      const { data } = await supabase
        .from('campaign_agent_assignments')
        .select('agent_id')
        .eq('campaign_id', campaign.id);
      
      if (data) {
        setSelectedAgents(data.map(a => a.agent_id));
      }
    } else {
      setSelectedAgents([]);
    }
    
    setSendOption((campaign.send_option as 'now' | 'scheduled') || 'now');
    if (campaign.scheduled_at) {
      const scheduled = new Date(campaign.scheduled_at);
      setScheduledAt(scheduled);
      setScheduleTime(`${scheduled.getHours().toString().padStart(2, '0')}:${scheduled.getMinutes().toString().padStart(2, '0')}`);
    } else {
      setScheduledAt(null);
      setScheduleTime('');
    }
    
    setDialogOpen(true);
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'active':
        return 'bg-accent/10 text-accent border-accent/30';
      case 'paused':
        return 'bg-status-new/10 text-status-new border-status-new/30';
      case 'draft':
        return 'bg-muted text-muted-foreground border-muted';
      case 'archived':
        return 'bg-muted text-muted-foreground';
      default:
        return 'bg-muted text-muted-foreground';
    }
  };

  const toggleAgentSelection = (agentId: string) => {
    if (selectedAgents.includes(agentId)) {
      setSelectedAgents(selectedAgents.filter(id => id !== agentId));
    } else {
      setSelectedAgents([...selectedAgents, agentId]);
    }
  };

  // Extract template body text for preview
  const getTemplateBody = (template: Template | undefined): string => {
    if (!template?.components) return 'Template content not available';
    
    const bodyComponent = (template.components as any[]).find(
      (c: any) => c?.type === 'BODY'
    );
    return bodyComponent?.text || 'No body text';
  };

  const handleScheduleConfirm = (schedule: { date: Date; time: string; frequency: string }) => {
    setScheduledAt(schedule.date);
    setScheduleTime(schedule.time);
    setSendOption('scheduled');
    setScheduleDialogOpen(false);
  };

  const openContactSelector = (campaignId: string) => {
    setSelectedCampaignForContacts(campaignId);
    setContactSelectorOpen(true);
  };

  const handleContactsSelected = (contactIds: string[]) => {
    if (selectedCampaignForContacts) {
      addContactsToCampaignMutation.mutate({
        campaignId: selectedCampaignForContacts,
        contactIds,
      });
    }
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
                <Megaphone className="w-5 h-5 text-primary" />
              </div>
              <div>
                <CardTitle>Marketing Campaigns</CardTitle>
                <CardDescription>
                  Automated 3-step marketing message flows with scheduling
                </CardDescription>
              </div>
            </div>
            <Dialog open={dialogOpen} onOpenChange={(open) => {
              setDialogOpen(open);
              if (!open) resetForm();
            }}>
              <DialogTrigger asChild>
                <Button onClick={() => resetForm()}>
                  <Plus className="w-4 h-4 mr-2" />
                  Create Campaign
                </Button>
              </DialogTrigger>
              <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
                <DialogHeader>
                  <DialogTitle>{editingCampaign ? 'Edit Marketing Campaign' : 'Create Marketing Campaign'}</DialogTitle>
                  <DialogDescription>
                    {editingCampaign ? (
                      <>
                        Update campaign details and templates.
                        {editingCampaign.status === 'active' && (
                          <span className="block mt-2 text-amber-600 dark:text-amber-400 font-medium">
                            ⚠️ This campaign is currently active. Consider pausing it first to avoid conflicts.
                          </span>
                        )}
                      </>
                    ) : (
                      'Create a campaign and add contacts. Choose to send now or schedule for later.'
                    )}
                  </DialogDescription>
                </DialogHeader>
                <div className="space-y-4 pt-4">
                  <div className="space-y-2">
                    <Label htmlFor="name">Campaign Name</Label>
                    <Input
                      id="name"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="e.g., Welcome Series"
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="description">Description (Optional)</Label>
                    <Textarea
                      id="description"
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="Brief description of this campaign"
                      rows={2}
                    />
                  </div>

                  {/* Send Options */}
                  <div className="border-t pt-4 space-y-4">
                    <Label>Send Options</Label>
                    <ToggleGroup
                      type="single"
                      value={sendOption}
                      onValueChange={(val) => val && setSendOption(val as 'now' | 'scheduled')}
                      className="justify-start"
                    >
                      <ToggleGroupItem value="now" className="gap-2 data-[state=on]:bg-primary data-[state=on]:text-primary-foreground">
                        <Send className="w-4 h-4" />
                        Send Now
                      </ToggleGroupItem>
                      <ToggleGroupItem value="scheduled" className="gap-2 data-[state=on]:bg-primary data-[state=on]:text-primary-foreground">
                        <Clock className="w-4 h-4" />
                        Schedule
                      </ToggleGroupItem>
                    </ToggleGroup>

                    {sendOption === 'scheduled' && (
                      <div className="pl-4 space-y-2">
                        {scheduledAt && scheduleTime ? (
                          <div className="flex items-center gap-2">
                            <Badge variant="secondary" className="gap-1">
                              <CalendarIcon className="w-3 h-3" />
                              {format(scheduledAt, 'PPP')} at {scheduleTime}
                            </Badge>
                            <Button 
                              variant="ghost" 
                              size="sm"
                              onClick={() => setScheduleDialogOpen(true)}
                            >
                              Change
                            </Button>
                          </div>
                        ) : (
                          <Button 
                            variant="outline" 
                            onClick={() => setScheduleDialogOpen(true)}
                            className="gap-2"
                          >
                            <CalendarIcon className="w-4 h-4" />
                            Pick Date & Time
                          </Button>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="border-t pt-4 space-y-4">
                    <div>
                      <p className="text-sm font-medium mb-2">Agent Assignment</p>
                      <div className="flex items-center gap-2 mb-2">
                        <Checkbox
                          id="all-agents"
                          checked={assignToAllAgents}
                          onCheckedChange={(checked) => setAssignToAllAgents(checked === true)}
                        />
                        <Label htmlFor="all-agents" className="text-sm cursor-pointer">
                          Assign to all agents
                        </Label>
                      </div>
                      
                      {!assignToAllAgents && (
                        <div className="ml-6 space-y-2">
                          <p className="text-xs text-muted-foreground">Select agents:</p>
                          <div className="flex flex-wrap gap-2">
                            {agents.map((agent) => (
                              <Badge
                                key={agent.user_id}
                                variant={selectedAgents.includes(agent.user_id) ? 'default' : 'outline'}
                                className="cursor-pointer"
                                onClick={() => toggleAgentSelection(agent.user_id)}
                              >
                                <Users className="w-3 h-3 mr-1" />
                                {agent.full_name}
                              </Badge>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="border-t pt-4 space-y-4">
                    <p className="text-sm text-muted-foreground">
                      Select templates for each step. Multiple templates enable A/B testing.
                    </p>

                    <div className="space-y-2">
                      <Label>Day 1 - Template(s) *</Label>
                      <TemplateMultiSelect
                        templates={templates}
                        selectedIds={step1Templates}
                        onSelectionChange={setStep1Templates}
                        placeholder="Select templates for Day 1..."
                      />
                      {step1Templates.length > 1 && (
                        <p className="text-xs text-muted-foreground">
                          A/B testing: {step1Templates.length} templates selected
                        </p>
                      )}
                    </div>

                    <div className="space-y-2">
                      <Label>Day 7 - Template(s)</Label>
                      <TemplateMultiSelect
                        templates={templates}
                        selectedIds={step2Templates}
                        onSelectionChange={setStep2Templates}
                        placeholder="Select templates for Day 7..."
                      />
                      {step2Templates.length > 1 && (
                        <p className="text-xs text-muted-foreground">
                          A/B testing: {step2Templates.length} templates selected
                        </p>
                      )}
                    </div>

                    <div className="space-y-2">
                      <Label>Day 14 - Template(s)</Label>
                      <TemplateMultiSelect
                        templates={templates}
                        selectedIds={step3Templates}
                        onSelectionChange={setStep3Templates}
                        placeholder="Select templates for Day 14..."
                      />
                      {step3Templates.length > 1 && (
                        <p className="text-xs text-muted-foreground">
                          A/B testing: {step3Templates.length} templates selected
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex justify-end gap-2 pt-4">
                    <Button variant="outline" onClick={() => {
                      setDialogOpen(false);
                      resetForm();
                    }}>
                      Cancel
                    </Button>
                    {editingCampaign ? (
                      <Button
                        onClick={() => updateMutation.mutate()}
                        disabled={updateMutation.isPending || !name || step1Templates.length === 0 || (sendOption === 'scheduled' && (!scheduledAt || !scheduleTime))}
                      >
                        {updateMutation.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                        Update Campaign
                      </Button>
                    ) : (
                      <Button
                        onClick={() => createMutation.mutate()}
                        disabled={createMutation.isPending || !name || step1Templates.length === 0 || (sendOption === 'scheduled' && (!scheduledAt || !scheduleTime))}
                      >
                        {createMutation.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                        Create Campaign
                      </Button>
                    )}
                  </div>
                </div>
              </DialogContent>
            </Dialog>
          </div>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="w-6 h-6 animate-spin text-primary" />
            </div>
          ) : templates.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              <Megaphone className="w-12 h-12 mx-auto mb-3 opacity-50" />
              <p>No approved marketing templates</p>
              <p className="text-sm">Sync templates from Meta to create campaigns</p>
            </div>
          ) : campaigns.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              <Megaphone className="w-12 h-12 mx-auto mb-3 opacity-50" />
              <p>No campaigns yet</p>
              <p className="text-sm">Create your first marketing campaign</p>
            </div>
          ) : (
            <ScrollArea className="h-[500px]">
              <div className="space-y-3">
                {campaigns.map((campaign) => {
                  const counts = enrollmentCounts[campaign.id] || { total: 0, active: 0 };
                  const step1 = campaign.campaign_steps?.find(s => s.step_number === 1);
                  const isScheduled = campaign.send_option === 'scheduled' && campaign.scheduled_at;
                  
                  return (
                    <Collapsible key={campaign.id}>
                      <div className="p-4 border rounded-lg space-y-3">
                        <div className="flex items-start justify-between">
                          <div className="flex-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <CollapsibleTrigger asChild>
                                <Button variant="ghost" size="sm" className="p-0 h-auto hover:bg-transparent">
                                  <ChevronDown className="w-4 h-4 mr-1 transition-transform [&[data-state=open]]:rotate-180" />
                                  <span className="font-medium">{campaign.name}</span>
                                </Button>
                              </CollapsibleTrigger>
                              <Badge className={getStatusColor(campaign.status)}>
                                {campaign.status}
                              </Badge>
                              {isScheduled && campaign.status === 'draft' && (
                                <Badge variant="outline" className="text-xs gap-1">
                                  <Clock className="w-3 h-3" />
                                  {format(new Date(campaign.scheduled_at!), 'MMM d, HH:mm')}
                                </Badge>
                              )}
                              {!campaign.assign_to_all_agents && (
                                <Badge variant="outline" className="text-xs">
                                  <Users className="w-3 h-3 mr-1" />
                                  Selected agents
                                </Badge>
                              )}
                              {counts.total > 0 && (
                                <Badge variant="secondary" className="text-xs">
                                  {counts.active}/{counts.total} active
                                </Badge>
                              )}
                            </div>
                            {campaign.description && (
                              <p className="text-sm text-muted-foreground mt-1 ml-5">
                                {campaign.description}
                              </p>
                            )}
                          </div>
                          <div className="flex gap-1 flex-wrap">
                            {/* Add Contacts Button - for draft campaigns */}
                            {campaign.status === 'draft' && (
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => openContactSelector(campaign.id)}
                                className="gap-1"
                              >
                                <Contact2 className="w-4 h-4" />
                                Add Contacts
                              </Button>
                            )}

                            {/* Start Campaign Button - Only for draft campaigns */}
                            {campaign.status === 'draft' && (
                              <AlertDialog>
                                <AlertDialogTrigger asChild>
                                  <Button variant="default" size="sm" className="gap-1">
                                    <Rocket className="w-4 h-4" />
                                    Start
                                  </Button>
                                </AlertDialogTrigger>
                                <AlertDialogContent>
                                  <AlertDialogHeader>
                                    <AlertDialogTitle>Start Campaign: {campaign.name}</AlertDialogTitle>
                                    <AlertDialogDescription asChild>
                                      <div className="space-y-4">
                                        <p>
                                          This will immediately send the first marketing message to all {counts.total} enrolled contacts.
                                        </p>
                                        
                                        {/* Preview first message */}
                                        {step1?.whatsapp_templates && (
                                          <div className="bg-muted/50 rounded-lg p-3 space-y-2">
                                            <div className="flex items-center gap-2 text-sm font-medium">
                                              <Eye className="w-4 h-4" />
                                              First Message Preview
                                            </div>
                                            <div className="text-sm">
                                              <p className="text-xs text-muted-foreground mb-1">
                                                Template: {step1.whatsapp_templates.name}
                                              </p>
                                              <p className="text-foreground whitespace-pre-wrap">
                                                {getTemplateBody(step1.whatsapp_templates)}
                                              </p>
                                            </div>
                                          </div>
                                        )}

                                        <div className="text-sm space-y-1">
                                          <p><strong>Schedule:</strong></p>
                                          <ul className="list-disc list-inside text-muted-foreground">
                                            <li>Day 1: First message (immediately)</li>
                                            <li>Day 7: Second message</li>
                                            <li>Day 14: Third message</li>
                                          </ul>
                                        </div>

                                        {counts.total === 0 && (
                                          <p className="text-status-new font-medium">
                                            ⚠️ No contacts enrolled. Add contacts before starting.
                                          </p>
                                        )}
                                      </div>
                                    </AlertDialogDescription>
                                  </AlertDialogHeader>
                                  <AlertDialogFooter>
                                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                                    <AlertDialogAction
                                      onClick={() => startCampaignMutation.mutate(campaign.id)}
                                      disabled={startCampaignMutation.isPending}
                                    >
                                      {startCampaignMutation.isPending && (
                                        <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                                      )}
                                      Start Campaign
                                    </AlertDialogAction>
                                  </AlertDialogFooter>
                                </AlertDialogContent>
                              </AlertDialog>
                            )}

                            {/* Edit Button - Show for all non-archived campaigns */}
                            {campaign.status !== 'archived' && (
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => loadCampaignForEdit(campaign)}
                                title={campaign.status === 'active' ? 'Edit campaign (pause first to avoid conflicts)' : 'Edit campaign'}
                              >
                                <Pencil className="w-4 h-4" />
                              </Button>
                            )}

                            {/* Preview Button */}
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => setPreviewCampaign(campaign)}
                              title="Preview first message"
                            >
                              <Eye className="w-4 h-4" />
                            </Button>

                            {campaign.status === 'active' ? (
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => updateStatusMutation.mutate({ id: campaign.id, status: 'paused' })}
                                title="Pause campaign"
                              >
                                <Pause className="w-4 h-4" />
                              </Button>
                            ) : campaign.status === 'paused' ? (
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => updateStatusMutation.mutate({ id: campaign.id, status: 'active' })}
                                title="Resume campaign"
                              >
                                <Play className="w-4 h-4" />
                              </Button>
                            ) : null}
                            {campaign.status !== 'archived' && (
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => updateStatusMutation.mutate({ id: campaign.id, status: 'archived' })}
                                title="Archive campaign"
                              >
                                <Archive className="w-4 h-4" />
                              </Button>
                            )}
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => {
                                if (confirm('Delete this campaign? Active enrollments will be stopped.')) {
                                  deleteMutation.mutate(campaign.id);
                                }
                              }}
                            >
                              <Trash2 className="w-4 h-4 text-destructive" />
                            </Button>
                          </div>
                        </div>

                        <div className="grid grid-cols-3 gap-2 text-sm">
                          {[1, 2, 3].map((stepNum) => {
                            const step = campaign.campaign_steps?.find(s => s.step_number === stepNum);
                            return (
                              <div
                                key={stepNum}
                                className={`p-2 rounded border ${step ? 'bg-muted/50' : 'border-dashed opacity-50'}`}
                              >
                                <p className="text-xs text-muted-foreground mb-1">
                                  Day {stepNum === 1 ? 1 : stepNum === 2 ? 7 : 14}
                                </p>
                                <p className="font-medium truncate">
                                  {step?.whatsapp_templates?.name || 'Not set'}
                                </p>
                              </div>
                            );
                          })}
                        </div>

                        <CollapsibleContent>
                          <div className="pt-3 border-t mt-3">
                            <CampaignLeadsManager
                              campaignId={campaign.id}
                              campaignName={campaign.name}
                              campaignStatus={campaign.status}
                              campaignStarted={!!campaign.started_at}
                            />
                          </div>
                        </CollapsibleContent>
                      </div>
                    </Collapsible>
                  );
                })}
              </div>
            </ScrollArea>
          )}
        </CardContent>
      </Card>

      {/* First Message Preview Dialog */}
      <Dialog open={!!previewCampaign} onOpenChange={() => setPreviewCampaign(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>First Message Preview: {previewCampaign?.name}</DialogTitle>
          </DialogHeader>
          {previewCampaign && (
            <div className="space-y-4">
              {(() => {
                const step1 = previewCampaign.campaign_steps?.find(s => s.step_number === 1);
                if (!step1?.whatsapp_templates) {
                  return <p className="text-muted-foreground">No template configured for step 1</p>;
                }
                return (
                  <div className="space-y-3">
                    <div>
                      <p className="text-sm text-muted-foreground">Template Name</p>
                      <p className="font-medium">{step1.whatsapp_templates.name}</p>
                    </div>
                    <div>
                      <p className="text-sm text-muted-foreground">Language</p>
                      <p>{step1.whatsapp_templates.language}</p>
                    </div>
                    <div>
                      <p className="text-sm text-muted-foreground mb-2">Message Content</p>
                      <div className="bg-muted/50 rounded-lg p-4 whitespace-pre-wrap">
                        {getTemplateBody(step1.whatsapp_templates)}
                      </div>
                    </div>
                  </div>
                );
              })()}
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Schedule Dialog */}
      <ScheduleDialog
        open={scheduleDialogOpen}
        onOpenChange={setScheduleDialogOpen}
        onConfirm={handleScheduleConfirm}
      />

      {/* Contact Selector */}
      <ContactSelector
        open={contactSelectorOpen}
        onOpenChange={setContactSelectorOpen}
        onSelect={handleContactsSelected}
      />
    </div>
  );
}
