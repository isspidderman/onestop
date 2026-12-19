-- Append-only tables: snapshots, application events, audit logs and receipts
-- can never be changed or deleted through normal SQL. (A superuser can still
-- disable triggers; production app credentials must not be superuser.)
CREATE OR REPLACE FUNCTION onestop_forbid_mutation() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION '% on % is not allowed: table is append-only', TG_OP, TG_TABLE_NAME;
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
CREATE TRIGGER application_snapshots_immutable BEFORE UPDATE OR DELETE ON application_snapshots
  FOR EACH ROW EXECUTE FUNCTION onestop_forbid_mutation();
--> statement-breakpoint
CREATE TRIGGER application_events_immutable BEFORE UPDATE OR DELETE ON application_events
  FOR EACH ROW EXECUTE FUNCTION onestop_forbid_mutation();
--> statement-breakpoint
CREATE TRIGGER audit_logs_immutable BEFORE UPDATE OR DELETE ON audit_logs
  FOR EACH ROW EXECUTE FUNCTION onestop_forbid_mutation();
--> statement-breakpoint
CREATE TRIGGER receipts_immutable BEFORE UPDATE OR DELETE ON receipts
  FOR EACH ROW EXECUTE FUNCTION onestop_forbid_mutation();
--> statement-breakpoint
-- A published form version's definition can never change; edits create a new version.
CREATE OR REPLACE FUNCTION onestop_freeze_published_form() RETURNS trigger AS $$
BEGIN
  IF OLD.status <> 'draft' AND (NEW.definition IS DISTINCT FROM OLD.definition OR NEW.definition_hash IS DISTINCT FROM OLD.definition_hash) THEN
    RAISE EXCEPTION 'form version % is % and cannot be edited', OLD.id, OLD.status;
  END IF;
  IF OLD.status = 'archived' AND NEW.status <> 'archived' THEN
    RAISE EXCEPTION 'archived form versions cannot be re-published';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
CREATE TRIGGER form_versions_freeze BEFORE UPDATE ON form_versions
  FOR EACH ROW EXECUTE FUNCTION onestop_freeze_published_form();
--> statement-breakpoint
-- Cascading deletes from users would hit the immutable tables; account deletion is
-- implemented as anonymisation (see docs/SECURITY.md), so block hard deletes of users
-- that own applications.
CREATE OR REPLACE FUNCTION onestop_block_user_delete() RETURNS trigger AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM applications WHERE user_id = OLD.id) THEN
    RAISE EXCEPTION 'users with applications are anonymised, not deleted';
  END IF;
  RETURN OLD;
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
CREATE TRIGGER users_block_delete BEFORE DELETE ON users
  FOR EACH ROW EXECUTE FUNCTION onestop_block_user_delete();
