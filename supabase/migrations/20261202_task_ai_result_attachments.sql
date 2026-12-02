-- Ensure Hermes can attach generated result documents to tasks.
-- Safe to run against databases where the earlier task-attachment migration was skipped.
ALTER TABLE public.attachments
  DROP CONSTRAINT IF EXISTS attachments_entity_type_check;

ALTER TABLE public.attachments
  ADD CONSTRAINT attachments_entity_type_check
  CHECK (entity_type IN ('order', 'customer', 'product', 'task'));

CREATE INDEX IF NOT EXISTS idx_attachments_task
  ON public.attachments(entity_id)
  WHERE entity_type = 'task';
