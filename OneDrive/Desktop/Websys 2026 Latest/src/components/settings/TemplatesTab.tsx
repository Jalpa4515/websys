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
import { FileText, RefreshCw, Loader2, ExternalLink } from 'lucide-react';

interface Template {
  id: string;
  template_id: string;
  name: string;
  language: string;
  status: string;
  category: string | null;
  components: any;
}

interface TemplatesTabProps {
  wabaId: string | null;
}

export function TemplatesTab({ wabaId }: TemplatesTabProps) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { isAdmin } = useAuth();
  const { selectedPhoneNumberId } = usePhoneNumber();
  const [syncing, setSyncing] = useState(false);

  const { data: templates = [], isLoading } = useQuery({
    queryKey: ['whatsapp-templates', selectedPhoneNumberId],
    queryFn: async () => {
      // Show templates for selected phone OR legacy templates (null phone_number_id)
      if (selectedPhoneNumberId) {
        const { data, error } = await supabase
          .from('whatsapp_templates')
          .select('*')
          .or(`phone_number_id.eq.${selectedPhoneNumberId},phone_number_id.is.null`)
          .order('name');
        
        if (error) throw error;
        return data as Template[];
      }
      
      const { data, error } = await supabase
        .from('whatsapp_templates')
        .select('*')
        .order('name');
      
      if (error) throw error;
      return data as Template[];
    },
  });

  const syncTemplates = async () => {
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
      // Pass the selected phone number ID to sync templates for this specific number
      const { data, error } = await supabase.functions.invoke('sync-whatsapp-templates', {
        body: { phoneNumberId: selectedPhoneNumberId }
      });
      if (error) throw error;
      
      queryClient.invalidateQueries({ queryKey: ['whatsapp-templates'] });
      toast({ 
        title: 'Templates synced!', 
        description: data.message || `Synced ${data.synced} templates`
      });
    } catch (error: any) {
      toast({ 
        title: 'Failed to sync templates', 
        description: error.message,
        variant: 'destructive' 
      });
    } finally {
      setSyncing(false);
    }
  };

  const getStatusColor = (status: string) => {
    switch (status.toLowerCase()) {
      case 'approved':
        return 'bg-accent/10 text-accent border-accent/30';
      case 'pending':
        return 'bg-status-new/10 text-status-new border-status-new/30';
      case 'rejected':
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
            <FileText className="w-12 h-12 mx-auto mb-3 opacity-50" />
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
                <FileText className="w-5 h-5 text-primary" />
              </div>
              <div>
                <CardTitle>Message Templates</CardTitle>
                <CardDescription>
                  Approved WhatsApp templates from Meta
                </CardDescription>
              </div>
            </div>
            <div className="flex gap-2">
              {isAdmin && (
                <>
                  <Button 
                    variant="outline" 
                    onClick={syncTemplates}
                    disabled={syncing}
                  >
                    {syncing ? (
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    ) : (
                      <RefreshCw className="w-4 h-4 mr-2" />
                    )}
                    Sync Templates
                  </Button>
                  <Button variant="outline" asChild>
                    <a 
                      href="https://business.facebook.com/wa/manage/message-templates/" 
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
          ) : templates.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              <FileText className="w-12 h-12 mx-auto mb-3 opacity-50" />
              <p>No templates synced yet</p>
              <p className="text-sm">Click "Sync Templates" to fetch approved templates from Meta</p>
            </div>
          ) : (
            <ScrollArea className="h-[400px]">
              <div className="space-y-2">
                {templates.map((template) => (
                  <div 
                    key={template.id} 
                    className="p-4 border rounded-lg flex items-center justify-between"
                  >
                    <div>
                      <p className="font-medium">{template.name}</p>
                      <div className="flex gap-2 mt-2">
                        <Badge variant="outline" className="text-xs">
                          {template.language}
                        </Badge>
                        {template.category && (
                          <Badge variant="secondary" className="text-xs">
                            {template.category}
                          </Badge>
                        )}
                      </div>
                    </div>
                    <Badge className={getStatusColor(template.status)}>
                      {template.status}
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
