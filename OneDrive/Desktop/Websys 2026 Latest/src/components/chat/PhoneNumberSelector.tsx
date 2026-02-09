import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useQuery } from '@tanstack/react-query';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Phone, CheckCircle } from 'lucide-react';

interface PhoneNumber {
  id: string;
  phone_number_id: string;
  display_phone_number: string;
  verified_name: string | null;
  is_verified: boolean;
}

interface PhoneNumberSelectorProps {
  value: string;
  onValueChange: (value: string) => void;
  className?: string;
}

export function PhoneNumberSelector({ value, onValueChange, className }: PhoneNumberSelectorProps) {
  const { data: phoneNumbers = [], isLoading } = useQuery({
    queryKey: ['phone-numbers-verified'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('phone_numbers')
        .select('*')
        .eq('is_verified', true)
        .eq('is_active', true)
        .order('display_phone_number');
      
      if (error) throw error;
      return data as PhoneNumber[];
    },
  });

  // Auto-select first phone if none selected and phones available
  useEffect(() => {
    if (!value && phoneNumbers.length > 0) {
      onValueChange(phoneNumbers[0].phone_number_id);
    }
  }, [phoneNumbers, value, onValueChange]);

  if (isLoading) {
    return (
      <Select disabled>
        <SelectTrigger className={className}>
          <SelectValue placeholder="Loading phones..." />
        </SelectTrigger>
      </Select>
    );
  }

  if (phoneNumbers.length === 0) {
    return (
      <Select disabled>
        <SelectTrigger className={className}>
          <SelectValue placeholder="No verified phones" />
        </SelectTrigger>
      </Select>
    );
  }

  return (
    <Select value={value} onValueChange={onValueChange}>
      <SelectTrigger className={className}>
        <SelectValue placeholder="Select phone number">
          {value && (
            <div className="flex items-center gap-2">
              <Phone className="w-3 h-3" />
              {phoneNumbers.find(p => p.phone_number_id === value)?.display_phone_number || 'Select...'}
            </div>
          )}
        </SelectValue>
      </SelectTrigger>
      <SelectContent>
        {phoneNumbers.map((phone) => (
          <SelectItem key={phone.phone_number_id} value={phone.phone_number_id}>
            <div className="flex items-center gap-2">
              <CheckCircle className="w-3 h-3 text-accent" />
              <span>{phone.display_phone_number}</span>
              {phone.verified_name && (
                <span className="text-xs text-muted-foreground">({phone.verified_name})</span>
              )}
            </div>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
