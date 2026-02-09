import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { getCorsHeaders, handleCorsPreflightRequest } from "../_shared/cors.ts";

const WHATSAPP_API_URL = 'https://graph.facebook.com/v18.0';

interface OrderItem {
  productId: string;
  productName: string;
  quantity: number;
  price: number;
}

interface OrderRequest {
  leadId: string;
  phoneNumber: string;
  fromPhoneNumberId: string;
  items: OrderItem[];
  customerName?: string;
  shippingAddress?: string;
  city?: string;
  state?: string;
  postalCode?: string;
  notes?: string;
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

    const body: OrderRequest = await req.json();
    const { 
      leadId, 
      phoneNumber, 
      fromPhoneNumberId, 
      items, 
      customerName, 
      shippingAddress,
      city,
      state,
      postalCode,
      notes 
    } = body;

    if (!leadId || !phoneNumber || !fromPhoneNumberId || !items || items.length === 0) {
      return new Response(
        JSON.stringify({ error: 'Missing required fields: leadId, phoneNumber, fromPhoneNumberId, items' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Verify user has access to this lead
    const { data: lead, error: leadError } = await supabase
      .from('leads')
      .select('id, assigned_agent_id, name, phone_number, phone_number_id')
      .eq('id', leadId)
      .single();

    if (leadError || !lead) {
      return new Response(
        JSON.stringify({ error: 'Lead not found' }),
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
    const isAssignedAgent = lead.assigned_agent_id === userId;

    if (!isAdmin && !isAssignedAgent) {
      return new Response(
        JSON.stringify({ error: 'You do not have permission to send orders to this lead' }),
        { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // STRICT ISOLATION: Validate phone number matches lead's phone_number_id
    if (lead.phone_number_id && lead.phone_number_id !== fromPhoneNumberId) {
      return new Response(
        JSON.stringify({ 
          error: 'Phone number mismatch. This lead belongs to a different phone number context.',
          leadPhoneNumberId: lead.phone_number_id,
          requestedPhoneNumberId: fromPhoneNumberId
        }),
        { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Get payment gateway config
    const { data: config } = await supabase
      .from('whatsapp_config')
      .select('payment_gateway_name, payment_gateway_type')
      .eq('is_active', true)
      .single();

    if (!config?.payment_gateway_name) {
      throw new Error('Payment gateway not configured. Please set up payment gateway in Settings.');
    }

    // Calculate totals
    const subtotal = items.reduce((sum, item) => sum + (item.price * item.quantity), 0);
    const totalAmount = subtotal; // Add tax/shipping if needed

    // Generate unique reference ID
    const referenceId = `ORD-${Date.now()}-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;

    // Build order items for WhatsApp API
    const orderItems = items.map(item => ({
      retailer_id: item.productId,
      name: item.productName,
      amount: {
        value: Math.round(item.price * 100), // Convert to paisa
        offset: 100
      },
      quantity: item.quantity
    }));

    // Build order_details interactive message payload
    const orderDetailsPayload: any = {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: phoneNumber.replace(/\D/g, ''),
      type: 'interactive',
      interactive: {
        type: 'order_details',
        header: {
          type: 'text',
          text: 'Order Confirmation'
        },
        body: {
          text: `Please review your order and complete the payment.${notes ? `\n\nNote: ${notes}` : ''}`
        },
        footer: {
          text: 'Thank you for shopping with us!'
        },
        action: {
          name: 'review_and_pay',
          parameters: {
            reference_id: referenceId,
            type: 'physical-goods',
            payment_settings: [{
              type: 'payment_gateway',
              payment_gateway: {
                type: config.payment_gateway_type || 'razorpay',
                configuration_name: config.payment_gateway_name
              }
            }],
            currency: 'INR',
            total_amount: {
              value: Math.round(totalAmount * 100),
              offset: 100
            },
            order: {
              status: 'pending',
              items: orderItems,
              subtotal: {
                value: Math.round(subtotal * 100),
                offset: 100
              }
            }
          }
        }
      }
    };

    // Add beneficiaries for physical goods if shipping info provided
    if (shippingAddress && postalCode) {
      orderDetailsPayload.interactive.action.parameters.beneficiaries = [{
        name: customerName || lead.name || 'Customer',
        address_line1: shippingAddress,
        address_line2: '',
        city: city || '',
        state: state || '',
        postal_code: postalCode,
        country: 'India'
      }];
    }

    console.log('Sending order_details message:', JSON.stringify(orderDetailsPayload, null, 2));

    // Send order_details message via WhatsApp API
    const response = await fetch(
      `${WHATSAPP_API_URL}/${fromPhoneNumberId}/messages`,
      {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${WHATSAPP_ACCESS_TOKEN}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(orderDetailsPayload),
      }
    );

    const result = await response.json();

    if (!response.ok) {
      console.error('WhatsApp API error:', result);
      throw new Error(result.error?.message || 'Failed to send order details');
    }

    // Create order record in database
    const firstItem = items[0];
    const { data: order, error: orderError } = await supabase
      .from('orders')
      .insert({
        lead_id: leadId,
        phone_number: phoneNumber,
        customer_name: customerName || lead.name,
        product_id: firstItem.productId,
        product_name: items.map(i => i.productName).join(', '),
        product_price: firstItem.price,
        quantity: items.reduce((sum, i) => sum + i.quantity, 0),
        total_amount: totalAmount,
        currency: 'INR',
        payment_status: 'pending',
        order_status: 'created',
        razorpay_order_id: referenceId,
        shipping_address: shippingAddress || null,
        notes: notes || null,
        assigned_agent_id: lead.assigned_agent_id || userId,
        from_phone_number_id: fromPhoneNumberId,
        order_message_id: result.messages?.[0]?.id
      })
      .select()
      .single();

    if (orderError) {
      console.error('Failed to create order:', orderError);
    }

    // Store message in database
    await supabase
      .from('messages')
      .insert({
        lead_id: leadId,
        content: `[Order Request: ${referenceId}] Total: ₹${totalAmount.toFixed(2)} - ${items.map(i => `${i.productName} x${i.quantity}`).join(', ')}`,
        direction: 'outbound',
        sender_id: userId,
        whatsapp_message_id: result.messages?.[0]?.id,
        is_bot_message: false,
        message_type: 'order',
      });

    // Update lead status
    await supabase
      .from('leads')
      .update({ 
        status: 'active', 
        last_message_at: new Date().toISOString() 
      })
      .eq('id', leadId);

    return new Response(
      JSON.stringify({ 
        success: true, 
        messageId: result.messages?.[0]?.id,
        orderId: order?.id,
        referenceId
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (error: unknown) {
    console.error('Error sending order details:', error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    return new Response(
      JSON.stringify({ error: errorMessage }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
