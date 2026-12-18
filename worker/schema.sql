CREATE TABLE IF NOT EXISTS chapter_views (
  story   TEXT    NOT NULL,
  chapter INTEGER NOT NULL,
  views   INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (story, chapter)
);
