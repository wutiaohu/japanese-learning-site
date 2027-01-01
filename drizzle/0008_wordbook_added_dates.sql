ALTER TABLE card_state ADD COLUMN newbook_day TEXT;
--> statement-breakpoint
ALTER TABLE card_state ADD COLUMN favorite_day TEXT;
--> statement-breakpoint
ALTER TABLE card_state ADD COLUMN wrong_day TEXT;
--> statement-breakpoint
ALTER TABLE card_state ADD COLUMN wrong_cleared INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE wordbook_words ADD COLUMN added_day TEXT;
