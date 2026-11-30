import { backup, DatabaseSync } from 'node:sqlite';
import { existsSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

const source = resolve(process.env.DB_PATH || 'data/khata.sqlite');
const target = resolve(process.argv[2] || `data/backups/khata-${new Date().toISOString().replaceAll(':','-')}.sqlite`);
if (!existsSync(source) || existsSync(target)) {
  throw new Error('The source must exist and the destination must be new.');
}
mkdirSync(dirname(target), { recursive:true });
const live = new DatabaseSync(source, {readOnly:true});
try {
  await backup(live, target);
  const copy = new DatabaseSync(target, {readOnly:true});
  try {
    const check=copy.prepare('PRAGMA quick_check').get();
    if (check?.quick_check!=='ok') throw new Error('Backup integrity check failed.');
  } finally { copy.close(); }
} finally { live.close(); }
console.log(`Verified backup: ${target}`);
