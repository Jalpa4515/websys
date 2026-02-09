-- Create phone_numbers table to store multiple verified WhatsApp phone numbers
CREATE TABLE public.phone_numbers (
    id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    phone_number_id TEXT NOT NULL UNIQUE,
    display_phone_number TEXT NOT NULL,
    verified_name TEXT,
    quality_rating TEXT,
    is_verified BOOLEAN NOT NULL DEFAULT false,
    is_active BOOLEAN NOT NULL DEFAULT true,
    waba_id TEXT NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.phone_numbers ENABLE ROW LEVEL SECURITY;

-- Only admins can manage phone numbers
CREATE POLICY "Admins can manage phone numbers" 
ON public.phone_numbers 
FOR ALL 
USING (has_role(auth.uid(), 'admin'::app_role));

-- All authenticated users can view phone numbers
CREATE POLICY "Authenticated users can view phone numbers" 
ON public.phone_numbers 
FOR SELECT 
USING (auth.uid() IS NOT NULL);

-- Add trigger for updated_at
CREATE TRIGGER update_phone_numbers_updated_at
BEFORE UPDATE ON public.phone_numbers
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();