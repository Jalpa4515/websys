import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { getCorsHeaders, handleCorsPreflightRequest } from "../_shared/cors.ts";

const WHATSAPP_API_URL = 'https://graph.facebook.com/v18.0';

// Send first campaign message to a single lead (when added to already-started campaign)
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
    const { data: userData, error: authError } = await supabase.auth.getUser(token);
    if (authError || !userData?.user) {
      return new Response(
        JSON.stringify({ error: 'Unauthorized' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const userId = userData.user.id;

    // Check admin role
    const { data: roleData } = await supabase
      .from('user_roles')
      .select('role')
      .eq('user_id', userId)
      .single();

    if (roleData?.role !== 'admin') {
      return new Response(
        JSON.stringify({ error: 'Only admins can manage campaign messages' }),
        { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const { enrollmentIds } = await req.json();

    if (!enrollmentIds || !Array.isArray(enrollmentIds) || enrollmentIds.length === 0) {
      return new Response(
        JSON.stringify({ error: 'Missing enrollmentIds array' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Get verified phone number
    const { data: phoneData } = await supabase
      .from('phone_numbers')
      .select('phone_number_id')
      .eq('is_verified', true)
      .eq('is_active', true)
      .limit(1)
      .single();

    if (!phoneData) {
      return new Response(
        JSON.stringify({ error: 'No verified phone number available' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const phoneNumberId = phoneData.phone_number_id;

    // Process each enrollment
    let sent = 0;
    let errors = 0;
    const now = new Date().toISOString();

    for (const enrollmentId of enrollmentIds) {
      try {
        // Get enrollment with campaign and lead info
        const { data: enrollment, error: enrollError } = await supabase
          .from('campaign_enrollments')
          .select(`
            id,
            campaign_id,
            lead_id,
            current_step,
            status,
            marketing_campaigns:campaign_id (
              id,
              name,
              status,
              started_at
            ),
            leads:lead_id (
              id,
              phone_number,
              name
            )
          `)
          .eq('id', enrollmentId)
          .single();

        if (enrollError || !enrollment) {
          console.error(`Enrollment ${enrollmentId} not found`);
          errors++;
          continue;
        }

        const campaign = enrollment.marketing_campaigns as any;
        const lead = enrollment.leads as any;

        // Only send if campaign has been started and enrollment is active at step 0
        if (!campaign?.started_at || enrollment.status !== 'active' || enrollment.current_step !== 0) {
          continue;
        }

        // Get step 1 template
        const { data: stepData } = await supabase
          .from('campaign_steps')
          .select(`
            id,
            whatsapp_templates:template_id (
              id,
              name,
              language,
              status
            )
          `)
          .eq('campaign_id', enrollment.campaign_id)
          .eq('step_number', 1)
          .single();

        if (!stepData) {
          errors++;
          continue;
        }

        // Get A/B templates
        const { data: stepTemplates } = await supabase
          .from('campaign_step_templates')
          .select(`
            id,
            template_id,
            sent_count,
            whatsapp_templates:template_id (
              id,
              name,
              language,
              status
            )
          `)
          .eq('step_id', stepData.id);

        // Collect available templates
        const availableTemplates: any[] = [];
        if (stepTemplates && stepTemplates.length > 0) {
          stepTemplates.forEach(st => {
            const template = st.whatsapp_templates as any;
            if (template?.status === 'APPROVED') {
              availableTemplates.push({
                stepTemplateId: st.id,
                template: template,
                sentCount: st.sent_count
              });
            }
          });
        }

        if (availableTemplates.length === 0) {
          const defaultTemplate = stepData.whatsapp_templates as any;
          if (defaultTemplate?.status === 'APPROVED') {
            availableTemplates.push({
              stepTemplateId: null,
              template: defaultTemplate,
              sentCount: 0
            });
          }
        }

        if (availableTemplates.length === 0) {
          errors++;
          continue;
        }

        // Random A/B selection
        const randomIndex = Math.floor(Math.random() * availableTemplates.length);
        const selected = availableTemplates[randomIndex];
        const template = selected.template;

        // Build message payload
        const messagePayload: any = {
          messaging_product: 'whatsapp',
          recipient_type: 'individual',
          to: lead.phone_number.replace(/\D/g, ''),
          type: 'template',
          template: {
            name: template.name,
            language: {
              code: template.language,
            },
          },
        };

        // Send via WhatsApp API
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
          console.error(`WhatsApp API error for enrollment ${enrollmentId}:`, result);
          
          const errorCode = result.error?.code;
          if (errorCode === 131026 || errorCode === 131049 || errorCode === 131047) {
            await supabase
              .from('campaign_enrollments')
              .update({
                status: 'opted_out',
                stopped_reason: 'User blocked or opted out'
              })
              .eq('id', enrollmentId);
          }
          errors++;
          continue;
        }

        // Track template usage
        await supabase
          .from('campaign_step_template_usage')
          .insert({
            enrollment_id: enrollmentId,
            step_number: 1,
            template_id: template.id,
            delivery_status: 'sent'
          });

        // Update A/B template sent count
        if (selected.stepTemplateId) {
          await supabase
            .from('campaign_step_templates')
            .update({ sent_count: selected.sentCount + 1 })
            .eq('id', selected.stepTemplateId);
        }

        // Store message
        const messageContent = `[Campaign: ${campaign.name}] [Template: ${template.name}] Step 1/3`;
        await supabase
          .from('messages')
          .insert({
            lead_id: lead.id,
            content: messageContent,
            direction: 'outbound',
            sender_id: null,
            whatsapp_message_id: result.messages?.[0]?.id,
            is_bot_message: true,
            message_type: 'template',
            template_name: template.name,
          });

        // Update lead
        await supabase
          .from('leads')
          .update({ last_message_at: now })
          .eq('id', lead.id);

        // Calculate next message time
        const { data: nextStepData } = await supabase
          .from('campaign_steps')
          .select('delay_days')
          .eq('campaign_id', enrollment.campaign_id)
          .eq('step_number', 2)
          .single();

        let nextMessageAt: string | null = null;
        if (nextStepData) {
          const nextDate = new Date();
          nextDate.setDate(nextDate.getDate() + nextStepData.delay_days);
          nextMessageAt = nextDate.toISOString();
        }

        // Update enrollment
        await supabase
          .from('campaign_enrollments')
          .update({
            current_step: 1,
            last_message_sent_at: now,
            next_message_at: nextMessageAt
          })
          .eq('id', enrollmentId);

        sent++;
      } catch (err) {
        console.error(`Error processing enrollment ${enrollmentId}:`, err);
        errors++;
      }
    }

    return new Response(
      JSON.stringify({ success: true, sent, errors }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (error: unknown) {
    console.error('Error sending campaign messages:', error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    return new Response(
      JSON.stringify({ error: errorMessage }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
