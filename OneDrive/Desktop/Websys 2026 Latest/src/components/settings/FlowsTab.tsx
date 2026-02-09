import { useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { useToast } from '@/hooks/use-toast';
import { supabase } from '@/integrations/supabase/client';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { usePhoneNumber } from '@/contexts/PhoneNumberContext';
import { Workflow, RefreshCw, Loader2, ExternalLink } from 'lucide-react';

interface Flow {
  id: string;
  flow_id: string;
  name: string;
  status: string;
  categories: any;
}

interface FlowsTabProps {
  wabaId: string | null;
}

export function FlowsTab({ wabaId }: FlowsTabProps) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { isAdmin } = useAuth();
  const { selectedPhoneNumberId } = usePhoneNumber();
  const [syncing, setSyncing] = useState(false);

  const { data: flows = [], isLoading } = useQuery({
    queryKey: ['whatsapp-flows', selectedPhoneNumberId],
    queryFn: async () => {
      let query = supabase
        .from('whatsapp_flows')
        .select('*');
      
      // STRICT ISOLATION: Filter by selected phone number
      if (selectedPhoneNumberId) {
        query = query.eq('phone_number_id', selectedPhoneNumberId);
      }
      
      const { data, error } = await query.order('name');
      
      if (error) throw error;
      return data as Flow[];
    },
  });

  const syncFlows = async () => {
    if (!wabaId) {
      toast({
        title: 'WABA ID Required',
        description: 'Please add your WABA ID in General settings first.',
        variant: 'destructive'
      });
      return;
    }

    setSyncing(true);
    try {
      const { data, error } = await supabase.functions.invoke('sync-whatsapp-flows');
      if (error) throw error;
      
      queryClient.invalidateQueries({ queryKey: ['whatsapp-flows'] });
      toast({ 
        title: 'Flows synced!', 
        description: data.message || `Synced ${data.synced} flows`
      });
    } catch (error: any) {
      toast({ 
        title: 'Failed to sync flows', 
        description: error.message,
        variant: 'destructive' 
      });
    } finally {
      setSyncing(false);
    }
  };

  const getStatusColor = (status: string) => {
    switch (status.toLowerCase()) {
      case 'published':
        return 'bg-accent/10 text-accent border-accent/30';
      case 'draft':
        return 'bg-status-new/10 text-status-new border-status-new/30';
      case 'deprecated':
        return 'bg-destructive/10 text-destructive border-destructive/30';
      default:
        return 'bg-muted text-muted-foreground';
    }
  };

  if (!wabaId) {
    return (
      <Card>
        <CardContent className="py-12">
          <div className="text-center text-muted-foreground">
            <Workflow className="w-12 h-12 mx-auto mb-3 opacity-50" />
            <p className="font-medium">WABA ID Required</p>
            <p className="text-sm mt-1">Please configure your WhatsApp Business Account ID in the General tab first.</p>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
                <Workflow className="w-5 h-5 text-primary" />
              </div>
              <div>
                <CardTitle>WhatsApp Flows</CardTitle>
                <CardDescription>
                  Published WhatsApp Flows from Meta
                </CardDescription>
              </div>
            </div>
            <div className="flex gap-2">
              {isAdmin && (
                <>
                  <Button 
                    variant="outline" 
                    onClick={syncFlows}
                    disabled={syncing}
                  >
                    {syncing ? (
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    ) : (
                      <RefreshCw className="w-4 h-4 mr-2" />
                    )}
                    Sync Flows
                  </Button>
                  <Button variant="outline" asChild>
                    <a 
                      href="https://business.facebook.com/wa/manage/flows/" 
                      target="_blank" 
                      rel="noopener noreferrer"
                    >
                      <ExternalLink className="w-4 h-4 mr-2" />
                      Create in Meta
                    </a>
                  </Button>
                </>
              )}
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="w-6 h-6 animate-spin text-primary" />
            </div>
          ) : flows.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              <Workflow className="w-12 h-12 mx-auto mb-3 opacity-50" />
              <p>No flows synced yet</p>
              <p className="text-sm">Click "Sync Flows" to fetch published flows from Meta</p>
            </div>
          ) : (
            <ScrollArea className="h-[400px]">
              <div className="space-y-2">
                {flows.map((flow) => (
                  <div 
                    key={flow.id} 
                    className="p-4 border rounded-lg flex items-center justify-between"
                  >
                    <div>
                      <p className="font-medium">{flow.name}</p>
                      <p className="text-sm text-muted-foreground mt-1">
                        ID: {flow.flow_id}
                      </p>
                    </div>
                    <Badge className={getStatusColor(flow.status)}>
                      {flow.status}
                    </Badge>
                  </div>
                ))}
              </div>
            </ScrollArea>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
