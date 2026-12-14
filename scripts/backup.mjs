import {resolve} from 'node:path';
import {openDatabase,databaseBackup} from '../server/database.mjs';
if(!process.env.DATA_DIR)throw Error('DATA_DIR is required');
const database=openDatabase(resolve(process.env.DATA_DIR,'weluwan.sqlite'));
try{const file=await databaseBackup(database.sqlite,process.env.DATA_DIR,Number(process.env.BACKUP_KEEP||7));console.log('Database backup saved:',file);}finally{database.close();}
