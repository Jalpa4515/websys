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

    // Check if user is admin
    const { data: roleData } = await supabase
      .from('user_roles')
      .select('role')
      .eq('user_id', user.id)
      .single();

    if (roleData?.role !== 'admin') {
      return new Response(
        JSON.stringify({ error: 'Only admins can sync flows' }),
        { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Get WhatsApp config including WABA ID
    const { data: config } = await supabase
      .from('whatsapp_config')
      .select('phone_number_id, waba_id')
      .eq('is_active', true)
      .single();

    if (!config?.phone_number_id) {
      throw new Error('WhatsApp is not configured');
    }

    if (!config?.waba_id) {
      throw new Error('WhatsApp Business Account ID (WABA ID) is not configured. Please add it in Settings.');
    }

    console.log(`Using WABA ID: ${config.waba_id}`);

    // Fetch flows from WABA
    const flowsResponse = await fetch(
      `${WHATSAPP_API_URL}/${config.waba_id}/flows?fields=id,name,status,categories`,
      {
        headers: {
          'Authorization': `Bearer ${WHATSAPP_ACCESS_TOKEN}`,
        },
      }
    );

    if (!flowsResponse.ok) {
      const error = await flowsResponse.json();
      throw new Error(`Failed to fetch flows: ${JSON.stringify(error)}`);
    }

    const flowsData = await flowsResponse.json();
    const flows = flowsData.data || [];

    console.log(`Fetched ${flows.length} flows from Meta`);

    // Sync flows to database (only PUBLISHED ones)
    const publishedFlows = flows.filter((f: any) => f.status === 'PUBLISHED');
    
    for (const flow of publishedFlows) {
      const { error: upsertError } = await supabase
        .from('whatsapp_flows')
        .upsert({
          flow_id: flow.id,
          name: flow.name,
          status: flow.status,
          categories: flow.categories,
          updated_at: new Date().toISOString(),
        }, {
          onConflict: 'flow_id',
        });

      if (upsertError) {
        console.error(`Error syncing flow ${flow.name}:`, upsertError);
      }
    }

    return new Response(
      JSON.stringify({ 
        success: true, 
        synced: publishedFlows.length,
        message: `Synced ${publishedFlows.length} published flows` 
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (error: unknown) {
    console.error('Error syncing flows:', error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    return new Response(
      JSON.stringify({ error: errorMessage }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
