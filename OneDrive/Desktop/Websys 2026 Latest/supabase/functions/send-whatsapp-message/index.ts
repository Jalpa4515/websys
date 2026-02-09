import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { getCorsHeaders, handleCorsPreflightRequest } from "../_shared/cors.ts";

const WHATSAPP_API_URL = 'https://graph.facebook.com/v18.0';

serve(async (req) => {
  const corsHeaders = getCorsHeaders(req);
  
  // Handle CORS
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

    // Get authorization header
    const authHeader = req.headers.get('Authorization');
    if (!authHeader?.startsWith('Bearer ')) {
      return new Response(
        JSON.stringify({ error: 'Unauthorized' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Validate user token
    const token = authHeader.replace('Bearer ', '');
    const { data: { user }, error: authError } = await supabase.auth.getUser(token);
    if (authError || !user) {
      return new Response(
        JSON.stringify({ error: 'Unauthorized' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const userId = user.id;

    const { leadId, phoneNumber, message, fromPhoneNumberId } = await req.json();

    if (!leadId || !phoneNumber || !message) {
      return new Response(
        JSON.stringify({ error: 'Missing required fields: leadId, phoneNumber, message' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // STRICT PHONE NUMBER ISOLATION: Require fromPhoneNumberId
    if (!fromPhoneNumberId) {
      return new Response(
        JSON.stringify({ error: 'Missing fromPhoneNumberId - phone number context is required for isolation' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Check if user has access to this lead
    const { data: lead, error: leadError } = await supabase
      .from('leads')
      .select('id, assigned_agent_id, last_message_at, phone_number_id')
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
        JSON.stringify({ error: 'You do not have permission to message this lead' }),
        { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Check 24-hour window - get last inbound message
    const { data: lastInboundMessage } = await supabase
      .from('messages')
      .select('created_at')
      .eq('lead_id', leadId)
      .eq('direction', 'inbound')
      .order('created_at', { ascending: false })
      .limit(1)
      .single();

    const now = new Date();
    const lastInboundTime = lastInboundMessage?.created_at 
      ? new Date(lastInboundMessage.created_at) 
      : null;
    
    // Check if outside 24-hour window
    const isOutside24Hours = !lastInboundTime || 
      (now.getTime() - lastInboundTime.getTime()) > 24 * 60 * 60 * 1000;

    if (isOutside24Hours) {
      return new Response(
        JSON.stringify({ 
          error: 'Outside 24-hour messaging window. Please use a template message instead.',
          requiresTemplate: true,
          lastInboundMessage: lastInboundTime?.toISOString() || null
        }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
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

    // Use the provided phone number ID (already validated)
    const phoneNumberId = fromPhoneNumberId;

    // Send message via WhatsApp API
    const response = await fetch(
      `${WHATSAPP_API_URL}/${phoneNumberId}/messages`,
      {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${WHATSAPP_ACCESS_TOKEN}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to: phoneNumber.replace(/\D/g, ''),
          type: 'text',
          text: { body: message },
        }),
      }
    );

    const result = await response.json();

    if (!response.ok) {
      console.error('WhatsApp API error:', result);
      throw new Error(result.error?.message || 'Failed to send WhatsApp message');
    }

    // Store message in database
    const { error: insertError } = await supabase
      .from('messages')
      .insert({
        lead_id: leadId,
        content: message,
        direction: 'outbound',
        sender_id: userId,
        whatsapp_message_id: result.messages?.[0]?.id,
        is_bot_message: false,
        message_type: 'text',
      });

    if (insertError) {
      console.error('Failed to store message:', insertError);
    }

    // Update lead status and last_message_at
    await supabase
      .from('leads')
      .update({ 
        status: 'active', 
         last_message_at: new Date().toISOString(),
         // Human takeover: when agent sends message, disable chatbot for this lead
         chatbot_enabled: false,
         handoff_to_human: true
      })
      .eq('id', leadId);

     // Mark chatbot state as complete to prevent further auto-responses
     await supabase
       .from('lead_chatbot_state')
       .update({ is_complete: true })
       .eq('lead_id', leadId);
 
    return new Response(
      JSON.stringify({ success: true, messageId: result.messages?.[0]?.id }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (error: unknown) {
    console.error('Error sending WhatsApp message:', error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    return new Response(
      JSON.stringify({ error: errorMessage }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
