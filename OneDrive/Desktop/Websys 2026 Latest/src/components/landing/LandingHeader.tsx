 import { useState } from 'react';
 import { Link } from 'react-router-dom';
 import { Button } from '@/components/ui/button';
 import { MessageSquare, Menu, X } from 'lucide-react';
 
 export function LandingHeader() {
   const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
 
   return (
     <header className="sticky top-0 z-50 w-full bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60 border-b border-border">
       <div className="container flex h-16 items-center justify-between">
         {/* Logo */}
         <Link to="/" className="flex items-center gap-2.5">
           <div className="w-10 h-10 rounded-xl bg-primary flex items-center justify-center shadow-md">
             <MessageSquare className="h-5 w-5 text-primary-foreground" />
           </div>
           <div className="flex flex-col">
             <span className="text-xl font-bold text-foreground leading-tight">WebSys</span>
             <span className="text-[10px] text-muted-foreground font-medium -mt-0.5">by Innovura</span>
           </div>
         </Link>
 
         {/* Desktop Navigation */}
         <nav className="hidden md:flex items-center gap-8">
           <a href="#features" className="text-sm font-medium text-muted-foreground hover:text-primary transition-colors">
             Features
           </a>
           <a href="#usecases" className="text-sm font-medium text-muted-foreground hover:text-primary transition-colors">
             Use Cases
           </a>
           <a href="#pricing" className="text-sm font-medium text-muted-foreground hover:text-primary transition-colors">
             Pricing
           </a>
           <a href="#contact" className="text-sm font-medium text-muted-foreground hover:text-primary transition-colors">
             Contact
           </a>
         </nav>
 
         <div className="hidden md:flex items-center gap-3">
           <Button variant="ghost" asChild className="font-medium">
             <Link to="/login">Login</Link>
           </Button>
           <Button asChild className="font-semibold shadow-md hover:shadow-lg transition-shadow">
             <Link to="/login?signup=true">Try for free</Link>
           </Button>
         </div>
 
         {/* Mobile Menu Button */}
         <Button
           variant="ghost"
           size="icon"
           className="md:hidden"
           onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
         >
           {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
         </Button>
       </div>
 
       {/* Mobile Menu */}
       {mobileMenuOpen && (
         <div className="md:hidden border-t bg-background p-4 shadow-lg">
           <nav className="flex flex-col gap-4">
             <a href="#features" className="text-sm font-medium py-2" onClick={() => setMobileMenuOpen(false)}>Features</a>
             <a href="#usecases" className="text-sm font-medium py-2" onClick={() => setMobileMenuOpen(false)}>Use Cases</a>
             <a href="#pricing" className="text-sm font-medium py-2" onClick={() => setMobileMenuOpen(false)}>Pricing</a>
             <a href="#contact" className="text-sm font-medium py-2" onClick={() => setMobileMenuOpen(false)}>Contact</a>
             <div className="flex gap-3 pt-4 border-t">
               <Button variant="outline" asChild className="flex-1">
                 <Link to="/login">Login</Link>
               </Button>
               <Button asChild className="flex-1">
                 <Link to="/login?signup=true">Try for free</Link>
               </Button>
             </div>
           </nav>
         </div>
       )}
     </header>
   );
 }