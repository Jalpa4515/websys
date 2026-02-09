 import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
 import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
 import { getCorsHeaders, handleCorsPreflightRequest } from "../_shared/cors.ts";
 
 serve(async (req) => {
   if (req.method === 'OPTIONS') {
     return handleCorsPreflightRequest(req);
   }
 
   try {
     const { razorpay_order_id, razorpay_payment_id, razorpay_signature, subscriptionId } = await req.json();
 
     if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature || !subscriptionId) {
       throw new Error('Missing required fields');
     }
 
     const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
     const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
     const razorpayKeySecret = Deno.env.get('RAZORPAY_KEY_SECRET');
 
     if (!razorpayKeySecret) {
       throw new Error('Razorpay credentials not configured');
     }
 
     // Verify signature using Web Crypto API
     const encoder = new TextEncoder();
     const data = encoder.encode(`${razorpay_order_id}|${razorpay_payment_id}`);
     const keyData = encoder.encode(razorpayKeySecret);
     
     const cryptoKey = await crypto.subtle.importKey(
       'raw',
       keyData,
       { name: 'HMAC', hash: 'SHA-256' },
       false,
       ['sign']
     );
     
     const signature = await crypto.subtle.sign('HMAC', cryptoKey, data);
     const generatedSignature = Array.from(new Uint8Array(signature))
       .map(b => b.toString(16).padStart(2, '0'))
       .join('');
 
     if (generatedSignature !== razorpay_signature) {
       throw new Error('Invalid payment signature');
     }
 
     const supabase = createClient(supabaseUrl, supabaseKey);
 
     // Calculate expiry date (1 month from now)
     const startedAt = new Date();
     const expiresAt = new Date();
     expiresAt.setMonth(expiresAt.getMonth() + 1);
 
     // Update subscription to active
     const { error: updateError } = await supabase
       .from('user_subscriptions')
       .update({
         status: 'active',
         razorpay_payment_id,
         started_at: startedAt.toISOString(),
         expires_at: expiresAt.toISOString()
       })
       .eq('id', subscriptionId);
 
     if (updateError) {
       console.error('Subscription update error:', updateError);
       throw new Error('Failed to activate subscription');
     }
 
      // Get the user_id from the subscription to upgrade their role to admin
      const { data: subscriptionData } = await supabase
        .from('user_subscriptions')
        .select('user_id')
        .eq('id', subscriptionId)
        .single();

      if (subscriptionData?.user_id) {
        // Upgrade user to admin role upon subscription
        const { error: roleError } = await supabase
          .from('user_roles')
          .update({ role: 'admin' })
          .eq('user_id', subscriptionData.user_id);

        if (roleError) {
          console.error('Role upgrade error:', roleError);
          // Don't throw - subscription is still valid, just log the error
        } else {
          console.log(`User ${subscriptionData.user_id} upgraded to admin role`);
        }
      }

     return new Response(
       JSON.stringify({ success: true }),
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