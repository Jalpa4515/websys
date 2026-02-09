-- Add category column to profiles for agent category assignment
ALTER TABLE public.profiles 
ADD COLUMN category text NULL;

-- Add category column to leads for lead categorization
ALTER TABLE public.leads 
ADD COLUMN category text NULL;

-- Add category column to chatbot_settings for chatbot template category
ALTER TABLE public.chatbot_settings
ADD COLUMN template_category text NULL;

-- Update auto_assign_agent function to match by category
CREATE OR REPLACE FUNCTION public.auto_assign_agent()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    next_agent_id UUID;
BEGIN
    -- If lead has a category, match with agent of same category
    IF NEW.category IS NOT NULL THEN
        SELECT ur.user_id INTO next_agent_id
        FROM public.user_roles ur
        INNER JOIN public.profiles p ON p.user_id = ur.user_id
        LEFT JOIN public.leads l ON l.assigned_agent_id = ur.user_id AND l.status = 'active'
        WHERE ur.role = 'agent' 
          AND p.category = NEW.category
        GROUP BY ur.user_id
        ORDER BY COUNT(l.id) ASC
        LIMIT 1;
    END IF;
    
    -- Fallback: If no category match or lead has no category, use round-robin
    IF next_agent_id IS NULL THEN
        SELECT ur.user_id INTO next_agent_id
        FROM public.user_roles ur
        LEFT JOIN public.leads l ON l.assigned_agent_id = ur.user_id AND l.status = 'active'
        WHERE ur.role = 'agent'
        GROUP BY ur.user_id
        ORDER BY COUNT(l.id) ASC
        LIMIT 1;
    END IF;
    
    IF next_agent_id IS NOT NULL THEN
        NEW.assigned_agent_id := next_agent_id;
        
        -- Create notification for the agent
        INSERT INTO public.notifications (user_id, title, message, lead_id)
        VALUES (next_agent_id, 'New Lead Assigned', 'You have been assigned a new lead: ' || COALESCE(NEW.name, NEW.phone_number), NEW.id);
    END IF;
    
    RETURN NEW;
END;
$function$;