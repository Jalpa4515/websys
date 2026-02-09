-- Add catalog consent tracking to lead_chatbot_state
ALTER TABLE public.lead_chatbot_state 
ADD COLUMN catalog_consent_asked BOOLEAN DEFAULT false,
ADD COLUMN catalog_consent_given BOOLEAN DEFAULT null;

-- Create mapping table for category to catalog template
CREATE TABLE public.category_catalog_mapping (
    id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    category TEXT NOT NULL UNIQUE,
    template_id UUID REFERENCES public.whatsapp_templates(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.category_catalog_mapping ENABLE ROW LEVEL SECURITY;

-- Admins can manage mappings
CREATE POLICY "Admins can manage category catalog mappings" 
ON public.category_catalog_mapping 
FOR ALL 
USING (public.has_role(auth.uid(), 'admin'));

-- All authenticated users can view mappings
CREATE POLICY "Authenticated users can view category catalog mappings" 
ON public.category_catalog_mapping 
FOR SELECT 
USING (auth.role() = 'authenticated');

-- Add trigger for updated_at
CREATE TRIGGER update_category_catalog_mapping_updated_at
BEFORE UPDATE ON public.category_catalog_mapping
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- Insert default mapping for Hair category (using the catalog template)
INSERT INTO public.category_catalog_mapping (category, template_id)
SELECT 'Hair', id FROM public.whatsapp_templates WHERE name = 'catalog' LIMIT 1
ON CONFLICT (category) DO NOTHING;