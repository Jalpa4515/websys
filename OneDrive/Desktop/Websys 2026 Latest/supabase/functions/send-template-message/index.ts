import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { getCorsHeaders, handleCorsPreflightRequest } from "../_shared/cors.ts";

const WHATSAPP_API_URL = 'https://graph.facebook.com/v18.0';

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

    const { leadId, phoneNumber, templateName, language, components, fromPhoneNumberId } = await req.json();

    if (!leadId || !phoneNumber || !templateName || !language || !fromPhoneNumberId) {
      return new Response(
        JSON.stringify({ error: 'Missing required fields: leadId, phoneNumber, templateName, language, fromPhoneNumberId' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Verify user has access to this lead
    const { data: lead, error: leadError } = await supabase
      .from('leads')
      .select('id, assigned_agent_id, phone_number_id')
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

    // Build template message payload
    const messagePayload: any = {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: phoneNumber.replace(/\D/g, ''),
      type: 'template',
      template: {
        name: templateName,
        language: {
          code: language,
        },
      },
    };

    // Add components only if provided and valid (for template variables)
    if (components && Array.isArray(components) && components.length > 0) {
      // Validate each component has required structure
      const validComponents = components.filter((comp: any) => 
        comp && 
        comp.type && 
        comp.parameters && 
        Array.isArray(comp.parameters) && 
        comp.parameters.length > 0
      );
      
      if (validComponents.length > 0) {
        messagePayload.template.components = validComponents;
      }
    }

    // Check template for special button types that require parameters
    if (!messagePayload.template.components) {
      const { data: tplRow, error: tplError } = await supabase
        .from('whatsapp_templates')
        .select('components, category')
        .eq('name', templateName)
        .eq('language', language)
        .limit(1)
        .maybeSingle();

      if (!tplError && tplRow?.components) {
        const tplComponents = tplRow.components as any[];
        const buttonsComponent = Array.isArray(tplComponents)
          ? tplComponents.find((c: any) => c?.type === 'BUTTONS')
          : null;

        const buttons = buttonsComponent?.buttons;
        if (Array.isArray(buttons)) {
          const flowButtonIndexes: number[] = [];
          const mpmButtonIndexes: number[] = [];
          
          buttons.forEach((btn: any, idx: number) => {
            if (btn?.type === 'FLOW') flowButtonIndexes.push(idx);
            if (btn?.type === 'CATALOG' || btn?.type === 'MPM') mpmButtonIndexes.push(idx);
          });

          // MPM/Catalog templates require product data which we don't have
          if (mpmButtonIndexes.length > 0) {
            throw new Error('Catalog/Multi-Product templates require product selection and cannot be sent directly. Please use a different template or send from Meta Business Suite.');
          }

          // Handle Flow buttons
          if (flowButtonIndexes.length > 0) {
            const flowToken = crypto.randomUUID();
            messagePayload.template.components = flowButtonIndexes.map((idx) => ({
              type: 'button',
              sub_type: 'flow',
              index: String(idx),
              parameters: [
                {
                  type: 'action',
                  action: {
                    flow_token: flowToken,
                  },
                },
              ],
            }));
            messagePayload.__lovable_flow_token = flowToken;
          }
        }
      }
    }

    // Send template message via WhatsApp API
    const response = await fetch(
      `${WHATSAPP_API_URL}/${phoneNumberId}/messages`,
      {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${WHATSAPP_ACCESS_TOKEN}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(messagePayload),
      }
    );

    const result = await response.json();

    if (!response.ok) {
      console.error('WhatsApp API error:', result);
      throw new Error(result.error?.message || 'Failed to send template message');
    }

    // Build a readable message content for storage
    let messageContent = `[Template: ${templateName}]`;
    if (messagePayload.__lovable_flow_token) {
      messageContent += ` [flow_token:${messagePayload.__lovable_flow_token}]`;
      // Don't send internal field to Meta
      delete messagePayload.__lovable_flow_token;
    }
    
    // Store message in database
    const { error: insertError } = await supabase
      .from('messages')
      .insert({
        lead_id: leadId,
        content: messageContent,
        direction: 'outbound',
        sender_id: userId,
        whatsapp_message_id: result.messages?.[0]?.id,
        is_bot_message: false,
        message_type: 'template',
        template_name: templateName,
      });

    if (insertError) {
      console.error('Failed to store message:', insertError);
    }

    // Update lead status and last_message_at
    await supabase
      .from('leads')
      .update({ 
        status: 'active', 
        last_message_at: new Date().toISOString() 
      })
      .eq('id', leadId);

    return new Response(
      JSON.stringify({ success: true, messageId: result.messages?.[0]?.id }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (error: unknown) {
    console.error('Error sending template message:', error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    return new Response(
      JSON.stringify({ error: errorMessage }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
