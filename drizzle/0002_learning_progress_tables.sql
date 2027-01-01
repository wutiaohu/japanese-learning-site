DROP TABLE entries;
--> statement-breakpoint
DROP TABLE entry_details;
--> statement-breakpoint
CREATE TABLE card_state (
  word_id TEXT PRIMARY KEY,
  level INTEGER NOT NULL DEFAULT 0,
  due_date TEXT NOT NULL,
  correct INTEGER NOT NULL DEFAULT 0,
  wrong INTEGER NOT NULL DEFAULT 0,
  favorite INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE lesson_state (
  lesson_id TEXT PRIMARY KEY,
  completed_at TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE quiz_attempts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  mode TEXT NOT NULL,
  score INTEGER NOT NULL,
  total INTEGER NOT NULL,
  day TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE activity (
  day TEXT PRIMARY KEY,
  count INTEGER NOT NULL DEFAULT 0
);
