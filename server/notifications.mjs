import {processMissionOutbox} from './investigation-notifications.mjs';
const ACTIONS={created:'มอบหมายงานใหม่',accepted:'รับงานแล้ว',enroute:'กำลังไปปฏิบัติงาน',arrived:'แจ้งถึงจุดแล้ว',completed:'รายงานเสร็จสิ้น',declined:'ไม่สามารถปฏิบัติงาน',cancelled:'ยกเลิกงาน',message:'ข้อความใหม่ในงาน'};
const SELECT=`SELECT o.*,t.title,t.point_name,t.details,t.status AS task_status,t.assignee_id,t.sender_id,u.note,
 m.line_sub,m.status AS member_status,m.role AS member_role,
 COALESCE(NULLIF(a.full_name,''),a.display_name) AS assignee_name,a.callsign AS assignee_callsign,
 COALESCE(NULLIF(c.full_name,''),c.display_name) AS sender_name,
 COALESCE(NULLIF(actor.full_name,''),actor.display_name) AS actor_name
 FROM notification_outbox o JOIN dispatch_tasks t ON t.id=o.task_id
 JOIN dispatch_updates u ON u.id=o.update_id JOIN members m ON m.id=o.recipient_id
 JOIN members a ON a.id=t.assignee_id JOIN members c ON c.id=t.sender_id JOIN members actor ON actor.id=u.actor_id`;
const permitted=job=>job.member_status==='approved'&&(job.recipient_id===job.assignee_id||['admin','supervisor'].includes(job.member_role));
export function notificationView(job){
 const who=[job.assignee_callsign,job.assignee_name].filter(Boolean).join(' · ');
 const text=job.event_action==='created'?`${job.sender_name} มอบหมายงานให้ ${who}`:job.event_action==='message'?`${job.actor_name} ส่งข้อความในงาน`:job.event_action==='cancelled'?`${job.actor_name} ยกเลิกงานของ ${who}`:`${who} · ${ACTIONS[job.event_action]||job.event_action}`;
 return {id:job.id,taskId:job.task_id,action:job.event_action,title:job.title,pointName:job.point_name,text,at:job.event_at,readAt:job.read_at,deliveryStatus:job.status,attempts:job.attempts};
}
export function notificationInbox(sqlite,memberId){
 const rows=sqlite.prepare(SELECT+" WHERE o.recipient_id=? AND (o.recipient_id=t.assignee_id OR m.role IN ('admin','supervisor')) ORDER BY (o.read_at IS NOT NULL),o.event_at DESC,o.rowid DESC LIMIT 100").all(memberId);
 const unread=sqlite.prepare("SELECT count(*) AS n FROM notification_outbox o JOIN dispatch_tasks t ON t.id=o.task_id JOIN members m ON m.id=o.recipient_id WHERE o.recipient_id=? AND o.read_at IS NULL AND (o.recipient_id=t.assignee_id OR m.role IN ('admin','supervisor'))").get(memberId).n;
 return {notifications:rows.filter(permitted).map(notificationView),unread};
}
function pushPayload(job,config){
 const view=notificationView(job),at=new Date(job.event_at).toLocaleString('th-TH',{timeZone:'Asia/Bangkok'});
 return {to:job.line_sub,notificationDisabled:false,messages:[{type:'text',text:[`สภ.บ้านแฮด · ${ACTIONS[job.event_action]||'แจ้งเตือนงาน'}`,view.text,`งาน: ${job.title}`,`จุดหมาย: ${job.point_name}`,job.event_action==='created'?job.details.slice(0,600):job.note.slice(0,600),`เวลาแจ้ง: ${at}`,`เปิดรายละเอียด: https://liff.line.me/${config.liffId}?task=${encodeURIComponent(job.task_id)}`].filter(Boolean).join('\n')}]};
}
async function processLegacyOutbox({sqlite,config,fetcher=fetch,now=Date.now,logger=console}){
 if(!config.pushToken)return;
 const at=now();
 sqlite.prepare("UPDATE notification_outbox SET status='error',next_at=? WHERE status='sending' AND updated_at<?").run(at,at-120000);
 const jobs=sqlite.prepare(SELECT+" WHERE o.status IN ('pending','error') AND o.next_at<=? AND o.attempts<5 ORDER BY o.event_at,o.rowid LIMIT 10").all(at);
 for(const job of jobs){
  if(!permitted(job)||!job.line_sub||(job.event_action==='created'&&job.task_status!=='pending')||now()-job.event_at>23*3600000){
   sqlite.prepare("UPDATE notification_outbox SET status='cancelled',updated_at=? WHERE id=?").run(now(),job.id);continue;
  }
  // Freeze the request body on the first attempt; retries reuse both the body and UUID.
  const payload=job.payload_json||JSON.stringify(pushPayload(job,config));
  const claimed=sqlite.prepare("UPDATE notification_outbox SET status='sending',attempts=attempts+1,payload_json=?,updated_at=? WHERE id=? AND status IN ('pending','error')").run(payload,now(),job.id);
  if(!claimed.changes)continue;
  try{
   const res=await fetcher('https://api.line.me/v2/bot/message/push',{method:'POST',headers:{'content-type':'application/json','authorization':'Bearer '+config.pushToken,'X-Line-Retry-Key':job.id},body:payload,signal:AbortSignal.timeout(15000)});
   if(res.ok||res.status===409&&res.headers.get('x-line-accepted-request-id'))sqlite.prepare("UPDATE notification_outbox SET status='accepted',error_code='',updated_at=? WHERE id=?").run(now(),job.id);
   else sqlite.prepare("UPDATE notification_outbox SET status='error',attempts=?,error_code=?,next_at=?,updated_at=? WHERE id=?").run(res.status>=400&&res.status<500&&res.status!==429?5:job.attempts+1,'http_'+res.status,now()+Math.min(3600000,30000*2**job.attempts),now(),job.id);
  }catch{logger.warn('line_notification_retry');sqlite.prepare("UPDATE notification_outbox SET status='error',error_code='network',next_at=?,updated_at=? WHERE id=?").run(now()+60000,now(),job.id);}
 }
}

export async function processOutbox(args){await processMissionOutbox(args);await processLegacyOutbox(args);}
