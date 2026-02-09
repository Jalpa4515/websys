-- STRICT PHONE NUMBER ISOLATION MIGRATION
-- Add phone_number_id to all entities that need per-phone-number isolation

-- 1. Add phone_number_id to chatbot_settings (per-phone chatbot config)
ALTER TABLE public.chatbot_settings 
ADD COLUMN IF NOT EXISTS phone_number_id TEXT;

-- Create unique constraint so each phone number has its own settings
ALTER TABLE public.chatbot_settings 
ADD CONSTRAINT chatbot_settings_phone_number_id_key UNIQUE (phone_number_id);

-- Add foreign key reference
ALTER TABLE public.chatbot_settings 
ADD CONSTRAINT chatbot_settings_phone_number_id_fkey 
FOREIGN KEY (phone_number_id) REFERENCES public.phone_numbers(phone_number_id) ON DELETE CASCADE;

-- 2. Add phone_number_id to chatbot_category_questions (per-phone Q/A)
ALTER TABLE public.chatbot_category_questions 
ADD COLUMN IF NOT EXISTS phone_number_id TEXT;

-- Add foreign key reference
ALTER TABLE public.chatbot_category_questions 
ADD CONSTRAINT chatbot_category_questions_phone_number_id_fkey 
FOREIGN KEY (phone_number_id) REFERENCES public.phone_numbers(phone_number_id) ON DELETE CASCADE;

-- Create index for fast lookups
CREATE INDEX IF NOT EXISTS idx_chatbot_questions_phone_number_id 
ON public.chatbot_category_questions(phone_number_id);

-- 3. Add phone_number_id to catalog_products (per-phone product catalog)
ALTER TABLE public.catalog_products 
ADD COLUMN IF NOT EXISTS phone_number_id TEXT;

-- Add foreign key reference
ALTER TABLE public.catalog_products 
ADD CONSTRAINT catalog_products_phone_number_id_fkey 
FOREIGN KEY (phone_number_id) REFERENCES public.phone_numbers(phone_number_id) ON DELETE CASCADE;

-- Create index for fast lookups
CREATE INDEX IF NOT EXISTS idx_catalog_products_phone_number_id 
ON public.catalog_products(phone_number_id);

-- 4. Add phone_number_id to category_catalog_mapping (per-phone catalog templates)
ALTER TABLE public.category_catalog_mapping 
ADD COLUMN IF NOT EXISTS phone_number_id TEXT;

-- Add foreign key reference
ALTER TABLE public.category_catalog_mapping 
ADD CONSTRAINT category_catalog_mapping_phone_number_id_fkey 
FOREIGN KEY (phone_number_id) REFERENCES public.phone_numbers(phone_number_id) ON DELETE CASCADE;

-- Create index for fast lookups
CREATE INDEX IF NOT EXISTS idx_category_catalog_mapping_phone_number_id 
ON public.category_catalog_mapping(phone_number_id);

-- 5. Add phone_number_id to whatsapp_templates (per-phone synced templates)
ALTER TABLE public.whatsapp_templates 
ADD COLUMN IF NOT EXISTS phone_number_id TEXT;

-- Add foreign key reference
ALTER TABLE public.whatsapp_templates 
ADD CONSTRAINT whatsapp_templates_phone_number_id_fkey 
FOREIGN KEY (phone_number_id) REFERENCES public.phone_numbers(phone_number_id) ON DELETE CASCADE;

-- Create index for fast lookups
CREATE INDEX IF NOT EXISTS idx_whatsapp_templates_phone_number_id 
ON public.whatsapp_templates(phone_number_id);

-- 6. Add phone_number_id to whatsapp_flows (per-phone synced flows)
ALTER TABLE public.whatsapp_flows 
ADD COLUMN IF NOT EXISTS phone_number_id TEXT;

-- Add foreign key reference
ALTER TABLE public.whatsapp_flows 
ADD CONSTRAINT whatsapp_flows_phone_number_id_fkey 
FOREIGN KEY (phone_number_id) REFERENCES public.phone_numbers(phone_number_id) ON DELETE CASCADE;

-- Create index for fast lookups
CREATE INDEX IF NOT EXISTS idx_whatsapp_flows_phone_number_id 
ON public.whatsapp_flows(phone_number_id);