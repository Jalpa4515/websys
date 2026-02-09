 import { DashboardLayout } from '@/components/layout/DashboardLayout';
 import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
 import { useAuth } from '@/contexts/AuthContext';
 import { usePhoneNumber } from '@/contexts/PhoneNumberContext';
 import { supabase } from '@/integrations/supabase/client';
 import { useQuery } from '@tanstack/react-query';
 import { 
   MessageCircle, 
   Users, 
   TrendingUp, 
   ShoppingCart, 
   Megaphone, 
   CheckCircle2, 
   Clock,
   XCircle,
   BarChart3
 } from 'lucide-react';
 import { Progress } from '@/components/ui/progress';
 
 export default function Analytics() {
   const { user, isAdmin } = useAuth();
   const { selectedPhoneNumberId, currentPhoneNumber } = usePhoneNumber();
 
   // Lead Stats
   const { data: leadStats } = useQuery({
     queryKey: ['analytics-leads', selectedPhoneNumberId],
     queryFn: async () => {
       let query = supabase.from('leads').select('id, status, created_at, category, purchase_interested');
       if (selectedPhoneNumberId) {
         query = query.eq('phone_number_id', selectedPhoneNumberId);
       }
       if (!isAdmin) {
         query = query.eq('assigned_agent_id', user?.id);
       }
 
       const { data, error } = await query;
       if (error) throw error;
 
       const leads = data || [];
       const total = leads.length;
       const newLeads = leads.filter(l => l.status === 'new').length;
       const activeLeads = leads.filter(l => l.status === 'active').length;
       const closedLeads = leads.filter(l => l.status === 'closed').length;
       const interestedLeads = leads.filter(l => l.purchase_interested).length;
 
       // Group by category
       const byCategory: Record<string, number> = {};
       leads.forEach(l => {
         const cat = l.category || 'Uncategorized';
         byCategory[cat] = (byCategory[cat] || 0) + 1;
       });
 
       return { total, newLeads, activeLeads, closedLeads, interestedLeads, byCategory };
     },
     enabled: !!user,
   });
 
   // Order Stats
   const { data: orderStats } = useQuery({
     queryKey: ['analytics-orders', selectedPhoneNumberId],
     queryFn: async () => {
       let query = supabase.from('orders').select('id, payment_status, total_amount, created_at');
       if (selectedPhoneNumberId) {
         query = query.eq('from_phone_number_id', selectedPhoneNumberId);
       }
       if (!isAdmin) {
         query = query.eq('assigned_agent_id', user?.id);
       }
 
       const { data, error } = await query;
       if (error) throw error;
 
       const orders = data || [];
       const total = orders.length;
       const paid = orders.filter(o => o.payment_status === 'paid').length;
       const pending = orders.filter(o => o.payment_status === 'pending').length;
       const revenue = orders.filter(o => o.payment_status === 'paid').reduce((sum, o) => sum + (o.total_amount || 0), 0);
 
       return { total, paid, pending, revenue };
     },
     enabled: !!user,
   });
 
   // Campaign Stats
   const { data: campaignStats } = useQuery({
     queryKey: ['analytics-campaigns', selectedPhoneNumberId],
     queryFn: async () => {
       let campaignsQuery = supabase.from('marketing_campaigns').select('id, status');
       if (selectedPhoneNumberId) {
         campaignsQuery = campaignsQuery.eq('phone_number_id', selectedPhoneNumberId);
       }
 
       let enrollmentsQuery = supabase.from('campaign_enrollments').select('id, status, campaign_id');
 
       const [campaignsResult, enrollmentsResult] = await Promise.all([
         campaignsQuery,
         enrollmentsQuery,
       ]);
 
       const campaigns = campaignsResult.data || [];
       const enrollments = enrollmentsResult.data || [];
       
       const campaignIds = campaigns.map(c => c.id);
       const relevantEnrollments = enrollments.filter(e => campaignIds.includes(e.campaign_id));
 
       return {
         total: campaigns.length,
         active: campaigns.filter(c => c.status === 'active').length,
         paused: campaigns.filter(c => c.status === 'paused').length,
         enrollments: relevantEnrollments.length,
         completedEnrollments: relevantEnrollments.filter(e => e.status === 'completed').length,
       };
     },
     enabled: !!user && isAdmin,
   });
 
   // Agent Performance (admin only)
   const { data: agentStats } = useQuery({
     queryKey: ['analytics-agents', selectedPhoneNumberId],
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
 
       // Get lead counts per agent
       let leadsQuery = supabase.from('leads').select('id, assigned_agent_id, status');
       if (selectedPhoneNumberId) {
         leadsQuery = leadsQuery.eq('phone_number_id', selectedPhoneNumberId);
       }
       const { data: leads } = await leadsQuery;
 
       const agentLeadCounts = agentProfiles.map(agent => {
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
 
   const conversionRate = leadStats?.total 
     ? Math.round((leadStats.interestedLeads / leadStats.total) * 100) 
     : 0;
 
   const paymentRate = orderStats?.total 
     ? Math.round((orderStats.paid / orderStats.total) * 100) 
     : 0;
 
   return (
     <DashboardLayout title="Analytics">
       <div className="p-6 space-y-6">
         {currentPhoneNumber && (
           <div className="text-sm text-muted-foreground">
             Showing analytics for: <span className="font-medium text-foreground">{currentPhoneNumber.verified_name || currentPhoneNumber.display_phone_number}</span>
           </div>
         )}
 
         {/* Lead Metrics */}
         <div>
           <h3 className="text-lg font-semibold mb-4 flex items-center gap-2">
             <Users className="w-5 h-5 text-primary" />
             Lead Analytics
           </h3>
           <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
             <Card>
               <CardHeader className="pb-2">
                 <CardTitle className="text-sm font-medium text-muted-foreground">Total Leads</CardTitle>
               </CardHeader>
               <CardContent>
                 <div className="text-3xl font-bold">{leadStats?.total || 0}</div>
               </CardContent>
             </Card>
             <Card>
               <CardHeader className="pb-2">
                 <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-1">
                   <Clock className="w-4 h-4 text-yellow-500" /> New
                 </CardTitle>
               </CardHeader>
               <CardContent>
                 <div className="text-3xl font-bold text-yellow-600">{leadStats?.newLeads || 0}</div>
               </CardContent>
             </Card>
             <Card>
               <CardHeader className="pb-2">
                 <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-1">
                   <MessageCircle className="w-4 h-4 text-green-500" /> Active
                 </CardTitle>
               </CardHeader>
               <CardContent>
                 <div className="text-3xl font-bold text-green-600">{leadStats?.activeLeads || 0}</div>
               </CardContent>
             </Card>
             <Card>
               <CardHeader className="pb-2">
                 <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-1">
                   <CheckCircle2 className="w-4 h-4 text-gray-500" /> Closed
                 </CardTitle>
               </CardHeader>
               <CardContent>
                 <div className="text-3xl font-bold text-gray-600">{leadStats?.closedLeads || 0}</div>
               </CardContent>
             </Card>
             <Card>
               <CardHeader className="pb-2">
                 <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-1">
                   <TrendingUp className="w-4 h-4 text-primary" /> Purchase Intent
                 </CardTitle>
               </CardHeader>
               <CardContent>
                 <div className="text-3xl font-bold text-primary">{leadStats?.interestedLeads || 0}</div>
                 <div className="text-xs text-muted-foreground mt-1">{conversionRate}% conversion</div>
               </CardContent>
             </Card>
           </div>
         </div>
 
         {/* Category Breakdown */}
         {leadStats?.byCategory && Object.keys(leadStats.byCategory).length > 0 && (
           <Card>
             <CardHeader>
               <CardTitle className="text-base flex items-center gap-2">
                 <BarChart3 className="w-4 h-4" /> Leads by Category
               </CardTitle>
             </CardHeader>
             <CardContent>
               <div className="space-y-3">
                 {Object.entries(leadStats.byCategory).map(([category, count]) => (
                   <div key={category}>
                     <div className="flex justify-between text-sm mb-1">
                       <span>{category}</span>
                       <span className="font-medium">{count}</span>
                     </div>
                     <Progress value={(count / (leadStats?.total || 1)) * 100} className="h-2" />
                   </div>
                 ))}
               </div>
             </CardContent>
           </Card>
         )}
 
         {/* Order Metrics */}
         <div>
           <h3 className="text-lg font-semibold mb-4 flex items-center gap-2">
             <ShoppingCart className="w-5 h-5 text-accent" />
             Order Analytics
           </h3>
           <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
             <Card>
               <CardHeader className="pb-2">
                 <CardTitle className="text-sm font-medium text-muted-foreground">Total Orders</CardTitle>
               </CardHeader>
               <CardContent>
                 <div className="text-3xl font-bold">{orderStats?.total || 0}</div>
               </CardContent>
             </Card>
             <Card>
               <CardHeader className="pb-2">
                 <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-1">
                   <CheckCircle2 className="w-4 h-4 text-green-500" /> Paid
                 </CardTitle>
               </CardHeader>
               <CardContent>
                 <div className="text-3xl font-bold text-green-600">{orderStats?.paid || 0}</div>
                 <div className="text-xs text-muted-foreground mt-1">{paymentRate}% payment rate</div>
               </CardContent>
             </Card>
             <Card>
               <CardHeader className="pb-2">
                 <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-1">
                   <Clock className="w-4 h-4 text-yellow-500" /> Pending
                 </CardTitle>
               </CardHeader>
               <CardContent>
                 <div className="text-3xl font-bold text-yellow-600">{orderStats?.pending || 0}</div>
               </CardContent>
             </Card>
             <Card>
               <CardHeader className="pb-2">
                 <CardTitle className="text-sm font-medium text-muted-foreground">Revenue</CardTitle>
               </CardHeader>
               <CardContent>
                 <div className="text-3xl font-bold text-primary">₹{(orderStats?.revenue || 0).toLocaleString()}</div>
               </CardContent>
             </Card>
           </div>
         </div>
 
         {/* Campaign Metrics (Admin Only) */}
         {isAdmin && (
           <div>
             <h3 className="text-lg font-semibold mb-4 flex items-center gap-2">
               <Megaphone className="w-5 h-5 text-primary" />
               Campaign Analytics
             </h3>
             <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
               <Card>
                 <CardHeader className="pb-2">
                   <CardTitle className="text-sm font-medium text-muted-foreground">Total Campaigns</CardTitle>
                 </CardHeader>
                 <CardContent>
                   <div className="text-3xl font-bold">{campaignStats?.total || 0}</div>
                 </CardContent>
               </Card>
               <Card>
                 <CardHeader className="pb-2">
                   <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-1">
                     <CheckCircle2 className="w-4 h-4 text-green-500" /> Active
                   </CardTitle>
                 </CardHeader>
                 <CardContent>
                   <div className="text-3xl font-bold text-green-600">{campaignStats?.active || 0}</div>
                 </CardContent>
               </Card>
               <Card>
                 <CardHeader className="pb-2">
                   <CardTitle className="text-sm font-medium text-muted-foreground">Total Enrollments</CardTitle>
                 </CardHeader>
                 <CardContent>
                   <div className="text-3xl font-bold">{campaignStats?.enrollments || 0}</div>
                 </CardContent>
               </Card>
               <Card>
                 <CardHeader className="pb-2">
                   <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-1">
                     <CheckCircle2 className="w-4 h-4" /> Completed
                   </CardTitle>
                 </CardHeader>
                 <CardContent>
                   <div className="text-3xl font-bold">{campaignStats?.completedEnrollments || 0}</div>
                 </CardContent>
               </Card>
             </div>
           </div>
         )}
 
         {/* Agent Performance (Admin Only) */}
         {isAdmin && agentStats && agentStats.length > 0 && (
           <Card>
             <CardHeader>
               <CardTitle className="text-base flex items-center gap-2">
                 <Users className="w-4 h-4" /> Agent Performance
               </CardTitle>
             </CardHeader>
             <CardContent>
               <div className="space-y-4">
                 {agentStats.map((agent, idx) => (
                   <div key={idx} className="flex items-center justify-between p-3 bg-secondary/50 rounded-lg">
                     <div>
                       <p className="font-medium">{agent.name}</p>
                       <p className="text-xs text-muted-foreground">{agent.category || 'No category'}</p>
                     </div>
                     <div className="flex gap-6 text-sm">
                       <div className="text-center">
                         <p className="font-bold">{agent.totalLeads}</p>
                         <p className="text-xs text-muted-foreground">Total</p>
                       </div>
                       <div className="text-center">
                         <p className="font-bold text-green-600">{agent.activeLeads}</p>
                         <p className="text-xs text-muted-foreground">Active</p>
                       </div>
                       <div className="text-center">
                         <p className="font-bold text-gray-600">{agent.closedLeads}</p>
                         <p className="text-xs text-muted-foreground">Closed</p>
                       </div>
                     </div>
                   </div>
                 ))}
               </div>
             </CardContent>
           </Card>
         )}
       </div>
     </DashboardLayout>
   );
 }