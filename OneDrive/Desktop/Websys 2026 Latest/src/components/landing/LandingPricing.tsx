 import { Link } from 'react-router-dom';
 import { Button } from '@/components/ui/button';
 import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
 import { Badge } from '@/components/ui/badge';
 import { Check, Sparkles } from 'lucide-react';
 import { useQuery } from '@tanstack/react-query';
 import { supabase } from '@/integrations/supabase/client';
 
 export function LandingPricing() {
   const { data: plans } = useQuery({
     queryKey: ['subscription-plans'],
     queryFn: async () => {
       const { data, error } = await supabase
         .from('subscription_plans')
         .select('*')
         .eq('is_active', true)
         .order('sort_order');
       if (error) throw error;
       return data;
     }
   });
 
   return (
     <section id="pricing" className="py-20 md:py-28 bg-muted/30">
       <div className="container">
         <div className="mx-auto max-w-6xl">
           <div className="text-center mb-16">
             <h2 className="text-3xl font-bold tracking-tight sm:text-4xl md:text-5xl mb-4">
               Simple, Transparent Pricing
             </h2>
             <p className="text-lg text-muted-foreground">
               Choose the plan that fits your business needs
             </p>
           </div>
           
           <div className="grid gap-8 md:grid-cols-3 items-start">
             {plans?.map((plan, index) => {
               const isPopular = index === 1;
               return (
                 <Card 
                   key={plan.id} 
                   className={`relative transition-all duration-300 ${
                     isPopular 
                       ? 'border-primary shadow-xl scale-105 bg-card' 
                       : 'border-border hover:border-primary/30 hover:shadow-lg'
                   }`}
                 >
                   {isPopular && (
                     <Badge className="absolute -top-3 left-1/2 -translate-x-1/2 bg-primary text-primary-foreground shadow-lg">
                       <Sparkles className="w-3 h-3 mr-1" />
                       Most Popular
                     </Badge>
                   )}
                   
                   <CardHeader className="text-center pb-4">
                     <CardTitle className="text-2xl font-bold">{plan.name}</CardTitle>
                     <CardDescription className="text-muted-foreground">{plan.description}</CardDescription>
                     <div className="mt-6 pt-4 border-t">
                       <span className="text-5xl font-extrabold text-foreground">₹{plan.price_monthly}</span>
                       <span className="text-muted-foreground font-medium">/month</span>
                     </div>
                   </CardHeader>
                   
                   <CardContent className="pb-6">
                     <ul className="space-y-4">
                       {(plan.features as string[])?.map((feature, idx) => (
                         <li key={idx} className="flex items-start gap-3">
                           <Check className="h-5 w-5 text-primary flex-shrink-0 mt-0.5" />
                           <span className="text-sm text-muted-foreground">{feature}</span>
                         </li>
                       ))}
                     </ul>
                   </CardContent>
                   
                   <CardFooter>
                     <Button 
                       className={`w-full font-semibold h-12 ${
                         isPopular 
                           ? 'shadow-lg hover:shadow-xl' 
                           : ''
                       }`}
                       variant={isPopular ? 'default' : 'outline'}
                       asChild
                     >
                       <Link to={`/login?signup=true&plan=${plan.id}`}>
                         Get Started
                       </Link>
                     </Button>
                   </CardFooter>
                 </Card>
               );
             })}
           </div>
         </div>
       </div>
     </section>
   );
 }