-- Allow all authenticated users to read chatbot_settings (needed for category selection)
CREATE POLICY "Authenticated users can read chatbot settings"
ON public.chatbot_settings
FOR SELECT
TO authenticated
USING (true);