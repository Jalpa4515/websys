import { NavLink, useLocation } from 'react-router-dom';
import { 
  Users, 
  Settings, 
  Bot, 
  LayoutDashboard,
  LogOut,
  ChevronLeft,
  ChevronRight,
  Package,
  Megaphone,
  Phone,
  FileText,
  CreditCard,
  Crown,
  MessageSquare,
  Menu,
  X,
  User,
  ShoppingCart,
  Contact2
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useSubscription } from '@/hooks/useSubscription';
import { useSidebar } from '@/contexts/SidebarContext';
import { signOut } from '@/lib/auth';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { Badge } from '@/components/ui/badge';

// Navigation groups matching Whatsease structure
interface NavItem {
  name: string;
  href: string;
  icon: React.ElementType;
  adminOnly?: boolean;
  agentOnly?: boolean;
}

interface NavGroup {
  label: string;
  items: NavItem[];
  adminOnly?: boolean;
}

// Admin Navigation Groups
const adminNavigationGroups: NavGroup[] = [
  {
    label: 'PRIMARY',
    items: [
      { name: 'Dashboard', href: '/dashboard', icon: LayoutDashboard },
      { name: 'Leads', href: '/leads', icon: Users },
      { name: 'Contacts', href: '/contacts', icon: Contact2 },
    ],
  },
  {
    label: 'AUTOMATION',
    items: [
      { name: 'Chatbot', href: '/chatbot', icon: Bot },
      { name: 'Campaigns', href: '/campaigns', icon: Megaphone },
      { name: 'Templates', href: '/templates', icon: FileText },
    ],
    adminOnly: true,
  },
  {
    label: 'COMMERCE',
    items: [
      { name: 'Catalog', href: '/catalog', icon: Package },
      { name: 'Payments', href: '/payments', icon: CreditCard },
    ],
    adminOnly: true,
  },
  {
    label: 'MANAGEMENT',
    items: [
      { name: 'Users', href: '/users', icon: Users },
      { name: 'Phone Numbers', href: '/phone-numbers', icon: Phone },
    ],
    adminOnly: true,
  },
  {
    label: 'SYSTEM',
    items: [
      { name: 'Settings', href: '/settings', icon: Settings },
    ],
    adminOnly: true,
  },
];

// Agent Navigation (limited)
const agentNavigationGroups: NavGroup[] = [
  {
    label: 'WORKSPACE',
    items: [
      { name: 'Leads', href: '/leads', icon: Users },
      { name: 'Orders', href: '/orders', icon: ShoppingCart },
    ],
  },
  {
    label: 'ACCOUNT',
    items: [
      { name: 'My Profile', href: '/profile', icon: User },
    ],
  },
];

const superAdminNavigation: NavItem[] = [
  { name: 'Subscription Plans', href: '/subscription-plans', icon: Crown },
];

export function AppSidebar() {
  const { user, isAdmin, isAgent } = useAuth();
  const location = useLocation();
  const { collapsed, setCollapsed, isMobile } = useSidebar();
  const { isSuperAdmin } = useSubscription();

  // Determine which navigation to show
  const isAdminUser = isAdmin || isSuperAdmin;
  const navigationGroups = isAdminUser ? adminNavigationGroups : agentNavigationGroups;

  const handleSignOut = async () => {
    await signOut();
    window.location.href = '/login';
  };

  const getInitials = (name: string) => {
    return name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
  };

  const NavItemComponent = ({ item, isActive }: { item: NavItem, isActive: boolean }) => {
    const content = (
      <NavLink
        to={item.href}
        className={cn(
          "sidebar-item group",
          isActive && "sidebar-item-active"
        )}
      >
        <item.icon className={cn(
          "w-5 h-5 flex-shrink-0 transition-colors",
          isActive ? "text-primary" : "text-muted-foreground group-hover:text-primary"
        )} />
        {!collapsed && <span>{item.name}</span>}
      </NavLink>
    );

    if (collapsed) {
      return (
        <Tooltip delayDuration={0}>
          <TooltipTrigger asChild>{content}</TooltipTrigger>
          <TooltipContent side="right" className="font-medium">
            {item.name}
          </TooltipContent>
        </Tooltip>
      );
    }

    return content;
  };

  const getRoleBadge = () => {
    if (isSuperAdmin) {
      return (
        <Badge variant="default" className="text-[9px] px-1 py-0 h-4 bg-superadmin text-superadmin-foreground border-0">
          SA
        </Badge>
      );
    }
    if (isAdmin) {
      return (
        <Badge variant="default" className="text-[9px] px-1 py-0 h-4">
          Admin
        </Badge>
      );
    }
    return (
      <Badge variant="secondary" className="text-[9px] px-1 py-0 h-4">
        Agent
      </Badge>
    );
  };

  const getRoleLabel = () => {
    if (isSuperAdmin) return 'Super Admin';
    if (isAdmin) return 'Admin';
    return 'Agent';
  };

  return (
    <TooltipProvider>
      {/* Mobile overlay */}
      {isMobile && !collapsed && (
        <div 
          className="fixed inset-0 bg-black/50 z-30 md:hidden"
          onClick={() => setCollapsed(true)}
        />
      )}
      <aside className={cn(
        "fixed left-0 top-0 z-40 flex flex-col bg-card h-screen border-r border-border transition-all duration-300 shadow-sm",
       collapsed ? "w-[72px]" : "w-60",
       isMobile && collapsed && "-translate-x-full"
      )}>
        {/* Header - WebSys Branding with Collapse Toggle */}
       <div className="flex items-center justify-between p-3 border-b border-border shrink-0">
          {!collapsed ? (
            <>
             <div className="flex items-center gap-2">
               <div className="w-8 h-8 rounded-xl bg-primary flex items-center justify-center shadow-md shrink-0">
                  <MessageSquare className="w-4 h-4 text-primary-foreground" />
                </div>
                <div className="flex flex-col">
                 <span className="font-bold text-foreground text-sm leading-tight">WebSys</span>
                  <span className="text-[10px] text-muted-foreground font-medium">by Innovura</span>
                </div>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setCollapsed(!collapsed)}
               className="h-7 w-7 p-0 text-muted-foreground hover:text-foreground hover:bg-muted shrink-0"
              >
                <ChevronLeft className="w-4 h-4" />
              </Button>
            </>
          ) : (
            <div className="flex flex-col items-center gap-2 w-full">
             <div className="w-8 h-8 rounded-xl bg-primary flex items-center justify-center shadow-md">
                <MessageSquare className="w-4 h-4 text-primary-foreground" />
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setCollapsed(!collapsed)}
                className="h-7 w-7 p-0 text-muted-foreground hover:text-foreground hover:bg-muted"
              >
                <ChevronRight className="w-4 h-4" />
              </Button>
            </div>
          )}
        </div>

        {/* Navigation */}
       <nav className="flex-1 px-2 py-3 overflow-y-auto scrollbar-thin">
          {/* Super Admin Section */}
          {isSuperAdmin && (
           <div className="mb-3">
              {!collapsed && (
                <div className="px-3 mb-2 flex items-center gap-2">
                  <span className="text-[10px] font-semibold text-superadmin uppercase tracking-wider">Super Admin</span>
                </div>
              )}
              {superAdminNavigation.map((item) => {
                const isActive = location.pathname === item.href;
                return (
                  <NavItemComponent key={item.name} item={item} isActive={isActive} />
                );
              })}
             <div className="border-t border-border my-2" />
            </div>
          )}
          
          {/* Grouped Navigation */}
          {navigationGroups.map((group) => {
            // Skip admin-only groups for agents
            if (group.adminOnly && !isAdminUser) return null;
            
            return (
             <div key={group.label} className="mb-3">
                {!collapsed && (
                 <div className="px-3 mb-1.5">
                    <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">
                      {group.label}
                    </span>
                  </div>
                )}
                <div className="space-y-0.5">
                  {group.items.map((item) => {
                    const isActive = location.pathname === item.href || 
                      (item.href !== '/dashboard' && location.pathname.startsWith(item.href));
                    
                    return <NavItemComponent key={item.name} item={item} isActive={isActive} />;
                  })}
                </div>
              </div>
            );
          })}
        </nav>

        {/* User Section */}
       <div className="p-2 border-t border-border bg-muted/30 shrink-0">
          <div className={cn(
           "flex items-center gap-2 p-2 rounded-lg bg-background border border-border",
            collapsed ? "justify-center" : ""
          )}>
           <Avatar className="w-7 h-7 ring-2 ring-primary/20 shrink-0">
              <AvatarImage src={user?.avatarUrl} />
              <AvatarFallback className="bg-primary text-primary-foreground text-xs font-semibold">
                {getInitials(user?.fullName || 'U')}
              </AvatarFallback>
            </Avatar>
            {!collapsed && (
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5">
                 <p className="text-xs font-semibold text-foreground truncate">
                    {user?.fullName}
                  </p>
                  {getRoleBadge()}
                </div>
               <p className="text-[10px] text-muted-foreground">
                  {getRoleLabel()}
                </p>
              </div>
            )}
          </div>
          
          {collapsed ? (
            <Tooltip delayDuration={0}>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={handleSignOut}
                 className="w-full mt-1.5 text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                >
                  <LogOut className="w-4 h-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="right">Sign Out</TooltipContent>
            </Tooltip>
          ) : (
            <Button
              variant="ghost"
              onClick={handleSignOut}
             className="w-full mt-1.5 justify-start text-xs text-muted-foreground hover:text-destructive hover:bg-destructive/10"
            >
              <LogOut className="w-4 h-4 mr-2" />
              <span>Sign Out</span>
            </Button>
          )}
        </div>
      </aside>
    </TooltipProvider>
  );
}

export function MobileMenuButton() {
  const { collapsed, setCollapsed, isMobile } = useSidebar();
  
  if (!isMobile) return null;
  
  return (
    <Button
      variant="ghost"
      size="sm"
      onClick={() => setCollapsed(!collapsed)}
      className="md:hidden h-8 w-8 p-0"
    >
      {collapsed ? <Menu className="w-5 h-5" /> : <X className="w-5 h-5" />}
    </Button>
  );
}
