import { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';

interface PhoneNumber {
  id: string;
  phone_number_id: string;
  display_phone_number: string;
  verified_name: string | null;
  is_verified: boolean;
  is_active: boolean;
}

interface PhoneNumberContextType {
  phoneNumbers: PhoneNumber[];
  selectedPhoneNumberId: string | null;
  setSelectedPhoneNumberId: (id: string | null) => void;
  isLoading: boolean;
  currentPhoneNumber: PhoneNumber | null;
}

const PhoneNumberContext = createContext<PhoneNumberContextType | undefined>(undefined);

export function PhoneNumberProvider({ children }: { children: ReactNode }) {
  const { user, isAdmin } = useAuth();
  const [phoneNumbers, setPhoneNumbers] = useState<PhoneNumber[]>([]);
  const [selectedPhoneNumberId, setSelectedPhoneNumberId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    if (!user) return;

    const fetchPhoneNumbers = async () => {
      setIsLoading(true);
      
      if (isAdmin) {
        // Admins can see all phone numbers
        const { data } = await supabase
          .from('phone_numbers')
          .select('*')
          .eq('is_active', true)
          .eq('is_verified', true)
          .order('display_phone_number');
        
        setPhoneNumbers(data || []);
        
        // Auto-select first if none selected
        if (data && data.length > 0 && !selectedPhoneNumberId) {
          const stored = localStorage.getItem('selectedPhoneNumberId');
          if (stored && data.some(p => p.phone_number_id === stored)) {
            setSelectedPhoneNumberId(stored);
          } else {
            setSelectedPhoneNumberId(data[0].phone_number_id);
          }
        }
      } else {
        // Agents can only see their assigned phone numbers
        const { data: assignments } = await supabase
          .from('agent_phone_number_assignments')
          .select('phone_number_id')
          .eq('agent_id', user.id);
        
        const assignedIds = (assignments || []).map(a => a.phone_number_id);
        
        if (assignedIds.length > 0) {
          const { data } = await supabase
            .from('phone_numbers')
            .select('*')
            .in('phone_number_id', assignedIds)
            .eq('is_active', true)
            .eq('is_verified', true);
          
          setPhoneNumbers(data || []);
          
          if (data && data.length > 0 && !selectedPhoneNumberId) {
            const stored = localStorage.getItem('selectedPhoneNumberId');
            if (stored && data.some(p => p.phone_number_id === stored)) {
              setSelectedPhoneNumberId(stored);
            } else {
              setSelectedPhoneNumberId(data[0].phone_number_id);
            }
          }
        } else {
          setPhoneNumbers([]);
        }
      }
      
      setIsLoading(false);
    };

    fetchPhoneNumbers();
  }, [user, isAdmin]);

  // Persist selection
  useEffect(() => {
    if (selectedPhoneNumberId) {
      localStorage.setItem('selectedPhoneNumberId', selectedPhoneNumberId);
    }
  }, [selectedPhoneNumberId]);

  const currentPhoneNumber = phoneNumbers.find(p => p.phone_number_id === selectedPhoneNumberId) || null;

  return (
    <PhoneNumberContext.Provider value={{
      phoneNumbers,
      selectedPhoneNumberId,
      setSelectedPhoneNumberId,
      isLoading,
      currentPhoneNumber,
    }}>
      {children}
    </PhoneNumberContext.Provider>
  );
}

export function usePhoneNumber() {
  const context = useContext(PhoneNumberContext);
  if (context === undefined) {
    throw new Error('usePhoneNumber must be used within a PhoneNumberProvider');
  }
  return context;
}
