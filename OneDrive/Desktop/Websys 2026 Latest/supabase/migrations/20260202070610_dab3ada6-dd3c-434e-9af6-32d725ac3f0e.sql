-- Add 'draft' status to campaign_status enum for campaigns that haven't started
ALTER TYPE campaign_status ADD VALUE IF NOT EXISTS 'draft' BEFORE 'active';

-- Add started_at column to track when campaign was first started
ALTER TABLE public.marketing_campaigns
ADD COLUMN IF NOT EXISTS started_at TIMESTAMP WITH TIME ZONE DEFAULT NULL;