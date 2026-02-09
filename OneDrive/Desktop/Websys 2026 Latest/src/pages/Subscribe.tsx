import { useState } from 'react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Check, Loader2, MessageSquare, AlertTriangle, LogOut, ArrowLeft } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { signOut, signUp, signIn } from '@/lib/auth';

export default function Subscribe() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [searchParams] = useSearchParams();
  const preselectedPlan = searchParams.get('plan');
  const isExpired = searchParams.get('expired') === 'true';
  const { user, refetchUser } = useAuth();
  const { toast } = useToast();
  const [selectedPlan, setSelectedPlan] = useState<string | null>(preselectedPlan);
  const [processing, setProcessing] = useState(false);
  const [signupLoading, setSignupLoading] = useState(false);

  const { data: plans, isLoading } = useQuery({
    queryKey: ['subscription-plans'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('subscription_plans')
        .select('*')
        .eq('is_active', true)
        .order('sort_order');
      if (error) throw error;
      return data;
    }
  });

  const { data: existingSubscription } = useQuery({
    queryKey: ['user-subscription', user?.id],
    queryFn: async () => {
      if (!user?.id) return null;
      const { data, error } = await supabase
        .from('user_subscriptions')
        .select('*, subscription_plans(*)')
        .eq('user_id', user.id)
        .eq('status', 'active')
        .maybeSingle();
      if (error) throw error;
      return data;
    },
    enabled: !!user?.id
  });

  const handleSignUp = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    
    if (!selectedPlan) {
      toast({ 
        title: 'Please select a plan', 
        description: 'You need to select a subscription plan to continue.',
        variant: 'destructive' 
      });
      return;
    }
    
    setSignupLoading(true);
    
    const formData = new FormData(e.currentTarget);
    const email = formData.get('email') as string;
    const password = formData.get('password') as string;
    const fullName = formData.get('fullName') as string;

    try {
      const { user: newUser } = await signUp(email, password, fullName);
      
      if (newUser) {
        // Sign in the user after signup
        await signIn(email, password);
        await refetchUser();
        
        // Now proceed with payment
        toast({ title: 'Account created! Proceeding to payment...' });
        
        // Trigger payment after a short delay
        setTimeout(() => {
          handleSubscribe(selectedPlan);
        }, 500);
      }
    } catch (error: any) {
      toast({ 
        title: 'Sign up failed', 
        description: error.message || 'Please try again.',
        variant: 'destructive' 
      });
    } finally {
      setSignupLoading(false);
    }
  };

  const handleSubscribe = async (planId: string) => {
    const currentUser = user || (await supabase.auth.getUser()).data.user;
    
    if (!currentUser?.id) {
      toast({
        title: 'Please sign up first',
        description: 'Create an account to subscribe.',
        variant: 'destructive'
      });
      return;
    }
    
    setProcessing(true);
    
    try {
      // Call edge function to create Razorpay order
      const { data, error } = await supabase.functions.invoke('create-subscription-order', {
        body: { planId, userId: currentUser.id }
      });

      if (error) throw error;
      
      // Initialize Razorpay checkout
      const options = {
        key: data.razorpayKeyId,
        amount: data.amount,
        currency: data.currency,
        name: 'Innovura',
        description: `Subscription - ${data.planName}`,
        order_id: data.orderId,
        handler: async function (response: any) {
          // Verify payment and activate subscription
          const { error: verifyError } = await supabase.functions.invoke('verify-subscription-payment', {
            body: {
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
              subscriptionId: data.subscriptionId
            }
          });

          if (verifyError) {
            toast({
              title: 'Payment verification failed',
              description: verifyError.message,
              variant: 'destructive'
            });
          } else {
            // Upgrade user to admin role after successful payment
            await supabase.functions.invoke('update-user-role', {
              body: { userId: currentUser.id, newRole: 'admin' }
            });
            
            await refetchUser();
            queryClient.invalidateQueries({ queryKey: ['user-subscription'] });
            
            toast({ title: 'Subscription activated! You are now an Admin.' });
            navigate('/dashboard');
          }
        },
        prefill: {
          email: currentUser.email
        },
        theme: {
          color: '#25D366'
        }
      };

      const razorpay = new (window as any).Razorpay(options);
      razorpay.open();
    } catch (error: any) {
      toast({
        title: 'Failed to create order',
        description: error.message,
        variant: 'destructive'
      });
    } finally {
      setProcessing(false);
    }
  };

  // If user already has active subscription (not expired), redirect to dashboard
  if (existingSubscription && existingSubscription.status === 'active' && 
      (!existingSubscription.expires_at || new Date(existingSubscription.expires_at) > new Date())) {
    navigate('/dashboard');
    return null;
  }

  const handleSignOut = async () => {
    await signOut();
    window.location.href = '/login';
  };

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="border-b">
        <div className="container flex h-16 items-center">
          <Link to="/" className="flex items-center gap-2">
            <MessageSquare className="h-8 w-8 text-primary" />
            <div>
              <span className="text-xl font-bold">WebSys</span>
              <span className="text-xs text-muted-foreground block -mt-1">by Innovura</span>
            </div>
          </Link>
          <div className="ml-auto flex items-center gap-2">
            {!user && (
              <Link to="/login">
                <Button variant="ghost">
                  <ArrowLeft className="h-4 w-4 mr-2" />
                  Back to Login
                </Button>
              </Link>
            )}
            {user && (
              <Button variant="ghost" onClick={handleSignOut}>
                <LogOut className="h-4 w-4 mr-2" />
                Sign Out
              </Button>
            )}
          </div>
        </div>
      </header>

      <div className="container py-8 md:py-16">
        <div className="mx-auto max-w-5xl">
          {isExpired && (
            <Alert variant="destructive" className="mb-8">
              <AlertTriangle className="h-4 w-4" />
              <AlertTitle>Subscription Expired</AlertTitle>
              <AlertDescription>
                Your subscription has expired. Please renew your plan to continue accessing the dashboard.
              </AlertDescription>
            </Alert>
          )}
          
          <div className="text-center mb-8">
            <h1 className="text-3xl font-bold tracking-tight sm:text-4xl mb-4">
              {isExpired ? 'Renew Your Subscription' : user ? 'Choose Your Plan' : 'Get Started with WebSys'}
            </h1>
            <p className="text-lg text-muted-foreground">
              {isExpired 
                ? 'Select a plan to restore your access to the WhatsApp CRM'
                : 'Select a subscription plan and create your admin account'
              }
            </p>
          </div>

          {/* Plans Selection */}
          <div className="grid gap-6 md:grid-cols-3 mb-10">
            {plans?.map((plan, index) => (
              <Card 
                key={plan.id} 
                className={`relative cursor-pointer transition-all ${
                  selectedPlan === plan.id 
                    ? 'border-primary shadow-lg ring-2 ring-primary' 
                    : 'hover:border-primary/50'
                } ${index === 1 ? 'md:scale-105' : ''}`}
                onClick={() => setSelectedPlan(plan.id)}
              >
                {index === 1 && (
                  <Badge className="absolute -top-3 left-1/2 -translate-x-1/2">
                    Most Popular
                  </Badge>
                )}
                <CardHeader className="text-center pb-2">
                  <CardTitle className="text-xl">{plan.name}</CardTitle>
                  <CardDescription className="text-xs">{plan.description}</CardDescription>
                  <div className="mt-3">
                    <span className="text-3xl font-bold">₹{plan.price_monthly}</span>
                    <span className="text-muted-foreground text-sm">/month</span>
                  </div>
                </CardHeader>
                <CardContent className="pb-3">
                  <ul className="space-y-2">
                    {(plan.features as string[])?.slice(0, 4).map((feature, idx) => (
                      <li key={idx} className="flex items-center gap-2">
                        <Check className="h-3.5 w-3.5 text-primary shrink-0" />
                        <span className="text-xs">{feature}</span>
                      </li>
                    ))}
                  </ul>
                </CardContent>
                <CardFooter className="pt-0">
                  <Button 
                    className="w-full" 
                    variant={selectedPlan === plan.id ? 'default' : 'outline'}
                    size="sm"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedPlan(plan.id);
                    }}
                  >
                    {selectedPlan === plan.id ? 'Selected' : 'Select Plan'}
                  </Button>
                </CardFooter>
              </Card>
            ))}
          </div>

          {/* Signup/Payment Form */}
          {!user ? (
            <Card className="max-w-md mx-auto">
              <CardHeader className="text-center">
                <CardTitle>Create Admin Account</CardTitle>
                <CardDescription>
                  Sign up to subscribe and become an Admin
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleSignUp} className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="fullName">Full Name</Label>
                    <Input id="fullName" name="fullName" required placeholder="John Doe" />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="email">Email</Label>
                    <Input id="email" name="email" type="email" required placeholder="you@example.com" />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="password">Password</Label>
                    <Input id="password" name="password" type="password" minLength={6} required placeholder="••••••••" />
                  </div>
                  <Button type="submit" className="w-full" disabled={signupLoading || !selectedPlan}>
                    {signupLoading && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
                    {selectedPlan ? 'Create Account & Subscribe' : 'Select a Plan First'}
                  </Button>
                </form>
                
                <div className="mt-4 text-center text-sm text-muted-foreground">
                  Already have an account?{' '}
                  <Link to="/login" className="text-primary hover:underline">
                    Sign in
                  </Link>
                </div>
              </CardContent>
            </Card>
          ) : (
            <div className="text-center">
              <Button 
                size="lg"
                disabled={processing || !selectedPlan}
                onClick={() => selectedPlan && handleSubscribe(selectedPlan)}
              >
                {processing && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
                {selectedPlan ? 'Proceed to Payment' : 'Select a Plan First'}
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
