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

    // Validate authorization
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

    // Check admin role
    const { data: roleData } = await supabase
      .from('user_roles')
      .select('role')
      .eq('user_id', userData.user.id)
      .single();

    if (roleData?.role !== 'admin') {
      return new Response(
        JSON.stringify({ error: 'Admin access required' }),
        { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const { phoneNumberId, wabaId } = await req.json();

    if (!phoneNumberId || !wabaId) {
      return new Response(
        JSON.stringify({ error: 'Phone Number ID and WABA ID are required' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Fetch phone number details from Meta API
    const response = await fetch(
      `${WHATSAPP_API_URL}/${phoneNumberId}?fields=id,display_phone_number,verified_name,quality_rating,code_verification_status`,
      {
        headers: {
          'Authorization': `Bearer ${WHATSAPP_ACCESS_TOKEN}`,
        },
      }
    );

    const result = await response.json();

    if (!response.ok) {
      console.error('Meta API error:', result);
      throw new Error(result.error?.message || 'Failed to verify phone number');
    }

    const isVerified = result.code_verification_status === 'VERIFIED' || 
                       result.verified_name !== undefined;

    // Store phone number in database
    const { error: upsertError } = await supabase
      .from('phone_numbers')
      .upsert({
        phone_number_id: result.id,
        display_phone_number: result.display_phone_number,
        verified_name: result.verified_name || null,
        quality_rating: result.quality_rating || null,
        is_verified: isVerified,
        is_active: true,
        waba_id: wabaId,
      }, { 
        onConflict: 'phone_number_id' 
      });

    if (upsertError) {
      throw new Error('Failed to store phone number: ' + upsertError.message);
    }

    return new Response(
      JSON.stringify({ 
        success: true, 
        phone: {
          id: result.id,
          display_phone_number: result.display_phone_number,
          verified_name: result.verified_name,
          is_verified: isVerified,
        }
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (error: unknown) {
    console.error('Error verifying phone number:', error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    return new Response(
      JSON.stringify({ error: errorMessage }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
