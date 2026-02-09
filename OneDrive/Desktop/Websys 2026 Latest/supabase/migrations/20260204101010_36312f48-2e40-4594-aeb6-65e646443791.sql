-- Add payment gateway configuration to whatsapp_config
ALTER TABLE public.whatsapp_config 
ADD COLUMN IF NOT EXISTS payment_gateway_name TEXT DEFAULT NULL,
ADD COLUMN IF NOT EXISTS payment_gateway_type TEXT DEFAULT 'razorpay';

-- Add order tracking fields to orders table
ALTER TABLE public.orders
ADD COLUMN IF NOT EXISTS from_phone_number_id TEXT,
ADD COLUMN IF NOT EXISTS order_message_id TEXT;

-- Create index for faster order lookups by reference_id
CREATE INDEX IF NOT EXISTS idx_orders_razorpay_order_id ON public.orders(razorpay_order_id);
CREATE INDEX IF NOT EXISTS idx_orders_phone_number ON public.orders(phone_number);
CREATE INDEX IF NOT EXISTS idx_orders_payment_status ON public.orders(payment_status);

-- Add comments for clarity
COMMENT ON COLUMN public.whatsapp_config.payment_gateway_name IS 'Payment configuration name as set in Meta Business Manager';
COMMENT ON COLUMN public.whatsapp_config.payment_gateway_type IS 'Payment gateway type: razorpay or payu';