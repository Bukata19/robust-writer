import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';

/** Whether the signed-in account is an admin. The database decides; this only drives what is shown. */
export function useIsAdmin() {
  const { user } = useAuth();
  const query = useQuery({
    queryKey: ['is-admin', user?.id],
    enabled: !!user,
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('has_role', { _user_id: user!.id, _role: 'admin' });
      if (error) throw error;
      return data === true;
    },
  });
  return { isAdmin: query.data === true, loading: !!user && query.isPending, error: query.isError };
}
