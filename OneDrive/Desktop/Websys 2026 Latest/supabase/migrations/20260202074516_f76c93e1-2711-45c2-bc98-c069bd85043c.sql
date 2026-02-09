-- Create a trigger function to auto-assign agent role on new user signup
-- Admin email is protected and cannot have its role changed

CREATE OR REPLACE FUNCTION public.handle_new_user_role()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    admin_email TEXT := 'jalpapanchal1998@gmail.com';
    assigned_role app_role;
BEGIN
    -- Determine role based on email
    IF NEW.email = admin_email THEN
        assigned_role := 'admin';
    ELSE
        assigned_role := 'agent';
    END IF;
    
    -- Insert the role assignment
    INSERT INTO public.user_roles (user_id, role)
    VALUES (NEW.id, assigned_role)
    ON CONFLICT (user_id, role) DO NOTHING;
    
    RETURN NEW;
END;
$$;

-- Create trigger to run after new user is created
DROP TRIGGER IF EXISTS on_auth_user_created_assign_role ON auth.users;
CREATE TRIGGER on_auth_user_created_assign_role
    AFTER INSERT ON auth.users
    FOR EACH ROW
    EXECUTE FUNCTION public.handle_new_user_role();

-- Protect admin email from role changes by creating a validation function
CREATE OR REPLACE FUNCTION public.protect_admin_role()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    admin_email TEXT := 'jalpapanchal1998@gmail.com';
    user_email TEXT;
BEGIN
    -- Get the email of the user whose role is being modified
    SELECT email INTO user_email
    FROM auth.users
    WHERE id = COALESCE(NEW.user_id, OLD.user_id);
    
    -- Prevent any changes to admin user's role
    IF user_email = admin_email THEN
        IF TG_OP = 'DELETE' THEN
            RAISE EXCEPTION 'Cannot delete the admin role for the primary admin user';
        ELSIF TG_OP = 'UPDATE' AND NEW.role != 'admin' THEN
            RAISE EXCEPTION 'Cannot change the role of the primary admin user';
        END IF;
    END IF;
    
    IF TG_OP = 'DELETE' THEN
        RETURN OLD;
    ELSE
        RETURN NEW;
    END IF;
END;
$$;

-- Create trigger to protect admin role
DROP TRIGGER IF EXISTS protect_admin_role_trigger ON public.user_roles;
CREATE TRIGGER protect_admin_role_trigger
    BEFORE UPDATE OR DELETE ON public.user_roles
    FOR EACH ROW
    EXECUTE FUNCTION public.protect_admin_role();