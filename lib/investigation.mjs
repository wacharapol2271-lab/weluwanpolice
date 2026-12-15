const TERMINAL=['completed','declined','cancelled'];
export const MISSION_LABELS={created:'มอบหมายภารกิจใหม่',assigned:'รอรับภารกิจ',accepted:'รับภารกิจแล้ว',in_progress:'กำลังดำเนินการ',completed:'รายงานเสร็จสิ้น',declined:'ไม่สามารถปฏิบัติ',cancelled:'ยกเลิกภารกิจ',message:'ข้อความใหม่ในภารกิจ'};
export const ALERT_SELECT=`SELECT o.*,t.title,t.status AS mission_status,t.assignee_id,t.sender_id,u.note,
 r.line_sub,r.status AS member_status,r.role AS member_role,
 COALESCE(NULLIF(a.full_name,''),a.display_name) AS assignee_name,a.callsign AS assignee_callsign,
 COALESCE(NULLIF(s.full_name,''),s.display_name) AS sender_name,
 COALESCE(NULLIF(actor.full_name,''),actor.display_name) AS actor_name
 FROM investigation_alerts o JOIN investigation_missions t ON t.id=o.mission_id
 JOIN investigation_mission_updates u ON u.id=o.update_id JOIN members r ON r.id=o.recipient_id
 JOIN members a ON a.id=t.assignee_id JOIN members s ON s.id=t.sender_id JOIN members actor ON actor.id=u.actor_id`;
export const alertPermitted=j=>j.member_status==='approved'&&(j.recipient_id===j.assignee_id||['admin','supervisor'].includes(j.member_role));
export function missionNotice(j){const who=[j.assignee_callsign,j.assignee_name].filter(Boolean).join(' · ');return {id:j.id,missionId:j.mission_id,action:j.action,title:j.title,text:j.action==='created'?`${j.sender_name} มอบหมายภารกิจให้ ${who}`:j.action==='message'?`${j.actor_name} ส่งข้อความในภารกิจ`:j.action==='cancelled'?`${j.actor_name} ยกเลิกภารกิจ`:`${who} · ${MISSION_LABELS[j.action]||j.action}`,at:j.at,readAt:j.read_at,deliveryStatus:j.status};}
const J=(v,status=200)=>new Response(JSON.stringify(v),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store'}});
const SELECT=`SELECT t.*,COALESCE(NULLIF(a.full_name,''),a.display_name) AS assignee_name,a.callsign AS assignee_callsign,a.status AS assignee_status,
 COALESCE(NULLIF(s.full_name,''),s.display_name) AS sender_name,c.full_name AS subject_name,c.case_number,c.warrant_number,c.responsible_id AS case_responsible_id
 FROM investigation_missions t JOIN members a ON a.id=t.assignee_id JOIN members s ON s.id=t.sender_id LEFT JOIN investigation_cases c ON c.id=t.case_id`;
export async function investigationRoute(path,req,db,m,now,h){
 const {fail,str,key,num,choice,body,canControl,audit}=h,method=req.method,control=canControl(m);
 const integer=(v,min,max)=>{num(v,min,max);if(!Number.isInteger(v))fail(400,'ข้อมูลจำนวนเต็มไม่ถูกต้อง');return v;};
 const readMission=async id=>{const t=await db.prepare(SELECT+' WHERE t.id=?').bind(id).first();if(!t)fail(404,'ไม่พบภารกิจ');if(!control&&t.assignee_id!==m.id)fail(403,'ไม่มีสิทธิ์เข้าถึงภารกิจนี้');if(!control&&t.case_id&&t.case_responsible_id!==m.id){t.subject_name=null;t.case_number=null;t.warrant_number=null;}return t;};
 if(path==='investigation/case-options'&&method==='GET'){
  if(!control)fail(403,'เฉพาะผู้ควบคุม');const u=new URL(req.url),id=key(u.searchParams.get('assigneeId')),q=str(u.searchParams.get('q')||'',120,false);
  const rows=(await db.prepare("SELECT id,full_name,warrant_number,case_number FROM investigation_cases WHERE responsible_id=? AND status='open' AND (instr(full_name,?)>0 OR instr(warrant_number,?)>0 OR instr(case_number,?)>0) ORDER BY updated_at DESC,id DESC LIMIT 101").bind(id,q,q,q).all()).results;return J({cases:rows.slice(0,100),hasMore:rows.length>100});
 }
 if(path==='investigation/overview'&&method==='GET'){
  const args=control?[]:[m.id],where=control?'':' WHERE c.responsible_id=?',taskWhere=control?'':' WHERE t.assignee_id=?';
  const cases=await db.prepare("SELECT count(*) AS total,COALESCE(SUM(c.status='open'),0) AS open,COALESCE(SUM(c.status='closed'),0) AS closed FROM investigation_cases c"+where).bind(...args).first();
  const checklist=await db.prepare("SELECT count(*) AS total,COALESCE(SUM(k.status='done'),0) AS done,COALESCE(SUM(k.status='pending' AND c.status='open'),0) AS pending FROM investigation_checks k JOIN investigation_cases c ON c.id=k.case_id"+where).bind(...args).first();
  const missions=await db.prepare("SELECT count(*) AS total,COALESCE(SUM(t.status='assigned'),0) AS waiting,COALESCE(SUM(t.status IN ('accepted','in_progress')),0) AS working,COALESCE(SUM(t.status='completed'),0) AS completed,COALESCE(SUM(t.status NOT IN ('completed','declined','cancelled') AND t.due_at<?),0) AS overdue FROM investigation_missions t"+taskWhere).bind(now,...args).first();
  const recent=(await db.prepare("SELECT c.id,c.full_name,c.case_number,c.warrant_number,c.status,c.updated_at,m.full_name AS responsible_name,(SELECT count(*) FROM investigation_checks k WHERE k.case_id=c.id AND k.status='done') AS completed FROM investigation_cases c JOIN members m ON m.id=c.responsible_id"+where+' ORDER BY c.updated_at DESC,c.id DESC LIMIT 6').bind(...args).all()).results;
  const personnel=(await db.prepare(`SELECT p.id,COALESCE(NULLIF(p.full_name,''),p.display_name) AS full_name,p.callsign,p.status,
   (SELECT count(*) FROM investigation_cases c WHERE c.responsible_id=p.id AND c.status='open') AS open_cases,
   (SELECT count(*) FROM investigation_checks k JOIN investigation_cases c ON c.id=k.case_id WHERE c.responsible_id=p.id AND c.status='open' AND k.status='pending') AS pending_checks,
   (SELECT count(*) FROM investigation_missions t WHERE t.assignee_id=p.id AND t.status NOT IN ('completed','declined','cancelled')) AS active_missions,
   (SELECT count(*) FROM investigation_missions t WHERE t.assignee_id=p.id AND t.status NOT IN ('completed','declined','cancelled') AND t.due_at<?) AS overdue_missions
   FROM members p`+(control?" WHERE p.status='approved' OR EXISTS (SELECT 1 FROM investigation_cases c WHERE c.responsible_id=p.id) OR EXISTS (SELECT 1 FROM investigation_missions t WHERE t.assignee_id=p.id)":' WHERE p.id=?')+' ORDER BY p.full_name,p.id LIMIT 500').bind(now,...args).all()).results;
  return J({cases,checklist,missions,recent,personnel,scope:control?'station':'self',serverAt:now});
 }
 if(path==='investigation/notifications'&&method==='GET'){
  const rows=(await db.prepare(ALERT_SELECT+" WHERE o.recipient_id=? AND (r.id=t.assignee_id OR r.role IN ('admin','supervisor')) ORDER BY (o.read_at IS NOT NULL),o.at DESC,o.rowid DESC LIMIT 100").bind(m.id).all()).results;
  const count=await db.prepare("SELECT count(*) AS n FROM investigation_alerts o JOIN investigation_missions t ON t.id=o.mission_id JOIN members r ON r.id=o.recipient_id WHERE o.recipient_id=? AND o.read_at IS NULL AND (r.id=t.assignee_id OR r.role IN ('admin','supervisor'))").bind(m.id).first();return J({notifications:rows.filter(alertPermitted).map(missionNotice),unread:count.n,serverAt:now});
 }
 if(path==='investigation/notifications/read'&&method==='POST'){
  const b=await body(req);if(!Array.isArray(b.ids)||b.ids.length>100||b.ids.some(id=>typeof id!=='string'||id.length>80))fail(400,'รายการแจ้งเตือนไม่ถูกต้อง');if(b.ids.length)await db.prepare('UPDATE investigation_alerts SET read_at=COALESCE(read_at,?) WHERE recipient_id=? AND id IN ('+b.ids.map(()=>'?').join(',')+')').bind(now,m.id,...b.ids).run();return J({ok:true});
 }
 if(path==='missions'&&method==='GET'){
  const u=new URL(req.url),scope=choice(u.searchParams.get('scope')||'active',['active','closed','all']);let where=control?' WHERE 1=1':' WHERE t.assignee_id=?',args=control?[]:[m.id];
  if(scope!=='all')where+=" AND t.status "+(scope==='active'?'NOT ':'')+"IN ('completed','declined','cancelled')";
  const result=(await db.prepare(SELECT+where+' ORDER BY t.created_at DESC,t.id DESC LIMIT 201').bind(...args).all()).results;for(const t of result)if(!control&&t.case_id&&t.case_responsible_id!==m.id){t.subject_name=null;t.case_number=null;t.warrant_number=null;}
  return J({missions:result.slice(0,200),hasMore:result.length>200,scope:control?'station':'self',serverAt:now});
 }
 if(path==='missions'&&method==='POST'){
  if(!control)fail(403,'เฉพาะผู้ควบคุมที่มอบหมายภารกิจได้');const b=await body(req),k=key(b.requestKey),assignee=key(b.assigneeId),title=str(b.title,150),details=str(b.details??'',2000,false),priority=choice(b.priority||'normal',['normal','urgent']),caseId=b.caseId?key(b.caseId):null,due=b.dueAt==null?null:integer(b.dueAt,0,8640000000000000);
  const prior=await db.prepare('SELECT id FROM investigation_missions WHERE sender_id=? AND request_key=?').bind(m.id,k).first();if(prior)return J({ok:true,id:prior.id});
  if(!await db.prepare("SELECT id FROM members WHERE id=? AND status='approved'").bind(assignee).first())fail(400,'ผู้รับภารกิจต้องได้รับอนุมัติ');
  if(caseId&&!await db.prepare("SELECT id FROM investigation_cases WHERE id=? AND responsible_id=? AND status='open'").bind(caseId,assignee).first())fail(400,'เลือกผู้ต้องหาที่ยังเปิดรายการและผู้รับภารกิจเป็นผู้รับผิดชอบ');
  const id=crypto.randomUUID();await db.batch([db.prepare('INSERT INTO investigation_missions(id,case_id,title,details,sender_id,assignee_id,priority,due_at,created_at,updated_at,request_key,last_request_key) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)').bind(id,caseId,title,details,m.id,assignee,priority,due,now,now,k,k),db.prepare("INSERT INTO investigation_mission_updates(id,mission_id,actor_id,action,note,at,request_key) VALUES (?,?,?,'created',?,?,?)").bind(crypto.randomUUID(),id,m.id,details,now,k),audit(db,m,'mission.create',id,{assigneeId:assignee,caseId},now)]);return J({ok:true,id},201);
 }
 const match=/^missions\/([^/]+)(?:\/(state|messages))?$/.exec(path);if(!match)fail(404,'ไม่พบรายการ');const id=key(decodeURIComponent(match[1])),op=match[2],t=await readMission(id);
 if(!op&&method==='GET'){const r=(await db.prepare("SELECT u.*,COALESCE(NULLIF(m.full_name,''),m.display_name) AS actor_name FROM investigation_mission_updates u JOIN members m ON m.id=u.actor_id WHERE u.mission_id=? ORDER BY u.at DESC,u.rowid DESC LIMIT 201").bind(id).all()).results;return J({mission:t,updates:r.slice(0,200).reverse(),hasMore:r.length>200});}
 if(op==='messages'&&method==='POST'){
  const b=await body(req),k=key(b.requestKey),note=str(b.message,2000),old=await db.prepare('SELECT mission_id,action FROM investigation_mission_updates WHERE actor_id=? AND request_key=?').bind(m.id,k).first();if(old){if(old.mission_id!==id||old.action!=='message')fail(409,'รหัสคำขอซ้ำ');return J({ok:true});}
  await db.prepare("INSERT INTO investigation_mission_updates(id,mission_id,actor_id,action,note,at,request_key) VALUES (?,?,?,'message',?,?,?)").bind(crypto.randomUUID(),id,m.id,note,now,k).run();return J({ok:true});
 }
 if(op==='state'&&method==='PATCH'){
  const b=await body(req),status=choice(b.status,['accepted','in_progress','completed','declined','cancelled']),k=key(b.requestKey),version=integer(b.version,1,Number.MAX_SAFE_INTEGER),note=str(b.note??'',2000,false);
  const old=await db.prepare('SELECT mission_id,action FROM investigation_mission_updates WHERE actor_id=? AND request_key=?').bind(m.id,k).first();if(old){if(old.mission_id!==id||old.action!==status)fail(409,'รหัสคำขอซ้ำ');return J({ok:true});}
  if(TERMINAL.includes(t.status))fail(409,'ภารกิจนี้ปิดแล้ว');if(t.version!==version)fail(409,'สถานะภารกิจเปลี่ยนแล้ว กรุณาโหลดใหม่');
  if(status==='cancelled'){if(!control)fail(403,'เฉพาะผู้ควบคุมที่ยกเลิกภารกิจได้');}else{
   if(t.assignee_id!==m.id)fail(403,'เฉพาะผู้รับภารกิจที่เปลี่ยนสถานะได้');const steps={assigned:['accepted','declined'],accepted:['in_progress','declined'],in_progress:['completed','declined']};if(!steps[t.status]?.includes(status))fail(409,'ลำดับสถานะไม่ถูกต้อง');
  }
  if(TERMINAL.includes(status)&&!note)fail(400,'กรุณาระบุผลการปฏิบัติหรือเหตุผล');
  const result=await db.batch([db.prepare("UPDATE investigation_missions SET status=?,result_note=?,version=version+1,updated_at=?,last_request_key=?,accepted_at=CASE WHEN ?='accepted' THEN ? ELSE accepted_at END,completed_at=CASE WHEN ? IN ('completed','declined','cancelled') THEN ? ELSE completed_at END WHERE id=? AND version=? AND status=?").bind(status,note,now,k,status,now,status,now,id,version,t.status),
   db.prepare('INSERT INTO investigation_mission_updates(id,mission_id,actor_id,action,note,at,request_key) SELECT ?,id,?,?,?,?,? FROM investigation_missions WHERE id=? AND version=? AND last_request_key=?').bind(crypto.randomUUID(),m.id,status,note,now,k,id,version+1,k),
   db.prepare("INSERT INTO audit_log(id,actor_id,action,target_id,detail,at) SELECT ?,?,'mission.state',id,?,? FROM investigation_missions WHERE id=? AND version=? AND last_request_key=?").bind(crypto.randomUUID(),m.id,JSON.stringify({status}),now,id,version+1,k)]);
  if(!result[0].meta.changes)fail(409,'สถานะเปลี่ยนแล้ว กรุณาโหลดใหม่');return J({ok:true});
 }
 fail(404,'ไม่พบรายการ');
}
