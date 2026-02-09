-- Create enum for user roles
CREATE TYPE public.app_role AS ENUM ('admin', 'agent');

-- Create enum for lead status
CREATE TYPE public.lead_status AS ENUM ('new', 'active', 'closed');

-- Create enum for message direction
CREATE TYPE public.message_direction AS ENUM ('inbound', 'outbound');

-- Create profiles table
CREATE TABLE public.profiles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL UNIQUE,
    full_name TEXT NOT NULL,
    avatar_url TEXT,
    is_online BOOLEAN DEFAULT false,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL
);

-- Create user_roles table (separate from profiles for security)
CREATE TABLE public.user_roles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
    role app_role NOT NULL DEFAULT 'agent',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
    UNIQUE (user_id, role)
);

-- Create leads table
CREATE TABLE public.leads (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    phone_number TEXT NOT NULL UNIQUE,
    name TEXT,
    status lead_status DEFAULT 'new' NOT NULL,
    assigned_agent_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    chatbot_enabled BOOLEAN DEFAULT true,
    handoff_to_human BOOLEAN DEFAULT false,
    last_message_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL
);

-- Create messages table
CREATE TABLE public.messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    lead_id UUID REFERENCES public.leads(id) ON DELETE CASCADE NOT NULL,
    content TEXT NOT NULL,
    direction message_direction NOT NULL,
    sender_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    whatsapp_message_id TEXT,
    is_bot_message BOOLEAN DEFAULT false,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL
);

-- Create chatbot_settings table
CREATE TABLE public.chatbot_settings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    greeting_message TEXT DEFAULT 'Hello! How can I help you today?',
    auto_reply_enabled BOOLEAN DEFAULT true,
    handoff_keywords TEXT[] DEFAULT ARRAY['human', 'agent', 'help', 'support'],
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL
);

-- Create whatsapp_config table (for storing API credentials reference)
CREATE TABLE public.whatsapp_config (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    phone_number_id TEXT NOT NULL,
    webhook_verify_token TEXT NOT NULL,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL
);

-- Create notifications table
CREATE TABLE public.notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    is_read BOOLEAN DEFAULT false,
    lead_id UUID REFERENCES public.leads(id) ON DELETE CASCADE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL
);

-- Enable RLS on all tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.leads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chatbot_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.whatsapp_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

-- Create security definer function to check roles
CREATE OR REPLACE FUNCTION public.has_role(_user_id UUID, _role app_role)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.user_roles
        WHERE user_id = _user_id
        AND role = _role
    )
$$;

-- Create function to get user role
CREATE OR REPLACE FUNCTION public.get_user_role(_user_id UUID)
RETURNS app_role
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT role FROM public.user_roles WHERE user_id = _user_id LIMIT 1
$$;

-- RLS Policies for profiles
CREATE POLICY "Users can view all profiles" ON public.profiles
FOR SELECT TO authenticated USING (true);

CREATE POLICY "Users can update own profile" ON public.profiles
FOR UPDATE TO authenticated USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own profile" ON public.profiles
FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);

-- RLS Policies for user_roles (admins can manage, users can read own)
CREATE POLICY "Users can view own role" ON public.user_roles
FOR SELECT TO authenticated USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can insert roles" ON public.user_roles
FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can update roles" ON public.user_roles
FOR UPDATE TO authenticated USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can delete roles" ON public.user_roles
FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'admin'));

-- RLS Policies for leads
CREATE POLICY "Admins can view all leads" ON public.leads
FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Agents can view assigned leads" ON public.leads
FOR SELECT TO authenticated USING (assigned_agent_id = auth.uid());

CREATE POLICY "Admins can manage leads" ON public.leads
FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Agents can update assigned leads" ON public.leads
FOR UPDATE TO authenticated USING (assigned_agent_id = auth.uid());

-- RLS Policies for messages
CREATE POLICY "Admins can view all messages" ON public.messages
FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Agents can view messages of assigned leads" ON public.messages
FOR SELECT TO authenticated USING (
    EXISTS (
        SELECT 1 FROM public.leads 
        WHERE leads.id = messages.lead_id 
        AND leads.assigned_agent_id = auth.uid()
    )
);

CREATE POLICY "Users can insert messages for accessible leads" ON public.messages
FOR INSERT TO authenticated WITH CHECK (
    public.has_role(auth.uid(), 'admin') OR 
    EXISTS (
        SELECT 1 FROM public.leads 
        WHERE leads.id = lead_id 
        AND leads.assigned_agent_id = auth.uid()
    )
);

-- RLS Policies for chatbot_settings (admin only)
CREATE POLICY "Admins can manage chatbot settings" ON public.chatbot_settings
FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'admin'));

-- RLS Policies for whatsapp_config (admin only)
CREATE POLICY "Admins can manage whatsapp config" ON public.whatsapp_config
FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'admin'));

-- RLS Policies for notifications
CREATE POLICY "Users can view own notifications" ON public.notifications
FOR SELECT TO authenticated USING (user_id = auth.uid());

CREATE POLICY "Users can update own notifications" ON public.notifications
FOR UPDATE TO authenticated USING (user_id = auth.uid());

-- Create trigger function for updating timestamps
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;

-- Create triggers for updated_at
CREATE TRIGGER update_profiles_updated_at
    BEFORE UPDATE ON public.profiles
    FOR EACH ROW
    EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_leads_updated_at
    BEFORE UPDATE ON public.leads
    FOR EACH ROW
    EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_chatbot_settings_updated_at
    BEFORE UPDATE ON public.chatbot_settings
    FOR EACH ROW
    EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_whatsapp_config_updated_at
    BEFORE UPDATE ON public.whatsapp_config
    FOR EACH ROW
    EXECUTE FUNCTION public.update_updated_at_column();

-- Create function to auto-create profile on signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    INSERT INTO public.profiles (user_id, full_name)
    VALUES (NEW.id, COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.email));
    RETURN NEW;
END;
$$;

-- Create trigger for new user signup
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW
    EXECUTE FUNCTION public.handle_new_user();

-- Function to auto-assign agent to new lead (round-robin)
CREATE OR REPLACE FUNCTION public.auto_assign_agent()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    next_agent_id UUID;
BEGIN
    -- Get the agent with fewest active leads
    SELECT ur.user_id INTO next_agent_id
    FROM public.user_roles ur
    LEFT JOIN public.leads l ON l.assigned_agent_id = ur.user_id AND l.status = 'active'
    WHERE ur.role = 'agent'
    GROUP BY ur.user_id
    ORDER BY COUNT(l.id) ASC
    LIMIT 1;
    
    IF next_agent_id IS NOT NULL THEN
        NEW.assigned_agent_id := next_agent_id;
        
        -- Create notification for the agent
        INSERT INTO public.notifications (user_id, title, message, lead_id)
        VALUES (next_agent_id, 'New Lead Assigned', 'You have been assigned a new lead: ' || COALESCE(NEW.name, NEW.phone_number), NEW.id);
    END IF;
    
    RETURN NEW;
END;
$$;

-- Create trigger for auto-assignment
CREATE TRIGGER auto_assign_agent_trigger
    BEFORE INSERT ON public.leads
    FOR EACH ROW
    WHEN (NEW.assigned_agent_id IS NULL)
    EXECUTE FUNCTION public.auto_assign_agent();

-- Enable realtime for messages and notifications
ALTER PUBLICATION supabase_realtime ADD TABLE public.messages;
ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
ALTER PUBLICATION supabase_realtime ADD TABLE public.leads;

-- Insert default chatbot settings
INSERT INTO public.chatbot_settings (greeting_message, auto_reply_enabled, handoff_keywords)
VALUES ('Hello! Welcome to our support. How can I assist you today?', true, ARRAY['human', 'agent', 'help', 'support', 'talk to someone']);