CREATE TABLE IF NOT EXISTS chapter_views (
  story   TEXT    NOT NULL,
  chapter INTEGER NOT NULL,
  views   INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (story, chapter)
);

-- M\u00e3 b\u00ed m\u1eadt webhook c\u1ee7a t\u1eebng kh\u00e1ch m\u1eddi + \u0111\u1ebfm s\u1ed1 l\u1ea7n b\u1ea5m build trong gi\u1edd (worker/guest-hook.js)
CREATE TABLE IF NOT EXISTS guest_hooks (
  source_id     TEXT    PRIMARY KEY,
  secret        TEXT    NOT NULL,
  window_start  INTEGER NOT NULL DEFAULT 0,
  window_count  INTEGER NOT NULL DEFAULT 0,
  last_dispatch INTEGER NOT NULL DEFAULT 0
);
