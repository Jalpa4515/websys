 import { ReactNode } from 'react';
 import { AppSidebar, MobileMenuButton } from './AppSidebar';
 import { NotificationsDropdown } from '@/components/notifications/NotificationsDropdown';
 import { PhoneNumberSwitch } from './PhoneNumberSwitch';
 import { useSidebar } from '@/contexts/SidebarContext';
 import { cn } from '@/lib/utils';
 
 interface DashboardLayoutProps {
   children: ReactNode;
   title?: string;
 }
 
 export function DashboardLayout({ children, title }: DashboardLayoutProps) {
   const { collapsed, isMobile } = useSidebar();
 
   return (
     <div className="min-h-screen w-full bg-muted/30">
       <AppSidebar />
       
       {/* Main content with left margin for fixed sidebar */}
       <div className={cn(
         "flex flex-col min-h-screen transition-all duration-300",
         isMobile ? "ml-0" : (collapsed ? "ml-[72px]" : "ml-60")
       )}>
         {/* Fixed Top Bar */}
         <header className="sticky top-0 z-20 h-14 border-b border-border bg-card flex items-center justify-between px-4 md:px-6 shadow-sm gap-2">
           <div className="flex items-center gap-2 min-w-0">
             <MobileMenuButton />
             <h1 className="text-base md:text-lg font-bold text-foreground truncate">{title}</h1>
           </div>
           <div className="flex items-center gap-2 md:gap-3 shrink-0">
             <PhoneNumberSwitch />
             <NotificationsDropdown />
           </div>
         </header>
         
         {/* Scrollable Main Content */}
         <main className="flex-1 overflow-auto">
           {children}
         </main>
       </div>
     </div>
   );
 }
