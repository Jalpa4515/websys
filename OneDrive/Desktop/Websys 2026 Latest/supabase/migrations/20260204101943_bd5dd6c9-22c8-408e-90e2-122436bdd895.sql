-- Add product selection and purchase intent tracking to lead_chatbot_state
ALTER TABLE public.lead_chatbot_state
ADD COLUMN IF NOT EXISTS awaiting_product_selection BOOLEAN DEFAULT false,
ADD COLUMN IF NOT EXISTS selected_product_id UUID REFERENCES public.catalog_products(id),
ADD COLUMN IF NOT EXISTS awaiting_purchase_confirmation BOOLEAN DEFAULT false,
ADD COLUMN IF NOT EXISTS purchase_interested BOOLEAN DEFAULT false;

-- Add purchase intent flag to leads table for quick filtering
ALTER TABLE public.leads
ADD COLUMN IF NOT EXISTS purchase_interested BOOLEAN DEFAULT false,
ADD COLUMN IF NOT EXISTS interested_product_id UUID REFERENCES public.catalog_products(id);

-- Add index for filtering purchase-interested leads
CREATE INDEX IF NOT EXISTS idx_leads_purchase_interested ON public.leads(purchase_interested) WHERE purchase_interested = true;

-- Add comments
COMMENT ON COLUMN public.lead_chatbot_state.awaiting_product_selection IS 'True when waiting for user to select a product from catalog';
COMMENT ON COLUMN public.lead_chatbot_state.awaiting_purchase_confirmation IS 'True when waiting for Yes/No purchase confirmation';
COMMENT ON COLUMN public.lead_chatbot_state.purchase_interested IS 'True if user confirmed purchase interest';
COMMENT ON COLUMN public.leads.purchase_interested IS 'Quick flag for leads with confirmed purchase interest';