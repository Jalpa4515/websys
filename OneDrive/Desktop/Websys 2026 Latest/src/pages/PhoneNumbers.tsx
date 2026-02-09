 import { DashboardLayout } from '@/components/layout/DashboardLayout';
 import { PhoneNumbersTab } from '@/components/settings/PhoneNumbersTab';
 import { supabase } from '@/integrations/supabase/client';
 import { useQuery } from '@tanstack/react-query';
 
 export default function PhoneNumbers() {
   const { data: config } = useQuery({
     queryKey: ['whatsapp-config'],
     queryFn: async () => {
       const { data, error } = await supabase
         .from('whatsapp_config')
         .select('waba_id')
         .maybeSingle();
       
       if (error) throw error;
       return data;
     },
   });
 
   return (
     <DashboardLayout title="Phone Numbers">
       <div className="p-6 max-w-4xl mx-auto">
         <PhoneNumbersTab wabaId={config?.waba_id || null} />
       </div>
     </DashboardLayout>
   );
 }