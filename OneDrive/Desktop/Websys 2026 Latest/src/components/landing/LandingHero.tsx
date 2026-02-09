 import { Link } from 'react-router-dom';
 import { Button } from '@/components/ui/button';
 import { Badge } from '@/components/ui/badge';
 import { ArrowRight, Sparkles } from 'lucide-react';
 
 export function LandingHero() {
   return (
     <section className="relative overflow-hidden">
       {/* Background gradient */}
       <div className="absolute inset-0 bg-gradient-to-br from-primary/5 via-background to-primary/10 -z-10" />
       <div className="absolute top-20 right-20 w-72 h-72 bg-primary/10 rounded-full blur-3xl -z-10" />
       <div className="absolute bottom-20 left-20 w-96 h-96 bg-primary/5 rounded-full blur-3xl -z-10" />
       
       <div className="container py-20 md:py-32">
         <div className="mx-auto max-w-4xl text-center">
           <Badge variant="secondary" className="mb-6 px-4 py-2 text-sm font-medium bg-primary/10 text-primary border-0 hover:bg-primary/15">
             <Sparkles className="w-4 h-4 mr-2" />
             Smart AI for Sales and Support
           </Badge>
           
           <h1 className="text-4xl font-extrabold tracking-tight sm:text-5xl md:text-6xl lg:text-7xl mb-6">
             <span className="text-foreground">All-in-One WhatsApp</span>
             <br />
             <span className="text-primary">Automation & CRM</span>
           </h1>
           
           <p className="mx-auto max-w-2xl text-lg md:text-xl text-muted-foreground mb-10 leading-relaxed">
             Smarter Customer Support, Powered by AI. Engage customers instantly across all channels — securely and effortlessly.
           </p>
           
           <div className="flex flex-col sm:flex-row gap-4 justify-center">
             <Button size="lg" asChild className="text-base font-semibold h-12 px-8 shadow-lg hover:shadow-xl transition-all">
               <Link to="/login?signup=true">
                 Get Started <ArrowRight className="ml-2 h-5 w-5" />
               </Link>
             </Button>
             <Button size="lg" variant="outline" asChild className="text-base font-semibold h-12 px-8 border-2">
               <a href="#pricing">View Pricing</a>
             </Button>
           </div>
 
           {/* Trust indicators */}
           <div className="mt-16 pt-10 border-t border-border">
             <p className="text-sm text-muted-foreground mb-6 font-medium">Trusted by 20+ companies</p>
             <div className="flex flex-wrap justify-center items-center gap-8 opacity-60">
               <div className="text-lg font-bold text-muted-foreground">Company 1</div>
               <div className="text-lg font-bold text-muted-foreground">Company 2</div>
               <div className="text-lg font-bold text-muted-foreground">Company 3</div>
               <div className="text-lg font-bold text-muted-foreground">Company 4</div>
             </div>
           </div>
         </div>
       </div>
     </section>
   );
 }