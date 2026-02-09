import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Progress } from '@/components/ui/progress';
import { useToast } from '@/hooks/use-toast';
import { supabase } from '@/integrations/supabase/client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Megaphone, Plus, Loader2, X, CheckCircle2, Clock, AlertCircle } from 'lucide-react';
import { format } from 'date-fns';

interface Campaign {
  id: string;
  name: string;
  description: string | null;
  status: 'active' | 'paused' | 'archived';
}

interface Enrollment {
  id: string;
  campaign_id: string;
  status: 'active' | 'completed' | 'stopped' | 'opted_out';
  current_step: number;
  enrolled_at: string;
  last_message_sent_at: string | null;
  next_message_at: string | null;
  stopped_reason: string | null;
  marketing_campaigns: Campaign;
}

interface CampaignEnrollmentProps {
  leadId: string;
}

export function CampaignEnrollment({ leadId }: CampaignEnrollmentProps) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [selectedCampaign, setSelectedCampaign] = useState('');

  // Fetch active campaigns
  const { data: campaigns = [] } = useQuery({
    queryKey: ['active-campaigns'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('marketing_campaigns')
        .select('id, name, description, status')
        .eq('status', 'active')
        .order('name');
      
      if (error) throw error;
      return data as Campaign[];
    },
  });

  // Fetch enrollments for this lead
  const { data: enrollments = [], isLoading } = useQuery({
    queryKey: ['lead-enrollments', leadId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('campaign_enrollments')
        .select(`
          *,
          marketing_campaigns (
            id,
            name,
            description,
            status
          )
        `)
        .eq('lead_id', leadId)
        .order('enrolled_at', { ascending: false });
      
      if (error) throw error;
      return data as Enrollment[];
    },
    enabled: !!leadId,
  });

  const enrollMutation = useMutation({
    mutationFn: async (campaignId: string) => {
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

      const { error } = await supabase
        .from('campaign_enrollments')
        .insert({
          campaign_id: campaignId,
          lead_id: leadId,
          status: 'active',
          current_step: 0,
          next_message_at: nextMessageAt.toISOString(),
        });

      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['lead-enrollments', leadId] });
      toast({ title: 'Lead enrolled in campaign!' });
      setDialogOpen(false);
      setSelectedCampaign('');
    },
    onError: (error: any) => {
      toast({
        title: 'Failed to enroll',
        description: error.message,
        variant: 'destructive',
      });
    },
  });

  const stopMutation = useMutation({
    mutationFn: async (enrollmentId: string) => {
      const { error } = await supabase
        .from('campaign_enrollments')
        .update({
          status: 'stopped',
          stopped_reason: 'Manually stopped by user',
        })
        .eq('id', enrollmentId);

      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['lead-enrollments', leadId] });
      toast({ title: 'Campaign stopped for this lead' });
    },
    onError: (error: any) => {
      toast({
        title: 'Failed to stop campaign',
        description: error.message,
        variant: 'destructive',
      });
    },
  });

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'active':
        return <Clock className="w-4 h-4 text-status-new" />;
      case 'completed':
        return <CheckCircle2 className="w-4 h-4 text-accent" />;
      case 'stopped':
      case 'opted_out':
        return <AlertCircle className="w-4 h-4 text-destructive" />;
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
      case 'opted_out':
        return 'bg-destructive/10 text-destructive border-destructive/30';
      default:
        return 'bg-muted text-muted-foreground';
    }
  };

  // Filter out campaigns the lead is already enrolled in
  const availableCampaigns = campaigns.filter(
    c => !enrollments.some(e => e.campaign_id === c.id && e.status === 'active')
  );

  return (
    <Card className="border-dashed">
      <CardHeader className="py-3 px-4">
        <div className="flex items-center justify-between">
          <CardTitle className="text-sm font-medium flex items-center gap-2">
            <Megaphone className="w-4 h-4" />
            Marketing Campaigns
          </CardTitle>
          <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
            <DialogTrigger asChild>
              <Button variant="ghost" size="sm" disabled={availableCampaigns.length === 0}>
                <Plus className="w-4 h-4" />
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Enroll in Campaign</DialogTitle>
              </DialogHeader>
              <div className="space-y-4 pt-4">
                <Select value={selectedCampaign} onValueChange={setSelectedCampaign}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select a campaign" />
                  </SelectTrigger>
                  <SelectContent>
                    {availableCampaigns.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <div className="flex justify-end gap-2">
                  <Button variant="outline" onClick={() => setDialogOpen(false)}>
                    Cancel
                  </Button>
                  <Button
                    onClick={() => enrollMutation.mutate(selectedCampaign)}
                    disabled={!selectedCampaign || enrollMutation.isPending}
                  >
                    {enrollMutation.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                    Enroll
                  </Button>
                </div>
              </div>
            </DialogContent>
          </Dialog>
        </div>
      </CardHeader>
      <CardContent className="py-2 px-4">
        {isLoading ? (
          <div className="flex justify-center py-2">
            <Loader2 className="w-4 h-4 animate-spin" />
          </div>
        ) : enrollments.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-2">
            Not enrolled in any campaigns
          </p>
        ) : (
          <div className="space-y-2">
            {enrollments.map((enrollment) => (
              <div
                key={enrollment.id}
                className="p-2 rounded-lg border bg-card text-card-foreground"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      {getStatusIcon(enrollment.status)}
                      <span className="font-medium text-sm truncate">
                        {enrollment.marketing_campaigns?.name}
                      </span>
                      <Badge variant="outline" className={`text-xs ${getStatusColor(enrollment.status)}`}>
                        {enrollment.status}
                      </Badge>
                    </div>
                    
                    <div className="mt-2 space-y-1">
                      <Progress 
                        value={(enrollment.current_step / 3) * 100} 
                        className="h-1.5"
                      />
                      <div className="flex items-center justify-between text-xs text-muted-foreground">
                        <span>Step {enrollment.current_step}/3</span>
                        {enrollment.last_message_sent_at && (
                          <span>Last sent: {format(new Date(enrollment.last_message_sent_at), 'MMM d, HH:mm')}</span>
                        )}
                      </div>
                      {enrollment.next_message_at && enrollment.status === 'active' && (
                        <p className="text-xs text-status-new">
                          Next message: {format(new Date(enrollment.next_message_at), 'MMM d, HH:mm')}
                        </p>
                      )}
                    </div>

                    {enrollment.stopped_reason && (
                      <p className="text-xs text-destructive mt-1">
                        {enrollment.stopped_reason}
                      </p>
                    )}
                  </div>
                  
                  {enrollment.status === 'active' && (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-6 w-6 shrink-0"
                      onClick={() => stopMutation.mutate(enrollment.id)}
                    >
                      <X className="w-3 h-3" />
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
