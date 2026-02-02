-- Delete user gotluck13+30@gmail.com and all associated data
DO $$
DECLARE
    target_user_id UUID := 'e3070bb3-26a2-499d-8df2-3ca49e28d644';
BEGIN
    -- Delete user responses
    DELETE FROM user_responses WHERE user_id = target_user_id;
    
    -- Delete quiz completions  
    DELETE FROM quiz_completions WHERE user_id = target_user_id;
    
    -- Delete template confirmations
    DELETE FROM template_confirmations WHERE user_id = target_user_id OR confirmed_by = target_user_id;
    
    -- Delete prompt generations where client_id matches
    DELETE FROM prompt_generations WHERE client_id = target_user_id;
    
    -- Delete user roles
    DELETE FROM user_roles WHERE user_id = target_user_id;
    
    -- Delete profile
    DELETE FROM profiles WHERE user_id = target_user_id;
    
    RAISE NOTICE 'Successfully deleted all data for user: gotluck13+30@gmail.com';
END $$;