 import { DashboardLayout } from '@/components/layout/DashboardLayout';
 import { TemplatesTab } from '@/components/settings/TemplatesTab';
 import { FlowsTab } from '@/components/settings/FlowsTab';
 import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
 import { FileText, Workflow } from 'lucide-react';
 import { supabase } from '@/integrations/supabase/client';
 import { useQuery } from '@tanstack/react-query';
 
 export default function Templates() {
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
     <DashboardLayout title="Templates & Flows">
       <div className="p-6 max-w-6xl">
         <Tabs defaultValue="templates" className="space-y-6">
           <TabsList>
             <TabsTrigger value="templates" className="flex items-center gap-2">
               <FileText className="w-4 h-4" />
               Templates
             </TabsTrigger>
             <TabsTrigger value="flows" className="flex items-center gap-2">
               <Workflow className="w-4 h-4" />
               Flows
             </TabsTrigger>
           </TabsList>
 
           <TabsContent value="templates">
             <TemplatesTab wabaId={config?.waba_id || null} />
           </TabsContent>
 
           <TabsContent value="flows">
             <FlowsTab wabaId={config?.waba_id || null} />
           </TabsContent>
         </Tabs>
       </div>
     </DashboardLayout>
   );
 }