import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';

const SUPER_ADMIN_EMAIL = 'jalpapanchal1998@gmail.com';

export function useSubscription() {
  const { user, isAgent, isAdmin } = useAuth();

  const { data: subscription, isLoading } = useQuery({
    queryKey: ['user-subscription', user?.id],
    queryFn: async () => {
      if (!user?.id) return null;
      const { data, error } = await supabase
        .from('user_subscriptions')
        .select('*, subscription_plans(*)')
        .eq('user_id', user.id)
        .in('status', ['active', 'expired'])
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
    enabled: !!user?.id
  });

  // Super admin (jalpapanchal1998@gmail.com) bypasses subscription requirement
  const isSuperAdmin = user?.email === SUPER_ADMIN_EMAIL;
  
  // Check if subscription is expired
  const isExpired = subscription?.status === 'expired' || 
    (subscription?.expires_at && new Date(subscription.expires_at) < new Date());
  
  // Agents don't need subscription - they are created by admins who have subscriptions
  // Super admin also bypasses subscription
  const isAgentUser = isAgent && !isAdmin;
  const hasActiveSubscription = (!!subscription && !isExpired) || isSuperAdmin || isAgentUser;

  return {
    subscription,
    isLoading,
    hasActiveSubscription,
    isExpired: !!subscription && isExpired,
    isSuperAdmin
  };
}