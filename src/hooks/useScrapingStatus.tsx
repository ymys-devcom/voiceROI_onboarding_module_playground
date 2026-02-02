import { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import { supabase } from '@/integrations/supabase/client';

interface ScrapingStatusContextValue {
  loading: boolean;
  hasCompleted: boolean;
}

const ScrapingStatusContext = createContext<ScrapingStatusContextValue>({
  loading: true,
  hasCompleted: false,
});

export const ScrapingStatusProvider = ({ children }: { children: ReactNode }) => {
  const [loading, setLoading] = useState(true);
  const [hasCompleted, setHasCompleted] = useState(false);

  useEffect(() => {
    let isMounted = true;
    const check = async () => {
      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) {
          if (isMounted) setLoading(false);
          return;
        }
        const { data, error } = await supabase
          .from('company_data')
          .select('scraping_status')
          .eq('user_id', user.id)
          .maybeSingle();

        if (!error && data?.scraping_status === 'completed') {
          if (isMounted) setHasCompleted(true);
        }
      } catch (e) {
        // Silently fail; default to not completed
      } finally {
        if (isMounted) setLoading(false);
      }
    };
    check();
    return () => { isMounted = false; };
  }, []);

  return (
    <ScrapingStatusContext.Provider value={{ loading, hasCompleted }}>
      {children}
    </ScrapingStatusContext.Provider>
  );
};

export const useScrapingStatus = () => useContext(ScrapingStatusContext);
