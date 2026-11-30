import type { DatabaseSync } from 'node:sqlite';

const migrations = [
  `ALTER TABLE person ADD COLUMN phone TEXT;
   ALTER TABLE shop ADD COLUMN locale TEXT DEFAULT 'hi';
   ALTER TABLE turn ADD COLUMN created INTEGER;
   ALTER TABLE login_session ADD COLUMN label TEXT DEFAULT 'Browser';
   ALTER TABLE login_session ADD COLUMN created INTEGER;
   ALTER TABLE login_session ADD COLUMN last_seen INTEGER;
   CREATE TABLE reminder(shop TEXT REFERENCES shop ON DELETE CASCADE, id TEXT, person TEXT, created_utc TEXT, amount_paise_at_send INTEGER, channel TEXT, draft_id TEXT, PRIMARY KEY(shop,id), UNIQUE(shop,draft_id), FOREIGN KEY(shop,person) REFERENCES person ON DELETE CASCADE);`,
  `CREATE TABLE mobile_session(shop TEXT REFERENCES shop ON DELETE CASCADE, family TEXT, access TEXT UNIQUE, refresh TEXT UNIQUE, access_until INTEGER, refresh_until INTEGER, used INTEGER DEFAULT 0, label TEXT, created INTEGER, last_seen INTEGER, PRIMARY KEY(shop,refresh));
   CREATE INDEX mobile_family ON mobile_session(shop,family);`,
  `ALTER TABLE owner ADD COLUMN verified_at INTEGER;
   ALTER TABLE owner ADD COLUMN failed_count INTEGER DEFAULT 0;
   ALTER TABLE owner ADD COLUMN failed_since INTEGER DEFAULT 0;
   ALTER TABLE owner ADD COLUMN locked_until INTEGER DEFAULT 0;
   CREATE TABLE reset_token(digest TEXT PRIMARY KEY, owner_email TEXT REFERENCES owner(email) ON DELETE CASCADE ON UPDATE CASCADE, expires INTEGER, purpose TEXT);`,
  `CREATE TABLE import_batch(shop TEXT REFERENCES shop ON DELETE CASCADE,id TEXT,created INTEGER,undone INTEGER,PRIMARY KEY(shop,id));
   ALTER TABLE entry ADD COLUMN import_batch TEXT;
   CREATE INDEX entry_import ON entry(shop,import_batch);`
];
export function migrate(db: DatabaseSync) {
  db.exec('CREATE TABLE IF NOT EXISTS schema_version(version INTEGER PRIMARY KEY); BEGIN IMMEDIATE');
  try {
    const version=Number(db.prepare('SELECT MAX(version) AS version FROM schema_version').get()?.version??0);
    for(let i=version;i<migrations.length;i++){
      db.exec(migrations[i]);
      db.prepare('INSERT INTO schema_version VALUES(?)').run(i+1);
    }
    db.exec('COMMIT');
  } catch(error) {db.exec('ROLLBACK');throw error;}
}
