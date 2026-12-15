import {readdirSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
for(const dir of ['server','lib','public','scripts'])for(const file of readdirSync(dir)){if(!/\.(m?js)$/.test(file)||file==='leaflet.js')continue;const r=spawnSync(process.execPath,['--check',join(dir,file)],{stdio:'inherit'});if(r.status)process.exit(r.status);}
if(/ChatGPT|signin-with-chatgpt|oai-authenticated/.test(readFileSync('public/investigation.html','utf8')+readFileSync('public/investigation.js','utf8')))throw Error('Standalone UI contains platform sign-in references');
console.log('JavaScript checks passed; standalone UI uses LINE sign-in.');

const ui=readFileSync('public/investigation.html','utf8')+readFileSync('public/investigation.js','utf8');if(/geolocation|watchPosition|shifts\/start|api\('positions|vendor\/leaflet|data-page="map"|data-page="work"/.test(ui))throw Error('Investigation UI contains a retired field-duty workflow');
