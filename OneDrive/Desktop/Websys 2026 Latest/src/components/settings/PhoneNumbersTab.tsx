import { useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { useToast } from '@/hooks/use-toast';
import { supabase } from '@/integrations/supabase/client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Phone, Plus, Loader2, RefreshCw, CheckCircle, XCircle, Trash2 } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';

interface PhoneNumber {
  id: string;
  phone_number_id: string;
  display_phone_number: string;
  verified_name: string | null;
  quality_rating: string | null;
  is_verified: boolean;
  is_active: boolean;
  waba_id: string;
}

interface PhoneNumbersTabProps {
  wabaId: string | null;
}

export function PhoneNumbersTab({ wabaId }: PhoneNumbersTabProps) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [addDialogOpen, setAddDialogOpen] = useState(false);
  const [newPhoneNumberId, setNewPhoneNumberId] = useState('');
  const [syncing, setSyncing] = useState(false);

  const { data: phoneNumbers = [], isLoading } = useQuery({
    queryKey: ['phone-numbers'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('phone_numbers')
        .select('*')
        .order('created_at', { ascending: false });
      
      if (error) throw error;
      return data as PhoneNumber[];
    },
  });

  const addPhoneMutation = useMutation({
    mutationFn: async (phoneNumberId: string) => {
      if (!wabaId) throw new Error('WABA ID is required');
      
      // Fetch phone number details from Meta API via edge function
      const { data, error } = await supabase.functions.invoke('verify-phone-number', {
        body: { phoneNumberId, wabaId }
      });
      
      if (error) throw error;
      if (data.error) throw new Error(data.error);
      
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['phone-numbers'] });
      toast({ title: 'Phone number added and verified!' });
      setAddDialogOpen(false);
      setNewPhoneNumberId('');
    },
    onError: (error: any) => {
      toast({ 
        title: 'Failed to add phone number', 
        description: error.message,
        variant: 'destructive' 
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from('phone_numbers')
        .delete()
        .eq('id', id);
      
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['phone-numbers'] });
      toast({ title: 'Phone number removed' });
    },
    onError: (error: any) => {
      toast({ 
        title: 'Failed to remove phone number', 
        description: error.message,
        variant: 'destructive' 
      });
    },
  });

  const syncAllPhones = async () => {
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
      const { data, error } = await supabase.functions.invoke('sync-phone-numbers', {
        body: { wabaId }
      });
      
      if (error) throw error;
      if (data.error) throw new Error(data.error);
      
      queryClient.invalidateQueries({ queryKey: ['phone-numbers'] });
      toast({ 
        title: 'Phone numbers synced!', 
        description: `Found ${data.synced || 0} phone numbers`
      });
    } catch (error: any) {
      toast({ 
        title: 'Failed to sync phone numbers', 
        description: error.message,
        variant: 'destructive' 
      });
    } finally {
      setSyncing(false);
    }
  };

  const handleAddPhone = () => {
    if (!newPhoneNumberId.trim()) return;
    addPhoneMutation.mutate(newPhoneNumberId.trim());
  };

  if (!wabaId) {
    return (
      <Card>
        <CardContent className="py-12">
          <div className="text-center text-muted-foreground">
            <Phone className="w-12 h-12 mx-auto mb-3 opacity-50" />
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
              <div className="w-10 h-10 rounded-lg bg-whatsapp/10 flex items-center justify-center">
                <Phone className="w-5 h-5 text-whatsapp" />
              </div>
              <div>
                <CardTitle>Phone Numbers</CardTitle>
                <CardDescription>
                  Manage your verified WhatsApp Business phone numbers
                </CardDescription>
              </div>
            </div>
            <div className="flex gap-2">
              <Button 
                variant="outline" 
                onClick={syncAllPhones}
                disabled={syncing}
              >
                {syncing ? (
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                ) : (
                  <RefreshCw className="w-4 h-4 mr-2" />
                )}
                Sync All
              </Button>
              <Dialog open={addDialogOpen} onOpenChange={setAddDialogOpen}>
                <DialogTrigger asChild>
                  <Button>
                    <Plus className="w-4 h-4 mr-2" />
                    Add Phone
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Add Phone Number</DialogTitle>
                    <DialogDescription>
                      Enter the Phone Number ID from your Meta WhatsApp Business account
                    </DialogDescription>
                  </DialogHeader>
                  <div className="space-y-4 py-4">
                    <div className="space-y-2">
                      <Label htmlFor="phone_number_id">Phone Number ID</Label>
                      <Input
                        id="phone_number_id"
                        placeholder="e.g., 123456789012345"
                        value={newPhoneNumberId}
                        onChange={(e) => setNewPhoneNumberId(e.target.value)}
                      />
                      <p className="text-sm text-muted-foreground">
                        Found in Meta Business Suite → WhatsApp Manager → Phone Numbers
                      </p>
                    </div>
                  </div>
                  <DialogFooter>
                    <Button 
                      variant="outline" 
                      onClick={() => setAddDialogOpen(false)}
                    >
                      Cancel
                    </Button>
                    <Button 
                      onClick={handleAddPhone}
                      disabled={addPhoneMutation.isPending || !newPhoneNumberId.trim()}
                    >
                      {addPhoneMutation.isPending ? (
                        <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                      ) : null}
                      Add & Verify
                    </Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="w-6 h-6 animate-spin text-primary" />
            </div>
          ) : phoneNumbers.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              <Phone className="w-12 h-12 mx-auto mb-3 opacity-50" />
              <p>No phone numbers added yet</p>
              <p className="text-sm">Click "Sync All" to fetch from Meta or "Add Phone" to add manually</p>
            </div>
          ) : (
            <ScrollArea className="h-[400px]">
              <div className="space-y-3">
                {phoneNumbers.map((phone) => (
                  <div 
                    key={phone.id} 
                    className="p-4 border rounded-lg flex items-center justify-between"
                  >
                    <div className="flex items-center gap-4">
                      <div className={`w-10 h-10 rounded-full flex items-center justify-center ${
                        phone.is_verified ? 'bg-accent/10' : 'bg-destructive/10'
                      }`}>
                        {phone.is_verified ? (
                          <CheckCircle className="w-5 h-5 text-accent" />
                        ) : (
                          <XCircle className="w-5 h-5 text-destructive" />
                        )}
                      </div>
                      <div>
                        <p className="font-medium">{phone.display_phone_number}</p>
                        <p className="text-sm text-muted-foreground">
                          {phone.verified_name || 'Pending verification'}
                        </p>
                        <div className="flex gap-2 mt-1">
                          <Badge variant="outline" className="text-xs">
                            ID: {phone.phone_number_id}
                          </Badge>
                          {phone.quality_rating && (
                            <Badge variant="secondary" className="text-xs">
                              Quality: {phone.quality_rating}
                            </Badge>
                          )}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge className={phone.is_verified 
                        ? 'bg-accent/10 text-accent border-accent/30' 
                        : 'bg-destructive/10 text-destructive border-destructive/30'
                      }>
                        {phone.is_verified ? 'Verified' : 'Unverified'}
                      </Badge>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => deleteMutation.mutate(phone.id)}
                        disabled={deleteMutation.isPending}
                      >
                        <Trash2 className="w-4 h-4 text-destructive" />
                      </Button>
                    </div>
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
