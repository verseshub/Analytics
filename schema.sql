CREATE TABLE IF NOT EXISTS events (
  app TEXT NOT NULL, event_id TEXT NOT NULL, visitor TEXT NOT NULL,
  event TEXT NOT NULL, item TEXT NOT NULL DEFAULT '', version TEXT NOT NULL DEFAULT '',
  mode TEXT NOT NULL CHECK(mode IN ('browser','pwa')),
  occurred INTEGER NOT NULL, received INTEGER NOT NULL, country TEXT NOT NULL,
  PRIMARY KEY(app,event_id)
);
CREATE INDEX IF NOT EXISTS events_time ON events(occurred,app);
CREATE INDEX IF NOT EXISTS events_visitor ON events(app,visitor,occurred);
