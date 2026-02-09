-- Create whatsapp_templates table to store synced Meta templates
CREATE TABLE public.whatsapp_templates (
    id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    template_id TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    language TEXT NOT NULL,
    status TEXT NOT NULL,
    category TEXT,
    components JSONB,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.whatsapp_templates ENABLE ROW LEVEL SECURITY;

-- Policies: All authenticated users can view templates
CREATE POLICY "Authenticated users can view templates" 
ON public.whatsapp_templates 
FOR SELECT 
USING (auth.uid() IS NOT NULL);

-- Only admins can manage templates (sync/update)
CREATE POLICY "Admins can manage templates" 
ON public.whatsapp_templates 
FOR ALL 
USING (has_role(auth.uid(), 'admin'));

-- Create whatsapp_flows table to store Meta WhatsApp Flows
CREATE TABLE public.whatsapp_flows (
    id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    flow_id TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    status TEXT NOT NULL,
    categories JSONB,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.whatsapp_flows ENABLE ROW LEVEL SECURITY;

-- Policies for flows
CREATE POLICY "Authenticated users can view flows" 
ON public.whatsapp_flows 
FOR SELECT 
USING (auth.uid() IS NOT NULL);

CREATE POLICY "Admins can manage flows" 
ON public.whatsapp_flows 
FOR ALL 
USING (has_role(auth.uid(), 'admin'));

-- Create flow_responses table to capture Flow responses from users
CREATE TABLE public.flow_responses (
    id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    lead_id UUID NOT NULL REFERENCES public.leads(id) ON DELETE CASCADE,
    flow_id TEXT NOT NULL,
    flow_name TEXT,
    response_data JSONB NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.flow_responses ENABLE ROW LEVEL SECURITY;

-- Policies for flow responses
CREATE POLICY "Admins can view all flow responses" 
ON public.flow_responses 
FOR SELECT 
USING (has_role(auth.uid(), 'admin'));

CREATE POLICY "Agents can view flow responses for assigned leads" 
ON public.flow_responses 
FOR SELECT 
USING (EXISTS (
    SELECT 1 FROM leads 
    WHERE leads.id = flow_responses.lead_id 
    AND leads.assigned_agent_id = auth.uid()
));

-- Add message_type column to messages table for template/flow messages
ALTER TABLE public.messages 
ADD COLUMN IF NOT EXISTS message_type TEXT DEFAULT 'text',
ADD COLUMN IF NOT EXISTS template_name TEXT,
ADD COLUMN IF NOT EXISTS flow_id TEXT;

-- Create update trigger for templates
CREATE TRIGGER update_whatsapp_templates_updated_at
BEFORE UPDATE ON public.whatsapp_templates
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- Create update trigger for flows
CREATE TRIGGER update_whatsapp_flows_updated_at
BEFORE UPDATE ON public.whatsapp_flows
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- Enable realtime for new tables
ALTER PUBLICATION supabase_realtime ADD TABLE public.whatsapp_templates;
ALTER PUBLICATION supabase_realtime ADD TABLE public.whatsapp_flows;
ALTER PUBLICATION supabase_realtime ADD TABLE public.flow_responses;