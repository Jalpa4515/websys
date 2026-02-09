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
      console.error('Auth error:', authError);
      return new Response(
        JSON.stringify({ error: 'Unauthorized' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const userId = user.id;

    // Check if user is admin
    const { data: roleData } = await supabase
      .from('user_roles')
      .select('role')
      .eq('user_id', userId)
      .single();

    if (roleData?.role !== 'admin') {
      return new Response(
        JSON.stringify({ error: 'Only admins can send messages to new contacts' }),
        { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const { 
      contactName, 
      phoneNumber, 
      templateName, 
      language, 
      components, 
      fromPhoneNumberId 
    } = await req.json();

    if (!contactName || !phoneNumber || !templateName || !language || !fromPhoneNumberId) {
      return new Response(
        JSON.stringify({ error: 'Missing required fields: contactName, phoneNumber, templateName, language, fromPhoneNumberId' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Normalize phone number (remove non-digits)
    const normalizedPhone = phoneNumber.replace(/\D/g, '');

    // Check if contact already exists
    const { data: existingContact } = await supabase
      .from('contacts')
      .select('id, lead_id')
      .eq('phone_number', normalizedPhone)
      .eq('phone_number_id', fromPhoneNumberId)
      .maybeSingle();

    let leadId: string;
    let contactId: string;

    if (existingContact) {
      // Reuse existing contact
      contactId = existingContact.id;
      
      if (existingContact.lead_id) {
        // Contact already has a lead
        leadId = existingContact.lead_id;
      } else {
        // Create a lead for existing contact
        const { data: newLead, error: leadError } = await supabase
          .from('leads')
          .insert({
            phone_number: normalizedPhone,
            phone_number_id: fromPhoneNumberId,
            name: contactName,
            status: 'new',
            chatbot_enabled: false,
            handoff_to_human: false,
            last_message_at: new Date().toISOString(),
          })
          .select('id')
          .single();

        if (leadError) {
          throw new Error(`Failed to create lead: ${leadError.message}`);
        }

        leadId = newLead.id;

        // Link contact to lead
        await supabase
          .from('contacts')
          .update({ lead_id: leadId })
          .eq('id', contactId);
      }
    } else {
      // Create new lead first
      const { data: newLead, error: leadError } = await supabase
        .from('leads')
        .insert({
          phone_number: normalizedPhone,
          phone_number_id: fromPhoneNumberId,
          name: contactName,
          status: 'new',
          chatbot_enabled: false,
          handoff_to_human: false,
          last_message_at: new Date().toISOString(),
        })
        .select('id')
        .single();

      if (leadError) {
        throw new Error(`Failed to create lead: ${leadError.message}`);
      }

      leadId = newLead.id;

      // Create new contact (the trigger will sync from lead, but we create manually with source)
      const { data: newContact, error: contactError } = await supabase
        .from('contacts')
        .insert({
          phone_number: normalizedPhone,
          phone_number_id: fromPhoneNumberId,
          name: contactName,
          source: 'manual',
          lead_id: leadId,
          created_by: userId,
        })
        .select('id')
        .single();

      if (contactError) {
        // Contact might already exist from trigger, try to fetch it
        const { data: syncedContact } = await supabase
          .from('contacts')
          .select('id')
          .eq('phone_number', normalizedPhone)
          .eq('phone_number_id', fromPhoneNumberId)
          .single();
        
        contactId = syncedContact?.id || '';
      } else {
        contactId = newContact.id;
      }
    }

    // Use the provided phone number ID
    const phoneNumberId = fromPhoneNumberId;

    // Build template message payload
    const messagePayload: any = {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: normalizedPhone,
      type: 'template',
      template: {
        name: templateName,
        language: {
          code: language,
        },
      },
    };

    // Add components if provided
    if (components && Array.isArray(components) && components.length > 0) {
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

    // Handle Flow templates
    if (!messagePayload.template.components) {
      const { data: tplRow } = await supabase
        .from('whatsapp_templates')
        .select('components')
        .eq('name', templateName)
        .eq('language', language)
        .limit(1)
        .maybeSingle();

      if (tplRow?.components) {
        const tplComponents = tplRow.components as any[];
        const buttonsComponent = Array.isArray(tplComponents)
          ? tplComponents.find((c: any) => c?.type === 'BUTTONS')
          : null;

        const buttons = buttonsComponent?.buttons;
        if (Array.isArray(buttons)) {
          const flowButtonIndexes: number[] = [];
          buttons.forEach((btn: any, idx: number) => {
            if (btn?.type === 'FLOW') flowButtonIndexes.push(idx);
          });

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

    // Build message content for storage
    let messageContent = `[Template: ${templateName}]`;
    if (messagePayload.__lovable_flow_token) {
      messageContent += ` [flow_token:${messagePayload.__lovable_flow_token}]`;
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

    // Update lead last_message_at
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
        leadId,
        contactId,
        isNewContact: !existingContact,
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (error: unknown) {
    console.error('Error sending message to contact:', error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    return new Response(
      JSON.stringify({ error: errorMessage }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
