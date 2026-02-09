-- Add waba_id column to whatsapp_config
ALTER TABLE public.whatsapp_config 
ADD COLUMN IF NOT EXISTS waba_id TEXT;