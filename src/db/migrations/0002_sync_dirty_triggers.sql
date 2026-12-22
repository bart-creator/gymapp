-- A local edit (new client_updated_at, server_rev untouched) marks the row as not yet sent: server_rev = NULL.
-- Rows written by the sync itself set server_rev in the same statement, so they stay clean.
CREATE TRIGGER people_dirty AFTER UPDATE OF client_updated_at ON people
WHEN NEW.client_updated_at <> OLD.client_updated_at AND NEW.server_rev IS OLD.server_rev
BEGIN UPDATE people SET server_rev = NULL WHERE id = NEW.id; END;
--> statement-breakpoint
CREATE TRIGGER exercises_dirty AFTER UPDATE OF client_updated_at ON exercises
WHEN NEW.client_updated_at <> OLD.client_updated_at AND NEW.server_rev IS OLD.server_rev
BEGIN UPDATE exercises SET server_rev = NULL WHERE id = NEW.id; END;
--> statement-breakpoint
CREATE TRIGGER plan_items_dirty AFTER UPDATE OF client_updated_at ON plan_items
WHEN NEW.client_updated_at <> OLD.client_updated_at AND NEW.server_rev IS OLD.server_rev
BEGIN UPDATE plan_items SET server_rev = NULL WHERE id = NEW.id; END;
--> statement-breakpoint
CREATE TRIGGER cycles_dirty AFTER UPDATE OF client_updated_at ON cycles
WHEN NEW.client_updated_at <> OLD.client_updated_at AND NEW.server_rev IS OLD.server_rev
BEGIN UPDATE cycles SET server_rev = NULL WHERE id = NEW.id; END;
--> statement-breakpoint
CREATE TRIGGER workouts_dirty AFTER UPDATE OF client_updated_at ON workouts
WHEN NEW.client_updated_at <> OLD.client_updated_at AND NEW.server_rev IS OLD.server_rev
BEGIN UPDATE workouts SET server_rev = NULL WHERE id = NEW.id; END;
--> statement-breakpoint
CREATE TRIGGER workout_participants_dirty AFTER UPDATE OF client_updated_at ON workout_participants
WHEN NEW.client_updated_at <> OLD.client_updated_at AND NEW.server_rev IS OLD.server_rev
BEGIN UPDATE workout_participants SET server_rev = NULL WHERE id = NEW.id; END;
--> statement-breakpoint
CREATE TRIGGER workout_items_dirty AFTER UPDATE OF client_updated_at ON workout_items
WHEN NEW.client_updated_at <> OLD.client_updated_at AND NEW.server_rev IS OLD.server_rev
BEGIN UPDATE workout_items SET server_rev = NULL WHERE id = NEW.id; END;
--> statement-breakpoint
CREATE TRIGGER set_logs_dirty AFTER UPDATE OF client_updated_at ON set_logs
WHEN NEW.client_updated_at <> OLD.client_updated_at AND NEW.server_rev IS OLD.server_rev
BEGIN UPDATE set_logs SET server_rev = NULL WHERE id = NEW.id; END;
--> statement-breakpoint
CREATE TRIGGER body_weights_dirty AFTER UPDATE OF client_updated_at ON body_weights
WHEN NEW.client_updated_at <> OLD.client_updated_at AND NEW.server_rev IS OLD.server_rev
BEGIN UPDATE body_weights SET server_rev = NULL WHERE id = NEW.id; END;
--> statement-breakpoint
CREATE TRIGGER exercise_notes_dirty AFTER UPDATE OF client_updated_at ON exercise_notes
WHEN NEW.client_updated_at <> OLD.client_updated_at AND NEW.server_rev IS OLD.server_rev
BEGIN UPDATE exercise_notes SET server_rev = NULL WHERE id = NEW.id; END;
