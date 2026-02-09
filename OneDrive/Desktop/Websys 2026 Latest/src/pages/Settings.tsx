import { useState, useEffect } from 'react';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
 import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
 import { Input } from '@/components/ui/input';
 import { Label } from '@/components/ui/label';
 import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useToast } from '@/hooks/use-toast';
 import { Settings as SettingsIcon, Loader2, Save, ExternalLink } from 'lucide-react';

interface WhatsAppConfig {
  id: string;
  phone_number_id: string;
  waba_id: string | null;
  webhook_verify_token: string;
  is_active: boolean;
}

export default function Settings() {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: config, isLoading } = useQuery({
    queryKey: ['whatsapp-config'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('whatsapp_config')
        .select('*')
        .maybeSingle();
      
      if (error) throw error;
      return data as WhatsAppConfig | null;
    },
  });

  const [formData, setFormData] = useState({
    waba_id: '',
    webhook_verify_token: '',
  });

  useEffect(() => {
    if (config) {
      setFormData({
        waba_id: config.waba_id || '',
        webhook_verify_token: config.webhook_verify_token || '',
      });
    }
  }, [config]);

  const saveMutation = useMutation({
    mutationFn: async (data: { waba_id: string; webhook_verify_token: string }) => {
      if (config?.id) {
        const { error } = await supabase
          .from('whatsapp_config')
          .update(data)
          .eq('id', config.id);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from('whatsapp_config')
          .insert({ 
            phone_number_id: 'pending',
            waba_id: data.waba_id || null,
            webhook_verify_token: data.webhook_verify_token,
            is_active: true 
          });
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['whatsapp-config'] });
      toast({ title: 'Configuration saved!' });
    },
    onError: (error: any) => {
      toast({ 
        title: 'Failed to save', 
        description: error.message,
        variant: 'destructive' 
      });
    },
  });

  const handleSave = () => {
    saveMutation.mutate({
       waba_id: formData.waba_id,
       webhook_verify_token: formData.webhook_verify_token,
    });
  };

   const webhookUrl = 'https://ezhywfzkijktmvcxebtq.supabase.co/functions/v1/whatsapp-webhook';
 
  if (isLoading) {
    return (
      <DashboardLayout title="Settings">
        <div className="flex items-center justify-center h-64">
          <Loader2 className="w-8 h-8 animate-spin text-primary" />
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout title="Settings">
       <div className="p-6 max-w-4xl space-y-6">
         {/* Meta API Configuration */}
         <Card>
           <CardHeader>
             <div className="flex items-center gap-3">
               <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
                 <SettingsIcon className="w-5 h-5 text-primary" />
               </div>
               <div>
                 <CardTitle>Meta WhatsApp Configuration</CardTitle>
                 <CardDescription>
                   Configure your WhatsApp Business API credentials
                 </CardDescription>
               </div>
             </div>
           </CardHeader>
           <CardContent className="space-y-6">
             <div className="space-y-2">
               <Label htmlFor="waba_id">WhatsApp Business Account ID (WABA ID)</Label>
               <Input
                 id="waba_id"
                 placeholder="Enter your WABA ID"
                 value={formData.waba_id}
                 onChange={(e) => setFormData(prev => ({ ...prev, waba_id: e.target.value }))}
               />
               <p className="text-sm text-muted-foreground">
                 Find this in your Meta Business Suite under WhatsApp Business Account settings
               </p>
             </div>
 
             <div className="space-y-2">
               <Label htmlFor="webhook_token">Webhook Verify Token</Label>
               <Input
                 id="webhook_token"
                 placeholder="Enter a secure verify token"
                 value={formData.webhook_verify_token}
                 onChange={(e) => setFormData(prev => ({ ...prev, webhook_verify_token: e.target.value }))}
               />
               <p className="text-sm text-muted-foreground">
                 Use this token when configuring your webhook in Meta Business Suite
               </p>
             </div>
 
             <Button 
               onClick={handleSave} 
               disabled={saveMutation.isPending}
             >
               {saveMutation.isPending ? (
                 <Loader2 className="w-4 h-4 mr-2 animate-spin" />
               ) : (
                 <Save className="w-4 h-4 mr-2" />
               )}
               Save Configuration
             </Button>
           </CardContent>
         </Card>
 
         {/* Webhook URL */}
         <Card>
           <CardHeader>
             <CardTitle className="text-base">Webhook Endpoint</CardTitle>
             <CardDescription>
               Use this URL when configuring your WhatsApp webhook in Meta Business Suite
             </CardDescription>
           </CardHeader>
           <CardContent>
             <div className="flex items-center gap-2">
               <code className="flex-1 p-3 bg-secondary rounded-lg text-sm break-all">
                 {webhookUrl}
               </code>
               <Button 
                 variant="outline" 
                 size="icon"
                 onClick={() => {
                   navigator.clipboard.writeText(webhookUrl);
                   toast({ title: 'Copied to clipboard!' });
                 }}
               >
                 <ExternalLink className="w-4 h-4" />
               </Button>
             </div>
           </CardContent>
         </Card>
      </div>
    </DashboardLayout>
  );
}
