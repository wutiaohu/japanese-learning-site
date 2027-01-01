ALTER TABLE card_state ADD COLUMN mastered INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
CREATE TABLE notes (
  word_id TEXT PRIMARY KEY,
  text TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE wordbooks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE wordbook_words (
  book_id INTEGER NOT NULL,
  word_id TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE sentence_favs (
  id TEXT PRIMARY KEY,
  word_id TEXT NOT NULL,
  jp TEXT NOT NULL,
  zh TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
