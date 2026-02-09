-- Create contacts table (separate from leads, for manual additions + campaign use)
CREATE TABLE public.contacts (
    id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    name TEXT NOT NULL,
    phone_number TEXT NOT NULL UNIQUE,
    source TEXT NOT NULL DEFAULT 'manual', -- 'manual' or 'lead'
    lead_id UUID REFERENCES public.leads(id) ON DELETE SET NULL,
    category TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    created_by UUID
);

-- Enable RLS on contacts
ALTER TABLE public.contacts ENABLE ROW LEVEL SECURITY;

-- Admins can manage contacts
CREATE POLICY "Admins can manage contacts"
ON public.contacts
FOR ALL
USING (has_role(auth.uid(), 'admin'::app_role));

-- Agents can view contacts
CREATE POLICY "Agents can view contacts"
ON public.contacts
FOR SELECT
USING (auth.uid() IS NOT NULL);

-- Create chatbot category questions table
CREATE TABLE public.chatbot_category_questions (
    id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    category TEXT NOT NULL,
    question_text TEXT NOT NULL,
    step_number INTEGER NOT NULL DEFAULT 1,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.chatbot_category_questions ENABLE ROW LEVEL SECURITY;

-- Admins can manage chatbot questions
CREATE POLICY "Admins can manage chatbot questions"
ON public.chatbot_category_questions
FOR ALL
USING (has_role(auth.uid(), 'admin'::app_role));

-- Agents can view chatbot questions
CREATE POLICY "Agents can view chatbot questions"
ON public.chatbot_category_questions
FOR SELECT
USING (auth.uid() IS NOT NULL);

-- Create chatbot question options table
CREATE TABLE public.chatbot_question_options (
    id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    question_id UUID NOT NULL REFERENCES public.chatbot_category_questions(id) ON DELETE CASCADE,
    option_text TEXT NOT NULL,
    option_order INTEGER NOT NULL DEFAULT 1,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.chatbot_question_options ENABLE ROW LEVEL SECURITY;

-- Admins can manage options
CREATE POLICY "Admins can manage question options"
ON public.chatbot_question_options
FOR ALL
USING (has_role(auth.uid(), 'admin'::app_role));

-- Agents can view options
CREATE POLICY "Agents can view question options"
ON public.chatbot_question_options
FOR SELECT
USING (auth.uid() IS NOT NULL);

-- Track lead's chatbot conversation state
CREATE TABLE public.lead_chatbot_state (
    id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    lead_id UUID NOT NULL REFERENCES public.leads(id) ON DELETE CASCADE UNIQUE,
    current_step INTEGER NOT NULL DEFAULT 0, -- 0 = awaiting category selection
    selected_category TEXT,
    responses JSONB DEFAULT '[]'::jsonb,
    is_complete BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.lead_chatbot_state ENABLE ROW LEVEL SECURITY;

-- Admins can manage lead chatbot state
CREATE POLICY "Admins can manage lead chatbot state"
ON public.lead_chatbot_state
FOR ALL
USING (has_role(auth.uid(), 'admin'::app_role));

-- Agents can view their leads' chatbot state
CREATE POLICY "Agents can view assigned lead chatbot state"
ON public.lead_chatbot_state
FOR SELECT
USING (EXISTS (
    SELECT 1 FROM leads
    WHERE leads.id = lead_chatbot_state.lead_id
    AND leads.assigned_agent_id = auth.uid()
));

-- Add updated_at triggers
CREATE TRIGGER update_contacts_updated_at
BEFORE UPDATE ON public.contacts
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_chatbot_questions_updated_at
BEFORE UPDATE ON public.chatbot_category_questions
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_lead_chatbot_state_updated_at
BEFORE UPDATE ON public.lead_chatbot_state
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- Create function to sync leads to contacts
CREATE OR REPLACE FUNCTION public.sync_lead_to_contact()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    -- Insert or update contact when lead is created/updated
    INSERT INTO public.contacts (name, phone_number, source, lead_id, category)
    VALUES (
        COALESCE(NEW.name, NEW.phone_number),
        NEW.phone_number,
        'lead',
        NEW.id,
        NEW.category
    )
    ON CONFLICT (phone_number) DO UPDATE SET
        name = COALESCE(EXCLUDED.name, contacts.name),
        lead_id = EXCLUDED.lead_id,
        category = COALESCE(EXCLUDED.category, contacts.category),
        updated_at = now();
    
    RETURN NEW;
END;
$$;

-- Trigger to auto-sync leads to contacts
CREATE TRIGGER sync_lead_to_contact_trigger
AFTER INSERT OR UPDATE ON public.leads
FOR EACH ROW
EXECUTE FUNCTION public.sync_lead_to_contact();