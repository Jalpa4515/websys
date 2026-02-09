-- Allow admins to delete leads (already covered by existing ALL policy)
-- Allow agents to delete their assigned leads
CREATE POLICY "Agents can delete assigned leads"
ON public.leads
FOR DELETE
USING (assigned_agent_id = auth.uid());

-- Allow deleting messages for leads (admins and agents with assigned leads)
CREATE POLICY "Admins can delete messages"
ON public.messages
FOR DELETE
USING (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Agents can delete messages for assigned leads"
ON public.messages
FOR DELETE
USING (EXISTS (
  SELECT 1 FROM leads
  WHERE leads.id = messages.lead_id
  AND leads.assigned_agent_id = auth.uid()
));

-- Allow deleting lead chatbot state
CREATE POLICY "Admins can delete lead chatbot state"
ON public.lead_chatbot_state
FOR DELETE
USING (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Agents can delete chatbot state for assigned leads"
ON public.lead_chatbot_state
FOR DELETE
USING (EXISTS (
  SELECT 1 FROM leads
  WHERE leads.id = lead_chatbot_state.lead_id
  AND leads.assigned_agent_id = auth.uid()
));

-- Allow deleting flow responses
CREATE POLICY "Admins can delete flow responses"
ON public.flow_responses
FOR DELETE
USING (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Agents can delete flow responses for assigned leads"
ON public.flow_responses
FOR DELETE
USING (EXISTS (
  SELECT 1 FROM leads
  WHERE leads.id = flow_responses.lead_id
  AND leads.assigned_agent_id = auth.uid()
));

-- Allow deleting campaign enrollments for leads
CREATE POLICY "Agents can delete campaign enrollments for assigned leads"
ON public.campaign_enrollments
FOR DELETE
USING (EXISTS (
  SELECT 1 FROM leads
  WHERE leads.id = campaign_enrollments.lead_id
  AND leads.assigned_agent_id = auth.uid()
));

-- Allow deleting notifications
CREATE POLICY "Admins can delete notifications"
ON public.notifications
FOR DELETE
USING (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Users can delete own notifications"
ON public.notifications
FOR DELETE
USING (user_id = auth.uid());

-- Allow updating contacts to remove lead reference
CREATE POLICY "Admins can update contacts"
ON public.contacts
FOR UPDATE
USING (has_role(auth.uid(), 'admin'::app_role));