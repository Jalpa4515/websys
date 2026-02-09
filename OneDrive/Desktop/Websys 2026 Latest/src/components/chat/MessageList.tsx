import { useRef, useEffect } from 'react';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';
import { Bot, FileText, Workflow } from 'lucide-react';
import { Badge } from '@/components/ui/badge';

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

interface MessageListProps {
  messages: Message[];
}

export function MessageList({ messages }: MessageListProps) {
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const getMessageIcon = (message: Message) => {
    if (message.message_type === 'template') {
      return <FileText className="w-3 h-3" />;
    }
    if (message.message_type === 'flow') {
      return <Workflow className="w-3 h-3" />;
    }
    if (message.is_bot_message) {
      return <Bot className="w-3 h-3" />;
    }
    return null;
  };

  const getMessageLabel = (message: Message) => {
    if (message.message_type === 'template') return 'Template';
    if (message.message_type === 'flow') return 'Flow';
    if (message.message_type === 'flow_response') return 'Flow Response';
    if (message.is_bot_message) return 'Bot';
    return null;
  };

  return (
    <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-secondary/30 scrollbar-thin">
      {messages.map((message) => {
        const icon = getMessageIcon(message);
        const label = getMessageLabel(message);

        return (
          <div
            key={message.id}
            className={cn(
              "flex animate-slide-in",
              message.direction === 'outbound' ? 'justify-end' : 'justify-start'
            )}
          >
            <div
              className={cn(
                "max-w-[70%] px-4 py-2 shadow-sm",
                message.direction === 'outbound' 
                  ? message.is_bot_message 
                    ? 'chat-bubble-bot' 
                    : 'chat-bubble-outbound'
                  : 'chat-bubble-inbound'
              )}
            >
              {label && (
                <div className="flex items-center gap-1 text-xs opacity-80 mb-1">
                  {icon}
                  {label}
                </div>
              )}
              {message.message_type === 'flow_response' && (
                <Badge variant="secondary" className="mb-2">
                  Flow Response
                </Badge>
              )}
              <p className="text-sm whitespace-pre-wrap">{message.content}</p>
              <p className={cn(
                "text-xs mt-1 opacity-70",
                message.direction === 'outbound' ? 'text-right' : ''
              )}>
                {format(new Date(message.created_at), 'HH:mm')}
              </p>
            </div>
          </div>
        );
      })}
      <div ref={messagesEndRef} />
    </div>
  );
}
