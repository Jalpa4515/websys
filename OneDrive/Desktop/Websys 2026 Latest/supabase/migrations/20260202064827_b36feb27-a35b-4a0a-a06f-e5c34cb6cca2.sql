-- Add A/B template rotation support
-- Create table to track which templates have been sent to which user in which step
CREATE TABLE public.campaign_step_template_usage (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    enrollment_id UUID NOT NULL REFERENCES public.campaign_enrollments(id) ON DELETE CASCADE,
    step_number INTEGER NOT NULL,
    template_id UUID NOT NULL REFERENCES public.whatsapp_templates(id) ON DELETE CASCADE,
    sent_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    delivery_status TEXT DEFAULT 'sent',
    UNIQUE (enrollment_id, step_number, template_id)
);

-- Create table to support multiple templates per step (A/B testing)
CREATE TABLE public.campaign_step_templates (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    step_id UUID NOT NULL REFERENCES public.campaign_steps(id) ON DELETE CASCADE,
    template_id UUID NOT NULL REFERENCES public.whatsapp_templates(id) ON DELETE CASCADE,
    sent_count INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    UNIQUE (step_id, template_id)
);

-- Create table for per-agent campaign assignment
CREATE TABLE public.campaign_agent_assignments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    campaign_id UUID NOT NULL REFERENCES public.marketing_campaigns(id) ON DELETE CASCADE,
    agent_id UUID NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    UNIQUE (campaign_id, agent_id)
);

-- Add column to track if campaign is for all agents or specific agents
ALTER TABLE public.marketing_campaigns 
ADD COLUMN assign_to_all_agents BOOLEAN NOT NULL DEFAULT true;

-- Add paused_at column to track when campaign was paused
ALTER TABLE public.marketing_campaigns 
ADD COLUMN paused_at TIMESTAMP WITH TIME ZONE;

-- Add paused_at to enrollments to track resume timing
ALTER TABLE public.campaign_enrollments 
ADD COLUMN paused_at TIMESTAMP WITH TIME ZONE;

-- Enable RLS
ALTER TABLE public.campaign_step_template_usage ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.campaign_step_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.campaign_agent_assignments ENABLE ROW LEVEL SECURITY;

-- RLS Policies for campaign_step_template_usage
CREATE POLICY "Admins can manage template usage"
ON public.campaign_step_template_usage
FOR ALL
USING (has_role(auth.uid(), 'admin'));

CREATE POLICY "Agents can view template usage for assigned leads"
ON public.campaign_step_template_usage
FOR SELECT
USING (
    EXISTS (
        SELECT 1 FROM campaign_enrollments ce
        JOIN leads l ON l.id = ce.lead_id
        WHERE ce.id = campaign_step_template_usage.enrollment_id
        AND l.assigned_agent_id = auth.uid()
    )
);

-- RLS Policies for campaign_step_templates
CREATE POLICY "Admins can manage step templates"
ON public.campaign_step_templates
FOR ALL
USING (has_role(auth.uid(), 'admin'));

CREATE POLICY "Authenticated users can view step templates"
ON public.campaign_step_templates
FOR SELECT
USING (auth.uid() IS NOT NULL);

-- RLS Policies for campaign_agent_assignments
CREATE POLICY "Admins can manage agent assignments"
ON public.campaign_agent_assignments
FOR ALL
USING (has_role(auth.uid(), 'admin'));

CREATE POLICY "Agents can view their own assignments"
ON public.campaign_agent_assignments
FOR SELECT
USING (agent_id = auth.uid());

-- Enable realtime for new tables
ALTER PUBLICATION supabase_realtime ADD TABLE public.campaign_step_template_usage;
ALTER PUBLICATION supabase_realtime ADD TABLE public.campaign_step_templates;
ALTER PUBLICATION supabase_realtime ADD TABLE public.campaign_agent_assignments;