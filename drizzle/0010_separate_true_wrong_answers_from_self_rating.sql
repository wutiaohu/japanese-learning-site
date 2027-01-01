ALTER TABLE card_state ADD COLUMN answer_wrong INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
UPDATE card_state
SET answer_wrong = (
  SELECT COUNT(*)
  FROM wrong_events
  WHERE wrong_events.word_id = card_state.word_id
    AND wrong_events.kind = 'quiz'
);
--> statement-breakpoint
DELETE FROM wrong_events WHERE kind = 'review';
--> statement-breakpoint
UPDATE card_state
SET wrong_day = NULL, wrong_cleared = 0
WHERE answer_wrong = 0 AND spell_wrong = 0;
