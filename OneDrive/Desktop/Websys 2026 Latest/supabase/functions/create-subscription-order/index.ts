 import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
 import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
 import { getCorsHeaders, handleCorsPreflightRequest } from "../_shared/cors.ts";
 
 serve(async (req) => {
   if (req.method === 'OPTIONS') {
     return handleCorsPreflightRequest(req);
   }
 
   try {
     const { planId, userId } = await req.json();
 
     if (!planId || !userId) {
       throw new Error('Missing required fields');
     }
 
     const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
     const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
     const razorpayKeyId = Deno.env.get('RAZORPAY_KEY_ID');
     const razorpayKeySecret = Deno.env.get('RAZORPAY_KEY_SECRET');
 
     if (!razorpayKeyId || !razorpayKeySecret) {
       throw new Error('Razorpay credentials not configured');
     }
 
     const supabase = createClient(supabaseUrl, supabaseKey);
 
     // Get plan details
     const { data: plan, error: planError } = await supabase
       .from('subscription_plans')
       .select('*')
       .eq('id', planId)
       .single();
 
     if (planError || !plan) {
       throw new Error('Plan not found');
     }
 
     // Create Razorpay order
     const orderResponse = await fetch('https://api.razorpay.com/v1/orders', {
       method: 'POST',
       headers: {
         'Content-Type': 'application/json',
         'Authorization': `Basic ${btoa(`${razorpayKeyId}:${razorpayKeySecret}`)}`
       },
       body: JSON.stringify({
         amount: Math.round(plan.price_monthly * 100), // Convert to paise
         currency: plan.currency || 'INR',
         receipt: `sub_${Date.now()}`,
         notes: {
           plan_id: planId,
           user_id: userId
         }
       })
     });
 
     if (!orderResponse.ok) {
       const errorData = await orderResponse.text();
       console.error('Razorpay order creation failed:', errorData);
       throw new Error('Failed to create Razorpay order');
     }
 
     const orderData = await orderResponse.json();
 
     // Create pending subscription record
     const expiresAt = new Date();
     expiresAt.setMonth(expiresAt.getMonth() + 1);
 
     const { data: subscription, error: subError } = await supabase
       .from('user_subscriptions')
       .insert({
         user_id: userId,
         plan_id: planId,
         status: 'pending',
         razorpay_subscription_id: orderData.id
       })
       .select()
       .single();
 
     if (subError) {
       console.error('Subscription creation error:', subError);
       throw new Error('Failed to create subscription record');
     }
 
     return new Response(
       JSON.stringify({
         orderId: orderData.id,
         amount: orderData.amount,
         currency: orderData.currency,
         razorpayKeyId,
         planName: plan.name,
         subscriptionId: subscription.id
       }),
       {
         headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
         status: 200
       }
     );
   } catch (error) {
     console.error('Error:', error);
     const errorMessage = error instanceof Error ? error.message : 'Unknown error';
     return new Response(
       JSON.stringify({ error: errorMessage }),
       {
         headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
         status: 400
       }
     );
   }
 });