import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { LeadsList } from '@/components/leads/LeadsList';
import { ChatView } from '@/components/chat/ChatView';
import { SendToContactDialog } from '@/components/leads/SendToContactDialog';
import { BulkSendDialog } from '@/components/leads/BulkSendDialog';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { usePhoneNumber } from '@/contexts/PhoneNumberContext';
import { useQuery } from '@tanstack/react-query';

export interface Lead {
  id: string;
  phone_number: string;
  phone_number_id: string | null;
  name: string | null;
  status: 'new' | 'active' | 'closed';
  assigned_agent_id: string | null;
  chatbot_enabled: boolean;
  handoff_to_human: boolean;
  last_message_at: string;
  created_at: string;
  category: string | null;
  purchase_interested?: boolean;
  interested_product_id?: string | null;
}

export default function Leads() {
  const { leadId } = useParams();
  const navigate = useNavigate();
  const { user, isAdmin } = useAuth();
  const { selectedPhoneNumberId } = usePhoneNumber();
  const [sendDialogOpen, setSendDialogOpen] = useState(false);
  const [bulkSendDialogOpen, setBulkSendDialogOpen] = useState(false);
  const [selectedLeadIds, setSelectedLeadIds] = useState<string[]>([]);

  const { data: leads = [], refetch } = useQuery({
    queryKey: ['leads', user?.id, isAdmin, selectedPhoneNumberId],
    queryFn: async () => {
      let query = supabase
        .from('leads')
        .select('*')
        .order('last_message_at', { ascending: false });

      // Filter by selected phone number for isolation
      if (selectedPhoneNumberId) {
        query = query.eq('phone_number_id', selectedPhoneNumberId);
      }

      if (!isAdmin) {
        query = query.eq('assigned_agent_id', user?.id);
      }

      const { data, error } = await query;
      if (error) throw error;
      return data as Lead[];
    },
    enabled: !!user,
  });

  const selectedLead = leads.find(l => l.id === leadId);

  // Get selected leads for bulk send
  const selectedLeadsForBulk = leads.filter(l => selectedLeadIds.includes(l.id)).map(l => ({
    id: l.id,
    phone_number: l.phone_number,
    name: l.name,
  }));

  useEffect(() => {
    if (!user) return;

    const channel = supabase
      .channel('leads-changes')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'leads',
        },
        () => {
          refetch();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [user, refetch]);

  const handleMessageSent = (newLeadId: string) => {
    refetch();
    navigate(`/leads/${newLeadId}`);
  };

  const handleBulkSendSuccess = () => {
    setSelectedLeadIds([]);
    refetch();
  };

  return (
    <DashboardLayout title="Leads">
      <div className="flex h-[calc(100vh-3.5rem)]">
        {/* Leads List */}
        <div className="w-80 border-r border-border bg-card overflow-hidden flex flex-col shrink-0">
          <LeadsList 
            leads={leads} 
            selectedLeadId={leadId}
            onSelectLead={(id) => navigate(`/leads/${id}`)}
            onSendMessage={isAdmin ? () => setSendDialogOpen(true) : undefined}
            selectedLeadIds={isAdmin ? selectedLeadIds : undefined}
            onSelectedLeadsChange={isAdmin ? setSelectedLeadIds : undefined}
            onBulkSend={isAdmin && selectedLeadIds.length > 0 ? () => setBulkSendDialogOpen(true) : undefined}
          />
        </div>

        {/* Chat Area */}
        <div className="flex-1 flex flex-col min-w-0">
          {selectedLead ? (
            <ChatView lead={selectedLead} onLeadUpdate={refetch} />
          ) : (
            <div className="flex-1 flex items-center justify-center bg-muted/30">
              <div className="text-center text-muted-foreground">
                <p className="text-lg font-medium">Select a conversation</p>
                <p className="text-sm">Choose a lead from the list to start chatting</p>
              </div>
            </div>
          )}
        </div>
      </div>

      {isAdmin && (
        <>
          <SendToContactDialog
            open={sendDialogOpen}
            onOpenChange={setSendDialogOpen}
            onMessageSent={handleMessageSent}
          />
          <BulkSendDialog
            open={bulkSendDialogOpen}
            onOpenChange={setBulkSendDialogOpen}
            selectedLeads={selectedLeadsForBulk}
            onSuccess={handleBulkSendSuccess}
          />
        </>
      )}
    </DashboardLayout>
  );
}
