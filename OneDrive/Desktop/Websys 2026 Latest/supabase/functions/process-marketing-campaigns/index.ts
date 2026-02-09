import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const WHATSAPP_API_URL = 'https://graph.facebook.com/v18.0';

// Helper function to build template components with parameters
function buildTemplateComponents(template: any, leadName: string | null): any[] {
  const templateComponents: any[] = [];
  const components = template.components || [];
  
  const headerComp = components.find((c: any) => c.type === 'HEADER');
  if (headerComp && headerComp.format === 'TEXT' && headerComp.text?.includes('{{')) {
    const headerVarCount = (headerComp.text.match(/\{\{\d+\}\}/g) || []).length;
    if (headerVarCount > 0) {
      const headerParams = [];
      for (let i = 0; i < headerVarCount; i++) {
        headerParams.push({ type: 'text', text: i === 0 ? (leadName || '-') : '-' });
      }
      templateComponents.push({ type: 'header', parameters: headerParams });
    }
  }
  
  const bodyComp = components.find((c: any) => c.type === 'BODY');
  if (bodyComp && bodyComp.text?.includes('{{')) {
    const bodyVarCount = (bodyComp.text.match(/\{\{\d+\}\}/g) || []).length;
    if (bodyVarCount > 0) {
      const bodyParams = [];
      for (let i = 0; i < bodyVarCount; i++) {
        bodyParams.push({ type: 'text', text: '-' });
      }
      templateComponents.push({ type: 'body', parameters: bodyParams });
    }
  }
  
  return templateComponents;
}

// Helper function to send WhatsApp template message
async function sendTemplateMessage(
  phoneNumberId: string,
  recipientPhone: string,
  template: any,
  leadName: string | null,
  accessToken: string
): Promise<{ success: boolean; messageId?: string; error?: any }> {
  const templateComponents = buildTemplateComponents(template, leadName);
  
  const messagePayload: any = {
    messaging_product: 'whatsapp',
    recipient_type: 'individual',
    to: recipientPhone.replace(/\D/g, ''),
    type: 'template',
    template: {
      name: template.name,
      language: { code: template.language },
      ...(templateComponents.length > 0 && { components: templateComponents }),
    },
  };

  const response = await fetch(
    `${WHATSAPP_API_URL}/${phoneNumberId}/messages`,
    {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(messagePayload),
    }
  );

  const result = await response.json();
  
  if (!response.ok) {
    return { success: false, error: result };
  }
  
  return { success: true, messageId: result.messages?.[0]?.id };
}

// Helper to calculate next step's message time based on campaign scheduled_at
function calculateNextMessageTime(
  campaignScheduledAt: string | null,
  delayDays: number
): string {
  const baseDate = campaignScheduledAt ? new Date(campaignScheduledAt) : new Date();
  baseDate.setDate(baseDate.getDate() + delayDays);
  return baseDate.toISOString();
}

serve(async (req) => {
  try {
    const WHATSAPP_ACCESS_TOKEN = Deno.env.get('WHATSAPP_ACCESS_TOKEN');
    if (!WHATSAPP_ACCESS_TOKEN) {
      throw new Error('WHATSAPP_ACCESS_TOKEN is not configured');
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    const now = new Date().toISOString();

    // Find all enrollments that are due for their message (including step 0 = first message)
    const { data: dueEnrollments, error: enrollError } = await supabase
      .from('campaign_enrollments')
      .select(`
        id,
        campaign_id,
        lead_id,
        current_step,
        leads:lead_id (
          phone_number,
          name,
          assigned_agent_id
        ),
        marketing_campaigns:campaign_id (
          id,
          name,
          status,
          assign_to_all_agents,
          phone_number_id,
          scheduled_at
        )
      `)
      .eq('status', 'active')
      .lte('next_message_at', now);

    if (enrollError) {
      console.error('Error fetching due enrollments:', enrollError);
      throw enrollError;
    }

    if (!dueEnrollments || dueEnrollments.length === 0) {
      console.log('No enrollments due for processing');
      return new Response(
        JSON.stringify({ success: true, processed: 0 }),
        { headers: { 'Content-Type': 'application/json' } }
      );
    }

    console.log(`Found ${dueEnrollments.length} enrollments due for processing`);

    let processed = 0;
    let errors = 0;

    for (const enrollment of dueEnrollments) {
      try {
        const campaign = enrollment.marketing_campaigns as any;
        if (!campaign) {
          console.error(`Campaign not found for enrollment ${enrollment.id}`);
          continue;
        }

        // Skip if campaign is not active
        if (campaign.status !== 'active') {
          if (campaign.status === 'paused') {
            console.log(`Campaign ${campaign.id} is paused, skipping enrollment ${enrollment.id}`);
            continue;
          }
          // If archived, stop the enrollment
          await supabase
            .from('campaign_enrollments')
            .update({
              status: 'stopped',
              stopped_reason: 'Campaign archived'
            })
            .eq('id', enrollment.id);
          continue;
        }

        const lead = enrollment.leads as any;
        if (!lead) {
          console.error(`Lead not found for enrollment ${enrollment.id}`);
          continue;
        }

        const phoneNumberId = campaign.phone_number_id;
        if (!phoneNumberId) {
          console.error(`No phone number for campaign ${campaign.id}`);
          continue;
        }

        // Check agent assignment
        if (!campaign.assign_to_all_agents && lead.assigned_agent_id) {
          const { data: agentAssignment } = await supabase
            .from('campaign_agent_assignments')
            .select('id')
            .eq('campaign_id', enrollment.campaign_id)
            .eq('agent_id', lead.assigned_agent_id)
            .maybeSingle();

          if (!agentAssignment) {
            await supabase
              .from('campaign_enrollments')
              .update({
                status: 'stopped',
                stopped_reason: 'Lead agent not assigned to this campaign'
              })
              .eq('id', enrollment.id);
            continue;
          }
        }

        // Determine which step to send
        // current_step = 0 means first message (step 1)
        // current_step = 1 means send step 2, etc.
        const targetStepNumber = enrollment.current_step + 1;

        // Get the step configuration
        const { data: stepData, error: stepError } = await supabase
          .from('campaign_steps')
          .select(`
            id,
            step_number,
            delay_days,
            template_id,
            whatsapp_templates:template_id (
              id,
              name,
              language,
              status,
              components
            )
          `)
          .eq('campaign_id', enrollment.campaign_id)
          .eq('step_number', targetStepNumber)
          .single();

        if (stepError || !stepData) {
          // No more steps, mark as completed
          await supabase
            .from('campaign_enrollments')
            .update({
              status: 'completed',
              completed_at: now,
              next_message_at: null
            })
            .eq('id', enrollment.id);
          processed++;
          continue;
        }

        // Get A/B templates for this step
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
              status,
              components
            )
          `)
          .eq('step_id', stepData.id);

        // Get templates already used for this enrollment + step
        const { data: usedTemplates } = await supabase
          .from('campaign_step_template_usage')
          .select('template_id')
          .eq('enrollment_id', enrollment.id)
          .eq('step_number', targetStepNumber);

        const usedTemplateIds = new Set((usedTemplates || []).map(u => u.template_id));

        // Determine which template to use
        let selectedTemplate: any = null;
        let selectedStepTemplateId: string | null = null;

        if (stepTemplates && stepTemplates.length > 0) {
          const availableTemplates = stepTemplates.filter(
            st => !usedTemplateIds.has(st.template_id) && 
                  (st.whatsapp_templates as any)?.status === 'APPROVED'
          );

          if (availableTemplates.length > 0) {
            const randomIndex = Math.floor(Math.random() * availableTemplates.length);
            const chosen = availableTemplates[randomIndex];
            selectedTemplate = chosen.whatsapp_templates;
            selectedStepTemplateId = chosen.id;
          }
        }

        // Fallback to default step template
        if (!selectedTemplate) {
          const defaultTemplate = stepData.whatsapp_templates as any;
          if (defaultTemplate && defaultTemplate.status === 'APPROVED' && !usedTemplateIds.has(defaultTemplate.id)) {
            selectedTemplate = defaultTemplate;
          }
        }

        if (!selectedTemplate) {
          console.error(`No available template for step ${targetStepNumber} in campaign ${enrollment.campaign_id}`);
          await supabase
            .from('campaign_enrollments')
            .update({
              status: 'stopped',
              stopped_reason: 'No available templates'
            })
            .eq('id', enrollment.id);
          continue;
        }

        // Send the message
        const sendResult = await sendTemplateMessage(
          phoneNumberId,
          lead.phone_number,
          selectedTemplate,
          lead.name,
          WHATSAPP_ACCESS_TOKEN
        );

        if (!sendResult.success) {
          console.error('WhatsApp API error:', sendResult.error);
          
          const errorCode = sendResult.error?.error?.code;
          if (errorCode === 131026 || errorCode === 131049 || errorCode === 131047) {
            await supabase
              .from('campaign_enrollments')
              .update({
                status: 'opted_out',
                stopped_reason: 'User blocked or opted out'
              })
              .eq('id', enrollment.id);
            continue;
          }
          
          errors++;
          continue;
        }

        // Track template usage
        await supabase
          .from('campaign_step_template_usage')
          .insert({
            enrollment_id: enrollment.id,
            step_number: targetStepNumber,
            template_id: selectedTemplate.id,
            delivery_status: 'sent'
          });

        // Update A/B template sent count
        if (selectedStepTemplateId) {
          const { data: currentCount } = await supabase
            .from('campaign_step_templates')
            .select('sent_count')
            .eq('id', selectedStepTemplateId)
            .single();
          
          if (currentCount) {
            await supabase
              .from('campaign_step_templates')
              .update({ sent_count: currentCount.sent_count + 1 })
              .eq('id', selectedStepTemplateId);
          }
        }

        // Get total steps for message content
        const { count: totalSteps } = await supabase
          .from('campaign_steps')
          .select('*', { count: 'exact', head: true })
          .eq('campaign_id', enrollment.campaign_id);

        // Store message
        const messageContent = `[Campaign: ${campaign.name}] [Template: ${selectedTemplate.name}] Step ${targetStepNumber}/${totalSteps || 3}`;
        
        await supabase
          .from('messages')
          .insert({
            lead_id: enrollment.lead_id,
            content: messageContent,
            direction: 'outbound',
            sender_id: null,
            whatsapp_message_id: sendResult.messageId,
            is_bot_message: true,
            message_type: 'template',
            template_name: selectedTemplate.name,
          });

        // Update lead last_message_at
        await supabase
          .from('leads')
          .update({ last_message_at: now })
          .eq('id', enrollment.lead_id);

        // Calculate next message time based on next step's delay_days from campaign scheduled_at
        const { data: nextStepData } = await supabase
          .from('campaign_steps')
          .select('delay_days')
          .eq('campaign_id', enrollment.campaign_id)
          .eq('step_number', targetStepNumber + 1)
          .single();

        let nextMessageAt: string | null = null;
        if (nextStepData) {
          // Next message time = campaign.scheduled_at + next step's delay_days
          nextMessageAt = calculateNextMessageTime(
            campaign.scheduled_at,
            nextStepData.delay_days
          );
        }

        // Update enrollment
        const updateData: any = {
          current_step: targetStepNumber,
          last_message_sent_at: now,
          next_message_at: nextMessageAt,
        };

        // Check if this was the last step
        const { count: remainingSteps } = await supabase
          .from('campaign_steps')
          .select('*', { count: 'exact', head: true })
          .eq('campaign_id', enrollment.campaign_id)
          .gt('step_number', targetStepNumber);

        if (!remainingSteps || remainingSteps === 0) {
          updateData.status = 'completed';
          updateData.completed_at = now;
          updateData.next_message_at = null;
        }

        await supabase
          .from('campaign_enrollments')
          .update(updateData)
          .eq('id', enrollment.id);

        processed++;
        console.log(`Processed enrollment ${enrollment.id}, sent step ${targetStepNumber}`);
      } catch (err) {
        console.error(`Error processing enrollment ${enrollment.id}:`, err);
        errors++;
      }
    }

    console.log(`Processed ${processed} enrollments, ${errors} errors`);

    return new Response(
      JSON.stringify({ success: true, processed, errors }),
      { headers: { 'Content-Type': 'application/json' } }
    );
  } catch (error: unknown) {
    console.error('Error processing marketing campaigns:', error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    return new Response(
      JSON.stringify({ error: errorMessage }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    );
  }
});
