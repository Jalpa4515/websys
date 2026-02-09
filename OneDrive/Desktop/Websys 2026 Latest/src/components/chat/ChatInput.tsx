import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Send, Loader2, FileText, Workflow, AlertCircle, ShoppingCart } from 'lucide-react';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { Alert, AlertDescription } from '@/components/ui/alert';

interface ChatInputProps {
  onSendMessage: (message: string) => Promise<void>;
  onOpenTemplates: () => void;
  onOpenFlows: () => void;
  onOpenOrders?: () => void;
  sending: boolean;
  requiresTemplate: boolean;
}

export function ChatInput({ 
  onSendMessage, 
  onOpenTemplates, 
  onOpenFlows, 
  onOpenOrders,
  sending, 
  requiresTemplate 
}: ChatInputProps) {
  const [newMessage, setNewMessage] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMessage.trim() || sending) return;
    
    await onSendMessage(newMessage.trim());
    setNewMessage('');
  };

  return (
    <div className="border-t border-border bg-card">
      {requiresTemplate && (
        <Alert variant="destructive" className="m-2 mb-0">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>
            Outside 24-hour window. Use a template or flow to re-engage this contact.
          </AlertDescription>
        </Alert>
      )}
      
      <form onSubmit={handleSubmit} className="p-4">
        <div className="flex gap-2">
          <Tooltip>
            <TooltipTrigger asChild>
              <Button 
                type="button" 
                variant="outline" 
                size="icon"
                onClick={onOpenTemplates}
              >
                <FileText className="w-4 h-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Send Template</TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <Button 
                type="button" 
                variant="outline" 
                size="icon"
                onClick={onOpenFlows}
              >
                <Workflow className="w-4 h-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Send Flow</TooltipContent>
          </Tooltip>

          {onOpenOrders && (
            <Tooltip>
              <TooltipTrigger asChild>
                <Button 
                  type="button" 
                  variant="outline" 
                  size="icon"
                  onClick={onOpenOrders}
                >
                  <ShoppingCart className="w-4 h-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Create Order</TooltipContent>
            </Tooltip>
          )}

          <Input
            value={newMessage}
            onChange={(e) => setNewMessage(e.target.value)}
            placeholder={requiresTemplate ? "Use template to message..." : "Type a message..."}
            disabled={sending || requiresTemplate}
            className="flex-1"
          />
          <Button 
            type="submit" 
            disabled={!newMessage.trim() || sending || requiresTemplate}
          >
            {sending ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Send className="w-4 h-4" />
            )}
          </Button>
        </div>
      </form>
    </div>
  );
}
