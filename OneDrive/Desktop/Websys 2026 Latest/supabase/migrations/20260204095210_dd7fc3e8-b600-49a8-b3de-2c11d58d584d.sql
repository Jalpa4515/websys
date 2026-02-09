-- Create orders table for tracking purchases
CREATE TABLE public.orders (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  lead_id UUID REFERENCES public.leads(id) ON DELETE SET NULL,
  phone_number TEXT NOT NULL,
  product_id UUID REFERENCES public.catalog_products(id) ON DELETE SET NULL,
  product_name TEXT NOT NULL,
  product_price NUMERIC NOT NULL,
  quantity INTEGER NOT NULL DEFAULT 1,
  total_amount NUMERIC NOT NULL,
  currency TEXT NOT NULL DEFAULT 'INR',
  
  -- Payment details
  payment_status TEXT NOT NULL DEFAULT 'pending' CHECK (payment_status IN ('pending', 'paid', 'failed', 'refunded')),
  payment_method TEXT DEFAULT 'upi',
  razorpay_order_id TEXT,
  razorpay_payment_id TEXT,
  razorpay_payment_link_id TEXT,
  razorpay_payment_link_url TEXT,
  
  -- Order status
  order_status TEXT NOT NULL DEFAULT 'created' CHECK (order_status IN ('created', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled')),
  
  -- Agent assignment
  assigned_agent_id UUID,
  
  -- Timestamps
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  paid_at TIMESTAMP WITH TIME ZONE,
  
  -- Customer details from lead
  customer_name TEXT,
  shipping_address TEXT,
  notes TEXT
);

-- Enable RLS
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;

-- Policies: Admins can do everything, agents can view/update assigned orders
CREATE POLICY "Admins can manage all orders" 
ON public.orders 
FOR ALL 
USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Agents can view assigned orders" 
ON public.orders 
FOR SELECT 
USING (assigned_agent_id = auth.uid());

CREATE POLICY "Agents can update assigned orders" 
ON public.orders 
FOR UPDATE 
USING (assigned_agent_id = auth.uid());

-- Enable realtime for orders
ALTER PUBLICATION supabase_realtime ADD TABLE public.orders;

-- Trigger to update updated_at
CREATE TRIGGER update_orders_updated_at
BEFORE UPDATE ON public.orders
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- Index for faster lookups
CREATE INDEX idx_orders_lead_id ON public.orders(lead_id);
CREATE INDEX idx_orders_razorpay_order_id ON public.orders(razorpay_order_id);
CREATE INDEX idx_orders_payment_status ON public.orders(payment_status);
CREATE INDEX idx_orders_assigned_agent_id ON public.orders(assigned_agent_id);