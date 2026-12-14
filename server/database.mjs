import {DatabaseSync,backup} from 'node:sqlite';
import {readFileSync,readdirSync,mkdirSync,chmodSync,existsSync,unlinkSync,renameSync} from 'node:fs';
import {join,dirname,resolve} from 'node:path';
import {createHash} from 'node:crypto';
export function openDatabase(filename,{migrationDir=new URL('../drizzle/',import.meta.url)}={}){
 if(filename!==':memory:')mkdirSync(dirname(filename),{recursive:true,mode:0o700});
 const sqlite=new DatabaseSync(filename);sqlite.exec('PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;');
 if(filename!==':memory:')chmodSync(filename,0o600);
 sqlite.exec('CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY, checksum TEXT NOT NULL, applied_at INTEGER NOT NULL)');
 for(const name of readdirSync(migrationDir).filter(f=>/^\d+.*\.sql$/.test(f)).sort()){
  const file=migrationDir instanceof URL?new URL(name,migrationDir):join(migrationDir,name),sql=readFileSync(file,'utf8'),checksum=createHash('sha256').update(sql).digest('hex');const previous=sqlite.prepare('SELECT checksum FROM schema_migrations WHERE name=?').get(name);
  if(previous){if(previous.checksum!==checksum)throw Error('Applied migration changed: '+name);continue;}
  sqlite.exec('BEGIN IMMEDIATE');try{sqlite.exec(sql);sqlite.prepare('INSERT INTO schema_migrations VALUES (?,?,?)').run(name,checksum,Date.now());sqlite.exec('COMMIT');}catch(e){sqlite.exec('ROLLBACK');throw e;}
 }
 class Statement{constructor(sql,args=[]){this.sql=sql;this.args=args;}bind(...args){return new Statement(this.sql,args);}first(){return Promise.resolve(sqlite.prepare(this.sql).get(...this.args)||null);}all(){return Promise.resolve({results:sqlite.prepare(this.sql).all(...this.args)});}runSync(){const r=sqlite.prepare(this.sql).run(...this.args);return{success:true,meta:{changes:Number(r.changes)}};}run(){return Promise.resolve(this.runSync());}}
 const db={prepare:sql=>new Statement(sql),batch(statements){sqlite.exec('BEGIN IMMEDIATE');try{const results=statements.map(s=>s.runSync());sqlite.exec('COMMIT');return Promise.resolve(results);}catch(e){sqlite.exec('ROLLBACK');return Promise.reject(e);}}};
 return {sqlite,db,close:()=>sqlite.close()};
}
export async function databaseBackup(sqlite,dataDir,keep=7){const dir=resolve(dataDir,'backups');mkdirSync(dir,{recursive:true,mode:0o700});const name='weluwan-'+new Date().toISOString().replace(/[:.]/g,'-')+'.sqlite',file=join(dir,name);await backup(sqlite,file+'.partial');chmodSync(file+'.partial',0o600);renameSync(file+'.partial',file);const files=readdirSync(dir).filter(n=>/^weluwan-.*\.sqlite$/.test(n)).sort().reverse();for(const old of files.slice(keep))unlinkSync(join(dir,old));return file;}
