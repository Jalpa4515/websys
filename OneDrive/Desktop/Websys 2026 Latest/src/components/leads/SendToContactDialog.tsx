import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Loader2, Send, Phone, User } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Badge } from '@/components/ui/badge';
import { usePhoneNumber } from '@/contexts/PhoneNumberContext';

interface Template {
  id: string;
  template_id: string;
  name: string;
  language: string;
  status: string;
  category: string | null;
  components: unknown;
}

interface SendToContactDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onMessageSent: (leadId: string) => void;
}

type Step = 'contact' | 'template' | 'variables';

export function SendToContactDialog({ 
  open, 
  onOpenChange, 
  onMessageSent 
}: SendToContactDialogProps) {
  const { toast } = useToast();
  const { selectedPhoneNumberId, currentPhoneNumber } = usePhoneNumber();
  const [step, setStep] = useState<Step>('contact');
  const [contactName, setContactName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [templates, setTemplates] = useState<Template[]>([]);
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [selectedTemplate, setSelectedTemplate] = useState<Template | null>(null);
  const [variables, setVariables] = useState<Record<string, string>>({});

  useEffect(() => {
    if (open && step === 'template') {
      fetchTemplates();
    }
  }, [open, step]);

  useEffect(() => {
    if (!open) {
      // Reset state when dialog closes
      setStep('contact');
      setContactName('');
      setPhoneNumber('');
      setSelectedTemplate(null);
      setVariables({});
    }
  }, [open]);

  const fetchTemplates = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('whatsapp_templates')
      .select('*')
      .eq('status', 'APPROVED')
      .order('name');

    if (error) {
      toast({
        title: 'Failed to load templates',
        description: error.message,
        variant: 'destructive',
      });
    } else {
      setTemplates(data || []);
    }
    setLoading(false);
  };

  const extractVariables = (template: Template): string[] => {
    const vars: string[] = [];
    const components = template.components as any[] | null;
    if (!components || !Array.isArray(components)) return vars;

    components.forEach((component: any) => {
      if (component.type === 'BODY' && component.text) {
        const matches = component.text.match(/\{\{(\d+)\}\}/g);
        if (matches) {
          matches.forEach((match: string) => {
            const num = match.replace(/\{\{|\}\}/g, '');
            if (!vars.includes(num)) vars.push(num);
          });
        }
      }
      if (component.type === 'HEADER' && component.format === 'TEXT' && component.text) {
        const matches = component.text.match(/\{\{(\d+)\}\}/g);
        if (matches) {
          matches.forEach((match: string) => {
            const num = match.replace(/\{\{|\}\}/g, '');
            if (!vars.includes(`header_${num}`)) vars.push(`header_${num}`);
          });
        }
      }
      if (component.type === 'BUTTONS' && Array.isArray(component.buttons)) {
        component.buttons.forEach((btn: any, btnIndex: number) => {
          if (btn?.type === 'URL' && typeof btn?.url === 'string') {
            const matches = btn.url.match(/\{\{(\d+)\}\}/g);
            if (matches) {
              matches.forEach((match: string) => {
                const num = match.replace(/\{\{|\}\}/g, '');
                const key = `button_${btnIndex}_${num}`;
                if (!vars.includes(key)) vars.push(key);
              });
            }
          }
        });
      }
    });

    return vars.sort();
  };

  const handleNextFromContact = () => {
    if (!contactName.trim()) {
      toast({ title: 'Please enter a contact name', variant: 'destructive' });
      return;
    }
    if (!phoneNumber.trim()) {
      toast({ title: 'Please enter a phone number', variant: 'destructive' });
      return;
    }
    if (!selectedPhoneNumberId) {
      toast({ title: 'Please select a phone number from the header first', variant: 'destructive' });
      return;
    }
    setStep('template');
  };

  const handleSelectTemplate = (template: Template) => {
    setSelectedTemplate(template);
    setVariables({});
    const vars = extractVariables(template);
    if (vars.length > 0) {
      setStep('variables');
    }
  };

  const buildComponents = (): any[] | undefined => {
    const vars = extractVariables(selectedTemplate!);
    if (vars.length === 0) return undefined;

    const result: any[] = [];
    const templateComponents = selectedTemplate?.components as any[] | null;

    // Header parameters - MUST always include if template expects them
    const headerVars = vars.filter(v => v.startsWith('header_'));
    if (headerVars.length > 0) {
      const headerParams = headerVars.map(v => {
        const value = variables[v]?.trim();
        // Use placeholder for empty values - Meta requires non-empty params
        return { type: 'text', text: value || '-' };
      });
      
      result.push({ type: 'header', parameters: headerParams });
    }

    // Body parameters
    const bodyVars = vars.filter(v => !v.startsWith('header_') && !v.startsWith('button_'));
    if (bodyVars.length > 0) {
      const bodyParams = bodyVars.map(v => {
        const value = variables[v]?.trim();
        return { type: 'text', text: value || '-' };
      });
      result.push({ type: 'body', parameters: bodyParams });
    }

    // Button parameters
    if (templateComponents && Array.isArray(templateComponents)) {
      const buttonsComponent = templateComponents.find((c: any) => c?.type === 'BUTTONS');
      if (buttonsComponent && Array.isArray(buttonsComponent.buttons)) {
        buttonsComponent.buttons.forEach((btn: any, btnIndex: number) => {
          if (btn?.type !== 'URL') return;
          const matches = btn?.url?.match(/\{\{(\d+)\}\}/g);
          if (!matches || matches.length === 0) return;

          const params = matches.map((m: string) => {
            const num = m.replace(/\{\{|\}\}/g, '');
            const key = `button_${btnIndex}_${num}`;
            const value = variables[key]?.trim();
            return { type: 'text', text: value || '-' };
          });

          result.push({
            type: 'button',
            sub_type: 'url',
            index: String(btnIndex),
            parameters: params,
          });
        });
      }
    }

    return result.length > 0 ? result : undefined;
  };

  const handleSend = async () => {
    if (!selectedTemplate) return;

    setSending(true);
    try {
      const { data, error } = await supabase.functions.invoke('send-to-contact', {
        body: {
          contactName: contactName.trim(),
          phoneNumber: phoneNumber.trim(),
          templateName: selectedTemplate.name,
          language: selectedTemplate.language,
          components: buildComponents(),
          fromPhoneNumberId: selectedPhoneNumberId,
        },
      });

      if (error) throw error;

      toast({ 
        title: 'Message sent!',
        description: data.isNewContact 
          ? 'New contact created and message sent.' 
          : 'Message sent to existing contact.',
      });
      
      onMessageSent(data.leadId);
      onOpenChange(false);
    } catch (error: any) {
      toast({
        title: 'Failed to send message',
        description: error.message,
        variant: 'destructive',
      });
    } finally {
      setSending(false);
    }
  };

  const getTemplatePreview = (template: Template): string => {
    const components = template.components as any[] | null;
    if (!components || !Array.isArray(components)) return '';
    const bodyComponent = components.find((c: any) => c.type === 'BODY');
    return bodyComponent?.text || '';
  };

  const templateVars = selectedTemplate ? extractVariables(selectedTemplate) : [];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[85vh]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Send className="w-5 h-5" />
            Send Message to Contact
          </DialogTitle>
          <DialogDescription>
            {step === 'contact' && `Enter contact details. Message will be sent from ${currentPhoneNumber?.display_phone_number || 'selected phone'}.`}
            {step === 'template' && 'Select an approved WhatsApp template to send.'}
            {step === 'variables' && 'Fill in the template variables.'}
          </DialogDescription>
        </DialogHeader>

        {step === 'contact' && (
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="contactName" className="flex items-center gap-2">
                <User className="w-4 h-4" />
                Contact Name
              </Label>
              <Input
                id="contactName"
                placeholder="Enter contact name"
                value={contactName}
                onChange={(e) => setContactName(e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="phoneNumber" className="flex items-center gap-2">
                <Phone className="w-4 h-4" />
                Phone Number
              </Label>
              <Input
                id="phoneNumber"
                placeholder="Enter phone number (e.g., +1234567890)"
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                Include country code. The number will be normalized automatically.
              </p>
            </div>

            <div className="flex justify-end gap-2 pt-4">
              <Button variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button onClick={handleNextFromContact}>
                Next: Select Template
              </Button>
            </div>
          </div>
        )}

        {step === 'template' && (
          <>
            {loading ? (
              <div className="flex items-center justify-center py-8">
                <Loader2 className="w-6 h-6 animate-spin" />
              </div>
            ) : (
              <ScrollArea className="h-[400px]">
                <div className="space-y-2 pr-4">
                  {templates.length === 0 ? (
                    <div className="text-center py-8 text-muted-foreground">
                      <p>No approved templates found.</p>
                      <p className="text-sm mt-1">
                        Sync templates from Settings to see them here.
                      </p>
                    </div>
                  ) : (
                    templates.map((template) => (
                      <div
                        key={template.id}
                        className="p-4 border rounded-lg cursor-pointer hover:bg-accent transition-colors"
                        onClick={() => handleSelectTemplate(template)}
                      >
                        <div className="flex items-start justify-between">
                          <div className="flex-1">
                            <h4 className="font-medium">{template.name}</h4>
                            <p className="text-sm text-muted-foreground mt-1 line-clamp-2">
                              {getTemplatePreview(template)}
                            </p>
                          </div>
                          <div className="flex gap-1 ml-2">
                            <Badge variant="outline" className="text-xs">
                              {template.language}
                            </Badge>
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </ScrollArea>
            )}
            <div className="flex justify-between pt-4">
              <Button variant="outline" onClick={() => setStep('contact')}>
                Back
              </Button>
              {selectedTemplate && templateVars.length === 0 && (
                <Button onClick={handleSend} disabled={sending}>
                  {sending ? (
                    <Loader2 className="w-4 h-4 animate-spin mr-2" />
                  ) : (
                    <Send className="w-4 h-4 mr-2" />
                  )}
                  Send Message
                </Button>
              )}
            </div>
          </>
        )}

        {step === 'variables' && selectedTemplate && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-medium">{selectedTemplate.name}</h3>
                <div className="flex gap-2 mt-1">
                  <Badge variant="outline">{selectedTemplate.language}</Badge>
                  {selectedTemplate.category && (
                    <Badge variant="secondary">{selectedTemplate.category}</Badge>
                  )}
                </div>
              </div>
            </div>

            <div className="bg-muted p-4 rounded-lg">
              <p className="text-sm whitespace-pre-wrap">
                {getTemplatePreview(selectedTemplate)}
              </p>
            </div>

            <div className="space-y-3">
              <Label>Template Variables</Label>
              {templateVars.map((varKey) => (
                <div key={varKey} className="space-y-1">
                  <Label className="text-xs text-muted-foreground">
                    {varKey.startsWith('header_')
                      ? `Header {{${varKey.replace('header_', '')}}}`
                      : varKey.startsWith('button_')
                        ? (() => {
                            const [, btnIndex, num] = varKey.split('_');
                            return `Button ${Number(btnIndex) + 1} {{${num}}}`;
                          })()
                        : `{{${varKey}}}`}
                  </Label>
                  <Input
                    placeholder={`Enter value for ${varKey}`}
                    value={variables[varKey] || ''}
                    onChange={(e) => setVariables(prev => ({ ...prev, [varKey]: e.target.value }))}
                  />
                </div>
              ))}
            </div>

            <div className="flex justify-between pt-4">
              <Button variant="outline" onClick={() => setStep('template')}>
                Back
              </Button>
              <Button onClick={handleSend} disabled={sending}>
                {sending ? (
                  <Loader2 className="w-4 h-4 animate-spin mr-2" />
                ) : (
                  <Send className="w-4 h-4 mr-2" />
                )}
                Send Message
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
