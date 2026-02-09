-- Add scheduling fields to marketing_campaigns
ALTER TABLE public.marketing_campaigns
ADD COLUMN IF NOT EXISTS scheduled_at TIMESTAMP WITH TIME ZONE DEFAULT NULL,
ADD COLUMN IF NOT EXISTS send_option TEXT DEFAULT 'now' CHECK (send_option IN ('now', 'scheduled'));

-- Add label field to contacts for grouping/filtering
ALTER TABLE public.contacts
ADD COLUMN IF NOT EXISTS label TEXT DEFAULT NULL;

-- Create index for scheduled campaigns
CREATE INDEX IF NOT EXISTS idx_campaigns_scheduled_at ON public.marketing_campaigns (scheduled_at) WHERE scheduled_at IS NOT NULL;