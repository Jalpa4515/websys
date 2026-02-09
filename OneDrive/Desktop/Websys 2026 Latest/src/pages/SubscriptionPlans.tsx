 import { useState } from 'react';
 import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
 import { supabase } from '@/integrations/supabase/client';
 import { useToast } from '@/hooks/use-toast';
 import { DashboardLayout } from '@/components/layout/DashboardLayout';
 import { Button } from '@/components/ui/button';
 import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
 import { Input } from '@/components/ui/input';
 import { Label } from '@/components/ui/label';
 import { Textarea } from '@/components/ui/textarea';
 import { Switch } from '@/components/ui/switch';
 import { Badge } from '@/components/ui/badge';
 import {
   Dialog,
   DialogContent,
   DialogDescription,
   DialogFooter,
   DialogHeader,
   DialogTitle,
 } from '@/components/ui/dialog';
 import {
   AlertDialog,
   AlertDialogAction,
   AlertDialogCancel,
   AlertDialogContent,
   AlertDialogDescription,
   AlertDialogFooter,
   AlertDialogHeader,
   AlertDialogTitle,
 } from '@/components/ui/alert-dialog';
 import { Plus, Pencil, Trash2, Loader2, CreditCard, Users, Phone } from 'lucide-react';
 
 interface SubscriptionPlan {
   id: string;
   name: string;
   description: string | null;
   price_monthly: number;
   price_yearly: number | null;
   currency: string;
   max_phone_numbers: number;
   max_agents: number;
   features: string[];
   is_active: boolean;
   sort_order: number;
 }
 
 export default function SubscriptionPlans() {
   const { toast } = useToast();
   const queryClient = useQueryClient();
   const [isDialogOpen, setIsDialogOpen] = useState(false);
   const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
   const [selectedPlan, setSelectedPlan] = useState<SubscriptionPlan | null>(null);
   const [formData, setFormData] = useState({
     name: '',
     description: '',
     price_monthly: 0,
     price_yearly: 0,
     max_phone_numbers: 1,
     max_agents: 1,
     features: '',
     is_active: true,
     sort_order: 0
   });
 
   const { data: plans, isLoading } = useQuery({
     queryKey: ['admin-subscription-plans'],
     queryFn: async () => {
       const { data, error } = await supabase
         .from('subscription_plans')
         .select('*')
         .order('sort_order');
       if (error) throw error;
       return data as SubscriptionPlan[];
     }
   });
 
   const saveMutation = useMutation({
     mutationFn: async (data: typeof formData & { id?: string }) => {
       const planData = {
         name: data.name,
         description: data.description || null,
         price_monthly: data.price_monthly,
         price_yearly: data.price_yearly || null,
         max_phone_numbers: data.max_phone_numbers,
         max_agents: data.max_agents,
         features: data.features.split('\n').filter(f => f.trim()),
         is_active: data.is_active,
         sort_order: data.sort_order
       };
 
       if (data.id) {
         const { error } = await supabase
           .from('subscription_plans')
           .update(planData)
           .eq('id', data.id);
         if (error) throw error;
       } else {
         const { error } = await supabase
           .from('subscription_plans')
           .insert(planData);
         if (error) throw error;
       }
     },
     onSuccess: () => {
       queryClient.invalidateQueries({ queryKey: ['admin-subscription-plans'] });
       toast({ title: selectedPlan ? 'Plan updated' : 'Plan created' });
       handleCloseDialog();
     },
     onError: (error: any) => {
       toast({ title: 'Error', description: error.message, variant: 'destructive' });
     }
   });
 
   const deleteMutation = useMutation({
     mutationFn: async (id: string) => {
       const { error } = await supabase
         .from('subscription_plans')
         .delete()
         .eq('id', id);
       if (error) throw error;
     },
     onSuccess: () => {
       queryClient.invalidateQueries({ queryKey: ['admin-subscription-plans'] });
       toast({ title: 'Plan deleted' });
       setDeleteDialogOpen(false);
       setSelectedPlan(null);
     },
     onError: (error: any) => {
       toast({ title: 'Error', description: error.message, variant: 'destructive' });
     }
   });
 
   const handleOpenDialog = (plan?: SubscriptionPlan) => {
     if (plan) {
       setSelectedPlan(plan);
       setFormData({
         name: plan.name,
         description: plan.description || '',
         price_monthly: plan.price_monthly,
         price_yearly: plan.price_yearly || 0,
         max_phone_numbers: plan.max_phone_numbers,
         max_agents: plan.max_agents,
         features: (plan.features || []).join('\n'),
         is_active: plan.is_active,
         sort_order: plan.sort_order
       });
     } else {
       setSelectedPlan(null);
       setFormData({
         name: '',
         description: '',
         price_monthly: 0,
         price_yearly: 0,
         max_phone_numbers: 1,
         max_agents: 1,
         features: '',
         is_active: true,
         sort_order: (plans?.length || 0) + 1
       });
     }
     setIsDialogOpen(true);
   };
 
   const handleCloseDialog = () => {
     setIsDialogOpen(false);
     setSelectedPlan(null);
   };
 
   const handleSave = () => {
     saveMutation.mutate({ ...formData, id: selectedPlan?.id });
   };
 
   const handleDelete = (plan: SubscriptionPlan) => {
     setSelectedPlan(plan);
     setDeleteDialogOpen(true);
   };
 
    return (
      <DashboardLayout title="Subscription Plans">
        <div className="p-4 md:p-6 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 className="text-xl md:text-2xl font-bold">Subscription Plans</h1>
              <p className="text-sm text-muted-foreground">Manage subscription plans for your tenants</p>
           </div>
           <Button onClick={() => handleOpenDialog()}>
             <Plus className="h-4 w-4 mr-2" />
             Add Plan
           </Button>
         </div>
 
          {isLoading ? (
            <div className="flex justify-center py-8">
              <Loader2 className="h-8 w-8 animate-spin text-primary" />
            </div>
          ) : (
            <div className="grid gap-4 md:gap-6 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3">
              {plans?.map((plan) => (
                <Card key={plan.id} className={!plan.is_active ? 'opacity-60' : ''}>
                  <CardHeader className="pb-3">
                    <div className="flex items-start justify-between gap-2">
                      <CardTitle className="text-lg">{plan.name}</CardTitle>
                      <div className="flex gap-1 shrink-0">
                        <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => handleOpenDialog(plan)}>
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => handleDelete(plan)}>
                          <Trash2 className="h-3.5 w-3.5 text-destructive" />
                        </Button>
                      </div>
                    </div>
                    <CardDescription className="text-xs">{plan.description}</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <div className="flex items-baseline gap-1">
                      <span className="text-2xl md:text-3xl font-bold">₹{plan.price_monthly}</span>
                      <span className="text-sm text-muted-foreground">/month</span>
                    </div>
                    
                    <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
                      <div className="flex items-center gap-1">
                        <Phone className="h-3.5 w-3.5" />
                        {plan.max_phone_numbers === -1 ? '∞' : plan.max_phone_numbers} numbers
                      </div>
                      <div className="flex items-center gap-1">
                        <Users className="h-3.5 w-3.5" />
                        {plan.max_agents === -1 ? '∞' : plan.max_agents} agents
                      </div>
                    </div>
 
                    <div className="flex items-center gap-2">
                      <Badge variant={plan.is_active ? 'default' : 'secondary'} className="text-[10px]">
                        {plan.is_active ? 'Active' : 'Inactive'}
                      </Badge>
                    </div>
 
                    {(plan.features || []).length > 0 && (
                      <div className="space-y-1">
                        <p className="text-xs font-medium">Features:</p>
                        <ul className="text-xs text-muted-foreground space-y-0.5">
                          {(plan.features || []).slice(0, 3).map((feature, idx) => (
                            <li key={idx}>• {feature}</li>
                          ))}
                          {(plan.features || []).length > 3 && (
                            <li className="text-primary">+{plan.features.length - 3} more</li>
                          )}
                        </ul>
                      </div>
                    )}
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
       </div>
 
       {/* Add/Edit Dialog */}
       <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
         <DialogContent className="max-w-md">
           <DialogHeader>
             <DialogTitle>{selectedPlan ? 'Edit Plan' : 'Add New Plan'}</DialogTitle>
             <DialogDescription>
               {selectedPlan ? 'Update the subscription plan details' : 'Create a new subscription plan'}
             </DialogDescription>
           </DialogHeader>
           
           <div className="space-y-4 max-h-[60vh] overflow-y-auto py-2">
             <div className="space-y-2">
               <Label>Plan Name</Label>
               <Input
                 value={formData.name}
                 onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                 placeholder="e.g., Starter, Growth, Enterprise"
               />
             </div>
             
             <div className="space-y-2">
               <Label>Description</Label>
               <Textarea
                 value={formData.description}
                 onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                 placeholder="Brief description of the plan"
                 rows={2}
               />
             </div>
 
             <div className="grid grid-cols-2 gap-4">
               <div className="space-y-2">
                 <Label>Monthly Price (₹)</Label>
                 <Input
                   type="number"
                   value={formData.price_monthly}
                   onChange={(e) => setFormData({ ...formData, price_monthly: Number(e.target.value) })}
                 />
               </div>
               <div className="space-y-2">
                 <Label>Yearly Price (₹)</Label>
                 <Input
                   type="number"
                   value={formData.price_yearly}
                   onChange={(e) => setFormData({ ...formData, price_yearly: Number(e.target.value) })}
                 />
               </div>
             </div>
 
             <div className="grid grid-cols-2 gap-4">
               <div className="space-y-2">
                 <Label>Max Phone Numbers</Label>
                 <Input
                   type="number"
                   value={formData.max_phone_numbers}
                   onChange={(e) => setFormData({ ...formData, max_phone_numbers: Number(e.target.value) })}
                   placeholder="-1 for unlimited"
                 />
               </div>
               <div className="space-y-2">
                 <Label>Max Agents</Label>
                 <Input
                   type="number"
                   value={formData.max_agents}
                   onChange={(e) => setFormData({ ...formData, max_agents: Number(e.target.value) })}
                   placeholder="-1 for unlimited"
                 />
               </div>
             </div>
 
             <div className="space-y-2">
               <Label>Features (one per line)</Label>
               <Textarea
                 value={formData.features}
                 onChange={(e) => setFormData({ ...formData, features: e.target.value })}
                 placeholder="Unlimited messages&#10;Analytics dashboard&#10;Priority support"
                 rows={4}
               />
             </div>
 
             <div className="space-y-2">
               <Label>Sort Order</Label>
               <Input
                 type="number"
                 value={formData.sort_order}
                 onChange={(e) => setFormData({ ...formData, sort_order: Number(e.target.value) })}
               />
             </div>
 
             <div className="flex items-center justify-between">
               <Label>Active</Label>
               <Switch
                 checked={formData.is_active}
                 onCheckedChange={(checked) => setFormData({ ...formData, is_active: checked })}
               />
             </div>
           </div>
 
           <DialogFooter>
             <Button variant="outline" onClick={handleCloseDialog}>Cancel</Button>
             <Button onClick={handleSave} disabled={saveMutation.isPending}>
               {saveMutation.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
               {selectedPlan ? 'Save Changes' : 'Create Plan'}
             </Button>
           </DialogFooter>
         </DialogContent>
       </Dialog>
 
       {/* Delete Confirmation */}
       <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
         <AlertDialogContent>
           <AlertDialogHeader>
             <AlertDialogTitle>Delete Plan</AlertDialogTitle>
             <AlertDialogDescription>
               Are you sure you want to delete "{selectedPlan?.name}"? This action cannot be undone.
               Existing subscribers on this plan will not be affected.
             </AlertDialogDescription>
           </AlertDialogHeader>
           <AlertDialogFooter>
             <AlertDialogCancel>Cancel</AlertDialogCancel>
             <AlertDialogAction
               onClick={() => selectedPlan && deleteMutation.mutate(selectedPlan.id)}
               className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
             >
               {deleteMutation.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
               Delete
             </AlertDialogAction>
           </AlertDialogFooter>
         </AlertDialogContent>
       </AlertDialog>
     </DashboardLayout>
   );
 }