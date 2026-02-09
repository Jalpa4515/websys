import { useState } from 'react';
import { Lead } from '@/pages/Leads';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Search, MessageCircle, Send, ShoppingCart } from 'lucide-react';
import { cn } from '@/lib/utils';
import { formatDistanceToNow } from 'date-fns';
import { Badge } from '@/components/ui/badge';

interface LeadsListProps {
  leads: Lead[];
  selectedLeadId?: string;
  onSelectLead: (id: string) => void;
  onSendMessage?: () => void;
  selectedLeadIds?: string[];
  onSelectedLeadsChange?: (ids: string[]) => void;
  onBulkSend?: () => void;
}

export function LeadsList({ 
  leads, 
  selectedLeadId, 
  onSelectLead, 
  onSendMessage,
  selectedLeadIds = [],
  onSelectedLeadsChange,
  onBulkSend
}: LeadsListProps) {
  const [search, setSearch] = useState('');
  const isMultiSelectMode = onSelectedLeadsChange !== undefined;

  const filteredLeads = leads.filter(lead => 
    lead.name?.toLowerCase().includes(search.toLowerCase()) ||
    lead.phone_number.includes(search)
  );

  const getStatusClass = (status: string) => {
    switch (status) {
      case 'new': return 'status-new';
      case 'active': return 'status-active';
      case 'closed': return 'status-closed';
      default: return '';
    }
  };

  const toggleSelectLead = (id: string) => {
    if (!onSelectedLeadsChange) return;
    if (selectedLeadIds.includes(id)) {
      onSelectedLeadsChange(selectedLeadIds.filter(i => i !== id));
    } else {
      onSelectedLeadsChange([...selectedLeadIds, id]);
    }
  };

  const toggleSelectAll = () => {
    if (!onSelectedLeadsChange) return;
    if (selectedLeadIds.length === filteredLeads.length) {
      onSelectedLeadsChange([]);
    } else {
      onSelectedLeadsChange(filteredLeads.map(l => l.id));
    }
  };

  return (
    <>
      {/* Header with Search and Send Button */}
      <div className="p-4 border-b border-border space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-semibold text-foreground">Conversations</h2>
          <div className="flex items-center gap-2">
            {selectedLeadIds.length > 0 && onBulkSend && (
              <Button 
                size="sm" 
                variant="default"
                onClick={onBulkSend}
                className="gap-1.5"
              >
                <Send className="w-3.5 h-3.5" />
                Send ({selectedLeadIds.length})
              </Button>
            )}
            {onSendMessage && selectedLeadIds.length === 0 && (
              <Button 
                size="sm" 
                onClick={onSendMessage}
                className="gap-1.5"
              >
                <Send className="w-3.5 h-3.5" />
                Send Message
              </Button>
            )}
          </div>
        </div>
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            placeholder="Search leads..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
        
        {/* Multi-select controls */}
        {isMultiSelectMode && filteredLeads.length > 0 && (
          <div className="flex items-center gap-2 text-sm">
            <Checkbox
              checked={selectedLeadIds.length === filteredLeads.length && filteredLeads.length > 0}
              onCheckedChange={toggleSelectAll}
            />
            <span className="text-muted-foreground">
              {selectedLeadIds.length === 0 
                ? 'Select all' 
                : `${selectedLeadIds.length} selected`}
            </span>
            {selectedLeadIds.length > 0 && (
              <Button 
                variant="ghost" 
                size="sm" 
                onClick={() => onSelectedLeadsChange?.([])}
                className="h-auto py-0 px-1 text-xs"
              >
                Clear
              </Button>
            )}
          </div>
        )}
      </div>

      {/* Leads */}
      <div className="flex-1 overflow-y-auto scrollbar-thin">
        {filteredLeads.length === 0 ? (
          <div className="p-8 text-center text-muted-foreground">
            <MessageCircle className="w-12 h-12 mx-auto mb-3 opacity-50" />
            <p>No leads found</p>
          </div>
        ) : (
          <div className="p-2 space-y-1">
            {filteredLeads.map((lead) => (
              <div
                key={lead.id}
                className={cn(
                  "w-full text-left lead-card animate-fade-in flex items-start gap-2",
                  selectedLeadId === lead.id && "lead-card-active"
                )}
              >
                {isMultiSelectMode && (
                  <Checkbox
                    checked={selectedLeadIds.includes(lead.id)}
                    onCheckedChange={() => toggleSelectLead(lead.id)}
                    className="mt-1 shrink-0"
                    onClick={(e) => e.stopPropagation()}
                  />
                )}
                <button
                  onClick={() => onSelectLead(lead.id)}
                  className="flex-1 text-left min-w-0"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="font-medium text-foreground truncate">
                        {lead.name || lead.phone_number}
                      </p>
                      <p className="text-sm text-muted-foreground truncate">
                        {lead.phone_number}
                      </p>
                    </div>
                    <span className={cn("status-badge flex-shrink-0", getStatusClass(lead.status))}>
                      {lead.status}
                    </span>
                  </div>
                  <div className="mt-2 flex items-center justify-between text-xs text-muted-foreground">
                    <span>
                      {formatDistanceToNow(new Date(lead.last_message_at), { addSuffix: true })}
                    </span>
                    <div className="flex items-center gap-2">
                      {lead.purchase_interested && (
                        <Badge variant="outline" className="bg-accent/10 text-accent border-accent/20 gap-1 py-0">
                          <ShoppingCart className="w-3 h-3" />
                          <span>Buy</span>
                        </Badge>
                      )}
                      {lead.handoff_to_human && (
                        <span className="text-accent font-medium">Handoff</span>
                      )}
                    </div>
                  </div>
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
