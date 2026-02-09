import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Lead } from '@/pages/Leads';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { usePhoneNumber } from '@/contexts/PhoneNumberContext';
import { useToast } from '@/hooks/use-toast';
import { TooltipProvider } from '@/components/ui/tooltip';
import { ChatHeader } from './ChatHeader';
import { MessageList } from './MessageList';
import { ChatInput } from './ChatInput';
import { TemplateSelector } from './TemplateSelector';
import { FlowSelector } from './FlowSelector';
import { CampaignEnrollment } from './CampaignEnrollment';
import { SendOrderDialog } from './SendOrderDialog';

interface Message {
  id: string;
  content: string;
  direction: 'inbound' | 'outbound';
  sender_id: string | null;
  is_bot_message: boolean;
  created_at: string;
  message_type?: string;
  template_name?: string;
  flow_id?: string;
}

interface ChatViewProps {
  lead: Lead;
  onLeadUpdate: () => void;
}

export function ChatView({ lead, onLeadUpdate }: ChatViewProps) {
  const { user, isAdmin } = useAuth();
  const { selectedPhoneNumberId } = usePhoneNumber();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [messages, setMessages] = useState<Message[]>([]);
  const [sending, setSending] = useState(false);
  const [requiresTemplate, setRequiresTemplate] = useState(false);
  const [templateSelectorOpen, setTemplateSelectorOpen] = useState(false);
  const [flowSelectorOpen, setFlowSelectorOpen] = useState(false);
  const [orderDialogOpen, setOrderDialogOpen] = useState(false);

  useEffect(() => {
    const fetchMessages = async () => {
      const { data } = await supabase
        .from('messages')
        .select('*')
        .eq('lead_id', lead.id)
        .order('created_at', { ascending: true });
      
      if (data) {
        setMessages(data as Message[]);
        // Check if outside 24-hour window
        checkMessageWindow(data as Message[]);
      }
    };

    fetchMessages();

    // Subscribe to new messages
    const channel = supabase
      .channel(`messages-${lead.id}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'messages',
          filter: `lead_id=eq.${lead.id}`,
        },
        (payload) => {
          const newMessage = payload.new as Message;
          setMessages(prev => [...prev, newMessage]);
          // Re-check window when new message arrives
          if (newMessage.direction === 'inbound') {
            setRequiresTemplate(false);
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [lead.id]);

  const checkMessageWindow = (msgs: Message[]) => {
    const lastInbound = msgs.filter(m => m.direction === 'inbound').pop();
    if (!lastInbound) {
      setRequiresTemplate(true);
      return;
    }

    const lastInboundTime = new Date(lastInbound.created_at);
    const now = new Date();
    const hoursDiff = (now.getTime() - lastInboundTime.getTime()) / (1000 * 60 * 60);
    setRequiresTemplate(hoursDiff > 24);
  };


  const handleSendMessage = async (message: string) => {
    if (sending) return;

    if (!selectedPhoneNumberId) {
      toast({
        title: 'Select a phone number',
        description: 'Please select a verified phone number to send from.',
        variant: 'destructive',
      });
      return;
    }

    setSending(true);
    try {
      const { data, error } = await supabase.functions.invoke('send-whatsapp-message', {
        body: {
          leadId: lead.id,
          phoneNumber: lead.phone_number,
          message: message,
          fromPhoneNumberId: selectedPhoneNumberId,
        },
      });

      if (error) throw error;
      
      // Check if we need template
      if (data?.requiresTemplate) {
        setRequiresTemplate(true);
        toast({
          title: 'Template required',
          description: 'Outside 24-hour window. Please use a template message.',
          variant: 'destructive',
        });
        return;
      }

      toast({ title: 'Message sent!' });
    } catch (error: any) {
      // Check if the error is about 24-hour window
      if (error.message?.includes('24-hour') || error.message?.includes('template')) {
        setRequiresTemplate(true);
      }
      toast({ 
        title: 'Failed to send message', 
        description: error.message,
        variant: 'destructive' 
      });
    } finally {
      setSending(false);
    }
  };

  const toggleChatbot = async () => {
    const { error } = await supabase
      .from('leads')
      .update({ chatbot_enabled: !lead.chatbot_enabled })
      .eq('id', lead.id);

    if (!error) {
      onLeadUpdate();
      toast({ 
        title: lead.chatbot_enabled ? 'Chatbot disabled' : 'Chatbot enabled',
        description: lead.chatbot_enabled 
          ? 'You will now handle this conversation' 
          : 'The chatbot will auto-reply to this lead'
      });
    }
  };

  const updateStatus = async (status: 'new' | 'active' | 'closed') => {
    const { error } = await supabase
      .from('leads')
      .update({ status })
      .eq('id', lead.id);

    if (!error) {
      onLeadUpdate();
      toast({ title: `Status updated to ${status}` });
    }
  };

  const handleDeleteLead = async () => {
    try {
      // Delete related data first (due to foreign key constraints)
      // Delete messages
      await supabase
        .from('messages')
        .delete()
        .eq('lead_id', lead.id);

      // Delete chatbot state
      await supabase
        .from('lead_chatbot_state')
        .delete()
        .eq('lead_id', lead.id);

      // Delete flow responses
      await supabase
        .from('flow_responses')
        .delete()
        .eq('lead_id', lead.id);

      // Delete campaign enrollments
      await supabase
        .from('campaign_enrollments')
        .delete()
        .eq('lead_id', lead.id);

      // Delete notifications related to this lead
      await supabase
        .from('notifications')
        .delete()
        .eq('lead_id', lead.id);

      // Update contact to remove lead reference
      await supabase
        .from('contacts')
        .update({ lead_id: null })
        .eq('lead_id', lead.id);

      // Finally delete the lead
      const { error } = await supabase
        .from('leads')
        .delete()
        .eq('id', lead.id);

      if (error) throw error;

      toast({ title: 'Lead deleted successfully' });
      navigate('/leads');
      onLeadUpdate();
    } catch (error: any) {
      console.error('Delete lead error:', error);
      toast({
        title: 'Failed to delete lead',
        description: error.message,
        variant: 'destructive',
      });
    }
  };

  const handleMessageSent = () => {
    // Refetch messages after template/flow sent
    setRequiresTemplate(false);
  };

  return (
    <TooltipProvider>
      <div className="flex flex-col h-full">
        <ChatHeader 
          lead={lead} 
          onToggleChatbot={toggleChatbot}
          onUpdateStatus={updateStatus}
          onDeleteLead={isAdmin ? handleDeleteLead : undefined}
        />

        <div className="flex flex-1 overflow-hidden">
          {/* Main chat area */}
          <div className="flex-1 flex flex-col min-w-0">
            <MessageList messages={messages} />


            <ChatInput
              onSendMessage={handleSendMessage}
              onOpenTemplates={() => setTemplateSelectorOpen(true)}
              onOpenFlows={() => setFlowSelectorOpen(true)}
              onOpenOrders={() => setOrderDialogOpen(true)}
              sending={sending}
              requiresTemplate={requiresTemplate}
            />
          </div>

          {/* Campaign sidebar */}
          <div className="w-64 border-l border-border bg-muted/20 p-3 overflow-y-auto hidden lg:block">
            <CampaignEnrollment leadId={lead.id} />
          </div>
        </div>

        <TemplateSelector
          open={templateSelectorOpen}
          onOpenChange={setTemplateSelectorOpen}
          leadId={lead.id}
          phoneNumber={lead.phone_number}
          fromPhoneNumberId={selectedPhoneNumberId}
          onMessageSent={handleMessageSent}
        />

        <FlowSelector
          open={flowSelectorOpen}
          onOpenChange={setFlowSelectorOpen}
          leadId={lead.id}
          phoneNumber={lead.phone_number}
          fromPhoneNumberId={selectedPhoneNumberId}
          onMessageSent={handleMessageSent}
        />

        <SendOrderDialog
          open={orderDialogOpen}
          onOpenChange={setOrderDialogOpen}
          leadId={lead.id}
          phoneNumber={lead.phone_number}
          fromPhoneNumberId={selectedPhoneNumberId}
          customerName={lead.name}
          onOrderSent={handleMessageSent}
        />
      </div>
    </TooltipProvider>
  );
}
