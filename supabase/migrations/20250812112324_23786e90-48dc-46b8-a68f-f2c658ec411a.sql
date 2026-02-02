-- Create an admin user for testing
-- Note: Replace 'admin@test.com' with the email of an existing user in your system
-- This migration will only work if a user with the specified email already exists

-- First, let's create a function to assign admin role by email
CREATE OR REPLACE FUNCTION public.assign_admin_role_by_email(user_email TEXT)
RETURNS VOID
LANGUAGE PLPGSQL
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    target_user_id UUID;
BEGIN
    -- Find the user by email in the profiles table
    SELECT user_id INTO target_user_id
    FROM public.profiles
    WHERE email = user_email
    LIMIT 1;
    
    -- If user found, update their role to admin
    IF target_user_id IS NOT NULL THEN
        -- Remove existing role (if any) and insert admin role
        DELETE FROM public.user_roles WHERE user_id = target_user_id;
        INSERT INTO public.user_roles (user_id, role) VALUES (target_user_id, 'admin');
        
        RAISE NOTICE 'Admin role assigned to user: %', user_email;
    ELSE
        RAISE NOTICE 'User with email % not found in profiles table', user_email;
    END IF;
END;
$$;

-- To assign admin role to a specific user, uncomment the line below and replace with the correct email:
-- SELECT public.assign_admin_role_by_email('your-admin-email@example.com');