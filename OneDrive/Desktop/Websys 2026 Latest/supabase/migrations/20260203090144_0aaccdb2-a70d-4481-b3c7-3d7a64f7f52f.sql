-- Update auto_assign_agent function to only assign when lead already has a category
-- This ensures leads go through the chatbot category selection flow first

CREATE OR REPLACE FUNCTION public.auto_assign_agent()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    next_agent_id UUID;
BEGIN
    -- Only auto-assign if lead already has a category (was assigned through chatbot flow)
    -- Skip if this is a new lead without category - they'll be assigned after Q/A completion
    IF NEW.category IS NULL THEN
        RETURN NEW;
    END IF;
    
    -- Match with agent of same category
    SELECT ur.user_id INTO next_agent_id
    FROM public.user_roles ur
    INNER JOIN public.profiles p ON p.user_id = ur.user_id
    LEFT JOIN public.leads l ON l.assigned_agent_id = ur.user_id AND l.status = 'active'
    WHERE ur.role = 'agent' 
      AND p.category = NEW.category
    GROUP BY ur.user_id
    ORDER BY COUNT(l.id) ASC
    LIMIT 1;
    
    -- Fallback: round-robin to any agent if no category match
    IF next_agent_id IS NULL THEN
        SELECT ur.user_id INTO next_agent_id
        FROM public.user_roles ur
        LEFT JOIN public.leads l ON l.assigned_agent_id = ur.user_id AND l.status = 'active'
        WHERE ur.role = 'agent'
        GROUP BY ur.user_id
        ORDER BY COUNT(l.id) ASC
        LIMIT 1;
    END IF;
    
    IF next_agent_id IS NOT NULL AND NEW.assigned_agent_id IS NULL THEN
        NEW.assigned_agent_id := next_agent_id;
        
        -- Create notification for the agent
        INSERT INTO public.notifications (user_id, title, message, lead_id)
        VALUES (next_agent_id, 'New Lead Assigned', 'You have been assigned a new lead: ' || COALESCE(NEW.name, NEW.phone_number), NEW.id);
    END IF;
    
    RETURN NEW;
END;
$$;