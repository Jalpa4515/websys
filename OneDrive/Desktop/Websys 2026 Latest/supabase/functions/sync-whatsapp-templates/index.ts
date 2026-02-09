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
        JSON.stringify({ error: 'Only admins can sync templates' }),
        { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Get phoneNumberId from request body (selected phone in UI)
    let phoneNumberId: string | null = null;
    try {
      const body = await req.json();
      phoneNumberId = body?.phoneNumberId || null;
    } catch {
      // No body sent
    }

    // Get WhatsApp config including WABA ID
    const { data: config } = await supabase
      .from('whatsapp_config')
      .select('phone_number_id, waba_id')
      .eq('is_active', true)
      .single();

    if (!config?.waba_id) {
      throw new Error('WhatsApp Business Account ID (WABA ID) is not configured. Please add it in Settings.');
    }

    // Use provided phone number or fall back to config
    const targetPhoneNumberId = phoneNumberId || config.phone_number_id;
    if (!targetPhoneNumberId) {
      throw new Error('No phone number selected for sync');
    }

    console.log(`Using WABA ID: ${config.waba_id}, Phone Number ID: ${targetPhoneNumberId}`);

    // Fetch message templates from WABA
    const templatesResponse = await fetch(
      `${WHATSAPP_API_URL}/${config.waba_id}/message_templates?limit=100`,
      {
        headers: {
          'Authorization': `Bearer ${WHATSAPP_ACCESS_TOKEN}`,
        },
      }
    );

    if (!templatesResponse.ok) {
      const error = await templatesResponse.json();
      throw new Error(`Failed to fetch templates: ${JSON.stringify(error)}`);
    }

    const templatesData = await templatesResponse.json();
    const templates = templatesData.data || [];

    console.log(`Fetched ${templates.length} templates from Meta`);

    // Sync templates to database (only APPROVED ones)
    const approvedTemplates = templates.filter((t: any) => t.status === 'APPROVED');
    
    for (const template of approvedTemplates) {
      const { error: upsertError } = await supabase
        .from('whatsapp_templates')
        .upsert({
          template_id: template.id,
          name: template.name,
          language: template.language,
          status: template.status,
          category: template.category,
          components: template.components,
          phone_number_id: targetPhoneNumberId, // Use the selected phone number
          updated_at: new Date().toISOString(),
        }, {
          onConflict: 'template_id',
        });

      if (upsertError) {
        console.error(`Error syncing template ${template.name}:`, upsertError);
      }
    }

    // Remove templates that are no longer approved (using safe array parameter)
    const templateIds: string[] = approvedTemplates.map((t: any) => String(t.id));
    if (templateIds.length > 0) {
      // Get all current template IDs
      const { data: allTemplates } = await supabase
        .from('whatsapp_templates')
        .select('template_id');
      
      if (allTemplates && allTemplates.length > 0) {
        // Find templates that should be deleted (not in approved list)
        const idsToDelete = allTemplates
          .map((t: { template_id: string }) => t.template_id)
          .filter((id: string) => !templateIds.includes(id));
        
        if (idsToDelete.length > 0) {
          await supabase
            .from('whatsapp_templates')
            .delete()
            .in('template_id', idsToDelete);
        }
      }
    }

    return new Response(
      JSON.stringify({ 
        success: true, 
        synced: approvedTemplates.length,
        message: `Synced ${approvedTemplates.length} approved templates` 
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (error: unknown) {
    console.error('Error syncing templates:', error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    return new Response(
      JSON.stringify({ error: errorMessage }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
