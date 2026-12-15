import {CHECKLIST_TEMPLATE} from './checklist-template.mjs';
const J=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store'}});
const BASE=`SELECT c.*,COALESCE(NULLIF(m.full_name,''),m.display_name) AS responsible_name,m.callsign AS responsible_callsign,m.status AS responsible_status,
 (SELECT count(*) FROM investigation_checks k WHERE k.case_id=c.id AND k.status='done') AS completed,
 (SELECT count(*) FROM investigation_checks k WHERE k.case_id=c.id) AS total
 FROM investigation_cases c JOIN members m ON m.id=c.responsible_id`;
export async function casesRoute(path,req,db,m,now,h){
 const {fail,str,key,num,choice,body,canControl,audit}=h,method=req.method,control=canControl(m);
 const integer=(v,min,max)=>{num(v,min,max);if(!Number.isInteger(v))fail(400,'ข้อมูลจำนวนเต็มไม่ถูกต้อง');return v;};
 const accessible=async id=>{const c=await db.prepare(BASE+' WHERE c.id=?').bind(id).first();if(!c)fail(404,'ไม่พบรายการผู้ต้องหา');if(!control&&c.responsible_id!==m.id)fail(403,'ไม่มีสิทธิ์เข้าถึงรายการนี้');return c;};
 const checkRetry=async(k,id,action,item=null)=>{const prior=await db.prepare('SELECT case_id,action,item_number FROM investigation_history WHERE actor_id=? AND request_key=?').bind(m.id,k).first();if(!prior)return false;if(prior.case_id!==id||prior.action!==action||prior.item_number!==item)fail(409,'รหัสคำขอซ้ำกับรายการอื่น');return true;};
 const snapshot=async c=>{const checks=(await db.prepare("SELECT k.*,COALESCE(NULLIF(m.full_name,''),m.display_name) AS updated_by_name FROM investigation_checks k LEFT JOIN members m ON m.id=k.updated_by WHERE k.case_id=? ORDER BY k.item_number").bind(c.id).all()).results;
  const history=(await db.prepare("SELECT h.id,h.item_number,h.action,h.status,h.note,h.source_reference,h.at,COALESCE(NULLIF(m.full_name,''),m.display_name) AS actor_name FROM investigation_history h JOIN members m ON m.id=h.actor_id WHERE h.case_id=? ORDER BY h.at DESC,h.rowid DESC LIMIT 101").bind(c.id).all()).results;
  return {case:c,checks,template:CHECKLIST_TEMPLATE,history:history.slice(0,100),historyHasMore:history.length>100,serverAt:now};};
 const fields=b=>({fullName:str(b.fullName,150),alias:str(b.alias??'',150,false),warrantNumber:str(b.warrantNumber??'',120,false),caseNumber:str(b.caseNumber??'',120,false),court:str(b.court??'',150,false),policeUnit:str(b.policeUnit||'สถานีตำรวจภูธรบ้านแฮด',150),offense:str(b.offense??'',1500,false),note:str(b.note??'',2000,false)});
 if(path==='cases/template'&&method==='GET')return J(CHECKLIST_TEMPLATE);
 if(path==='cases/personnel'&&method==='GET'){
  const rows=(await db.prepare("SELECT id,rank,full_name,display_name,callsign FROM members WHERE status='approved'"+(control?'':' AND id=?')+' ORDER BY full_name,id LIMIT 500').bind(...(control?[]:[m.id])).all()).results;return J({members:rows});
 }
 if(path==='cases'&&method==='GET'){
  const u=new URL(req.url),q=str(u.searchParams.get('q')||'',120,false),status=choice(u.searchParams.get('status')||'all',['all','open','closed']);
  const raw=u.searchParams.get('page')||'1';if(!/^\d{1,6}$/.test(raw))fail(400,'หน้าข้อมูลไม่ถูกต้อง');const page=integer(Number(raw),1,100000);
  let where=' WHERE 1=1',args=[];if(!control){where+=' AND c.responsible_id=?';args.push(m.id);}if(q){where+=" AND (instr(c.full_name,?)>0 OR instr(c.alias,?)>0 OR instr(c.warrant_number,?)>0 OR instr(c.case_number,?)>0)";args.push(q,q,q,q);}if(status!=='all'){where+=' AND c.status=?';args.push(status);}
  const rows=(await db.prepare(BASE+where+' ORDER BY c.updated_at DESC,c.id DESC LIMIT 50 OFFSET ?').bind(...args,(page-1)*50).all()).results;
  const counts=await db.prepare("SELECT count(*) AS total,SUM(CASE WHEN c.status='open' THEN 1 ELSE 0 END) AS open FROM investigation_cases c"+where).bind(...args).first();
  return J({cases:rows,total:counts.total,open:Number(counts.open||0),page,pageSize:50,canControl:control,scope:control?'station':'self',serverAt:now});
 }
 if(path==='cases'&&method==='POST'){
  const b=await body(req),k=key(b.requestKey);const prior=await db.prepare('SELECT id FROM investigation_cases WHERE created_by=? AND request_key=?').bind(m.id,k).first();if(prior){await accessible(prior.id);return J({ok:true,id:prior.id});}
  const f=fields(b),responsible=b.responsibleId?key(b.responsibleId):m.id;if(!control&&responsible!==m.id)fail(403,'เฉพาะผู้ควบคุมที่มอบหมายผู้รับผิดชอบได้');
  const person=await db.prepare("SELECT id FROM members WHERE id=? AND status='approved'").bind(responsible).first();if(!person)fail(400,'ผู้รับผิดชอบต้องเป็นสมาชิกที่อนุมัติแล้ว');
  const id=crypto.randomUUID(),statements=[db.prepare('INSERT INTO investigation_cases (id,full_name,alias,warrant_number,case_number,court,police_unit,offense,note,responsible_id,created_by,created_at,updated_at,request_key,last_request_key) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').bind(id,f.fullName,f.alias,f.warrantNumber,f.caseNumber,f.court,f.policeUnit,f.offense,f.note,responsible,m.id,now,now,k,k)];
  for(const item of CHECKLIST_TEMPLATE.items)statements.push(db.prepare('INSERT INTO investigation_checks (case_id,item_number) VALUES (?,?)').bind(id,item.number));
  statements.push(db.prepare("INSERT INTO investigation_history (id,case_id,actor_id,action,at,request_key) VALUES (?,?,?,'created',?,?)").bind(crypto.randomUUID(),id,m.id,now,k),audit(db,m,'case.create',id,{responsibleId:responsible},now));await db.batch(statements);return J({ok:true,id},201);
 }
 const match=/^cases\/([^/]+)(?:\/(export|checks\/([0-9]+)))?$/.exec(path);if(!match)fail(404,'ไม่พบรายการ');
 const id=key(decodeURIComponent(match[1])),op=match[2],c=await accessible(id);
 if(!op&&method==='GET')return J(await snapshot(c));
 if(op==='export'&&method==='POST'){
  const b=await body(req),k=key(b.requestKey);if(!await checkRetry(k,id,'export'))await db.batch([db.prepare("INSERT INTO investigation_history(id,case_id,actor_id,action,at,request_key) VALUES (?,?,?,'export',?,?)").bind(crypto.randomUUID(),id,m.id,now,k),audit(db,m,'case.export',id,{},now)]);return J(await snapshot(c));
 }
 if(!op&&method==='PATCH'){
  const b=await body(req),k=key(b.requestKey);if(await checkRetry(k,id,'updated'))return J({ok:true});const version=integer(b.version,1,Number.MAX_SAFE_INTEGER),f=fields(b),status=choice(b.status||c.status,['open','closed']);
  const responsible=b.responsibleId?key(b.responsibleId):c.responsible_id;if(!control&&responsible!==c.responsible_id)fail(403,'เฉพาะผู้ควบคุมที่เปลี่ยนผู้รับผิดชอบได้');
  if(responsible!==c.responsible_id&&!await db.prepare("SELECT id FROM members WHERE id=? AND status='approved'").bind(responsible).first())fail(400,'ผู้รับผิดชอบต้องได้รับอนุมัติ');
  const r=await db.batch([db.prepare('UPDATE investigation_cases SET full_name=?,alias=?,warrant_number=?,case_number=?,court=?,police_unit=?,offense=?,note=?,responsible_id=?,status=?,version=version+1,updated_at=?,last_request_key=? WHERE id=? AND version=? AND (responsible_id=? OR ?=1)').bind(f.fullName,f.alias,f.warrantNumber,f.caseNumber,f.court,f.policeUnit,f.offense,f.note,responsible,status,now,k,id,version,m.id,control?1:0),
   db.prepare("INSERT INTO investigation_history(id,case_id,actor_id,action,status,at,request_key) SELECT ?,id,?,'updated',status,?,? FROM investigation_cases WHERE id=? AND version=? AND last_request_key=?").bind(crypto.randomUUID(),m.id,now,k,id,version+1,k),
   db.prepare("INSERT INTO audit_log (id,actor_id,action,target_id,detail,at) SELECT ?,?,'case.update',id,?,? FROM investigation_cases WHERE id=? AND version=? AND last_request_key=?").bind(crypto.randomUUID(),m.id,JSON.stringify({status,responsibleId:responsible}),now,id,version+1,k)]);
  if(!r[0].meta.changes)fail(409,'ข้อมูลผู้ต้องหาเปลี่ยนแล้ว กรุณาโหลดใหม่ก่อนบันทึก');return J({ok:true});
 }
 if(op?.startsWith('checks/')&&method==='PATCH'){
  const n=integer(Number(match[3]),1,31),b=await body(req),k=key(b.requestKey);if(await checkRetry(k,id,'check',n))return J({ok:true});if(c.status==='closed')fail(409,'รายการนี้ปิดแล้ว กรุณาเปิดงานอีกครั้งก่อนแก้เช็คลิสต์');
  const version=integer(b.version,1,Number.MAX_SAFE_INTEGER),status=choice(b.status,['pending','done']),note=str(b.note??'',2000,false),reference=str(b.sourceReference??'',400,false);
  const r=await db.batch([db.prepare("UPDATE investigation_checks SET status=?,note=?,source_reference=?,version=version+1,updated_by=?,updated_at=?,completed_at=CASE WHEN ?='done' THEN COALESCE(completed_at,?) ELSE NULL END,last_request_key=? WHERE case_id=? AND item_number=? AND version=? AND EXISTS (SELECT 1 FROM investigation_cases c WHERE c.id=? AND c.status='open' AND (c.responsible_id=? OR ?=1))").bind(status,note,reference,m.id,now,status,now,k,id,n,version,id,m.id,control?1:0),
   db.prepare("INSERT INTO investigation_history(id,case_id,item_number,actor_id,action,status,note,source_reference,at,request_key) SELECT ?,case_id,item_number,?,'check',status,note,source_reference,?,? FROM investigation_checks WHERE case_id=? AND item_number=? AND version=? AND last_request_key=?").bind(crypto.randomUUID(),m.id,now,k,id,n,version+1,k),
   db.prepare('UPDATE investigation_cases SET updated_at=? WHERE id=? AND EXISTS (SELECT 1 FROM investigation_checks WHERE case_id=? AND item_number=? AND version=? AND last_request_key=?)').bind(now,id,id,n,version+1,k),
   db.prepare("INSERT INTO audit_log(id,actor_id,action,target_id,detail,at) SELECT ?,?,'case.check',case_id,?,? FROM investigation_checks WHERE case_id=? AND item_number=? AND version=? AND last_request_key=?").bind(crypto.randomUUID(),m.id,JSON.stringify({itemNumber:n,status}),now,id,n,version+1,k)]);
  if(!r[0].meta.changes)fail(409,'รายการนี้ถูกแก้ไขแล้ว กรุณาโหลดใหม่ก่อนบันทึก');return J({ok:true});
 }
 fail(404,'ไม่พบรายการที่ร้องขอ');
}
