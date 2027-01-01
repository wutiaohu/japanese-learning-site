ALTER TABLE card_state ADD COLUMN spell_wrong integer NOT NULL DEFAULT 0;
--> statement-breakpoint
CREATE TABLE corrections (
  word_id text PRIMARY KEY NOT NULL,
  text text NOT NULL,
  updated_at integer NOT NULL
);
