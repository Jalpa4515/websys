 import { DashboardLayout } from '@/components/layout/DashboardLayout';
 import { CampaignsTab } from '@/components/settings/CampaignsTab';
 
 export default function Campaigns() {
   return (
     <DashboardLayout title="Campaigns">
       <div className="p-6 max-w-6xl mx-auto">
         <CampaignsTab />
       </div>
     </DashboardLayout>
   );
 }
