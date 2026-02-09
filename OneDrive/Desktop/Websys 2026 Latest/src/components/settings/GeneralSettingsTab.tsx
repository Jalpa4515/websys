import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Save, Loader2, Key, Phone } from 'lucide-react';

interface WhatsAppConfig {
  id: string;
  phone_number_id: string;
  waba_id: string | null;
  webhook_verify_token: string;
  is_active: boolean;
}

interface GeneralSettingsTabProps {
  config: WhatsAppConfig | null;
  currentConfig: {
    waba_id: string;
    webhook_verify_token: string;
  };
  onConfigChange: (field: string, value: string) => void;
  onSave: () => void;
  saving: boolean;
}

export function GeneralSettingsTab({ 
  config, 
  currentConfig, 
  onConfigChange, 
  onSave, 
  saving 
}: GeneralSettingsTabProps) {
  const webhookUrl = `https://ezhywfzkijktmvcxebtq.supabase.co/functions/v1/whatsapp-webhook`;

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-whatsapp/10 flex items-center justify-center">
              <Phone className="w-5 h-5 text-whatsapp" />
            </div>
            <div>
              <CardTitle>WhatsApp Configuration</CardTitle>
              <CardDescription>
                Connect your Meta WhatsApp Business account
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="p-4 bg-secondary rounded-lg">
            <Label className="text-sm font-medium">Webhook URL</Label>
            <p className="text-sm text-muted-foreground mt-1">
              Configure this URL in your Meta WhatsApp webhook settings
            </p>
            <code className="block mt-2 p-2 bg-muted rounded text-sm break-all">
              {webhookUrl}
            </code>
          </div>

          <div className="space-y-2">
            <Label htmlFor="waba_id">WhatsApp Business Account ID (WABA ID)</Label>
            <Input
              id="waba_id"
              placeholder="Enter your WABA ID"
              value={currentConfig.waba_id}
              onChange={(e) => onConfigChange('waba_id', e.target.value)}
            />
            <p className="text-sm text-muted-foreground">
              Required for syncing templates and phone numbers. Found in Meta Business Suite → WhatsApp Manager
            </p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="webhook_verify_token">Webhook Verify Token</Label>
            <Input
              id="webhook_verify_token"
              placeholder="Create a secure verify token"
              value={currentConfig.webhook_verify_token}
              onChange={(e) => onConfigChange('webhook_verify_token', e.target.value)}
            />
            <p className="text-sm text-muted-foreground">
              A secret token to verify webhook requests from Meta
            </p>
          </div>

          <div className="p-4 bg-status-new/10 border border-status-new/30 rounded-lg">
            <div className="flex items-start gap-2">
              <Key className="w-4 h-4 text-status-new mt-0.5" />
              <div>
                <p className="text-sm font-medium text-foreground">
                  Access Token Required
                </p>
                <p className="text-sm text-muted-foreground">
                  Your WhatsApp Access Token must be configured in the backend secrets.
                </p>
              </div>
            </div>
          </div>

          <Button 
            onClick={onSave} 
            disabled={saving}
            className="w-full"
          >
            {saving ? (
              <Loader2 className="w-4 h-4 mr-2 animate-spin" />
            ) : (
              <Save className="w-4 h-4 mr-2" />
            )}
            Save Configuration
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
