CREATE TABLE IF NOT EXISTS events (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  date TEXT NOT NULL,          -- AAAA-MM-DD (primeira ocorrência)
  time TEXT,                   -- HH:MM (vazio = dia todo)
  end_time TEXT,
  who TEXT NOT NULL DEFAULT 'ambos',  -- 'a', 'b' ou 'ambos'
  category TEXT NOT NULL DEFAULT 'outro',
  location TEXT,
  notes TEXT,
  recur TEXT NOT NULL DEFAULT 'none', -- none | weekly | biweekly | monthly | yearly
  until TEXT,
  skips TEXT,                  -- datas excluídas de uma série, separadas por vírgula
  reminders TEXT,              -- minutos antes, ex.: "120,30"
  created_by TEXT,
  updated_at INTEGER
);
CREATE INDEX IF NOT EXISTS idx_events_date ON events(date);

CREATE TABLE IF NOT EXISTS subs (
  endpoint TEXT PRIMARY KEY,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  person TEXT NOT NULL,
  created_at INTEGER
);

CREATE TABLE IF NOT EXISTS sent (
  event_id TEXT NOT NULL,
  occ_date TEXT NOT NULL,
  kind TEXT NOT NULL,
  sent_at INTEGER,
  PRIMARY KEY (event_id, occ_date, kind)
);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT
);
INSERT OR IGNORE INTO settings (key, value) VALUES ('nome_a', 'Nathan'), ('nome_b', 'Lorrana'), ('resumo_hora', '07:00'), ('resumo_noite', '21:30'), ('avisar_novo', '1');
