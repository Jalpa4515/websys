import { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { useSubscription } from '@/hooks/useSubscription';
import { Loader2 } from 'lucide-react';

interface ProtectedRouteProps {
  children: ReactNode;
  requiredRole?: 'admin' | 'agent';
  skipSubscriptionCheck?: boolean;
  superAdminOnly?: boolean;
  agentAllowed?: boolean;
}

// Routes that agents can access
const AGENT_ALLOWED_ROUTES = [
  '/leads',
  '/orders',
  '/profile'
];

// Routes that only admin/super admin can access
const ADMIN_ONLY_ROUTES = [
  '/dashboard',
  '/users', 
  '/chatbot', 
  '/settings', 
  '/phone-numbers', 
  '/catalog', 
  '/campaigns', 
  '/templates', 
  '/contacts', 
  '/payments'
];

export function ProtectedRoute({ 
  children, 
  requiredRole, 
  skipSubscriptionCheck = false, 
  superAdminOnly = false,
  agentAllowed = false 
}: ProtectedRouteProps) {
  const { user, loading, isAdmin, isAgent } = useAuth();
  const location = useLocation();
  const { hasActiveSubscription, isExpired, isLoading: subscriptionLoading, isSuperAdmin } = useSubscription();

  if (loading || subscriptionLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  // Super admin only routes (like subscription plan management)
  if (superAdminOnly && !isSuperAdmin) {
    return <Navigate to="/dashboard" replace />;
  }

  // Agents don't need subscription check - they are created by admins
  const isAgentUser = isAgent && !isAdmin;
  
  // Check subscription (skip for subscription page itself and for agents)
  if (!skipSubscriptionCheck && !isAgentUser) {
    // Expired subscription → redirect to subscribe with expired flag
    if (isExpired) {
      return <Navigate to="/subscribe?expired=true" replace />;
    }
    // No subscription → redirect to subscribe
    if (!hasActiveSubscription) {
      return <Navigate to="/subscribe" replace />;
    }
  }

  // Agent category check - redirect agents without category to select one
  // Skip this check on the select-category and profile pages
  if (isAgentUser && !user.category && 
      location.pathname !== '/select-category' && 
      location.pathname !== '/profile') {
    return <Navigate to="/select-category" replace />;
  }

  // Role-based access control
  if (requiredRole === 'admin' && !isAdmin && !isSuperAdmin) {
    // Agents trying to access admin-only pages get redirected to leads
    return <Navigate to="/leads" replace />;
  }

  // Agent-specific routing logic - STRICT enforcement
  if (isAgentUser) {
    // Agents should go to leads page, not dashboard
    if (location.pathname === '/dashboard') {
      return <Navigate to="/leads" replace />;
    }
    
    // Check if current path is in admin-only routes
    const isAdminOnlyRoute = ADMIN_ONLY_ROUTES.some(route => 
      location.pathname === route || location.pathname.startsWith(route + '/')
    );
    
    // Check if current path is allowed for agents
    const isAgentAllowedRoute = AGENT_ALLOWED_ROUTES.some(route => 
      location.pathname === route || location.pathname.startsWith(route + '/')
    );
    
    // If trying to access admin-only route, redirect to leads
    if (isAdminOnlyRoute && !agentAllowed) {
      return <Navigate to="/leads" replace />;
    }
    
    // Extra safety: if not explicitly allowed, redirect
    if (!isAgentAllowedRoute && !agentAllowed) {
      return <Navigate to="/leads" replace />;
    }
  }

  return <>{children}</>;
}
