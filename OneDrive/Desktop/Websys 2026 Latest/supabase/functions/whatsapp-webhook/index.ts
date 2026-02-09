import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

// Webhook endpoint does NOT need CORS - it only accepts requests from Meta's servers
const WHATSAPP_API_URL = 'https://graph.facebook.com/v18.0';

serve(async (req) => {
  const url = new URL(req.url);
  
  // Handle webhook verification (GET request from Meta)
  if (req.method === 'GET') {
    const mode = url.searchParams.get('hub.mode');
    const token = url.searchParams.get('hub.verify_token');
    const challenge = url.searchParams.get('hub.challenge');

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    // Get verify token from config
    const { data: config } = await supabase
      .from('whatsapp_config')
      .select('webhook_verify_token')
      .eq('is_active', true)
      .single();

    if (mode === 'subscribe' && token === config?.webhook_verify_token) {
      console.log('Webhook verified successfully');
      return new Response(challenge, { status: 200 });
    }

    return new Response('Forbidden', { status: 403 });
  }

  // Reject OPTIONS requests - browsers should not be calling this endpoint
  if (req.method === 'OPTIONS') {
    return new Response('Method not allowed', { status: 405 });
  }

  // Handle incoming messages (POST request)
  if (req.method === 'POST') {
    try {
      const WHATSAPP_ACCESS_TOKEN = Deno.env.get('WHATSAPP_ACCESS_TOKEN');
      const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
      const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
      const supabase = createClient(supabaseUrl, supabaseServiceKey);

      const body = await req.json();
      console.log('Webhook received:', JSON.stringify(body));

      // Process each entry
      const entries = body.entry || [];
      
      for (const entry of entries) {
        const changes = entry.changes || [];
        
        for (const change of changes) {
          const value = change.value;
          
          // Handle payment status updates
          if (change.field === 'messages' && value.statuses) {
            for (const status of value.statuses) {
              if (status.type === 'payment') {
                await handlePaymentStatus(supabase, status);
              }
            }
          }
          
          if (change.field !== 'messages') continue;
          
          const messages = value.messages || [];
          
          // Extract the phone_number_id from the metadata (this is the receiving WhatsApp Business phone)
          const receivingPhoneNumberId = value.metadata?.phone_number_id || null;
          console.log('Receiving phone_number_id:', receivingPhoneNumberId);

           // phone_number_id is required for strict isolation
           if (!receivingPhoneNumberId) {
             console.error('Missing receiving phone_number_id in webhook payload; skipping message processing');
             continue;
           }

          for (const message of messages) {
            const from = message.from;
            const messageId = message.id;
            const contactName = value.contacts?.[0]?.profile?.name || null;
            const messageType = message.type;

            // Handle different message types
            let messageText = '';
            let flowResponseData = null;

            if (messageType === 'text') {
              messageText = message.text?.body || '';
            } else if (messageType === 'interactive') {
              // Handle interactive message responses (including flows)
              const interactiveType = message.interactive?.type;
              
              if (interactiveType === 'nfm_reply') {
                // This is a Flow response
                flowResponseData = message.interactive.nfm_reply?.response_json;
                const flowBody = message.interactive.nfm_reply?.body;
                messageText = `[Flow Response] ${flowBody || 'Completed'}`;
              } else if (interactiveType === 'button_reply') {
                messageText = message.interactive.button_reply?.title || '';
              } else if (interactiveType === 'list_reply') {
                messageText = message.interactive.list_reply?.title || '';
              }
            } else if (messageType === 'button') {
              messageText = message.button?.text || '';
            } else if (messageType === 'image') {
              messageText = '[Image received]';
            } else if (messageType === 'document') {
              messageText = `[Document: ${message.document?.filename || 'file'}]`;
            } else if (messageType === 'audio') {
              messageText = '[Audio message received]';
            } else if (messageType === 'video') {
              messageText = '[Video received]';
            } else if (messageType === 'location') {
              messageText = `[Location: ${message.location?.latitude}, ${message.location?.longitude}]`;
            } else {
              messageText = `[${messageType} message received]`;
            }

            console.log(`Message from ${from}: ${messageText}`);

            // Find or create lead
            let { data: lead } = await supabase
              .from('leads')
              .select('*')
              .eq('phone_number', from)
              .eq('phone_number_id', receivingPhoneNumberId)
              .maybeSingle();

            const isNewLead = !lead;
            let wasClosedLead = false;

            if (!lead) {
              // Create new lead without assignment (will be assigned after category selection)
              const { data: newLead, error: createError } = await supabase
                .from('leads')
                .insert({
                  phone_number: from,
                  phone_number_id: receivingPhoneNumberId, // Set the receiving phone number for isolation
                  name: contactName,
                  status: 'new',
                  assigned_agent_id: null, // Don't auto-assign yet
                  chatbot_enabled: true,
                  handoff_to_human: false,
                })
                .select()
                .single();

              if (createError) {
                console.error('Error creating lead:', createError);
                continue;
              }
              
              lead = newLead;
              
              // Create chatbot state for new lead
              await supabase
                .from('lead_chatbot_state')
                .insert({
                  lead_id: lead.id,
                  current_step: 0,
                  is_complete: false,
                  responses: [],
                });
            } else {
              // Check if lead was closed - reactivate it
              if (lead.status === 'closed') {
                wasClosedLead = true;
                console.log(`Reactivating closed lead ${lead.id}`);
                
                await supabase
                  .from('leads')
                  .update({ 
                    status: 'active',
                    last_message_at: new Date().toISOString(),
                    name: contactName || lead.name,
                    // Update phone_number_id if missing (migration for old leads)
                    ...(receivingPhoneNumberId && !lead.phone_number_id ? { phone_number_id: receivingPhoneNumberId } : {})
                  })
                  .eq('id', lead.id);

                // Notify the assigned agent about lead reactivation
                if (lead.assigned_agent_id) {
                  await supabase
                    .from('notifications')
                    .insert({
                      user_id: lead.assigned_agent_id,
                      title: 'Lead Reactivated',
                      message: `${contactName || from} sent a new message. Lead has been reopened.`,
                      lead_id: lead.id,
                      phone_number_id: receivingPhoneNumberId,
                    });
                }
              } else {
                // Just update last message time and phone_number_id if missing
                await supabase
                  .from('leads')
                  .update({ 
                    last_message_at: new Date().toISOString(),
                    name: contactName || lead.name,
                    // Update phone_number_id if missing (migration for old leads)
                    ...(receivingPhoneNumberId && !lead.phone_number_id ? { phone_number_id: receivingPhoneNumberId } : {})
                  })
                  .eq('id', lead.id);
              }
            }

            // Store incoming message
            await supabase
              .from('messages')
              .insert({
                lead_id: lead.id,
                content: messageText,
                direction: 'inbound',
                whatsapp_message_id: messageId,
                is_bot_message: false,
                message_type: messageType === 'interactive' ? 'flow_response' : messageType,
              });

            // Store flow response if applicable
            if (flowResponseData) {
              let parsedResponse = {};
              try {
                parsedResponse = JSON.parse(flowResponseData);
              } catch (e) {
                parsedResponse = { raw: flowResponseData };
              }

              await supabase
                .from('flow_responses')
                .insert({
                  lead_id: lead.id,
                  flow_id: 'unknown',
                  response_data: parsedResponse,
                });

              if (lead.assigned_agent_id) {
                await supabase
                  .from('notifications')
                  .insert({
                    user_id: lead.assigned_agent_id,
                    title: 'Flow Response Received',
                    message: `${contactName || from} completed a flow`,
                    lead_id: lead.id,
                    phone_number_id: receivingPhoneNumberId,
                  });
              }
            }

            // CHATBOT AUTO-TRIGGER LOGIC
            // Process chatbot for ANY message type if chatbot is enabled and not handed off
            if (lead.chatbot_enabled && !lead.handoff_to_human) {
              // STRICT ISOLATION: Load chatbot settings for this specific phone number
              const { data: chatbotSettings } = await supabase
                .from('chatbot_settings')
                .select('*')
                .eq('phone_number_id', receivingPhoneNumberId)
                .maybeSingle();

              // Check for handoff keywords in text messages
              if (messageType === 'text' && chatbotSettings?.handoff_keywords) {
                const lowerMessage = messageText.toLowerCase();
                const needsHandoff = chatbotSettings.handoff_keywords.some((keyword: string) => 
                  lowerMessage.includes(keyword.toLowerCase())
                );

                if (needsHandoff) {
                  await handleHumanHandoff(supabase, lead, from, contactName, WHATSAPP_ACCESS_TOKEN, receivingPhoneNumberId);
                  continue;
                }
              }

              // Auto-trigger chatbot Q/A flow for ALL messages
              if (chatbotSettings?.auto_reply_enabled !== false) {
                // STRICT ISOLATION: Pass receivingPhoneNumberId for responses
                await handleChatbotFlow(supabase, lead, from, messageText, WHATSAPP_ACCESS_TOKEN, isNewLead, receivingPhoneNumberId);
              }
            }
          }
        }
      }

      return new Response(
        JSON.stringify({ success: true }),
        { headers: { 'Content-Type': 'application/json' } }
      );
    } catch (error: unknown) {
      console.error('Webhook error:', error);
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      return new Response(
        JSON.stringify({ error: errorMessage }),
        { status: 500, headers: { 'Content-Type': 'application/json' } }
      );
    }
  }

  return new Response('Method not allowed', { status: 405 });
});

async function handleHumanHandoff(supabase: any, lead: any, from: string, contactName: string | null, accessToken: string | undefined, phoneNumberId: string | null) {
  await supabase
    .from('leads')
    .update({ 
      handoff_to_human: true,
      chatbot_enabled: false 
    })
    .eq('id', lead.id);

  // Mark chatbot state as complete to prevent further auto-responses
  await supabase
    .from('lead_chatbot_state')
    .update({ is_complete: true })
    .eq('lead_id', lead.id);

  if (lead.assigned_agent_id) {
    await supabase
      .from('notifications')
      .insert({
        user_id: lead.assigned_agent_id,
        title: 'Human Handoff Requested',
        message: `${contactName || from} is requesting to speak with a human agent`,
        lead_id: lead.id,
        phone_number_id: phoneNumberId,
      });
  }

  if (accessToken) {
    // STRICT ISOLATION: Use the passed phoneNumberId directly
    if (phoneNumberId) {
      await sendWhatsAppMessage(
        phoneNumberId,
        accessToken,
        from,
        "I'm connecting you with a human agent. They will be with you shortly!",
        lead.id,
        supabase
      );
    }
  }
}

// Main chatbot flow handler - triggers for ALL messages
async function handleChatbotFlow(
  supabase: any, 
  lead: any, 
  from: string, 
  messageText: string, 
  accessToken: string | undefined,
  isNewLead: boolean,
  phoneNumberId: string
) {
  if (!accessToken) {
    console.log('No WhatsApp access token configured');
    return;
  }

  // STRICT ISOLATION: Use the receiving phone number ID directly
  if (!phoneNumberId) {
    console.log('No phone number ID provided for chatbot response');
    return;
  }

  // Get or create chatbot state
  let { data: chatbotState } = await supabase
    .from('lead_chatbot_state')
    .select('*')
    .eq('lead_id', lead.id)
    .single();

  if (!chatbotState) {
    // Create chatbot state if doesn't exist
    const { data: newState, error: stateError } = await supabase
      .from('lead_chatbot_state')
      .insert({
        lead_id: lead.id,
        current_step: 0,
        is_complete: false,
        responses: [],
      })
      .select()
      .single();
    
    if (stateError) {
      console.error('Error creating chatbot state:', stateError);
      return;
    }
    chatbotState = newState;
  }

  // If Q/A is already complete, don't respond automatically
  if (chatbotState.is_complete) {
    console.log('Chatbot Q/A already complete for lead:', lead.id);
    return;
  }

  // Get available categories from agent profiles (not chatbot_settings)
  const { data: agentCategories } = await supabase
    .from('profiles')
    .select('category')
    .not('category', 'is', null)
    .neq('category', '');

  // Get unique categories
  const uniqueCategories = [...new Set(
    (agentCategories || [])
      .map((p: any) => p.category)
      .filter((c: string | null) => c && c.trim() !== '')
  )] as string[];

  console.log('Available categories:', uniqueCategories);

  if (uniqueCategories.length === 0) {
    // No categories defined - send default greeting and complete
    // STRICT ISOLATION: Load settings for this phone number
    const { data: settings } = await supabase
      .from('chatbot_settings')
      .select('greeting_message')
      .eq('phone_number_id', phoneNumberId)
      .maybeSingle();

    await sendWhatsAppMessage(
      phoneNumberId,
      accessToken,
      from,
      settings?.greeting_message || "Hello! Thank you for reaching out. One of our team members will be with you shortly.",
      lead.id,
      supabase
    );

    // Mark complete and assign to any available agent
    await supabase
      .from('lead_chatbot_state')
      .update({ is_complete: true })
      .eq('lead_id', lead.id);

    await assignAgentToLead(supabase, lead, null);
    return;
  }

  // STEP 0: Category selection
  if (chatbotState.current_step === 0 && !chatbotState.selected_category) {
    // Check if this is the first message (need to show category selection)
    // or a response to category selection
    
    const normalizedMessage = messageText.trim();
    
    // Check if user's message matches a category
    const selectedCategory = uniqueCategories.find(
      cat => cat.toLowerCase() === normalizedMessage.toLowerCase()
    );

    if (selectedCategory) {
      // User selected a valid category - check if catalog mapping exists
      console.log('Category selected:', selectedCategory);
      
      await supabase
        .from('leads')
        .update({ category: selectedCategory, status: 'active' })
        .eq('id', lead.id);

      const responses = chatbotState.responses || [];
      responses.push({ step: 0, answer: selectedCategory, type: 'category' });

      // Check if this category has a catalog template mapped
      const { data: catalogMapping } = await supabase
        .from('category_catalog_mapping')
        .select('template_id')
        .eq('category', selectedCategory)
        .single();

      if (catalogMapping?.template_id) {
        // Has catalog - ask for consent
        await supabase
          .from('lead_chatbot_state')
          .update({
            selected_category: selectedCategory,
            current_step: 0, // Keep at step 0, waiting for catalog consent
            catalog_consent_asked: true,
            responses,
          })
          .eq('lead_id', lead.id);

        // Ask catalog consent question
        await sendWhatsAppButtons(
          phoneNumberId,
          accessToken,
          from,
          "Would you like to view our product catalog for this category?",
          ["Yes", "No"],
          lead.id,
          supabase
        );
      } else {
        // No catalog mapping - proceed directly to questions
        await supabase
          .from('lead_chatbot_state')
          .update({
            selected_category: selectedCategory,
            current_step: 1,
            responses,
          })
          .eq('lead_id', lead.id);

        // Send first question for this category
        const hasQuestion = await sendNextQuestion(
          supabase, 
          phoneNumberId, 
          accessToken, 
          from, 
          lead.id, 
          selectedCategory, 
          1
        );

        if (!hasQuestion) {
          // No questions for this category - complete immediately
          await completeQAFlow(supabase, phoneNumberId, accessToken, from, lead, selectedCategory);
        }
      }
    } else {
      // Show category selection (either first message or invalid selection)
      console.log('Showing category selection to user');
      
      if (uniqueCategories.length <= 3) {
        await sendWhatsAppButtons(
          phoneNumberId,
          accessToken,
          from,
          "Welcome! Please select a category to help us assist you better:",
          uniqueCategories,
          lead.id,
          supabase
        );
      } else {
        await sendWhatsAppList(
          phoneNumberId,
          accessToken,
          from,
          "Welcome! Please select a category to help us assist you better:",
          "Select Category",
          uniqueCategories,
          lead.id,
          supabase
        );
      }
    }
    return;
  }

  // STEP: Product selection handling (after catalog sent)
  if (chatbotState.awaiting_product_selection) {
    const normalizedMessage = messageText.trim();
    
    // Get products for this category
    const { data: products } = await supabase
      .from('catalog_products')
      .select('*')
      .eq('category', chatbotState.selected_category)
      .eq('is_active', true)
      .order('sort_order', { ascending: true })
      .limit(10);

    if (!products || products.length === 0) {
      console.log('No products found during selection');
      await continueToQAFlow(supabase, phoneNumberId, accessToken, from, lead, chatbotState);
      return;
    }

    // Check if user selected a valid product number or name
    let selectedProduct = null;
    
    // Try matching by number (1, 2, 3...)
    const productNumber = parseInt(normalizedMessage);
    if (!isNaN(productNumber) && productNumber >= 1 && productNumber <= products.length) {
      selectedProduct = products[productNumber - 1];
    }
    
    // Try matching by name
    if (!selectedProduct) {
      selectedProduct = products.find((p: any) => 
        p.name.toLowerCase() === normalizedMessage.toLowerCase()
      );
    }

    // Check for "Skip" or "No thanks" options
    if (normalizedMessage.toLowerCase() === 'skip' || normalizedMessage.toLowerCase() === 'no thanks') {
      console.log('User skipped product selection');
      
      await supabase
        .from('lead_chatbot_state')
        .update({
          awaiting_product_selection: false,
        })
        .eq('lead_id', lead.id);

      await continueToQAFlow(supabase, phoneNumberId, accessToken, from, lead, chatbotState);
      return;
    }

    if (selectedProduct) {
      console.log('Product selected:', selectedProduct.name);
      
      // Update state to await purchase confirmation
      await supabase
        .from('lead_chatbot_state')
        .update({
          awaiting_product_selection: false,
          selected_product_id: selectedProduct.id,
          awaiting_purchase_confirmation: true,
        })
        .eq('lead_id', lead.id);

      // Ask purchase confirmation
      const priceText = selectedProduct.price ? ` for ₹${selectedProduct.price}` : '';
      await sendWhatsAppButtons(
        phoneNumberId,
        accessToken,
        from,
        `You selected *${selectedProduct.name}*${priceText}.\n\nDo you want to buy this product?`,
        ["Yes, I want to buy", "No"],
        lead.id,
        supabase
      );
    } else {
      // Invalid selection - show product options again
      await sendProductSelectionOptions(
        supabase,
        phoneNumberId,
        accessToken,
        from,
        lead.id,
        products,
        "Please select a product by tapping one of the options below:"
      );
    }
    return;
  }

  // STEP: Purchase confirmation handling
  if (chatbotState.awaiting_purchase_confirmation && chatbotState.selected_product_id) {
    const normalizedMessage = messageText.trim().toLowerCase();
    
    if (normalizedMessage.includes('yes') || normalizedMessage === 'yes, i want to buy') {
      console.log('User confirmed purchase interest for product:', chatbotState.selected_product_id);
      
      // Get product details
      const { data: product } = await supabase
        .from('catalog_products')
        .select('*')
        .eq('id', chatbotState.selected_product_id)
        .single();

      // Mark lead as purchase interested
      await supabase
        .from('leads')
        .update({ 
          purchase_interested: true,
          interested_product_id: chatbotState.selected_product_id,
          status: 'active'
        })
        .eq('id', lead.id);

      // Update chatbot state
      await supabase
        .from('lead_chatbot_state')
        .update({
          awaiting_purchase_confirmation: false,
          purchase_interested: true,
        })
        .eq('lead_id', lead.id);

      // Assign agent immediately for purchase-interested leads
      await assignAgentToLead(supabase, lead, chatbotState.selected_category);

      // Reload lead to get assigned agent
      const { data: updatedLead } = await supabase
        .from('leads')
        .select('*')
        .eq('id', lead.id)
        .single();

      // Notify assigned agent about purchase interest
      if (updatedLead?.assigned_agent_id) {
        const productName = product?.name || 'Unknown product';
        const priceText = product?.price ? `₹${product.price}` : 'Price on request';
        
        await supabase
          .from('notifications')
          .insert({
            user_id: updatedLead.assigned_agent_id,
            title: '🛒 Purchase Interest!',
            message: `${lead.name || from} wants to buy "${productName}" (${priceText})`,
            lead_id: lead.id,
            phone_number_id: updatedLead.phone_number_id || lead.phone_number_id,
          });
      }

      // Send confirmation message
      await sendWhatsAppMessage(
        phoneNumberId,
        accessToken,
        from,
        "✅ Thank you for your interest! Our agent will contact you shortly to complete your purchase.",
        lead.id,
        supabase
      );

      // Mark chatbot as complete - agent will take over
      await supabase
        .from('lead_chatbot_state')
        .update({ is_complete: true })
        .eq('lead_id', lead.id);

      // Disable chatbot for agent handoff
      await supabase
        .from('leads')
        .update({ chatbot_enabled: false })
        .eq('id', lead.id);

    } else if (normalizedMessage === 'no') {
      console.log('User declined purchase for product:', chatbotState.selected_product_id);
      
      // Reset purchase confirmation state
      await supabase
        .from('lead_chatbot_state')
        .update({
          awaiting_purchase_confirmation: false,
          selected_product_id: null,
          awaiting_product_selection: true, // Return to product selection
        })
        .eq('lead_id', lead.id);

      // Get products again to show options
      const { data: products } = await supabase
        .from('catalog_products')
        .select('*')
        .eq('category', chatbotState.selected_category)
        .eq('is_active', true)
        .order('sort_order', { ascending: true })
        .limit(10);

      if (products && products.length > 0) {
        // Send options: select another product or continue
        await sendWhatsAppButtons(
          phoneNumberId,
          accessToken,
          from,
          "No problem! Would you like to select a different product or continue?",
          ["View Products", "Skip"],
          lead.id,
          supabase
        );
      } else {
        await continueToQAFlow(supabase, phoneNumberId, accessToken, from, lead, chatbotState);
      }
    } else {
      // Invalid response - re-ask
      await sendWhatsAppButtons(
        phoneNumberId,
        accessToken,
        from,
        "Please select Yes or No. Do you want to buy this product?",
        ["Yes, I want to buy", "No"],
        lead.id,
        supabase
      );
    }
    return;
  }

  // Handle "View Products" after declining purchase
  if (chatbotState.awaiting_product_selection && messageText.trim().toLowerCase() === 'view products') {
    const { data: products } = await supabase
      .from('catalog_products')
      .select('*')
      .eq('category', chatbotState.selected_category)
      .eq('is_active', true)
      .order('sort_order', { ascending: true })
      .limit(10);

    if (products && products.length > 0) {
      await sendProductSelectionOptions(
        supabase,
        phoneNumberId,
        accessToken,
        from,
        lead.id,
        products,
        "Select a product you're interested in:"
      );
    } else {
      await continueToQAFlow(supabase, phoneNumberId, accessToken, from, lead, chatbotState);
    }
    return;
  }

  // STEP: Catalog consent handling (after category selection, before Q/A)
  if (chatbotState.selected_category && chatbotState.catalog_consent_asked && chatbotState.catalog_consent_given === null) {
    const normalizedMessage = messageText.trim().toLowerCase();
    
    if (normalizedMessage === 'yes') {
      console.log('User consented to catalog for category:', chatbotState.selected_category);
      
      // Record consent
      const responses = chatbotState.responses || [];
      responses.push({ step: 'catalog_consent', answer: 'yes', type: 'consent' });

      await supabase
        .from('lead_chatbot_state')
        .update({
          catalog_consent_given: true,
          responses,
        })
        .eq('lead_id', lead.id);

      // Send catalog and then product selection options
      await sendCatalogWithProductSelection(
        supabase,
        phoneNumberId,
        accessToken,
        from,
        lead.id,
        chatbotState.selected_category
      );

    } else if (normalizedMessage === 'no') {
      console.log('User declined catalog for category:', chatbotState.selected_category);
      
      // Record decline
      const responses = chatbotState.responses || [];
      responses.push({ step: 'catalog_consent', answer: 'no', type: 'consent' });

      await supabase
        .from('lead_chatbot_state')
        .update({
          catalog_consent_given: false,
          current_step: 1,
          responses,
        })
        .eq('lead_id', lead.id);

      // Skip catalog, proceed directly to Q/A
      const hasQuestion = await sendNextQuestion(
        supabase, 
        phoneNumberId, 
        accessToken, 
        from, 
        lead.id, 
        chatbotState.selected_category, 
        1
      );

      if (!hasQuestion) {
        await completeQAFlow(supabase, phoneNumberId, accessToken, from, lead, chatbotState.selected_category);
      }
    } else {
      // Invalid response - re-ask
      await sendWhatsAppButtons(
        phoneNumberId,
        accessToken,
        from,
        "Please select Yes or No. Would you like to view our product catalog?",
        ["Yes", "No"],
        lead.id,
        supabase
      );
    }
    return;
  }

  // STEP 1+: Answer questions
  if (chatbotState.selected_category && chatbotState.current_step >= 1) {
    // Record the answer
    const responses = chatbotState.responses || [];
    responses.push({ 
      step: chatbotState.current_step, 
      answer: messageText.trim(),
      type: 'answer'
    });

    const nextStep = chatbotState.current_step + 1;

    await supabase
      .from('lead_chatbot_state')
      .update({
        current_step: nextStep,
        responses,
      })
      .eq('lead_id', lead.id);

    // Try to send next question
    const hasMore = await sendNextQuestion(
      supabase, 
      phoneNumberId, 
      accessToken, 
      from, 
      lead.id, 
      chatbotState.selected_category, 
      nextStep
    );

    if (!hasMore) {
      // Q/A complete - send thank you and assign agent
      await completeQAFlow(
        supabase, 
        phoneNumberId, 
        accessToken, 
        from, 
        lead, 
        chatbotState.selected_category
      );
    }
    return;
  }

  // Edge case: has category selected but step is 0 - send first question
  if (chatbotState.selected_category && chatbotState.current_step === 0) {
    await supabase
      .from('lead_chatbot_state')
      .update({ current_step: 1 })
      .eq('lead_id', lead.id);

    const hasQuestion = await sendNextQuestion(
      supabase, 
      phoneNumberId, 
      accessToken, 
      from, 
      lead.id, 
      chatbotState.selected_category, 
      1
    );

    if (!hasQuestion) {
      await completeQAFlow(supabase, phoneNumberId, accessToken, from, lead, chatbotState.selected_category);
    }
  }
}

async function sendNextQuestion(
  supabase: any,
  phoneNumberId: string,
  accessToken: string,
  to: string,
  leadId: string,
  category: string,
  stepNumber: number
): Promise<boolean> {
  // Get the question for this step
  const { data: question, error } = await supabase
    .from('chatbot_category_questions')
    .select(`
      *,
      chatbot_question_options (*)
    `)
    .eq('category', category)
    .eq('step_number', stepNumber)
    .eq('is_active', true)
    .single();

  if (error || !question) {
    console.log(`No question found for category "${category}" step ${stepNumber}`);
    return false; // No more questions
  }

  const options = (question.chatbot_question_options || [])
    .sort((a: any, b: any) => a.option_order - b.option_order)
    .map((o: any) => o.option_text);

  if (options.length === 0) {
    console.log(`Question ${stepNumber} has no options, skipping`);
    return false;
  }

  console.log(`Sending question ${stepNumber}: "${question.question_text}" with options:`, options);

  if (options.length <= 3) {
    await sendWhatsAppButtons(
      phoneNumberId,
      accessToken,
      to,
      question.question_text,
      options,
      leadId,
      supabase
    );
  } else {
    await sendWhatsAppList(
      phoneNumberId,
      accessToken,
      to,
      question.question_text,
      "Select Option",
      options,
      leadId,
      supabase
    );
  }

  return true;
}

async function completeQAFlow(
  supabase: any,
  phoneNumberId: string,
  accessToken: string,
  from: string,
  lead: any,
  category: string
) {
  console.log(`Completing Q/A flow for lead ${lead.id}, category: ${category}`);

  // Mark Q/A as complete
  await supabase
    .from('lead_chatbot_state')
    .update({ is_complete: true })
    .eq('lead_id', lead.id);

  // Disable chatbot to prevent further auto-responses
  await supabase
    .from('leads')
    .update({ chatbot_enabled: false })
    .eq('id', lead.id);

  // Send thank you message
  await sendWhatsAppMessage(
    phoneNumberId,
    accessToken,
    from,
    "Thank you for your responses! One of our team members will be in touch with you shortly.",
    lead.id,
    supabase
  );

  // Assign agent based on category
  await assignAgentToLead(supabase, lead, category);
}

async function assignAgentToLead(supabase: any, lead: any, category: string | null) {
  let agentId = null;

  if (category) {
    // Try to find an agent with matching category
    const { data: matchingAgents } = await supabase
      .from('profiles')
      .select('user_id')
      .eq('category', category);

    if (matchingAgents && matchingAgents.length > 0) {
      // Get agent with fewest leads for round-robin
      const agentUserIds = matchingAgents.map((a: any) => a.user_id);
      
      // Verify they are agents
      const { data: verifiedAgents } = await supabase
        .from('user_roles')
        .select('user_id')
        .eq('role', 'agent')
        .in('user_id', agentUserIds);

      if (verifiedAgents && verifiedAgents.length > 0) {
        // Simple selection - pick first available agent
        agentId = verifiedAgents[0].user_id;
      }
    }
  }

  if (!agentId) {
    // Fallback: round-robin to any agent
    const { data: anyAgent } = await supabase
      .from('user_roles')
      .select('user_id')
      .eq('role', 'agent')
      .limit(1)
      .single();
    
    agentId = anyAgent?.user_id;
  }

  if (agentId) {
    await supabase
      .from('leads')
      .update({ assigned_agent_id: agentId })
      .eq('id', lead.id);

    // Notify agent
    await supabase
      .from('notifications')
      .insert({
        user_id: agentId,
        title: 'New Lead Assigned',
        message: `You have been assigned a new ${category || 'general'} lead: ${lead.name || lead.phone_number}`,
        lead_id: lead.id,
        phone_number_id: lead.phone_number_id,
      });

    console.log(`Assigned lead ${lead.id} to agent ${agentId}`);
  } else {
    console.log('No agent available for assignment');
  }
}

async function sendWhatsAppMessage(
  phoneNumberId: string,
  accessToken: string,
  to: string,
  message: string,
  leadId: string,
  supabase: any
) {
  try {
    const response = await fetch(
      `${WHATSAPP_API_URL}/${phoneNumberId}/messages`,
      {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to: to.replace(/\D/g, ''),
          type: 'text',
          text: { body: message },
        }),
      }
    );

    const result = await response.json();

    if (response.ok) {
      await supabase
        .from('messages')
        .insert({
          lead_id: leadId,
          content: message,
          direction: 'outbound',
          whatsapp_message_id: result.messages?.[0]?.id,
          is_bot_message: true,
          message_type: 'text',
        });
      console.log('Text message sent successfully');
    } else {
      console.error('Failed to send WhatsApp message:', result);
    }
  } catch (error) {
    console.error('Error sending WhatsApp message:', error);
  }
}

async function sendWhatsAppButtons(
  phoneNumberId: string,
  accessToken: string,
  to: string,
  bodyText: string,
  buttons: string[],
  leadId: string,
  supabase: any
) {
  try {
    const buttonPayload = buttons.slice(0, 3).map((text, index) => ({
      type: 'reply',
      reply: {
        id: `btn_${index}`,
        title: text.substring(0, 20), // WhatsApp button title limit
      },
    }));

    const response = await fetch(
      `${WHATSAPP_API_URL}/${phoneNumberId}/messages`,
      {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to: to.replace(/\D/g, ''),
          type: 'interactive',
          interactive: {
            type: 'button',
            body: { text: bodyText },
            action: { buttons: buttonPayload },
          },
        }),
      }
    );

    const result = await response.json();

    if (response.ok) {
      await supabase
        .from('messages')
        .insert({
          lead_id: leadId,
          content: `${bodyText}\n[Options: ${buttons.join(', ')}]`,
          direction: 'outbound',
          whatsapp_message_id: result.messages?.[0]?.id,
          is_bot_message: true,
          message_type: 'interactive',
        });
      console.log('Button message sent successfully');
    } else {
      console.error('Failed to send WhatsApp buttons:', result);
    }
  } catch (error) {
    console.error('Error sending WhatsApp buttons:', error);
  }
}

async function sendWhatsAppList(
  phoneNumberId: string,
  accessToken: string,
  to: string,
  bodyText: string,
  buttonText: string,
  options: string[],
  leadId: string,
  supabase: any
) {
  try {
    const rows = options.slice(0, 10).map((text, index) => ({
      id: `row_${index}`,
      title: text.substring(0, 24), // WhatsApp row title limit
    }));

    const response = await fetch(
      `${WHATSAPP_API_URL}/${phoneNumberId}/messages`,
      {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to: to.replace(/\D/g, ''),
          type: 'interactive',
          interactive: {
            type: 'list',
            body: { text: bodyText },
            action: {
              button: buttonText,
              sections: [{
                title: 'Options',
                rows,
              }],
            },
          },
        }),
      }
    );

    const result = await response.json();

    if (response.ok) {
      await supabase
        .from('messages')
        .insert({
          lead_id: leadId,
          content: `${bodyText}\n[Options: ${options.join(', ')}]`,
          direction: 'outbound',
          whatsapp_message_id: result.messages?.[0]?.id,
          is_bot_message: true,
          message_type: 'interactive',
        });
      console.log('List message sent successfully');
    } else {
      console.error('Failed to send WhatsApp list:', result);
    }
  } catch (error) {
    console.error('Error sending WhatsApp list:', error);
  }
}

async function sendWhatsAppImage(
  phoneNumberId: string,
  accessToken: string,
  to: string,
  imageUrl: string,
  caption: string,
  leadId: string,
  supabase: any
) {
  try {
    const response = await fetch(
      `${WHATSAPP_API_URL}/${phoneNumberId}/messages`,
      {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to: to.replace(/\D/g, ''),
          type: 'image',
          image: {
            link: imageUrl,
            caption: caption,
          },
        }),
      }
    );

    const result = await response.json();

    console.log('WhatsApp image send result:', {
      ok: response.ok,
      status: response.status,
      imageUrl,
      // keep logs small
      error: (result as any)?.error,
    });

    if (response.ok) {
      await supabase
        .from('messages')
        .insert({
          lead_id: leadId,
          content: `[Image] ${caption}`,
          direction: 'outbound',
          whatsapp_message_id: result.messages?.[0]?.id,
          is_bot_message: true,
          message_type: 'image',
        });
      console.log('Image message sent successfully');
      return true;
    } else {
      console.error('Failed to send WhatsApp image:', result);
      return false;
    }
  } catch (error) {
    console.error('Error sending WhatsApp image:', error);
    return false;
  }
}

async function sendCatalogTemplate(
  supabase: any,
  phoneNumberId: string,
  accessToken: string,
  to: string,
  leadId: string,
  category: string
) {
  try {
    // Check if there's a template mapped to this category
    const { data: mapping } = await supabase
      .from('category_catalog_mapping')
      .select(`
        template_id,
        whatsapp_templates (id, name, language, template_id, components, status)
      `)
      .eq('category', category)
      .maybeSingle();

    // Get products for this category
    const { data: products } = await supabase
      .from('catalog_products')
      .select('*')
      .eq('category', category)
      .eq('is_active', true)
      .order('sort_order', { ascending: true })
      .limit(10);

    if (!products || products.length === 0) {
      console.log('No products found for category:', category);
      await sendWhatsAppMessage(
        phoneNumberId,
        accessToken,
        to,
        `📦 Our ${category} catalog is being updated. A team member will share our offerings with you shortly!`,
        leadId,
        supabase
      );
      return;
    }

    // If a template is mapped, use it for professional catalog display
    if (mapping?.whatsapp_templates && mapping.whatsapp_templates.status === 'APPROVED') {
      const template = mapping.whatsapp_templates;
      console.log(`Using mapped template "${template.name}" for category: ${category}`);

      const templatePayload: any = {
        messaging_product: 'whatsapp',
        to: to,
        type: 'template',
        template: {
          name: template.name,
          language: { code: template.language },
        },
      };

      const response = await fetch(
        `https://graph.facebook.com/v21.0/${phoneNumberId}/messages`,
        {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(templatePayload),
        }
      );

      if (response.ok) {
        const result = await response.json();
        // Store template message in DB
        await supabase.from('messages').insert({
          lead_id: leadId,
          content: `[Template: ${template.name}] ${category} Catalog`,
          direction: 'outbound',
          message_type: 'template',
          template_name: template.name,
          whatsapp_message_id: result.messages?.[0]?.id || null,
          is_bot_message: true,
        });
        console.log(`Sent catalog template for category: ${category}`);
        return;
      } else {
        console.error('Template send failed, falling back to image message:', await response.text());
      }
    }

    // Fallback: Send ONE image message with first product image + all product details as caption
    // Build product list for caption
    let catalogCaption = `📦 *${category} Product Catalog*\n\n`;

    products.forEach((product: { name: string; price: number | null; description: string | null; image_url: string | null }, index: number) => {
      const priceText = product.price ? `₹${product.price}` : 'Price on request';
      catalogCaption += `*${index + 1}. ${product.name}* - ${priceText}\n`;
      if (product.description) {
        catalogCaption += `   ${product.description}\n`;
      }
      catalogCaption += '\n';
    });

    catalogCaption += `_Reply with a product number for more details._`;

    // Find the first product with an image to use as the catalog cover
    const coverProduct = products.find((p: { image_url: string | null }) => p.image_url);

    if (coverProduct?.image_url) {
      // Send as single image message with full catalog in caption
      const imageSent = await sendWhatsAppImage(
        phoneNumberId,
        accessToken,
        to,
        coverProduct.image_url,
        catalogCaption,
        leadId,
        supabase
      );

      if (imageSent) {
        console.log(`Sent catalog image message with ${products.length} products for category: ${category}`);
        return;
      }
    }

    // Final fallback: plain text (no image available or image failed)
    await sendWhatsAppMessage(
      phoneNumberId,
      accessToken,
      to,
      catalogCaption,
      leadId,
      supabase
    );

    console.log(`Sent catalog text message with ${products.length} products for category: ${category}`);
  } catch (error) {
    console.error('Error sending catalog:', error);
  }
}

// Handle payment status updates from Meta
async function handlePaymentStatus(supabase: any, status: any) {
  try {
    const referenceId = status.payment?.reference_id;
    const paymentStatus = status.payment?.transaction?.status;
    const paymentId = status.payment?.transaction?.id;
    const recipientPhone = status.recipient_id;
    
    console.log('Payment status update received:', JSON.stringify(status, null, 2));
    
    if (!referenceId) {
      console.log('No reference_id in payment status, skipping');
      return;
    }

    // Find the order by reference_id (stored as razorpay_order_id)
    const { data: order, error: orderError } = await supabase
      .from('orders')
      .select('*')
      .eq('razorpay_order_id', referenceId)
      .single();

    if (orderError || !order) {
      console.log('Order not found for reference_id:', referenceId);
      return;
    }

    // Map Meta payment status to our status
    let newPaymentStatus = order.payment_status;
    let newOrderStatus = order.order_status;
    
    switch (paymentStatus) {
      case 'success':
      case 'captured':
        newPaymentStatus = 'paid';
        newOrderStatus = 'confirmed';
        break;
      case 'pending':
        newPaymentStatus = 'pending';
        break;
      case 'failed':
        newPaymentStatus = 'failed';
        break;
      case 'canceled':
      case 'cancelled':
        newPaymentStatus = 'failed';
        newOrderStatus = 'cancelled';
        break;
      default:
        console.log('Unknown payment status:', paymentStatus);
    }

    // Update order in database
    const updates: any = {
      payment_status: newPaymentStatus,
      order_status: newOrderStatus,
      updated_at: new Date().toISOString()
    };

    if (paymentId) {
      updates.razorpay_payment_id = paymentId;
    }

    if (newPaymentStatus === 'paid') {
      updates.paid_at = new Date().toISOString();
    }

    await supabase
      .from('orders')
      .update(updates)
      .eq('id', order.id);

    console.log(`Updated order ${order.id} - payment: ${newPaymentStatus}, order: ${newOrderStatus}`);

    // Notify assigned agent about payment status
    if (order.assigned_agent_id) {
      const statusEmoji = newPaymentStatus === 'paid' ? '✅' : (newPaymentStatus === 'failed' ? '❌' : '⏳');
      await supabase
        .from('notifications')
        .insert({
          user_id: order.assigned_agent_id,
          title: `${statusEmoji} Payment ${newPaymentStatus.charAt(0).toUpperCase() + newPaymentStatus.slice(1)}`,
          message: `Order ${referenceId}: ₹${order.total_amount} - ${order.product_name}`,
          lead_id: order.lead_id,
          phone_number_id: order.from_phone_number_id,
        });
    }

    // Store payment status message in conversation
    if (order.lead_id) {
      const statusMessage = newPaymentStatus === 'paid' 
        ? `✅ Payment received for order ${referenceId}: ₹${order.total_amount}`
        : (newPaymentStatus === 'failed' 
          ? `❌ Payment failed for order ${referenceId}`
          : `⏳ Payment pending for order ${referenceId}`);

      await supabase
        .from('messages')
        .insert({
          lead_id: order.lead_id,
          content: statusMessage,
          direction: 'inbound',
          is_bot_message: true,
          message_type: 'payment_status',
        });
    }

  } catch (error) {
    console.error('Error handling payment status:', error);
  }
}

// Helper function to send product selection options as buttons or list
async function sendProductSelectionOptions(
  supabase: any,
  phoneNumberId: string,
  accessToken: string,
  to: string,
  leadId: string,
  products: any[],
  headerText: string
) {
  // WhatsApp buttons support max 3 options, list supports up to 10
  if (products.length <= 3) {
    const productNames = products.map((p: any) => p.name.substring(0, 20)); // Button text max 20 chars
    await sendWhatsAppButtons(
      phoneNumberId,
      accessToken,
      to,
      headerText,
      [...productNames, "Skip"],
      leadId,
      supabase
    );
  } else {
    // Use list for more than 3 products
    const productOptions = products.map((p: any, i: number) => `${i + 1}. ${p.name}`);
    productOptions.push("Skip");
    await sendWhatsAppList(
      phoneNumberId,
      accessToken,
      to,
      headerText,
      "Select Product",
      productOptions,
      leadId,
      supabase
    );
  }
}

// Send catalog and then product selection options
async function sendCatalogWithProductSelection(
  supabase: any,
  phoneNumberId: string,
  accessToken: string,
  to: string,
  leadId: string,
  category: string
) {
  try {
    // Get products for this category
    const { data: products } = await supabase
      .from('catalog_products')
      .select('*')
      .eq('category', category)
      .eq('is_active', true)
      .order('sort_order', { ascending: true })
      .limit(10);

    if (!products || products.length === 0) {
      console.log('No products found for category:', category);
      await sendWhatsAppMessage(
        phoneNumberId,
        accessToken,
        to,
        `📦 Our ${category} catalog is being updated. A team member will share our offerings with you shortly!`,
        leadId,
        supabase
      );
      
      // Continue to Q/A since no products
      await supabase
        .from('lead_chatbot_state')
        .update({ current_step: 1 })
        .eq('lead_id', leadId);
      return;
    }

    // Check if there's a template mapped to this category
    const { data: mapping } = await supabase
      .from('category_catalog_mapping')
      .select(`
        template_id,
        whatsapp_templates (id, name, language, template_id, components, status)
      `)
      .eq('category', category)
      .maybeSingle();

    // Send catalog first (using template or image)
    if (mapping?.whatsapp_templates && mapping.whatsapp_templates.status === 'APPROVED') {
      const template = mapping.whatsapp_templates;
      console.log(`Using mapped template "${template.name}" for category: ${category}`);

      const templatePayload: any = {
        messaging_product: 'whatsapp',
        to: to,
        type: 'template',
        template: {
          name: template.name,
          language: { code: template.language },
        },
      };

      const response = await fetch(
        `https://graph.facebook.com/v21.0/${phoneNumberId}/messages`,
        {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(templatePayload),
        }
      );

      if (response.ok) {
        const result = await response.json();
        await supabase.from('messages').insert({
          lead_id: leadId,
          content: `[Template: ${template.name}] ${category} Catalog`,
          direction: 'outbound',
          message_type: 'template',
          template_name: template.name,
          whatsapp_message_id: result.messages?.[0]?.id || null,
          is_bot_message: true,
        });
      }
    } else {
      // Fallback: Send catalog as image/text
      let catalogCaption = `📦 *${category} Product Catalog*\n\n`;

      products.forEach((product: { name: string; price: number | null; description: string | null }, index: number) => {
        const priceText = product.price ? `₹${product.price}` : 'Price on request';
        catalogCaption += `*${index + 1}. ${product.name}* - ${priceText}\n`;
        if (product.description) {
          catalogCaption += `   ${product.description}\n`;
        }
        catalogCaption += '\n';
      });

      const coverProduct = products.find((p: { image_url: string | null }) => p.image_url);

      if (coverProduct?.image_url) {
        await sendWhatsAppImage(
          phoneNumberId,
          accessToken,
          to,
          coverProduct.image_url,
          catalogCaption,
          leadId,
          supabase
        );
      } else {
        await sendWhatsAppMessage(
          phoneNumberId,
          accessToken,
          to,
          catalogCaption,
          leadId,
          supabase
        );
      }
    }

    // Update state to await product selection
    await supabase
      .from('lead_chatbot_state')
      .update({ awaiting_product_selection: true })
      .eq('lead_id', leadId);

    // Send product selection options after a brief delay
    await sendProductSelectionOptions(
      supabase,
      phoneNumberId,
      accessToken,
      to,
      leadId,
      products,
      "🛒 Interested in any product? Select one to proceed:"
    );

    console.log(`Sent catalog with product selection for category: ${category}`);
  } catch (error) {
    console.error('Error sending catalog with product selection:', error);
  }
}

// Continue to Q/A flow after product selection is complete or skipped
async function continueToQAFlow(
  supabase: any,
  phoneNumberId: string,
  accessToken: string,
  to: string,
  lead: any,
  chatbotState: any
) {
  // Update state
  await supabase
    .from('lead_chatbot_state')
    .update({
      awaiting_product_selection: false,
      awaiting_purchase_confirmation: false,
      current_step: 1,
    })
    .eq('lead_id', lead.id);

  // Send first question
  const hasQuestion = await sendNextQuestion(
    supabase,
    phoneNumberId,
    accessToken,
    to,
    lead.id,
    chatbotState.selected_category,
    1
  );

  if (!hasQuestion) {
    await completeQAFlow(supabase, phoneNumberId, accessToken, to, lead, chatbotState.selected_category);
  }
}
