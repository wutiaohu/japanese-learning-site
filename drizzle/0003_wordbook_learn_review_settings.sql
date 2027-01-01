ALTER TABLE card_state ADD COLUMN in_newbook INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE card_state ADD COLUMN learned_day TEXT;
--> statement-breakpoint
ALTER TABLE card_state ADD COLUMN last_grade TEXT;
--> statement-breakpoint
CREATE TABLE settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
