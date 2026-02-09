 import { Link } from 'react-router-dom';
 import { Button } from '@/components/ui/button';
 import { ArrowRight } from 'lucide-react';
 
 export function LandingCTA() {
   return (
     <section id="contact" className="py-20 md:py-28">
       <div className="container">
         <div className="mx-auto max-w-3xl text-center">
           <div className="relative">
             {/* Background decoration */}
             <div className="absolute inset-0 bg-gradient-to-r from-primary/10 via-primary/5 to-primary/10 rounded-3xl -z-10" />
             
             <div className="py-16 px-8">
               <h2 className="text-3xl font-bold tracking-tight sm:text-4xl md:text-5xl mb-4">
                 Ready to Get Started?
               </h2>
               <p className="text-lg text-muted-foreground mb-10 max-w-xl mx-auto">
                 Join thousands of businesses using WebSys to automate their WhatsApp communication.
               </p>
               <Button size="lg" asChild className="text-base font-semibold h-12 px-10 shadow-lg hover:shadow-xl transition-all">
                 <Link to="/login?signup=true">
                   Start Your Free Trial <ArrowRight className="ml-2 h-5 w-5" />
                 </Link>
               </Button>
             </div>
           </div>
         </div>
       </div>
     </section>
   );
 }