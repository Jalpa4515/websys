import { useState } from 'react';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { supabase } from '@/integrations/supabase/client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useToast } from '@/hooks/use-toast';
import { Bot, Save, Plus, X, Loader2, FileText, MessageCircleQuestion } from 'lucide-react';
import { ChatbotQATab } from '@/components/settings/ChatbotQATab';
 import { usePhoneNumber } from '@/contexts/PhoneNumberContext';

interface ChatbotSettings {
  id: string;
  greeting_message: string;
  auto_reply_enabled: boolean;
  handoff_keywords: string[];
  template_category: string | null;
   phone_number_id: string | null;
}

interface Template {
  id: string;
  template_id: string;
  name: string;
  language: string;
  status: string;
  category: string | null;
}

export default function Chatbot() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [newKeyword, setNewKeyword] = useState('');
  const [newCategory, setNewCategory] = useState('');
   const { selectedPhoneNumberId, currentPhoneNumber } = usePhoneNumber();

  // Fetch chatbot settings
  const { data: settings, isLoading } = useQuery({
     queryKey: ['chatbot-settings', selectedPhoneNumberId],
    queryFn: async () => {
       let query = supabase
        .from('chatbot_settings')
         .select('*');
       
       if (selectedPhoneNumberId) {
         query = query.eq('phone_number_id', selectedPhoneNumberId);
       }
      
       const { data, error } = await query.maybeSingle();
      if (error) throw error;
      return data as ChatbotSettings | null;
    },
     enabled: !!selectedPhoneNumberId,
  });

  // Fetch all chatbot settings for category list
  const { data: allSettings = [] } = useQuery({
     queryKey: ['all-chatbot-settings', selectedPhoneNumberId],
    queryFn: async () => {
       let query = supabase
        .from('chatbot_settings')
        .select('*')
        .order('template_category');
      
       if (selectedPhoneNumberId) {
         query = query.eq('phone_number_id', selectedPhoneNumberId);
       }
       
       const { data, error } = await query;
      if (error) throw error;
      return data as ChatbotSettings[];
    },
     enabled: !!selectedPhoneNumberId,
  });

  // Fetch approved templates
  const { data: templates = [] } = useQuery({
    queryKey: ['approved-templates'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('whatsapp_templates')
        .select('*')
        .eq('status', 'APPROVED')
        .order('name');
      
      if (error) throw error;
      return data as Template[];
    },
  });

  const [formData, setFormData] = useState<Partial<ChatbotSettings>>({});

  const currentSettings = { ...settings, ...formData };

  const updateMutation = useMutation({
    mutationFn: async (data: Partial<ChatbotSettings>) => {
      if (settings?.id) {
        const { error } = await supabase
          .from('chatbot_settings')
          .update(data)
          .eq('id', settings.id);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from('chatbot_settings')
           .insert({ ...data, phone_number_id: selectedPhoneNumberId });
        if (error) throw error;
      }
    },
    onSuccess: () => {
       queryClient.invalidateQueries({ queryKey: ['chatbot-settings', selectedPhoneNumberId] });
       queryClient.invalidateQueries({ queryKey: ['all-chatbot-settings', selectedPhoneNumberId] });
      toast({ title: 'Settings saved!' });
      setFormData({});
    },
    onError: (error: any) => {
      toast({ 
        title: 'Failed to save settings', 
        description: error.message,
        variant: 'destructive' 
      });
    },
  });

  // Create new category template
  const createCategoryMutation = useMutation({
    mutationFn: async (category: string) => {
      const { error } = await supabase
        .from('chatbot_settings')
        .insert({
          template_category: category,
          greeting_message: 'Hello! How can I help you today?',
          auto_reply_enabled: true,
          handoff_keywords: ['human', 'agent', 'help', 'support'],
           phone_number_id: selectedPhoneNumberId,
        });
      if (error) throw error;
    },
    onSuccess: () => {
       queryClient.invalidateQueries({ queryKey: ['all-chatbot-settings', selectedPhoneNumberId] });
      toast({ title: 'Category created!' });
      setNewCategory('');
    },
    onError: (error: any) => {
      toast({ 
        title: 'Failed to create category', 
        description: error.message,
        variant: 'destructive' 
      });
    },
  });

  // Delete category
  const deleteCategoryMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from('chatbot_settings')
        .delete()
        .eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
       queryClient.invalidateQueries({ queryKey: ['all-chatbot-settings', selectedPhoneNumberId] });
       queryClient.invalidateQueries({ queryKey: ['chatbot-settings', selectedPhoneNumberId] });
      toast({ title: 'Category deleted!' });
    },
    onError: (error: any) => {
      toast({ 
        title: 'Failed to delete category', 
        description: error.message,
        variant: 'destructive' 
      });
    },
  });

  const handleSave = () => {
    updateMutation.mutate({
      greeting_message: currentSettings.greeting_message,
      auto_reply_enabled: currentSettings.auto_reply_enabled,
      handoff_keywords: currentSettings.handoff_keywords,
      template_category: currentSettings.template_category,
    });
  };

  const addKeyword = () => {
    if (!newKeyword.trim()) return;
    const keywords = [...(currentSettings.handoff_keywords || []), newKeyword.trim().toLowerCase()];
    setFormData(prev => ({ ...prev, handoff_keywords: keywords }));
    setNewKeyword('');
  };

  const removeKeyword = (keyword: string) => {
    const keywords = (currentSettings.handoff_keywords || []).filter(k => k !== keyword);
    setFormData(prev => ({ ...prev, handoff_keywords: keywords }));
  };

  const addCategory = () => {
    if (!newCategory.trim()) return;
    createCategoryMutation.mutate(newCategory.trim());
  };

  if (isLoading) {
    return (
      <DashboardLayout title="Chatbot Settings">
        <div className="flex items-center justify-center h-64">
          <Loader2 className="w-8 h-8 animate-spin text-primary" />
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout title="Chatbot Settings">
      <div className="p-6 max-w-4xl space-y-6">
         {currentPhoneNumber && (
           <div className="text-sm text-muted-foreground mb-4">
             Configuring chatbot for: <span className="font-medium text-foreground">{currentPhoneNumber.verified_name || currentPhoneNumber.display_phone_number}</span>
           </div>
         )}
 
        <Tabs defaultValue="settings" className="space-y-6">
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="settings" className="flex items-center gap-2">
              <Bot className="w-4 h-4" />
              General Settings
            </TabsTrigger>
            <TabsTrigger value="qa" className="flex items-center gap-2">
              <MessageCircleQuestion className="w-4 h-4" />
              Category Q/A
            </TabsTrigger>
          </TabsList>

          <TabsContent value="settings" className="space-y-6">
            {/* Category Management */}
            <Card>
              <CardHeader>
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
                    <FileText className="w-5 h-5 text-primary" />
                  </div>
                  <div>
                    <CardTitle>Lead Categories</CardTitle>
                    <CardDescription>
                      Create categories for lead routing. Each template response assigns leads to a category.
                    </CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex gap-2">
                  <Input
                    placeholder="New category name (e.g., Hair, Skin, Nails)"
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addCategory())}
                  />
                  <Button 
                    type="button" 
                    onClick={addCategory}
                    disabled={createCategoryMutation.isPending}
                  >
                    {createCategoryMutation.isPending ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Plus className="w-4 h-4" />
                    )}
                  </Button>
                </div>

                <div className="flex flex-wrap gap-2">
                  {allSettings
                    .filter(s => s.template_category)
                    .map((s) => (
                      <Badge 
                        key={s.id} 
                        variant="secondary"
                        className="pl-3 pr-1 py-1.5 flex items-center gap-1"
                      >
                        {s.template_category}
                        <button
                          onClick={() => deleteCategoryMutation.mutate(s.id)}
                          className="ml-1 hover:bg-muted rounded p-0.5"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </Badge>
                    ))}
                </div>

                <p className="text-sm text-muted-foreground">
                  Categories are used to route leads to agents. Agents must select a category during signup.
                </p>
              </CardContent>
            </Card>

            {/* Default Chatbot Settings */}
            <Card>
              <CardHeader>
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-lg bg-accent/10 flex items-center justify-center">
                    <Bot className="w-5 h-5 text-accent" />
                  </div>
                  <div>
                    <CardTitle>Auto-Reply Bot</CardTitle>
                    <CardDescription>
                      Configure automatic responses for incoming WhatsApp messages
                    </CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-6">
                {/* Enable/Disable */}
                <div className="flex items-center justify-between p-4 bg-secondary rounded-lg">
                  <div>
                    <Label htmlFor="auto-reply" className="font-medium">Enable Auto-Reply</Label>
                    <p className="text-sm text-muted-foreground">
                      Automatically respond to new messages
                    </p>
                  </div>
                  <Switch
                    id="auto-reply"
                    checked={currentSettings.auto_reply_enabled ?? true}
                    onCheckedChange={(checked) => 
                      setFormData(prev => ({ ...prev, auto_reply_enabled: checked }))
                    }
                  />
                </div>

                {/* Category Assignment */}
                <div className="space-y-2">
                  <Label>Template Category</Label>
                  <Select 
                    value={currentSettings.template_category || ''} 
                    onValueChange={(value) => setFormData(prev => ({ ...prev, template_category: value }))}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select category for this template" />
                    </SelectTrigger>
                    <SelectContent>
                      {allSettings
                        .filter(s => s.template_category)
                        .map((s) => (
                          <SelectItem key={s.id} value={s.template_category!}>
                            {s.template_category}
                          </SelectItem>
                        ))}
                    </SelectContent>
                  </Select>
                  <p className="text-sm text-muted-foreground">
                    When a lead interacts with this chatbot, they'll be assigned to this category
                  </p>
                </div>

                {/* Greeting Message */}
                <div className="space-y-2">
                  <Label htmlFor="greeting">Greeting Message</Label>
                  <Textarea
                    id="greeting"
                    placeholder="Enter your greeting message..."
                    value={currentSettings.greeting_message || ''}
                    onChange={(e) => 
                      setFormData(prev => ({ ...prev, greeting_message: e.target.value }))
                    }
                    rows={4}
                  />
                  <p className="text-sm text-muted-foreground">
                    This message is sent when a new lead initiates contact
                  </p>
                </div>

                {/* Handoff Keywords */}
                <div className="space-y-3">
                  <Label>Human Handoff Keywords</Label>
                  <p className="text-sm text-muted-foreground">
                    When a user types these words, the chatbot will transfer to a human agent
                  </p>
                  
                  <div className="flex gap-2">
                    <Input
                      placeholder="Add a keyword..."
                      value={newKeyword}
                      onChange={(e) => setNewKeyword(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addKeyword())}
                    />
                    <Button type="button" variant="outline" onClick={addKeyword}>
                      <Plus className="w-4 h-4" />
                    </Button>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {(currentSettings.handoff_keywords || []).map((keyword) => (
                      <Badge 
                        key={keyword} 
                        variant="secondary"
                        className="pl-3 pr-1 py-1 flex items-center gap-1"
                      >
                        {keyword}
                        <button
                          onClick={() => removeKeyword(keyword)}
                          className="ml-1 hover:bg-muted rounded p-0.5"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </Badge>
                    ))}
                  </div>
                </div>

                {/* Save Button */}
                <Button 
                  onClick={handleSave} 
                  disabled={updateMutation.isPending}
                  className="w-full"
                >
                  {updateMutation.isPending ? (
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  ) : (
                    <Save className="w-4 h-4 mr-2" />
                  )}
                  Save Settings
                </Button>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="qa">
            <ChatbotQATab />
          </TabsContent>
        </Tabs>
      </div>
    </DashboardLayout>
  );
}