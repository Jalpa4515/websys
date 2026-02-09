 import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
 import { 
   Phone,
   Bot, 
   Users, 
   Inbox, 
   ShoppingBag, 
   Megaphone, 
   CreditCard, 
   BarChart3
 } from 'lucide-react';
 
 const features = [
   {
     icon: Phone,
     title: 'Multi-Phone Management',
     description: 'Separate dashboard per WhatsApp number with independent chatbot, catalog, campaigns, agents, and leads.'
   },
   {
     icon: Bot,
     title: 'AI Chatbot',
     description: 'Auto-reply on first message, option-based Q&A flows, category-wise lead routing, and human handover.'
   },
   {
     icon: Users,
     title: 'Agent Management',
     description: 'Admin & Agent roles, category-based assignment, real-time notifications, and lead ownership tracking.'
   },
   {
     icon: Inbox,
     title: 'Unified Inbox',
     description: 'Chat with leads directly, send templates and flows, human takeover stops AI automatically.'
   },
   {
     icon: ShoppingBag,
     title: 'Product Catalog',
     description: 'Category-wise catalogs, single catalog message with images, product selection & purchase intent.'
   },
   {
     icon: Megaphone,
     title: 'Campaign Automation',
     description: 'Scheduled WhatsApp campaigns, start/pause/resume controls, A/B template rotation.'
   },
   {
     icon: CreditCard,
     title: 'Payments Integration',
     description: 'Integrated payment gateway with Razorpay, subscription & order payments, auto-redirect after payment.'
   },
   {
     icon: BarChart3,
     title: 'Lead Management',
     description: 'Lead status tracking (New, Open, Engaged, Closed), auto-reopen on new message, contact list.'
   }
 ];
 
 export function LandingFeatures() {
   return (
     <section id="features" className="py-20 md:py-28 bg-muted/30">
       <div className="container">
         <div className="mx-auto max-w-6xl">
           <div className="text-center mb-16">
             <h2 className="text-3xl font-bold tracking-tight sm:text-4xl md:text-5xl mb-4">
               Powerful Features for Your Business
             </h2>
             <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
               Everything you need to automate and scale your WhatsApp business communication.
             </p>
           </div>
           
           <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
             {features.map((feature, index) => (
               <Card 
                 key={index} 
                 className="group border border-border/50 bg-card hover:border-primary/30 hover:shadow-lg transition-all duration-300"
               >
                 <CardHeader className="pb-4">
                   <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center mb-4 group-hover:bg-primary/20 group-hover:scale-110 transition-all duration-300">
                     <feature.icon className="h-6 w-6 text-primary" />
                   </div>
                   <CardTitle className="text-lg font-semibold">{feature.title}</CardTitle>
                 </CardHeader>
                 <CardContent>
                   <p className="text-sm text-muted-foreground leading-relaxed">{feature.description}</p>
                 </CardContent>
               </Card>
             ))}
           </div>
         </div>
       </div>
     </section>
   );
 }