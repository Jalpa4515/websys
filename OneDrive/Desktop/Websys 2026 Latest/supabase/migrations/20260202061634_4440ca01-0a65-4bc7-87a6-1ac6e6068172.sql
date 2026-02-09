-- Create enum for campaign status
CREATE TYPE public.campaign_status AS ENUM ('active', 'paused', 'archived');

-- Create enum for enrollment status
CREATE TYPE public.enrollment_status AS ENUM ('active', 'completed', 'stopped', 'opted_out');

-- Marketing campaigns table (defines the flow)
CREATE TABLE public.marketing_campaigns (
    id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT,
    status campaign_status NOT NULL DEFAULT 'active',
    created_by UUID NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Campaign steps (max 3 per campaign, each uses a template)
CREATE TABLE public.campaign_steps (
    id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    campaign_id UUID NOT NULL REFERENCES public.marketing_campaigns(id) ON DELETE CASCADE,
    step_number INTEGER NOT NULL CHECK (step_number >= 1 AND step_number <= 3),
    template_id UUID NOT NULL REFERENCES public.whatsapp_templates(id),
    delay_days INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    UNIQUE (campaign_id, step_number)
);

-- User enrollments in campaigns
CREATE TABLE public.campaign_enrollments (
    id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    campaign_id UUID NOT NULL REFERENCES public.marketing_campaigns(id) ON DELETE CASCADE,
    lead_id UUID NOT NULL REFERENCES public.leads(id) ON DELETE CASCADE,
    status enrollment_status NOT NULL DEFAULT 'active',
    current_step INTEGER NOT NULL DEFAULT 0,
    enrolled_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    last_message_sent_at TIMESTAMP WITH TIME ZONE,
    next_message_at TIMESTAMP WITH TIME ZONE,
    completed_at TIMESTAMP WITH TIME ZONE,
    stopped_reason TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    UNIQUE (campaign_id, lead_id)
);

-- Trigger for updated_at
CREATE TRIGGER update_marketing_campaigns_updated_at
    BEFORE UPDATE ON public.marketing_campaigns
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_campaign_enrollments_updated_at
    BEFORE UPDATE ON public.campaign_enrollments
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Enable RLS
ALTER TABLE public.marketing_campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.campaign_steps ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.campaign_enrollments ENABLE ROW LEVEL SECURITY;

-- RLS Policies for marketing_campaigns
CREATE POLICY "Admins can manage campaigns"
    ON public.marketing_campaigns FOR ALL
    USING (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Agents can view campaigns"
    ON public.marketing_campaigns FOR SELECT
    USING (auth.uid() IS NOT NULL);

-- RLS Policies for campaign_steps
CREATE POLICY "Admins can manage campaign steps"
    ON public.campaign_steps FOR ALL
    USING (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Agents can view campaign steps"
    ON public.campaign_steps FOR SELECT
    USING (auth.uid() IS NOT NULL);

-- RLS Policies for campaign_enrollments
CREATE POLICY "Admins can manage enrollments"
    ON public.campaign_enrollments FOR ALL
    USING (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Agents can view enrollments for assigned leads"
    ON public.campaign_enrollments FOR SELECT
    USING (EXISTS (
        SELECT 1 FROM public.leads
        WHERE leads.id = campaign_enrollments.lead_id
        AND leads.assigned_agent_id = auth.uid()
    ));

-- Enable realtime for enrollments
ALTER PUBLICATION supabase_realtime ADD TABLE public.campaign_enrollments;