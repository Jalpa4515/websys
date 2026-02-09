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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Loader2, FileText, Send } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Badge } from '@/components/ui/badge';

interface Template {
  id: string;
  template_id: string;
  name: string;
  language: string;
  status: string;
  category: string | null;
  components: unknown;
}

interface TemplateSelectorProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  leadId: string;
  phoneNumber: string;
  fromPhoneNumberId: string;
  onMessageSent: () => void;
}

export function TemplateSelector({ 
  open, 
  onOpenChange, 
  leadId, 
  phoneNumber,
  fromPhoneNumberId,
  onMessageSent 
}: TemplateSelectorProps) {
  const { toast } = useToast();
  const [templates, setTemplates] = useState<Template[]>([]);
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [selectedTemplate, setSelectedTemplate] = useState<Template | null>(null);
  const [variables, setVariables] = useState<Record<string, string>>({});

  useEffect(() => {
    if (open) {
      fetchTemplates();
    }
  }, [open]);

  // Check if template has unsupported button types (MPM/Catalog)
  const hasUnsupportedButtons = (template: Template): boolean => {
    const components = template.components as any[] | null;
    if (!components || !Array.isArray(components)) return false;
    
    const buttonsComponent = components.find((c: any) => c?.type === 'BUTTONS');
    if (!buttonsComponent?.buttons) return false;
    
    return buttonsComponent.buttons.some((btn: any) => 
      btn?.type === 'CATALOG' || btn?.type === 'MPM'
    );
  };

  const fetchTemplates = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('whatsapp_templates')
      .select('*')
      .eq('status', 'APPROVED')
      .order('name');

    if (error) {
      console.error('Error fetching templates:', error);
      toast({
        title: 'Failed to load templates',
        description: error.message,
        variant: 'destructive',
      });
    } else {
      // Filter out templates with unsupported button types
      const filteredTemplates = (data || []).filter(t => !hasUnsupportedButtons(t));
      setTemplates(filteredTemplates);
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
            if (!vars.includes(num)) {
              vars.push(num);
            }
          });
        }
      }
      if (component.type === 'HEADER' && component.format === 'TEXT' && component.text) {
        const matches = component.text.match(/\{\{(\d+)\}\}/g);
        if (matches) {
          matches.forEach((match: string) => {
            const num = match.replace(/\{\{|\}\}/g, '');
            if (!vars.includes(`header_${num}`)) {
              vars.push(`header_${num}`);
            }
          });
        }
      }

      // Buttons (most commonly URL buttons with variables)
      // WhatsApp Cloud API expects: { type:'button', sub_type:'url', index:'0', parameters:[{type:'text',text:'...'}] }
      if (component.type === 'BUTTONS' && Array.isArray(component.buttons)) {
        component.buttons.forEach((btn: any, btnIndex: number) => {
          const urlText = btn?.url;
          if (btn?.type === 'URL' && typeof urlText === 'string') {
            const matches = urlText.match(/\{\{(\d+)\}\}/g);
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

  const handleSelectTemplate = (template: Template) => {
    setSelectedTemplate(template);
    setVariables({});
  };

  const buildComponents = (): any[] | undefined => {
    const vars = extractVariables(selectedTemplate!);
    
    // Don't send components if template has no variables
    if (vars.length === 0) return undefined;

    const result: any[] = [];

    const templateComponents = selectedTemplate?.components as any[] | null;

    // Build header parameters first (Meta requires header before body)
    // MUST always include if template expects them - use placeholder for empty values
    const headerVars = vars.filter(v => v.startsWith('header_'));
    if (headerVars.length > 0) {
      const headerParams = headerVars.map(v => {
        const value = variables[v]?.trim();
        // Use placeholder for empty values - Meta requires non-empty params
        return { type: 'text', text: value || '-' };
      });
      
      result.push({
        type: 'header',
        parameters: headerParams,
      });
    }

    // Build body parameters (exclude header and button vars)
    const bodyVars = vars.filter(v => !v.startsWith('header_') && !v.startsWith('button_'));
    if (bodyVars.length > 0) {
      const bodyParams = bodyVars.map(v => {
        const value = variables[v]?.trim();
        // Use placeholder if empty (Meta requires non-empty values)
        return { type: 'text', text: value || '-' };
      });
      
      result.push({
        type: 'body',
        parameters: bodyParams,
      });
    }

    // Build URL button parameters (if template contains URL buttons with variables)
    if (templateComponents && Array.isArray(templateComponents)) {
      const buttonsComponent = templateComponents.find((c: any) => c?.type === 'BUTTONS');
      if (buttonsComponent && Array.isArray(buttonsComponent.buttons)) {
        buttonsComponent.buttons.forEach((btn: any, btnIndex: number) => {
          if (btn?.type !== 'URL') return;
          const urlText = btn?.url;
          if (typeof urlText !== 'string') return;

          const matches = urlText.match(/\{\{(\d+)\}\}/g);
          if (!matches || matches.length === 0) return;

          // Meta expects one parameter per URL variable in order.
          // We key them as button_<index>_<num>.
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
      const { data, error } = await supabase.functions.invoke('send-template-message', {
        body: {
          leadId,
          phoneNumber,
          templateName: selectedTemplate.name,
          language: selectedTemplate.language,
          components: buildComponents(),
          fromPhoneNumberId,
        },
      });

      if (error) throw error;

      toast({ title: 'Template message sent!' });
      onMessageSent();
      onOpenChange(false);
      setSelectedTemplate(null);
      setVariables({});
    } catch (error: any) {
      toast({
        title: 'Failed to send template',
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
      <DialogContent className="max-w-2xl max-h-[80vh]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileText className="w-5 h-5" />
            Send Template Message
          </DialogTitle>
          <DialogDescription>
            Select an approved WhatsApp template to send to this contact.
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="w-6 h-6 animate-spin" />
          </div>
        ) : selectedTemplate ? (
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
              <Button variant="ghost" size="sm" onClick={() => setSelectedTemplate(null)}>
                Change
              </Button>
            </div>

            <div className="bg-muted p-4 rounded-lg">
              <p className="text-sm whitespace-pre-wrap">
                {getTemplatePreview(selectedTemplate)}
              </p>
            </div>

            {templateVars.length > 0 && (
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
            )}

            <div className="flex justify-end gap-2 pt-4">
              <Button variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button onClick={handleSend} disabled={sending}>
                {sending ? (
                  <Loader2 className="w-4 h-4 animate-spin mr-2" />
                ) : (
                  <Send className="w-4 h-4 mr-2" />
                )}
                Send Template
              </Button>
            </div>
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
      </DialogContent>
    </Dialog>
  );
}
