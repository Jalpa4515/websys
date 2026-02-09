export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.1"
  }
  public: {
    Tables: {
      agent_phone_number_assignments: {
        Row: {
          agent_id: string
          created_at: string
          id: string
          phone_number_id: string
        }
        Insert: {
          agent_id: string
          created_at?: string
          id?: string
          phone_number_id: string
        }
        Update: {
          agent_id?: string
          created_at?: string
          id?: string
          phone_number_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "agent_phone_number_assignments_phone_number_id_fkey"
            columns: ["phone_number_id"]
            isOneToOne: false
            referencedRelation: "phone_numbers"
            referencedColumns: ["phone_number_id"]
          },
        ]
      }
      campaign_agent_assignments: {
        Row: {
          agent_id: string
          campaign_id: string
          created_at: string
          id: string
        }
        Insert: {
          agent_id: string
          campaign_id: string
          created_at?: string
          id?: string
        }
        Update: {
          agent_id?: string
          campaign_id?: string
          created_at?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "campaign_agent_assignments_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "marketing_campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      campaign_enrollments: {
        Row: {
          campaign_id: string
          completed_at: string | null
          created_at: string
          current_step: number
          enrolled_at: string
          id: string
          last_message_sent_at: string | null
          lead_id: string
          next_message_at: string | null
          paused_at: string | null
          status: Database["public"]["Enums"]["enrollment_status"]
          stopped_reason: string | null
          updated_at: string
        }
        Insert: {
          campaign_id: string
          completed_at?: string | null
          created_at?: string
          current_step?: number
          enrolled_at?: string
          id?: string
          last_message_sent_at?: string | null
          lead_id: string
          next_message_at?: string | null
          paused_at?: string | null
          status?: Database["public"]["Enums"]["enrollment_status"]
          stopped_reason?: string | null
          updated_at?: string
        }
        Update: {
          campaign_id?: string
          completed_at?: string | null
          created_at?: string
          current_step?: number
          enrolled_at?: string
          id?: string
          last_message_sent_at?: string | null
          lead_id?: string
          next_message_at?: string | null
          paused_at?: string | null
          status?: Database["public"]["Enums"]["enrollment_status"]
          stopped_reason?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "campaign_enrollments_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "marketing_campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campaign_enrollments_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      campaign_step_template_usage: {
        Row: {
          delivery_status: string | null
          enrollment_id: string
          id: string
          sent_at: string
          step_number: number
          template_id: string
        }
        Insert: {
          delivery_status?: string | null
          enrollment_id: string
          id?: string
          sent_at?: string
          step_number: number
          template_id: string
        }
        Update: {
          delivery_status?: string | null
          enrollment_id?: string
          id?: string
          sent_at?: string
          step_number?: number
          template_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "campaign_step_template_usage_enrollment_id_fkey"
            columns: ["enrollment_id"]
            isOneToOne: false
            referencedRelation: "campaign_enrollments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campaign_step_template_usage_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      campaign_step_templates: {
        Row: {
          created_at: string
          id: string
          sent_count: number
          step_id: string
          template_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          sent_count?: number
          step_id: string
          template_id: string
        }
        Update: {
          created_at?: string
          id?: string
          sent_count?: number
          step_id?: string
          template_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "campaign_step_templates_step_id_fkey"
            columns: ["step_id"]
            isOneToOne: false
            referencedRelation: "campaign_steps"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campaign_step_templates_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      campaign_steps: {
        Row: {
          campaign_id: string
          created_at: string
          delay_days: number
          id: string
          step_number: number
          template_id: string
        }
        Insert: {
          campaign_id: string
          created_at?: string
          delay_days?: number
          id?: string
          step_number: number
          template_id: string
        }
        Update: {
          campaign_id?: string
          created_at?: string
          delay_days?: number
          id?: string
          step_number?: number
          template_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "campaign_steps_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "marketing_campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campaign_steps_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      catalog_products: {
        Row: {
          category: string
          created_at: string
          description: string | null
          id: string
          image_url: string | null
          is_active: boolean
          name: string
          phone_number_id: string | null
          price: number | null
          sort_order: number | null
          updated_at: string
        }
        Insert: {
          category: string
          created_at?: string
          description?: string | null
          id?: string
          image_url?: string | null
          is_active?: boolean
          name: string
          phone_number_id?: string | null
          price?: number | null
          sort_order?: number | null
          updated_at?: string
        }
        Update: {
          category?: string
          created_at?: string
          description?: string | null
          id?: string
          image_url?: string | null
          is_active?: boolean
          name?: string
          phone_number_id?: string | null
          price?: number | null
          sort_order?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "catalog_products_phone_number_id_fkey"
            columns: ["phone_number_id"]
            isOneToOne: false
            referencedRelation: "phone_numbers"
            referencedColumns: ["phone_number_id"]
          },
        ]
      }
      category_catalog_mapping: {
        Row: {
          category: string
          created_at: string
          id: string
          phone_number_id: string | null
          template_id: string | null
          updated_at: string
        }
        Insert: {
          category: string
          created_at?: string
          id?: string
          phone_number_id?: string | null
          template_id?: string | null
          updated_at?: string
        }
        Update: {
          category?: string
          created_at?: string
          id?: string
          phone_number_id?: string | null
          template_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "category_catalog_mapping_phone_number_id_fkey"
            columns: ["phone_number_id"]
            isOneToOne: false
            referencedRelation: "phone_numbers"
            referencedColumns: ["phone_number_id"]
          },
          {
            foreignKeyName: "category_catalog_mapping_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      chatbot_category_questions: {
        Row: {
          category: string
          created_at: string
          id: string
          is_active: boolean
          phone_number_id: string | null
          question_text: string
          step_number: number
          updated_at: string
        }
        Insert: {
          category: string
          created_at?: string
          id?: string
          is_active?: boolean
          phone_number_id?: string | null
          question_text: string
          step_number?: number
          updated_at?: string
        }
        Update: {
          category?: string
          created_at?: string
          id?: string
          is_active?: boolean
          phone_number_id?: string | null
          question_text?: string
          step_number?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "chatbot_category_questions_phone_number_id_fkey"
            columns: ["phone_number_id"]
            isOneToOne: false
            referencedRelation: "phone_numbers"
            referencedColumns: ["phone_number_id"]
          },
        ]
      }
      chatbot_question_options: {
        Row: {
          created_at: string
          id: string
          option_order: number
          option_text: string
          question_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          option_order?: number
          option_text: string
          question_id: string
        }
        Update: {
          created_at?: string
          id?: string
          option_order?: number
          option_text?: string
          question_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chatbot_question_options_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "chatbot_category_questions"
            referencedColumns: ["id"]
          },
        ]
      }
      chatbot_settings: {
        Row: {
          auto_reply_enabled: boolean | null
          created_at: string
          greeting_message: string | null
          handoff_keywords: string[] | null
          id: string
          phone_number_id: string | null
          template_category: string | null
          updated_at: string
        }
        Insert: {
          auto_reply_enabled?: boolean | null
          created_at?: string
          greeting_message?: string | null
          handoff_keywords?: string[] | null
          id?: string
          phone_number_id?: string | null
          template_category?: string | null
          updated_at?: string
        }
        Update: {
          auto_reply_enabled?: boolean | null
          created_at?: string
          greeting_message?: string | null
          handoff_keywords?: string[] | null
          id?: string
          phone_number_id?: string | null
          template_category?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "chatbot_settings_phone_number_id_fkey"
            columns: ["phone_number_id"]
            isOneToOne: true
            referencedRelation: "phone_numbers"
            referencedColumns: ["phone_number_id"]
          },
        ]
      }
      contacts: {
        Row: {
          category: string | null
          created_at: string
          created_by: string | null
          id: string
          label: string | null
          lead_id: string | null
          name: string
          phone_number: string
          phone_number_id: string
          source: string
          updated_at: string
        }
        Insert: {
          category?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          label?: string | null
          lead_id?: string | null
          name: string
          phone_number: string
          phone_number_id: string
          source?: string
          updated_at?: string
        }
        Update: {
          category?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          label?: string | null
          lead_id?: string | null
          name?: string
          phone_number?: string
          phone_number_id?: string
          source?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "contacts_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contacts_phone_number_id_fkey"
            columns: ["phone_number_id"]
            isOneToOne: false
            referencedRelation: "phone_numbers"
            referencedColumns: ["phone_number_id"]
          },
        ]
      }
      flow_responses: {
        Row: {
          created_at: string
          flow_id: string
          flow_name: string | null
          id: string
          lead_id: string
          response_data: Json
        }
        Insert: {
          created_at?: string
          flow_id: string
          flow_name?: string | null
          id?: string
          lead_id: string
          response_data: Json
        }
        Update: {
          created_at?: string
          flow_id?: string
          flow_name?: string | null
          id?: string
          lead_id?: string
          response_data?: Json
        }
        Relationships: [
          {
            foreignKeyName: "flow_responses_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      lead_chatbot_state: {
        Row: {
          awaiting_product_selection: boolean | null
          awaiting_purchase_confirmation: boolean | null
          catalog_consent_asked: boolean | null
          catalog_consent_given: boolean | null
          created_at: string
          current_step: number
          id: string
          is_complete: boolean
          lead_id: string
          purchase_interested: boolean | null
          responses: Json | null
          selected_category: string | null
          selected_product_id: string | null
          updated_at: string
        }
        Insert: {
          awaiting_product_selection?: boolean | null
          awaiting_purchase_confirmation?: boolean | null
          catalog_consent_asked?: boolean | null
          catalog_consent_given?: boolean | null
          created_at?: string
          current_step?: number
          id?: string
          is_complete?: boolean
          lead_id: string
          purchase_interested?: boolean | null
          responses?: Json | null
          selected_category?: string | null
          selected_product_id?: string | null
          updated_at?: string
        }
        Update: {
          awaiting_product_selection?: boolean | null
          awaiting_purchase_confirmation?: boolean | null
          catalog_consent_asked?: boolean | null
          catalog_consent_given?: boolean | null
          created_at?: string
          current_step?: number
          id?: string
          is_complete?: boolean
          lead_id?: string
          purchase_interested?: boolean | null
          responses?: Json | null
          selected_category?: string | null
          selected_product_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "lead_chatbot_state_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: true
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lead_chatbot_state_selected_product_id_fkey"
            columns: ["selected_product_id"]
            isOneToOne: false
            referencedRelation: "catalog_products"
            referencedColumns: ["id"]
          },
        ]
      }
      leads: {
        Row: {
          assigned_agent_id: string | null
          category: string | null
          chatbot_enabled: boolean | null
          created_at: string
          handoff_to_human: boolean | null
          id: string
          interested_product_id: string | null
          last_message_at: string | null
          name: string | null
          phone_number: string
          phone_number_id: string
          purchase_interested: boolean | null
          status: Database["public"]["Enums"]["lead_status"]
          updated_at: string
        }
        Insert: {
          assigned_agent_id?: string | null
          category?: string | null
          chatbot_enabled?: boolean | null
          created_at?: string
          handoff_to_human?: boolean | null
          id?: string
          interested_product_id?: string | null
          last_message_at?: string | null
          name?: string | null
          phone_number: string
          phone_number_id: string
          purchase_interested?: boolean | null
          status?: Database["public"]["Enums"]["lead_status"]
          updated_at?: string
        }
        Update: {
          assigned_agent_id?: string | null
          category?: string | null
          chatbot_enabled?: boolean | null
          created_at?: string
          handoff_to_human?: boolean | null
          id?: string
          interested_product_id?: string | null
          last_message_at?: string | null
          name?: string | null
          phone_number?: string
          phone_number_id?: string
          purchase_interested?: boolean | null
          status?: Database["public"]["Enums"]["lead_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "leads_interested_product_id_fkey"
            columns: ["interested_product_id"]
            isOneToOne: false
            referencedRelation: "catalog_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_phone_number_id_fkey"
            columns: ["phone_number_id"]
            isOneToOne: false
            referencedRelation: "phone_numbers"
            referencedColumns: ["phone_number_id"]
          },
        ]
      }
      marketing_campaigns: {
        Row: {
          assign_to_all_agents: boolean
          created_at: string
          created_by: string
          description: string | null
          id: string
          name: string
          paused_at: string | null
          phone_number_id: string | null
          scheduled_at: string | null
          send_option: string | null
          started_at: string | null
          status: Database["public"]["Enums"]["campaign_status"]
          updated_at: string
        }
        Insert: {
          assign_to_all_agents?: boolean
          created_at?: string
          created_by: string
          description?: string | null
          id?: string
          name: string
          paused_at?: string | null
          phone_number_id?: string | null
          scheduled_at?: string | null
          send_option?: string | null
          started_at?: string | null
          status?: Database["public"]["Enums"]["campaign_status"]
          updated_at?: string
        }
        Update: {
          assign_to_all_agents?: boolean
          created_at?: string
          created_by?: string
          description?: string | null
          id?: string
          name?: string
          paused_at?: string | null
          phone_number_id?: string | null
          scheduled_at?: string | null
          send_option?: string | null
          started_at?: string | null
          status?: Database["public"]["Enums"]["campaign_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "marketing_campaigns_phone_number_id_fkey"
            columns: ["phone_number_id"]
            isOneToOne: false
            referencedRelation: "phone_numbers"
            referencedColumns: ["phone_number_id"]
          },
        ]
      }
      messages: {
        Row: {
          content: string
          created_at: string
          direction: Database["public"]["Enums"]["message_direction"]
          flow_id: string | null
          id: string
          is_bot_message: boolean | null
          lead_id: string
          message_type: string | null
          sender_id: string | null
          template_name: string | null
          whatsapp_message_id: string | null
        }
        Insert: {
          content: string
          created_at?: string
          direction: Database["public"]["Enums"]["message_direction"]
          flow_id?: string | null
          id?: string
          is_bot_message?: boolean | null
          lead_id: string
          message_type?: string | null
          sender_id?: string | null
          template_name?: string | null
          whatsapp_message_id?: string | null
        }
        Update: {
          content?: string
          created_at?: string
          direction?: Database["public"]["Enums"]["message_direction"]
          flow_id?: string | null
          id?: string
          is_bot_message?: boolean | null
          lead_id?: string
          message_type?: string | null
          sender_id?: string | null
          template_name?: string | null
          whatsapp_message_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "messages_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          created_at: string
          id: string
          is_read: boolean | null
          lead_id: string | null
          message: string
          phone_number_id: string | null
          title: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          is_read?: boolean | null
          lead_id?: string | null
          message: string
          phone_number_id?: string | null
          title: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          is_read?: boolean | null
          lead_id?: string | null
          message?: string
          phone_number_id?: string | null
          title?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_phone_number_id_fkey"
            columns: ["phone_number_id"]
            isOneToOne: false
            referencedRelation: "phone_numbers"
            referencedColumns: ["phone_number_id"]
          },
        ]
      }
      orders: {
        Row: {
          assigned_agent_id: string | null
          created_at: string
          currency: string
          customer_name: string | null
          from_phone_number_id: string | null
          id: string
          lead_id: string | null
          notes: string | null
          order_message_id: string | null
          order_status: string
          paid_at: string | null
          payment_method: string | null
          payment_status: string
          phone_number: string
          product_id: string | null
          product_name: string
          product_price: number
          quantity: number
          razorpay_order_id: string | null
          razorpay_payment_id: string | null
          razorpay_payment_link_id: string | null
          razorpay_payment_link_url: string | null
          shipping_address: string | null
          total_amount: number
          updated_at: string
        }
        Insert: {
          assigned_agent_id?: string | null
          created_at?: string
          currency?: string
          customer_name?: string | null
          from_phone_number_id?: string | null
          id?: string
          lead_id?: string | null
          notes?: string | null
          order_message_id?: string | null
          order_status?: string
          paid_at?: string | null
          payment_method?: string | null
          payment_status?: string
          phone_number: string
          product_id?: string | null
          product_name: string
          product_price: number
          quantity?: number
          razorpay_order_id?: string | null
          razorpay_payment_id?: string | null
          razorpay_payment_link_id?: string | null
          razorpay_payment_link_url?: string | null
          shipping_address?: string | null
          total_amount: number
          updated_at?: string
        }
        Update: {
          assigned_agent_id?: string | null
          created_at?: string
          currency?: string
          customer_name?: string | null
          from_phone_number_id?: string | null
          id?: string
          lead_id?: string | null
          notes?: string | null
          order_message_id?: string | null
          order_status?: string
          paid_at?: string | null
          payment_method?: string | null
          payment_status?: string
          phone_number?: string
          product_id?: string | null
          product_name?: string
          product_price?: number
          quantity?: number
          razorpay_order_id?: string | null
          razorpay_payment_id?: string | null
          razorpay_payment_link_id?: string | null
          razorpay_payment_link_url?: string | null
          shipping_address?: string | null
          total_amount?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "orders_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "catalog_products"
            referencedColumns: ["id"]
          },
        ]
      }
      phone_numbers: {
        Row: {
          created_at: string
          display_phone_number: string
          id: string
          is_active: boolean
          is_verified: boolean
          phone_number_id: string
          quality_rating: string | null
          updated_at: string
          verified_name: string | null
          waba_id: string
        }
        Insert: {
          created_at?: string
          display_phone_number: string
          id?: string
          is_active?: boolean
          is_verified?: boolean
          phone_number_id: string
          quality_rating?: string | null
          updated_at?: string
          verified_name?: string | null
          waba_id: string
        }
        Update: {
          created_at?: string
          display_phone_number?: string
          id?: string
          is_active?: boolean
          is_verified?: boolean
          phone_number_id?: string
          quality_rating?: string | null
          updated_at?: string
          verified_name?: string | null
          waba_id?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          avatar_url: string | null
          category: string | null
          created_at: string
          full_name: string
          id: string
          is_online: boolean | null
          updated_at: string
          user_id: string
        }
        Insert: {
          avatar_url?: string | null
          category?: string | null
          created_at?: string
          full_name: string
          id?: string
          is_online?: boolean | null
          updated_at?: string
          user_id: string
        }
        Update: {
          avatar_url?: string | null
          category?: string | null
          created_at?: string
          full_name?: string
          id?: string
          is_online?: boolean | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      subscription_plans: {
        Row: {
          created_at: string
          currency: string
          description: string | null
          features: Json
          id: string
          is_active: boolean
          max_agents: number
          max_phone_numbers: number
          name: string
          price_monthly: number
          price_yearly: number | null
          sort_order: number
          updated_at: string
        }
        Insert: {
          created_at?: string
          currency?: string
          description?: string | null
          features?: Json
          id?: string
          is_active?: boolean
          max_agents?: number
          max_phone_numbers?: number
          name: string
          price_monthly: number
          price_yearly?: number | null
          sort_order?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          currency?: string
          description?: string | null
          features?: Json
          id?: string
          is_active?: boolean
          max_agents?: number
          max_phone_numbers?: number
          name?: string
          price_monthly?: number
          price_yearly?: number | null
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      user_subscriptions: {
        Row: {
          created_at: string
          expires_at: string | null
          id: string
          plan_id: string
          razorpay_payment_id: string | null
          razorpay_subscription_id: string | null
          started_at: string | null
          status: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          expires_at?: string | null
          id?: string
          plan_id: string
          razorpay_payment_id?: string | null
          razorpay_subscription_id?: string | null
          started_at?: string | null
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          expires_at?: string | null
          id?: string
          plan_id?: string
          razorpay_payment_id?: string | null
          razorpay_subscription_id?: string | null
          started_at?: string | null
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_subscriptions_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "subscription_plans"
            referencedColumns: ["id"]
          },
        ]
      }
      whatsapp_config: {
        Row: {
          created_at: string
          id: string
          is_active: boolean | null
          payment_gateway_name: string | null
          payment_gateway_type: string | null
          phone_number_id: string
          updated_at: string
          waba_id: string | null
          webhook_verify_token: string
        }
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean | null
          payment_gateway_name?: string | null
          payment_gateway_type?: string | null
          phone_number_id: string
          updated_at?: string
          waba_id?: string | null
          webhook_verify_token: string
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean | null
          payment_gateway_name?: string | null
          payment_gateway_type?: string | null
          phone_number_id?: string
          updated_at?: string
          waba_id?: string | null
          webhook_verify_token?: string
        }
        Relationships: []
      }
      whatsapp_flows: {
        Row: {
          categories: Json | null
          created_at: string
          flow_id: string
          id: string
          name: string
          phone_number_id: string | null
          status: string
          updated_at: string
        }
        Insert: {
          categories?: Json | null
          created_at?: string
          flow_id: string
          id?: string
          name: string
          phone_number_id?: string | null
          status: string
          updated_at?: string
        }
        Update: {
          categories?: Json | null
          created_at?: string
          flow_id?: string
          id?: string
          name?: string
          phone_number_id?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "whatsapp_flows_phone_number_id_fkey"
            columns: ["phone_number_id"]
            isOneToOne: false
            referencedRelation: "phone_numbers"
            referencedColumns: ["phone_number_id"]
          },
        ]
      }
      whatsapp_templates: {
        Row: {
          category: string | null
          components: Json | null
          created_at: string
          id: string
          language: string
          name: string
          phone_number_id: string | null
          status: string
          template_id: string
          updated_at: string
        }
        Insert: {
          category?: string | null
          components?: Json | null
          created_at?: string
          id?: string
          language: string
          name: string
          phone_number_id?: string | null
          status: string
          template_id: string
          updated_at?: string
        }
        Update: {
          category?: string | null
          components?: Json | null
          created_at?: string
          id?: string
          language?: string
          name?: string
          phone_number_id?: string | null
          status?: string
          template_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "whatsapp_templates_phone_number_id_fkey"
            columns: ["phone_number_id"]
            isOneToOne: false
            referencedRelation: "phone_numbers"
            referencedColumns: ["phone_number_id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      get_user_role: {
        Args: { _user_id: string }
        Returns: Database["public"]["Enums"]["app_role"]
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
    }
    Enums: {
      app_role: "admin" | "agent"
      campaign_status: "draft" | "active" | "paused" | "archived"
      enrollment_status: "active" | "completed" | "stopped" | "opted_out"
      lead_status: "new" | "active" | "closed"
      message_direction: "inbound" | "outbound"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "agent"],
      campaign_status: ["draft", "active", "paused", "archived"],
      enrollment_status: ["active", "completed", "stopped", "opted_out"],
      lead_status: ["new", "active", "closed"],
      message_direction: ["inbound", "outbound"],
    },
  },
} as const
