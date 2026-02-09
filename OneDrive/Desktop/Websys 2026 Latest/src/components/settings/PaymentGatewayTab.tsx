import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Loader2, Save, CreditCard, Info } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';

export function PaymentGatewayTab() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [gatewayName, setGatewayName] = useState('');
  const [gatewayType, setGatewayType] = useState('razorpay');

  const { data: config, isLoading } = useQuery({
    queryKey: ['whatsapp-config-payment'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('whatsapp_config')
        .select('id, payment_gateway_name, payment_gateway_type')
        .eq('is_active', true)
        .maybeSingle();

      if (error) throw error;
      return data;
    },
  });

  useEffect(() => {
    if (config) {
      setGatewayName(config.payment_gateway_name || '');
      setGatewayType(config.payment_gateway_type || 'razorpay');
    }
  }, [config]);

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!config?.id) {
        throw new Error('WhatsApp configuration not found. Please configure WABA ID first.');
      }

      const { error } = await supabase
        .from('whatsapp_config')
        .update({
          payment_gateway_name: gatewayName || null,
          payment_gateway_type: gatewayType,
        })
        .eq('id', config.id);

      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['whatsapp-config-payment'] });
      toast({ title: 'Payment gateway settings saved!' });
    },
    onError: (error: any) => {
      toast({
        title: 'Failed to save',
        description: error.message,
        variant: 'destructive',
      });
    },
  });

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-32">
        <Loader2 className="w-6 h-6 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
              <CreditCard className="w-5 h-5 text-primary" />
            </div>
            <div>
              <CardTitle>Payment Gateway</CardTitle>
              <CardDescription>
                Configure Meta WhatsApp Payments integration
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-6">
          <Alert>
            <Info className="h-4 w-4" />
            <AlertTitle>How it works</AlertTitle>
            <AlertDescription className="text-sm">
              <ol className="list-decimal list-inside mt-2 space-y-1">
                <li>Link your Razorpay/PayU account in Meta Business Manager → WhatsApp → Payment Settings</li>
                <li>Enter the <strong>Configuration Name</strong> you set in Meta Business Manager below</li>
                <li>Send order requests to customers who can pay directly in WhatsApp</li>
              </ol>
            </AlertDescription>
          </Alert>

          <div className="space-y-2">
            <Label htmlFor="gateway-type">Payment Gateway Provider</Label>
            <Select value={gatewayType} onValueChange={setGatewayType}>
              <SelectTrigger id="gateway-type">
                <SelectValue placeholder="Select provider" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="razorpay">Razorpay</SelectItem>
                <SelectItem value="payu">PayU</SelectItem>
              </SelectContent>
            </Select>
            <p className="text-sm text-muted-foreground">
              The payment gateway linked to your WhatsApp Business Account
            </p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="gateway-name">Payment Configuration Name</Label>
            <Input
              id="gateway-name"
              placeholder="e.g., my_razorpay_config"
              value={gatewayName}
              onChange={(e) => setGatewayName(e.target.value)}
            />
            <p className="text-sm text-muted-foreground">
              The exact name of your payment configuration from Meta Business Manager.
              This must match exactly for payments to work.
            </p>
          </div>

          <div className="p-4 bg-muted rounded-lg">
            <p className="text-sm font-medium mb-2">Setup Steps:</p>
            <ol className="text-sm text-muted-foreground list-decimal list-inside space-y-1">
              <li>Go to Meta Business Suite → WhatsApp Manager → Payment Settings</li>
              <li>Click "Add payment configuration"</li>
              <li>Select {gatewayType === 'razorpay' ? 'Razorpay' : 'PayU'} and link your account</li>
              <li>Set a configuration name and copy it here</li>
            </ol>
          </div>

          <Button
            onClick={() => saveMutation.mutate()}
            disabled={saveMutation.isPending}
            className="w-full"
          >
            {saveMutation.isPending ? (
              <Loader2 className="w-4 h-4 mr-2 animate-spin" />
            ) : (
              <Save className="w-4 h-4 mr-2" />
            )}
            Save Payment Settings
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
