import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { getCorsHeaders, handleCorsPreflightRequest } from "../_shared/cors.ts";

const WHATSAPP_API_URL = 'https://graph.facebook.com/v18.0';

type OrderStatus = 'processing' | 'shipped' | 'delivered' | 'cancelled';

interface OrderStatusRequest {
  orderId: string;
  status: OrderStatus;
  description?: string;
}

serve(async (req) => {
  const corsHeaders = getCorsHeaders(req);
  
  if (req.method === 'OPTIONS') {
    return handleCorsPreflightRequest(req);
  }

  try {
    const WHATSAPP_ACCESS_TOKEN = Deno.env.get('WHATSAPP_ACCESS_TOKEN');
    if (!WHATSAPP_ACCESS_TOKEN) {
      throw new Error('WHATSAPP_ACCESS_TOKEN is not configured');
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    // Validate user token
    const authHeader = req.headers.get('Authorization');
    if (!authHeader?.startsWith('Bearer ')) {
      return new Response(
        JSON.stringify({ error: 'Unauthorized' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const token = authHeader.replace('Bearer ', '');
    const { data: { user }, error: authError } = await supabase.auth.getUser(token);
    if (authError || !user) {
      return new Response(
        JSON.stringify({ error: 'Unauthorized' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const userId = user.id;

    const body: OrderStatusRequest = await req.json();
    const { orderId, status, description } = body;

    if (!orderId || !status) {
      return new Response(
        JSON.stringify({ error: 'Missing required fields: orderId, status' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Get order details
    const { data: order, error: orderError } = await supabase
      .from('orders')
      .select('*, leads(assigned_agent_id)')
      .eq('id', orderId)
      .single();

    if (orderError || !order) {
      return new Response(
        JSON.stringify({ error: 'Order not found' }),
        { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Check if user is admin or assigned agent
    const { data: roleData } = await supabase
      .from('user_roles')
      .select('role')
      .eq('user_id', userId)
      .single();

    const isAdmin = roleData?.role === 'admin';
    const isAssignedAgent = order.assigned_agent_id === userId;

    if (!isAdmin && !isAssignedAgent) {
      return new Response(
        JSON.stringify({ error: 'You do not have permission to update this order' }),
        { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Status description mapping
    const statusDescriptions: Record<OrderStatus, string> = {
      processing: description || 'Your order is being processed.',
      shipped: description || 'Your order has been shipped and is on the way!',
      delivered: description || 'Your order has been delivered. Thank you!',
      cancelled: description || 'Your order has been cancelled.'
    };

    // Build order_status message payload
    const orderStatusPayload = {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: order.phone_number.replace(/\D/g, ''),
      type: 'interactive',
      interactive: {
        type: 'order_status',
        body: {
          text: statusDescriptions[status]
        },
        action: {
          name: 'review_order',
          parameters: {
            reference_id: order.razorpay_order_id,
            order: {
              status: status,
              description: statusDescriptions[status]
            }
          }
        }
      }
    };

    // Send order_status message via WhatsApp API
    const response = await fetch(
      `${WHATSAPP_API_URL}/${order.from_phone_number_id}/messages`,
      {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${WHATSAPP_ACCESS_TOKEN}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(orderStatusPayload),
      }
    );

    const result = await response.json();

    if (!response.ok) {
      console.error('WhatsApp API error:', result);
      throw new Error(result.error?.message || 'Failed to send order status');
    }

    // Update order status in database
    await supabase
      .from('orders')
      .update({ 
        order_status: status,
        updated_at: new Date().toISOString()
      })
      .eq('id', orderId);

    // Store message in database
    if (order.lead_id) {
      await supabase
        .from('messages')
        .insert({
          lead_id: order.lead_id,
          content: `[Order Status Update: ${order.razorpay_order_id}] Status: ${status} - ${statusDescriptions[status]}`,
          direction: 'outbound',
          sender_id: userId,
          whatsapp_message_id: result.messages?.[0]?.id,
          is_bot_message: false,
          message_type: 'order_status',
        });
    }

    return new Response(
      JSON.stringify({ 
        success: true, 
        messageId: result.messages?.[0]?.id 
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (error: unknown) {
    console.error('Error sending order status:', error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    return new Response(
      JSON.stringify({ error: errorMessage }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
