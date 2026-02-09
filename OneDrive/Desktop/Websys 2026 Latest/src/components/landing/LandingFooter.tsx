 import { Link } from 'react-router-dom';
 import { MessageSquare } from 'lucide-react';
 
 export function LandingFooter() {
   return (
     <footer className="border-t border-border py-12 bg-muted/20">
       <div className="container">
         <div className="flex flex-col md:flex-row justify-between items-center gap-6">
           <Link to="/" className="flex items-center gap-2.5">
             <div className="w-9 h-9 rounded-lg bg-primary flex items-center justify-center">
               <MessageSquare className="h-4 w-4 text-primary-foreground" />
             </div>
             <div className="flex flex-col">
               <span className="text-lg font-bold text-foreground leading-tight">WebSys</span>
               <span className="text-[9px] text-muted-foreground font-medium -mt-0.5">by Innovura</span>
             </div>
           </Link>
           
           <nav className="flex items-center gap-8">
             <a href="#features" className="text-sm text-muted-foreground hover:text-primary transition-colors">
               Features
             </a>
             <a href="#pricing" className="text-sm text-muted-foreground hover:text-primary transition-colors">
               Pricing
             </a>
             <a href="#contact" className="text-sm text-muted-foreground hover:text-primary transition-colors">
               Contact
             </a>
           </nav>
           
           <p className="text-sm text-muted-foreground">
             © {new Date().getFullYear()} WebSys by Innovura. All rights reserved.
           </p>
         </div>
       </div>
     </footer>
   );
 }