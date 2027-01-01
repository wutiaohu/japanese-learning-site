-- 当前数据库实际表结构（sqlite_master 原样导出，不含 sqlite 内部表）

CREATE TABLE "__drizzle_migrations" (
			id SERIAL PRIMARY KEY,
			hash text NOT NULL,
			created_at numeric
		);

CREATE TABLE activity (
  day TEXT PRIMARY KEY,
  count INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE card_state (
  word_id TEXT PRIMARY KEY,
  level INTEGER NOT NULL DEFAULT 0,
  due_date TEXT NOT NULL,
  correct INTEGER NOT NULL DEFAULT 0,
  wrong INTEGER NOT NULL DEFAULT 0,
  favorite INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL
, in_newbook INTEGER NOT NULL DEFAULT 0, learned_day TEXT, last_grade TEXT, mastered INTEGER NOT NULL DEFAULT 0, spell_wrong integer NOT NULL DEFAULT 0, newbook_day TEXT, favorite_day TEXT, wrong_day TEXT, wrong_cleared INTEGER NOT NULL DEFAULT 0, answer_wrong INTEGER NOT NULL DEFAULT 0);

CREATE TABLE corrections (
  word_id text PRIMARY KEY NOT NULL,
  text text NOT NULL,
  updated_at integer NOT NULL
);

CREATE TABLE custom_books (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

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
, origin TEXT NOT NULL DEFAULT '');

CREATE TABLE export_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  book_name TEXT NOT NULL,
  template TEXT NOT NULL,
  shuffled INTEGER NOT NULL DEFAULT 0,
  word_ids TEXT NOT NULL,
  page_count INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL
);

CREATE TABLE lesson_state (
  lesson_id TEXT PRIMARY KEY,
  completed_at TEXT NOT NULL
);

CREATE TABLE notes (
  word_id TEXT PRIMARY KEY,
  text TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE quiz_attempts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  mode TEXT NOT NULL,
  score INTEGER NOT NULL,
  total INTEGER NOT NULL,
  day TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE sentence_favs (
  id TEXT PRIMARY KEY,
  word_id TEXT NOT NULL,
  jp TEXT NOT NULL,
  zh TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE wordbook_words (
  book_id INTEGER NOT NULL,
  word_id TEXT NOT NULL
, added_day TEXT);

CREATE TABLE wordbooks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE wrong_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  word_id TEXT NOT NULL,
  day TEXT NOT NULL,
  kind TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE INDEX custom_words_book_idx ON custom_words (book_id, sort);

CREATE INDEX wrong_events_word_day_idx ON wrong_events (word_id, day);
