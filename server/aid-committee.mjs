import {randomUUID} from 'node:crypto';

export function aidCommitteeService(sql,out,hasPermission){
 sql.exec("CREATE TABLE IF NOT EXISTS aid_committee_records(id TEXT PRIMARY KEY,date TEXT NOT NULL,donor TEXT NOT NULL,item TEXT NOT NULL,quantity REAL NOT NULL,unit TEXT NOT NULL,region TEXT NOT NULL,notes TEXT NOT NULL DEFAULT '',updated_by TEXT NOT NULL,updated_at TEXT NOT NULL)");
 return async(req,u)=>{
  if(!u||!(u.role==='admin'||hasPermission(u,'aid_committee')))return out({error:'لا تملك صلاحية لجنة استلام المساعدات'},403);
  if(req.method==='GET')return out(sql.prepare('SELECT * FROM aid_committee_records ORDER BY date DESC,updated_at DESC').all());
  let b={};try{b=await req.json()}catch{return out({error:'بيانات غير صالحة'},400)}
  if(req.method==='DELETE'||b.delete===true){const r=sql.prepare('SELECT updated_by FROM aid_committee_records WHERE id=?').get(b.id);if(!r)return out({error:'السجل غير موجود'},404);if(u.role!=='admin'&&r.updated_by!==u.id)return out({error:'يمكنك حذف السجلات التي أضفتها فقط'},403);sql.prepare('DELETE FROM aid_committee_records WHERE id=?').run(b.id);return out({deleted:true})}
  const date=String(b.date||''),donor=String(b.donor||'').trim(),item=String(b.item||'').trim(),quantity=Number(b.quantity),unit=String(b.unit||'').trim(),region=String(b.region||'').trim(),notes=String(b.notes||'').trim(),id=b.id||randomUUID();
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!donor||!item||!Number.isFinite(quantity)||quantity<0||!unit||!region)return out({error:'أكمل بيانات الاستلام المطلوبة'},400);
  if(b.id&&u.role!=='admin'&&sql.prepare('SELECT updated_by FROM aid_committee_records WHERE id=?').get(b.id)?.updated_by!==u.id)return out({error:'يمكنك تعديل السجلات التي أضفتها فقط'},403);
  sql.prepare('INSERT INTO aid_committee_records(id,date,donor,item,quantity,unit,region,notes,updated_by,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET date=excluded.date,donor=excluded.donor,item=excluded.item,quantity=excluded.quantity,unit=excluded.unit,region=excluded.region,notes=excluded.notes,updated_by=excluded.updated_by,updated_at=excluded.updated_at').run(id,date,donor,item,quantity,unit,region,notes,u.id,new Date().toISOString());
  return out({saved:true,id});
 };
}