CREATE TABLE custom_books (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE custom_words (
  id TEXT PRIMARY KEY,
  book_id INTEGER NOT NULL,
  sort INTEGER NOT NULL DEFAULT 0,
  word TEXT NOT NULL,
  reading TEXT NOT NULL DEFAULT '',
  zh TEXT NOT NULL DEFAULT '',
  pos TEXT NOT NULL DEFAULT '',
  ex_jp TEXT NOT NULL DEFAULT '',
  ex_zh TEXT NOT NULL DEFAULT '',
  unit TEXT NOT NULL DEFAULT '自制词书',
  reuse_id TEXT
);
--> statement-breakpoint
CREATE INDEX custom_words_book_idx ON custom_words (book_id, sort);
