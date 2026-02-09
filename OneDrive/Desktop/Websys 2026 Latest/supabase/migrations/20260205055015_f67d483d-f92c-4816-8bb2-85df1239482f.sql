-- Fix phone number isolation: allow the same customer phone across multiple business phone numbers

-- 1) Backfill missing contacts.phone_number_id from related lead
UPDATE public.contacts c
SET phone_number_id = l.phone_number_id
FROM public.leads l
WHERE c.phone_number_id IS NULL
  AND c.lead_id = l.id
  AND l.phone_number_id IS NOT NULL;

-- 2) Ensure phone_number_id is required (enforces isolation going forward)
ALTER TABLE public.leads
  ALTER COLUMN phone_number_id SET NOT NULL;

ALTER TABLE public.contacts
  ALTER COLUMN phone_number_id SET NOT NULL;

-- 3) Replace incorrect global-unique constraints with composite uniqueness
ALTER TABLE public.contacts DROP CONSTRAINT IF EXISTS contacts_phone_number_key;
ALTER TABLE public.leads DROP CONSTRAINT IF EXISTS leads_phone_number_key;

ALTER TABLE public.contacts
  ADD CONSTRAINT contacts_phone_number_phone_number_id_key UNIQUE (phone_number, phone_number_id);

ALTER TABLE public.leads
  ADD CONSTRAINT leads_phone_number_phone_number_id_key UNIQUE (phone_number, phone_number_id);

-- 4) Update lead->contact sync to respect per-business-number uniqueness
CREATE OR REPLACE FUNCTION public.sync_lead_to_contact()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
    INSERT INTO public.contacts (name, phone_number, phone_number_id, source, lead_id, category)
    VALUES (
        COALESCE(NEW.name, NEW.phone_number),
        NEW.phone_number,
        NEW.phone_number_id,
        'lead',
        NEW.id,
        NEW.category
    )
    ON CONFLICT (phone_number, phone_number_id) DO UPDATE SET
        name = COALESCE(EXCLUDED.name, contacts.name),
        lead_id = EXCLUDED.lead_id,
        category = COALESCE(EXCLUDED.category, contacts.category),
        updated_at = now();

    RETURN NEW;
END;
$function$;