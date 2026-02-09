 import { Badge } from '@/components/ui/badge';
 import { CheckCircle2 } from 'lucide-react';
 
 const useCases = [
   'WhatsApp Lead Generation',
   'Customer Support Automation',
   'Product Selling on WhatsApp',
   'Marketing Campaigns',
   'Appointment & Payment Collection'
 ];
 
 export function LandingUseCases() {
   return (
     <section id="usecases" className="py-20 md:py-28">
       <div className="container">
         <div className="mx-auto max-w-4xl">
           <div className="text-center mb-16">
             <h2 className="text-3xl font-bold tracking-tight sm:text-4xl md:text-5xl mb-4">
               Use Cases
             </h2>
             <p className="text-lg text-muted-foreground">
               Discover how businesses use our platform
             </p>
           </div>
           
           <div className="flex flex-wrap justify-center gap-4">
             {useCases.map((useCase, index) => (
               <Badge 
                 key={index} 
                 variant="secondary" 
                 className="text-base py-3 px-6 bg-primary/10 text-primary border-0 hover:bg-primary/20 transition-colors cursor-default"
               >
                 <CheckCircle2 className="w-4 h-4 mr-2" />
                 {useCase}
               </Badge>
             ))}
           </div>
         </div>
       </div>
     </section>
   );
 }