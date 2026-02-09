import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Loader2, Workflow, Send } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Badge } from '@/components/ui/badge';

interface Flow {
  id: string;
  flow_id: string;
  name: string;
  status: string;
  categories: unknown;
}

interface FlowSelectorProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  leadId: string;
  phoneNumber: string;
  fromPhoneNumberId: string;
  onMessageSent: () => void;
}

export function FlowSelector({ 
  open, 
  onOpenChange, 
  leadId, 
  phoneNumber,
  fromPhoneNumberId,
  onMessageSent 
}: FlowSelectorProps) {
  const { toast } = useToast();
  const [flows, setFlows] = useState<Flow[]>([]);
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [selectedFlow, setSelectedFlow] = useState<Flow | null>(null);
  const [flowMessage, setFlowMessage] = useState({
    headerText: '',
    bodyText: 'Please complete this form',
    footerText: '',
    flowCta: 'Start',
  });

  useEffect(() => {
    if (open) {
      fetchFlows();
    }
  }, [open]);

  const fetchFlows = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('whatsapp_flows')
      .select('*')
      .eq('status', 'PUBLISHED')
      .order('name');

    if (error) {
      console.error('Error fetching flows:', error);
      toast({
        title: 'Failed to load flows',
        description: error.message,
        variant: 'destructive',
      });
    } else {
      setFlows(data || []);
    }
    setLoading(false);
  };

  const handleSelectFlow = (flow: Flow) => {
    setSelectedFlow(flow);
    setFlowMessage({
      headerText: '',
      bodyText: 'Please complete this form',
      footerText: '',
      flowCta: 'Start',
    });
  };

  const handleSend = async () => {
    if (!selectedFlow) return;

    setSending(true);
    try {
      const { data, error } = await supabase.functions.invoke('send-whatsapp-flow', {
        body: {
          leadId,
          phoneNumber,
          flowId: selectedFlow.flow_id,
          flowName: selectedFlow.name,
          fromPhoneNumberId,
          ...flowMessage,
        },
      });

      if (error) throw error;

      toast({ title: 'Flow sent!' });
      onMessageSent();
      onOpenChange(false);
      setSelectedFlow(null);
    } catch (error: any) {
      toast({
        title: 'Failed to send flow',
        description: error.message,
        variant: 'destructive',
      });
    } finally {
      setSending(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="
          max-w-2xl w-[calc(100vw-1.5rem)] sm:w-full
          h-[calc(100dvh-1.5rem)] max-h-[calc(100dvh-1.5rem)]
          sm:h-auto sm:max-h-[80vh]
          overflow-hidden
          grid grid-rows-[auto,1fr,auto]
          top-3 translate-y-0 sm:top-[50%] sm:translate-y-[-50%]
        "
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Workflow className="w-5 h-5" />
            Send WhatsApp Flow
          </DialogTitle>
          <DialogDescription>
            Select a published WhatsApp Flow to send to this contact.
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="w-6 h-6 animate-spin" />
          </div>
        ) : selectedFlow ? (
          <>
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-medium">{selectedFlow.name}</h3>
                <Badge variant="outline" className="mt-1">
                  {selectedFlow.status}
                </Badge>
              </div>
              <Button variant="ghost" size="sm" onClick={() => setSelectedFlow(null)}>
                Change
              </Button>
            </div>

            <ScrollArea className="min-h-0 pr-4">
              <div className="space-y-4 pb-2">
                <div className="space-y-2">
                  <Label>Header Text (optional)</Label>
                  <Input
                    placeholder="Enter header text"
                    value={flowMessage.headerText}
                    onChange={(e) => setFlowMessage(prev => ({ ...prev, headerText: e.target.value }))}
                  />
                </div>

                <div className="space-y-2">
                  <Label>Body Text *</Label>
                  <Textarea
                    placeholder="Enter body text"
                    value={flowMessage.bodyText}
                    onChange={(e) => setFlowMessage(prev => ({ ...prev, bodyText: e.target.value }))}
                    rows={3}
                  />
                </div>

                <div className="space-y-2">
                  <Label>Footer Text (optional)</Label>
                  <Input
                    placeholder="Enter footer text"
                    value={flowMessage.footerText}
                    onChange={(e) => setFlowMessage(prev => ({ ...prev, footerText: e.target.value }))}
                  />
                </div>

                <div className="space-y-2">
                  <Label>Button Text</Label>
                  <Input
                    placeholder="Button CTA text"
                    value={flowMessage.flowCta}
                    onChange={(e) => setFlowMessage(prev => ({ ...prev, flowCta: e.target.value }))}
                  />
                </div>
              </div>
            </ScrollArea>

            <div className="flex justify-end gap-2 pt-3 border-t border-border bg-background/80 backdrop-blur supports-[backdrop-filter]:bg-background/60">
              <Button variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button onClick={handleSend} disabled={sending || !flowMessage.bodyText.trim()}>
                {sending ? (
                  <Loader2 className="w-4 h-4 animate-spin mr-2" />
                ) : (
                  <Send className="w-4 h-4 mr-2" />
                )}
                Send Flow
              </Button>
            </div>
          </>
        ) : (
          <ScrollArea className="h-[400px]">
            <div className="space-y-2 pr-4">
              {flows.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground">
                  <p>No published flows found.</p>
                  <p className="text-sm mt-1">
                    Sync flows from Settings to see them here.
                  </p>
                </div>
              ) : (
                flows.map((flow) => (
                  <div
                    key={flow.id}
                    className="p-4 border rounded-lg cursor-pointer hover:bg-accent transition-colors"
                    onClick={() => handleSelectFlow(flow)}
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <h4 className="font-medium">{flow.name}</h4>
                        <p className="text-sm text-muted-foreground mt-1">
                          Flow ID: {flow.flow_id}
                        </p>
                      </div>
                      <Badge variant="outline">{flow.status}</Badge>
                    </div>
                  </div>
                ))
              )}
            </div>
          </ScrollArea>
        )}
      </DialogContent>
    </Dialog>
  );
}
