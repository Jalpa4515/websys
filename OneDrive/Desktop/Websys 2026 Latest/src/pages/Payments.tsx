 import { DashboardLayout } from '@/components/layout/DashboardLayout';
 import { PaymentGatewayTab } from '@/components/settings/PaymentGatewayTab';
 import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
 import { CreditCard } from 'lucide-react';
 
 export default function Payments() {
   return (
     <DashboardLayout title="Payments">
       <div className="p-6 max-w-4xl space-y-6">
         <Card>
           <CardHeader>
             <div className="flex items-center gap-3">
               <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
                 <CreditCard className="w-5 h-5 text-primary" />
               </div>
               <div>
                 <CardTitle>Payment Gateway</CardTitle>
                 <CardDescription>
                   Configure payment gateway for order processing
                 </CardDescription>
               </div>
             </div>
           </CardHeader>
           <CardContent>
             <PaymentGatewayTab />
           </CardContent>
         </Card>
       </div>
     </DashboardLayout>
   );
 }