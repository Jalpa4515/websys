 import { DashboardLayout } from '@/components/layout/DashboardLayout';
 import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
 import { useAuth } from '@/contexts/AuthContext';
 import { usePhoneNumber } from '@/contexts/PhoneNumberContext';
 import { supabase } from '@/integrations/supabase/client';
 import { useQuery } from '@tanstack/react-query';
 import { 
   MessageCircle, 
   Users, 
   Bot, 
   TrendingUp, 
   ShoppingCart, 
   Megaphone, 
   ArrowRight,
   CheckCircle2,
   Clock,
   BarChart3
 } from 'lucide-react';
 import { Link } from 'react-router-dom';
 import { Progress } from '@/components/ui/progress';
 
 export default function Dashboard() {
   const { user, isAdmin } = useAuth();
   const { selectedPhoneNumberId, currentPhoneNumber } = usePhoneNumber();
 
   // Combined stats query
   const { data: stats } = useQuery({
     queryKey: ['dashboard-stats', user?.id, selectedPhoneNumberId],
     queryFn: async () => {
       // Build leads query with phone number filter
       let leadsQuery = supabase.from('leads').select('id, status, category, purchase_interested');
       if (selectedPhoneNumberId) {
         leadsQuery = leadsQuery.eq('phone_number_id', selectedPhoneNumberId);
       }
       if (!isAdmin) {
         leadsQuery = leadsQuery.eq('assigned_agent_id', user?.id);
       }
 
       // Build orders query with phone number filter
       let ordersQuery = supabase.from('orders').select('id, payment_status, total_amount');
       if (selectedPhoneNumberId) {
         ordersQuery = ordersQuery.eq('from_phone_number_id', selectedPhoneNumberId);
       }
       if (!isAdmin) {
         ordersQuery = ordersQuery.eq('assigned_agent_id', user?.id);
       }
 
       // Build campaigns query with phone number filter
       let campaignsQuery = supabase.from('marketing_campaigns').select('id, status');
       if (selectedPhoneNumberId) {
         campaignsQuery = campaignsQuery.eq('phone_number_id', selectedPhoneNumberId);
       }
 
       // Enrollments query
       const enrollmentsQuery = supabase.from('campaign_enrollments').select('id, status, campaign_id');
 
       const [leadsResult, ordersResult, campaignsResult, enrollmentsResult, agentsResult] = await Promise.all([
         leadsQuery,
         ordersQuery,
         campaignsQuery,
         enrollmentsQuery,
         isAdmin ? supabase.from('user_roles').select('id', { count: 'exact' }).eq('role', 'agent') : null,
       ]);
 
       const leads = leadsResult.data || [];
       const newLeads = leads.filter(l => l.status === 'new').length;
       const activeLeads = leads.filter(l => l.status === 'active').length;
       const closedLeads = leads.filter(l => l.status === 'closed').length;
       const interestedLeads = leads.filter(l => l.purchase_interested).length;
 
       const campaigns = campaignsResult.data || [];
       const activeCampaigns = campaigns.filter(c => c.status === 'active').length;
 
       const orders = ordersResult.data || [];
       const paidOrders = orders.filter(o => o.payment_status === 'paid').length;
       const pendingOrders = orders.filter(o => o.payment_status === 'pending').length;
       const revenue = orders.filter(o => o.payment_status === 'paid').reduce((sum, o) => sum + (o.total_amount || 0), 0);
 
       // Category breakdown
       const byCategory: Record<string, number> = {};
       leads.forEach(l => {
         const cat = l.category || 'Uncategorized';
         byCategory[cat] = (byCategory[cat] || 0) + 1;
       });
 
       // Campaign enrollments
       const enrollments = enrollmentsResult.data || [];
       const campaignIds = campaigns.map(c => c.id);
       const relevantEnrollments = enrollments.filter(e => campaignIds.includes(e.campaign_id));
 
       return {
         totalLeads: leads.length,
         newLeads,
         activeLeads,
         closedLeads,
         interestedLeads,
         totalOrders: orders.length,
         paidOrders,
         pendingOrders,
         revenue,
         totalCampaigns: campaigns.length,
         activeCampaigns,
         enrollments: relevantEnrollments.length,
         completedEnrollments: relevantEnrollments.filter(e => e.status === 'completed').length,
         totalAgents: agentsResult?.count || 0,
         byCategory,
       };
     },
     enabled: !!user,
   });
 
   // Agent Performance (admin only)
   const { data: agentStats } = useQuery({
     queryKey: ['dashboard-agents', selectedPhoneNumberId],
     queryFn: async () => {
       const { data: agents } = await supabase
         .from('profiles')
         .select('user_id, full_name, category')
         .not('user_id', 'is', null);
 
       const { data: roles } = await supabase
         .from('user_roles')
         .select('user_id, role')
         .eq('role', 'agent');
 
       const agentUserIds = (roles || []).map(r => r.user_id);
       const agentProfiles = (agents || []).filter(a => agentUserIds.includes(a.user_id));
 
       let leadsQuery = supabase.from('leads').select('id, assigned_agent_id, status');
       if (selectedPhoneNumberId) {
         leadsQuery = leadsQuery.eq('phone_number_id', selectedPhoneNumberId);
       }
       const { data: leads } = await leadsQuery;
 
       const agentLeadCounts = agentProfiles.slice(0, 5).map(agent => {
         const agentLeads = (leads || []).filter(l => l.assigned_agent_id === agent.user_id);
         return {
           name: agent.full_name,
           category: agent.category,
           totalLeads: agentLeads.length,
           activeLeads: agentLeads.filter(l => l.status === 'active').length,
           closedLeads: agentLeads.filter(l => l.status === 'closed').length,
         };
       });
 
       return agentLeadCounts.sort((a, b) => b.totalLeads - a.totalLeads);
     },
     enabled: !!user && isAdmin,
   });
 
   const conversionRate = stats?.totalLeads 
     ? Math.round((stats.interestedLeads / stats.totalLeads) * 100) 
     : 0;
 
   const paymentRate = stats?.totalOrders 
     ? Math.round((stats.paidOrders / stats.totalOrders) * 100) 
     : 0;
 
   return (
     <DashboardLayout title="Dashboard">
      <div className="p-4 md:p-6 space-y-4 md:space-y-6">
         {/* Welcome Section */}
        <div className="bg-card rounded-xl md:rounded-2xl border border-border p-4 md:p-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
             <div>
              <h2 className="text-lg md:text-xl font-bold text-foreground">
                 Welcome back, {user?.fullName?.split(' ')[0]}! 👋
               </h2>
               <p className="text-sm text-muted-foreground mt-0.5">
                 Here's an overview of your {isAdmin ? 'CRM performance' : 'assigned leads'}
               </p>
             </div>
             {currentPhoneNumber && (
              <div className="text-left sm:text-right">
                 <p className="text-xs text-muted-foreground">Active Number</p>
                 <p className="text-sm font-medium">{currentPhoneNumber.verified_name || currentPhoneNumber.display_phone_number}</p>
               </div>
             )}
           </div>
         </div>
 
         {/* Lead Status Cards - Primary KPIs */}
         <div>
           <h3 className="text-sm font-semibold text-muted-foreground mb-3 flex items-center gap-2">
             <Users className="w-4 h-4" /> Lead Analytics
           </h3>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2 md:gap-3">
             <Card className="border-border">
              <CardHeader className="pb-1 pt-3 px-3 md:pt-4 md:px-4">
                <CardTitle className="text-[10px] md:text-xs font-medium text-muted-foreground">Total Leads</CardTitle>
               </CardHeader>
              <CardContent className="px-3 pb-3 md:px-4 md:pb-4">
                <div className="text-xl md:text-2xl font-bold">{stats?.totalLeads || 0}</div>
               </CardContent>
             </Card>
             <Card className="border-border border-l-2 border-l-blue-500">
              <CardHeader className="pb-1 pt-3 px-3 md:pt-4 md:px-4">
                <CardTitle className="text-[10px] md:text-xs font-medium text-muted-foreground flex items-center gap-1">
                   <div className="w-2 h-2 rounded-full bg-blue-500"></div> New
                 </CardTitle>
               </CardHeader>
              <CardContent className="px-3 pb-3 md:px-4 md:pb-4">
                <div className="text-xl md:text-2xl font-bold text-blue-600">{stats?.newLeads || 0}</div>
               </CardContent>
             </Card>
             <Card className="border-border border-l-2 border-l-orange-500">
              <CardHeader className="pb-1 pt-3 px-3 md:pt-4 md:px-4">
                <CardTitle className="text-[10px] md:text-xs font-medium text-muted-foreground flex items-center gap-1">
                   <div className="w-2 h-2 rounded-full bg-orange-500"></div> Active
                 </CardTitle>
               </CardHeader>
              <CardContent className="px-3 pb-3 md:px-4 md:pb-4">
                <div className="text-xl md:text-2xl font-bold text-orange-600">{stats?.activeLeads || 0}</div>
               </CardContent>
             </Card>
             <Card className="border-border border-l-2 border-l-primary">
              <CardHeader className="pb-1 pt-3 px-3 md:pt-4 md:px-4">
                <CardTitle className="text-[10px] md:text-xs font-medium text-muted-foreground flex items-center gap-1">
                   <div className="w-2 h-2 rounded-full bg-primary"></div> Closed
                 </CardTitle>
               </CardHeader>
              <CardContent className="px-3 pb-3 md:px-4 md:pb-4">
                <div className="text-xl md:text-2xl font-bold text-primary">{stats?.closedLeads || 0}</div>
               </CardContent>
             </Card>
             <Card className="border-border border-l-2 border-l-purple-500">
              <CardHeader className="pb-1 pt-3 px-3 md:pt-4 md:px-4">
                <CardTitle className="text-[10px] md:text-xs font-medium text-muted-foreground flex items-center gap-1">
                   <TrendingUp className="w-3 h-3 text-purple-500" /> Intent
                 </CardTitle>
               </CardHeader>
              <CardContent className="px-3 pb-3 md:px-4 md:pb-4">
                <div className="text-xl md:text-2xl font-bold text-purple-600">{stats?.interestedLeads || 0}</div>
                 <div className="text-[10px] text-muted-foreground">{conversionRate}% conversion</div>
               </CardContent>
             </Card>
           </div>
         </div>
 
         {/* Secondary Metrics Row */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 md:gap-4">
           {/* Order Stats */}
           <Card className="border-border">
            <CardHeader className="pb-2 p-4">
               <CardTitle className="text-sm font-semibold flex items-center gap-2">
                 <ShoppingCart className="w-4 h-4 text-primary" /> Orders Overview
               </CardTitle>
             </CardHeader>
            <CardContent className="space-y-2 p-4 pt-0">
               <div className="flex justify-between items-center">
                <span className="text-xs text-muted-foreground">Total Orders</span>
                 <span className="font-bold">{stats?.totalOrders || 0}</span>
               </div>
               <div className="flex justify-between items-center">
                <span className="text-xs text-muted-foreground flex items-center gap-1">
                   <CheckCircle2 className="w-3 h-3 text-primary" /> Paid
                 </span>
                 <span className="font-bold text-primary">{stats?.paidOrders || 0}</span>
               </div>
               <div className="flex justify-between items-center">
                <span className="text-xs text-muted-foreground flex items-center gap-1">
                   <Clock className="w-3 h-3 text-yellow-500" /> Pending
                 </span>
                 <span className="font-bold text-yellow-600">{stats?.pendingOrders || 0}</span>
               </div>
               <div className="pt-2 border-t">
                 <div className="flex justify-between items-center">
                  <span className="text-xs font-medium">Revenue</span>
                  <span className="text-base font-bold text-primary">₹{(stats?.revenue || 0).toLocaleString()}</span>
                 </div>
                 <div className="text-[10px] text-muted-foreground text-right">{paymentRate}% payment rate</div>
               </div>
             </CardContent>
           </Card>
 
           {/* Campaign Stats (Admin) */}
           {isAdmin && (
             <Card className="border-border">
              <CardHeader className="pb-2 p-4">
                 <CardTitle className="text-sm font-semibold flex items-center gap-2">
                   <Megaphone className="w-4 h-4 text-primary" /> Campaign Performance
                 </CardTitle>
               </CardHeader>
              <CardContent className="space-y-2 p-4 pt-0">
                 <div className="flex justify-between items-center">
                  <span className="text-xs text-muted-foreground">Total Campaigns</span>
                   <span className="font-bold">{stats?.totalCampaigns || 0}</span>
                 </div>
                 <div className="flex justify-between items-center">
                  <span className="text-xs text-muted-foreground flex items-center gap-1">
                     <CheckCircle2 className="w-3 h-3 text-primary" /> Active
                   </span>
                   <span className="font-bold text-primary">{stats?.activeCampaigns || 0}</span>
                 </div>
                 <div className="flex justify-between items-center">
                  <span className="text-xs text-muted-foreground">Enrollments</span>
                   <span className="font-bold">{stats?.enrollments || 0}</span>
                 </div>
                 <div className="flex justify-between items-center">
                  <span className="text-xs text-muted-foreground">Completed</span>
                   <span className="font-bold text-primary">{stats?.completedEnrollments || 0}</span>
                 </div>
               </CardContent>
             </Card>
           )}
 
           {/* Category Breakdown */}
           <Card className="border-border">
            <CardHeader className="pb-2 p-4">
               <CardTitle className="text-sm font-semibold flex items-center gap-2">
                 <BarChart3 className="w-4 h-4 text-primary" /> Leads by Category
               </CardTitle>
             </CardHeader>
            <CardContent className="p-4 pt-0">
               {stats?.byCategory && Object.keys(stats.byCategory).length > 0 ? (
                 <div className="space-y-2">
                   {Object.entries(stats.byCategory).slice(0, 4).map(([category, count]) => (
                     <div key={category}>
                       <div className="flex justify-between text-xs mb-1">
                         <span className="text-muted-foreground truncate">{category}</span>
                         <span className="font-medium">{count}</span>
                       </div>
                       <Progress value={(count / (stats?.totalLeads || 1)) * 100} className="h-1.5" />
                     </div>
                   ))}
                 </div>
               ) : (
                 <div className="text-center py-4 text-sm text-muted-foreground">
                   No category data yet
                 </div>
               )}
             </CardContent>
           </Card>
         </div>
 
         {/* Bottom Row - Quick Actions + Agent Performance */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 md:gap-4">
           {/* Quick Actions */}
           <Card className="border-border">
            <CardHeader className="pb-3 p-4">
               <CardTitle className="text-sm font-semibold">Quick Actions</CardTitle>
             </CardHeader>
            <CardContent className="space-y-2 p-4 pt-0">
               <Link 
                 to="/leads" 
                className="flex items-center justify-between p-2.5 rounded-lg bg-muted/50 hover:bg-muted transition-colors group"
               >
                 <div className="flex items-center gap-3">
                   <div className="p-2 rounded-lg bg-primary/10">
                     <MessageCircle className="w-4 h-4 text-primary" />
                   </div>
                   <div>
                     <p className="text-sm font-medium">View Leads</p>
                     <p className="text-xs text-muted-foreground">Manage conversations</p>
                   </div>
                 </div>
                 <ArrowRight className="w-4 h-4 text-muted-foreground group-hover:text-primary group-hover:translate-x-1 transition-all" />
               </Link>
               
               {isAdmin && (
                 <>
                   <Link 
                     to="/users" 
                    className="flex items-center justify-between p-2.5 rounded-lg bg-muted/50 hover:bg-muted transition-colors group"
                   >
                     <div className="flex items-center gap-3">
                       <div className="p-2 rounded-lg bg-blue-100">
                         <Users className="w-4 h-4 text-blue-600" />
                       </div>
                       <div>
                         <p className="text-sm font-medium">Manage Users</p>
                         <p className="text-xs text-muted-foreground">Team members</p>
                       </div>
                     </div>
                     <ArrowRight className="w-4 h-4 text-muted-foreground group-hover:text-primary group-hover:translate-x-1 transition-all" />
                   </Link>
                   
                   <Link 
                     to="/chatbot" 
                    className="flex items-center justify-between p-2.5 rounded-lg bg-muted/50 hover:bg-muted transition-colors group"
                   >
                     <div className="flex items-center gap-3">
                       <div className="p-2 rounded-lg bg-purple-100">
                         <Bot className="w-4 h-4 text-purple-600" />
                       </div>
                       <div>
                         <p className="text-sm font-medium">Chatbot Settings</p>
                         <p className="text-xs text-muted-foreground">Auto-replies</p>
                       </div>
                     </div>
                     <ArrowRight className="w-4 h-4 text-muted-foreground group-hover:text-primary group-hover:translate-x-1 transition-all" />
                   </Link>
                 </>
               )}
             </CardContent>
           </Card>
 
           {/* Agent Performance (Admin Only) */}
           {isAdmin && (
             <Card className="border-border">
              <CardHeader className="pb-3 p-4">
                 <CardTitle className="text-sm font-semibold flex items-center gap-2">
                   <Users className="w-4 h-4" /> Agent Performance
                 </CardTitle>
               </CardHeader>
              <CardContent className="p-4 pt-0">
                 {agentStats && agentStats.length > 0 ? (
                   <div className="space-y-2">
                     {agentStats.map((agent, idx) => (
                       <div key={idx} className="flex items-center justify-between p-2 bg-muted/30 rounded-lg">
                         <div className="min-w-0">
                           <p className="text-sm font-medium truncate">{agent.name}</p>
                           <p className="text-[10px] text-muted-foreground">{agent.category || 'No category'}</p>
                         </div>
                         <div className="flex gap-4 text-xs shrink-0">
                           <div className="text-center">
                             <p className="font-bold">{agent.totalLeads}</p>
                             <p className="text-[9px] text-muted-foreground">Total</p>
                           </div>
                           <div className="text-center">
                             <p className="font-bold text-orange-600">{agent.activeLeads}</p>
                             <p className="text-[9px] text-muted-foreground">Active</p>
                           </div>
                           <div className="text-center">
                             <p className="font-bold text-primary">{agent.closedLeads}</p>
                             <p className="text-[9px] text-muted-foreground">Closed</p>
                           </div>
                         </div>
                       </div>
                     ))}
                   </div>
                 ) : (
                   <div className="flex flex-col items-center justify-center py-6 text-center">
                     <Users className="w-8 h-8 text-muted-foreground mb-2" />
                     <p className="text-sm text-muted-foreground">No agent data yet</p>
                   </div>
                 )}
               </CardContent>
             </Card>
           )}
         </div>
       </div>
     </DashboardLayout>
   );
 }
