import { Toaster } from "@/components/ui/toaster";
import Landing from "./pages/Landing";
import Subscribe from "./pages/Subscribe";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider } from "@/contexts/AuthContext";
import { PhoneNumberProvider } from "@/contexts/PhoneNumberContext";
import { SidebarProvider } from "@/contexts/SidebarContext";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import Login from "./pages/Login";
import SelectCategory from "./pages/SelectCategory";
import Dashboard from "./pages/Dashboard";
import Leads from "./pages/Leads";
import Users from "./pages/Users";
import Chatbot from "./pages/Chatbot";
import Settings from "./pages/Settings";
import AgentProfile from "./pages/AgentProfile";
import Orders from "./pages/Orders";
import Catalog from "./pages/Catalog";
import Campaigns from "./pages/Campaigns";
import Templates from "./pages/Templates";
import PhoneNumbers from "./pages/PhoneNumbers";
import Payments from "./pages/Payments";
import Contacts from "./pages/Contacts";
import NotFound from "./pages/NotFound";
import SubscriptionPlans from "./pages/SubscriptionPlans";

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <AuthProvider>
      <PhoneNumberProvider>
       <SidebarProvider>
         <TooltipProvider>
           <Toaster />
           <Sonner />
           <BrowserRouter>
             <Routes>
              <Route path="/" element={<Landing />} />
              <Route 
                path="/subscribe" 
                element={<Subscribe />} 
              />
              <Route path="/login" element={<Login />} />
              <Route 
                path="/select-category" 
                element={
                  <ProtectedRoute skipSubscriptionCheck agentAllowed>
                    <SelectCategory />
                  </ProtectedRoute>
                } 
              />
              <Route 
                path="/dashboard" 
                element={
                  <ProtectedRoute requiredRole="admin">
                    <Dashboard />
                  </ProtectedRoute>
                } 
              />
              {/* Leads - accessible by all authenticated users */}
              <Route 
                path="/leads" 
                element={
                  <ProtectedRoute agentAllowed>
                    <Leads />
                  </ProtectedRoute>
                } 
              />
              <Route 
                path="/leads/:leadId" 
                element={
                  <ProtectedRoute agentAllowed>
                    <Leads />
                  </ProtectedRoute>
                } 
              />
              {/* Orders - accessible by all authenticated users */}
              <Route 
                path="/orders" 
                element={
                  <ProtectedRoute agentAllowed>
                    <Orders />
                  </ProtectedRoute>
                } 
              />
              {/* Agent Profile - for agents to edit their profile */}
              <Route 
                path="/profile" 
                element={
                  <ProtectedRoute agentAllowed>
                    <AgentProfile />
                  </ProtectedRoute>
                } 
              />
              {/* Admin-only routes */}
              <Route 
                path="/phone-numbers" 
                element={
                  <ProtectedRoute requiredRole="admin">
                    <PhoneNumbers />
                  </ProtectedRoute>
                } 
              />
              <Route 
                path="/catalog" 
                element={
                  <ProtectedRoute requiredRole="admin">
                    <Catalog />
                  </ProtectedRoute>
                } 
              />
              <Route 
                path="/campaigns" 
                element={
                  <ProtectedRoute requiredRole="admin">
                    <Campaigns />
                  </ProtectedRoute>
                } 
              />
              <Route 
                path="/templates" 
                element={
                  <ProtectedRoute requiredRole="admin">
                    <Templates />
                  </ProtectedRoute>
                } 
              />
              <Route 
                path="/users" 
                element={
                  <ProtectedRoute requiredRole="admin">
                    <Users />
                  </ProtectedRoute>
                } 
              />
              <Route 
                path="/chatbot" 
                element={
                  <ProtectedRoute requiredRole="admin">
                    <Chatbot />
                  </ProtectedRoute>
                } 
              />
              <Route 
                path="/contacts" 
                element={
                  <ProtectedRoute requiredRole="admin">
                    <Contacts />
                  </ProtectedRoute>
                } 
              />
              <Route 
                path="/payments" 
                element={
                  <ProtectedRoute requiredRole="admin">
                    <Payments />
                  </ProtectedRoute>
                } 
              />
              <Route 
                path="/settings" 
                element={
                  <ProtectedRoute requiredRole="admin">
                    <Settings />
                  </ProtectedRoute>
                } 
              />
              <Route 
                path="/subscription-plans" 
                element={
                  <ProtectedRoute superAdminOnly>
                    <SubscriptionPlans />
                  </ProtectedRoute>
                } 
              />
               {/* Redirect old routes */}
               <Route path="/inbox" element={<Navigate to="/leads" replace />} />
               <Route path="/inbox/:leadId" element={<Navigate to="/leads" replace />} />
               <Route path="/analytics" element={<Navigate to="/dashboard" replace />} />
               <Route path="*" element={<NotFound />} />
             </Routes>
           </BrowserRouter>
         </TooltipProvider>
       </SidebarProvider>
      </PhoneNumberProvider>
    </AuthProvider>
  </QueryClientProvider>
);

export default App;
