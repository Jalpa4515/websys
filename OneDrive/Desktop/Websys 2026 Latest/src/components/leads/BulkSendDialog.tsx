import { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import { supabase } from '@/integrations/supabase/client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { usePhoneNumber } from '@/contexts/PhoneNumberContext';
import { Loader2, Send, FileText, Users, AlertTriangle } from 'lucide-react';

interface Template {
  id: string;
  name: string;
  language: string;
  status: string;
  category: string | null;
  components: any[] | null;
}

interface Lead {
  id: string;
  phone_number: string;
  name: string | null;
}

interface BulkSendDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  selectedLeads: Lead[];
  onSuccess?: () => void;
}

export function BulkSendDialog({ open, onOpenChange, selectedLeads, onSuccess }: BulkSendDialogProps) {
  const { toast } = useToast();
  const { selectedPhoneNumberId } = usePhoneNumber();
  const queryClient = useQueryClient();
  const [selectedTemplateId, setSelectedTemplateId] = useState('');

  // Fetch approved templates
  const { data: templates = [], isLoading: templatesLoading } = useQuery({
    queryKey: ['approved-templates', selectedPhoneNumberId],
    queryFn: async () => {
      let query = supabase
        .from('whatsapp_templates')
        .select('*')
        .eq('status', 'APPROVED')
        .order('name');
      
      if (selectedPhoneNumberId) {
        query = query.eq('phone_number_id', selectedPhoneNumberId);
      }
      
      const { data, error } = await query;
      if (error) throw error;
      return data as Template[];
    },
    enabled: open,
  });

  const selectedTemplate = templates.find(t => t.id === selectedTemplateId);

  // Get template body for preview
  const getTemplateBody = (template: Template | undefined): string => {
    if (!template?.components) return 'Template content not available';
    const bodyComponent = (template.components as any[]).find((c: any) => c?.type === 'BODY');
    return bodyComponent?.text || 'No body text';
  };

  // Send mutation
  const sendMutation = useMutation({
    mutationFn: async () => {
      if (!selectedTemplate || !selectedPhoneNumberId) {
        throw new Error('Please select a template and phone number');
      }

      const { data: session } = await supabase.auth.getSession();
      if (!session.session?.access_token) {
        throw new Error('Not authenticated');
      }

      let successCount = 0;
      let errorCount = 0;
      const errors: string[] = [];

      // Send to each lead
      for (const lead of selectedLeads) {
        try {
          const response = await fetch(
            `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/send-template-message`,
            {
              method: 'POST',
              headers: {
                'Authorization': `Bearer ${session.session.access_token}`,
                'Content-Type': 'application/json',
                'apikey': import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
              },
              body: JSON.stringify({
                leadId: lead.id,
                phoneNumber: lead.phone_number,
                templateName: selectedTemplate.name,
                language: selectedTemplate.language,
                fromPhoneNumberId: selectedPhoneNumberId,
              }),
            }
          );

          if (response.ok) {
            successCount++;
          } else {
            const result = await response.json();
            errorCount++;
            errors.push(`${lead.name || lead.phone_number}: ${result.error || 'Failed'}`);
          }
        } catch (err: any) {
          errorCount++;
          errors.push(`${lead.name || lead.phone_number}: ${err.message}`);
        }
      }

      return { successCount, errorCount, errors };
    },
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ['leads'] });
      queryClient.invalidateQueries({ queryKey: ['messages'] });
      
      if (result.errorCount === 0) {
        toast({ 
          title: 'Messages sent!',
          description: `Successfully sent to ${result.successCount} leads`
        });
      } else {
        toast({ 
          title: 'Partially sent',
          description: `${result.successCount} sent, ${result.errorCount} failed`,
          variant: 'destructive'
        });
      }
      
      onSuccess?.();
      onOpenChange(false);
      setSelectedTemplateId('');
    },
    onError: (error: any) => {
      toast({
        title: 'Failed to send messages',
        description: error.message,
        variant: 'destructive',
      });
    },
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Send className="w-5 h-5 text-primary" />
            Bulk Send Message
          </DialogTitle>
          <DialogDescription>
            Send a template message to {selectedLeads.length} selected leads
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 pt-4">
          {/* Selected Leads Summary */}
          <div className="p-3 bg-muted/50 rounded-lg">
            <div className="flex items-center gap-2 mb-2">
              <Users className="w-4 h-4 text-muted-foreground" />
              <span className="text-sm font-medium">Recipients ({selectedLeads.length})</span>
            </div>
            <ScrollArea className="max-h-[100px]">
              <div className="flex flex-wrap gap-1">
                {selectedLeads.slice(0, 10).map(lead => (
                  <Badge key={lead.id} variant="secondary" className="text-xs">
                    {lead.name || lead.phone_number}
                  </Badge>
                ))}
                {selectedLeads.length > 10 && (
                  <Badge variant="outline" className="text-xs">
                    +{selectedLeads.length - 10} more
                  </Badge>
                )}
              </div>
            </ScrollArea>
          </div>

          {/* Template Selection */}
          <div className="space-y-2">
            <Label>Select Template</Label>
            {templatesLoading ? (
              <div className="flex items-center gap-2 text-muted-foreground">
                <Loader2 className="w-4 h-4 animate-spin" />
                Loading templates...
              </div>
            ) : templates.length === 0 ? (
              <div className="p-3 bg-destructive/10 rounded-lg flex items-center gap-2 text-destructive">
                <AlertTriangle className="w-4 h-4" />
                <span className="text-sm">No approved templates available</span>
              </div>
            ) : (
              <Select value={selectedTemplateId} onValueChange={setSelectedTemplateId}>
                <SelectTrigger>
                  <SelectValue placeholder="Choose a template" />
                </SelectTrigger>
                <SelectContent>
                  {templates.map(template => (
                    <SelectItem key={template.id} value={template.id}>
                      <div className="flex items-center gap-2">
                        <FileText className="w-4 h-4" />
                        <span>{template.name}</span>
                        <Badge variant="outline" className="text-xs">
                          {template.language}
                        </Badge>
                        {template.category && (
                          <Badge variant="secondary" className="text-xs">
                            {template.category}
                          </Badge>
                        )}
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>

          {/* Template Preview */}
          {selectedTemplate && (
            <div className="space-y-2">
              <Label>Message Preview</Label>
              <div className="p-3 bg-muted/50 rounded-lg">
                <p className="text-sm whitespace-pre-wrap">
                  {getTemplateBody(selectedTemplate)}
                </p>
              </div>
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button 
            onClick={() => sendMutation.mutate()} 
            disabled={!selectedTemplateId || sendMutation.isPending}
          >
            {sendMutation.isPending ? (
              <>
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                Sending...
              </>
            ) : (
              <>
                <Send className="w-4 h-4 mr-2" />
                Send to {selectedLeads.length} Leads
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
