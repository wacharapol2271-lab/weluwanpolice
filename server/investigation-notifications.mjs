import {ALERT_SELECT,alertPermitted,missionNotice,MISSION_LABELS} from '../lib/investigation.mjs';
export async function processMissionOutbox({sqlite,config,fetcher=fetch,now=Date.now,logger=console}){
 if(!config.pushToken)return;const at=now();sqlite.prepare("UPDATE investigation_alerts SET status='error',next_at=? WHERE status='sending' AND updated_at<?").run(at,at-120000);
 const jobs=sqlite.prepare(ALERT_SELECT+" WHERE o.status IN ('pending','error') AND o.next_at<=? AND o.attempts<5 ORDER BY o.at,o.rowid LIMIT 10").all(at);
 for(const j of jobs){
  if(!alertPermitted(j)||!j.line_sub||(j.action==='created'&&j.mission_status!=='assigned')||now()-j.at>23*3600000){sqlite.prepare("UPDATE investigation_alerts SET status='cancelled',updated_at=? WHERE id=?").run(now(),j.id);continue;}
  const view=missionNotice(j),payload=j.payload_json||JSON.stringify({to:j.line_sub,notificationDisabled:false,messages:[{type:'text',text:[`สืบสวน สภ.บ้านแฮด · ${MISSION_LABELS[j.action]||'แจ้งภารกิจ'}`,view.text,`ภารกิจ: ${j.title}`,j.note.slice(0,800),`เวลา: ${new Date(j.at).toLocaleString('th-TH',{timeZone:'Asia/Bangkok'})}`,`เปิดภารกิจ: https://liff.line.me/${config.liffId}?mission=${encodeURIComponent(j.mission_id)}`].filter(Boolean).join('\n')}]});
  const claimed=sqlite.prepare("UPDATE investigation_alerts SET status='sending',attempts=attempts+1,payload_json=?,updated_at=? WHERE id=? AND status IN ('pending','error')").run(payload,now(),j.id);if(!claimed.changes)continue;
  try{const r=await fetcher('https://api.line.me/v2/bot/message/push',{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+config.pushToken,'X-Line-Retry-Key':j.id},body:payload,signal:AbortSignal.timeout(15000)});
   if(r.ok||r.status===409&&r.headers.get('x-line-accepted-request-id'))sqlite.prepare("UPDATE investigation_alerts SET status='accepted',error_code='',updated_at=? WHERE id=?").run(now(),j.id);
   else sqlite.prepare("UPDATE investigation_alerts SET status='error',attempts=?,error_code=?,next_at=?,updated_at=? WHERE id=?").run(r.status>=400&&r.status<500&&r.status!==429?5:j.attempts+1,'http_'+r.status,now()+Math.min(3600000,30000*2**j.attempts),now(),j.id);
  }catch{logger.warn('investigation_line_retry');sqlite.prepare("UPDATE investigation_alerts SET status='error',error_code='network',next_at=?,updated_at=? WHERE id=?").run(now()+60000,now(),j.id);}
 }
}
