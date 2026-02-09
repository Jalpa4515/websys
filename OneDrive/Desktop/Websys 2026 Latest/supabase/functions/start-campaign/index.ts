import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { getCorsHeaders, handleCorsPreflightRequest } from "../_shared/cors.ts";

serve(async (req) => {
  const corsHeaders = getCorsHeaders(req);
  
  if (req.method === 'OPTIONS') {
    return handleCorsPreflightRequest(req);
  }

  try {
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
        JSON.stringify({ error: 'Only admins can start campaigns' }),
        { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const { campaignId } = await req.json();

    if (!campaignId) {
      return new Response(
        JSON.stringify({ error: 'Missing campaignId' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Get campaign with scheduled_at
    const { data: campaign, error: campaignError } = await supabase
      .from('marketing_campaigns')
      .select('id, name, status, started_at, scheduled_at, phone_number_id')
      .eq('id', campaignId)
      .single();

    if (campaignError || !campaign) {
      return new Response(
        JSON.stringify({ error: 'Campaign not found' }),
        { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    if (campaign.started_at) {
      return new Response(
        JSON.stringify({ error: 'Campaign has already been started' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    if (!campaign.phone_number_id) {
      return new Response(
        JSON.stringify({ error: 'Campaign has no phone number assigned. Phone number isolation is required.' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Validate campaign has steps configured
    const { data: steps, error: stepsError } = await supabase
      .from('campaign_steps')
      .select('id, step_number, template_id')
      .eq('campaign_id', campaignId)
      .order('step_number');

    if (stepsError || !steps || steps.length === 0) {
      return new Response(
        JSON.stringify({ error: 'Campaign has no steps configured' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Get all active enrollments at step 0
    const { data: enrollments, error: enrollError } = await supabase
      .from('campaign_enrollments')
      .select('id, lead_id')
      .eq('campaign_id', campaignId)
      .eq('status', 'active')
      .eq('current_step', 0);

    if (enrollError) {
      throw enrollError;
    }

    const now = new Date().toISOString();
    
    // Determine when first message should be sent
    // If scheduled_at is set and in the future, use it; otherwise use now
    let firstMessageAt: string;
    if (campaign.scheduled_at) {
      const scheduledDate = new Date(campaign.scheduled_at);
      const nowDate = new Date();
      // Use scheduled time if it's in the future, otherwise use now
      firstMessageAt = scheduledDate > nowDate ? campaign.scheduled_at : now;
    } else {
      // No schedule set - first message will be sent at next cron run
      firstMessageAt = now;
    }

    // Update campaign to active status (NO messages sent here!)
    await supabase
      .from('marketing_campaigns')
      .update({ 
        status: 'active',
        started_at: now
      })
      .eq('id', campaignId);

    // Update all enrollments to have next_message_at set to the scheduled time
    // The cron job will pick these up when the time is reached
    if (enrollments && enrollments.length > 0) {
      const enrollmentIds = enrollments.map(e => e.id);
      
      await supabase
        .from('campaign_enrollments')
        .update({
          next_message_at: firstMessageAt
        })
        .in('id', enrollmentIds);
    }

    const enrollmentCount = enrollments?.length || 0;
    const scheduledMessage = campaign.scheduled_at 
      ? `Messages will be sent at scheduled time: ${new Date(campaign.scheduled_at).toLocaleString()}`
      : `Messages will be sent at next scheduled check`;

    return new Response(
      JSON.stringify({ 
        success: true, 
        message: `Campaign activated! ${enrollmentCount} leads enrolled. ${scheduledMessage}`,
        enrolled: enrollmentCount,
        scheduledAt: firstMessageAt
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (error: unknown) {
    console.error('Error starting campaign:', error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    return new Response(
      JSON.stringify({ error: errorMessage }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
