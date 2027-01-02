import {randomUUID} from 'node:crypto';

const categories=['تنسيق إسعاف','تنسيق لوجيستي'];
const ambulanceTypes=['إنقاذ حياة','إجلاء مرضى','نقل عائدين'];
const validDate=value=>typeof value==='string'&&/^\\d{4}-\\d{2}-\\d{2}$/.test(value)&&!Number.isNaN(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value;
const cleanText=(value,max)=>String(value??'').trim().slice(0,max);
const count=value=>value===''||value==null?0:Number(value);
const asFlag=value=>value===true||value===1||value==='1';

export function coordinationRecordsService(sql,out,hasPermission){
 return async(req,user)=>{
  if(!user)return out({error:'سجّل الدخول لعرض التنسيقات'},401);
  if(user.role!=='admin'&&user.scope!=='ems')return out({error:'هذه الصفحة مخصصة لقسم الإسعاف'},403);
  const allCenters=user.role==='admin'||user.facility==='all'||hasPermission(user,'all_ems_centers');
  const regionScope=!allCenters?user.facility:'';
  if(req.method==='GET'){
   const rows=regionScope
    ?sql.prepare('SELECT * FROM coordination_records WHERE region=? ORDER BY date DESC,updated_at DESC,id DESC').all(regionScope)
    :sql.prepare('SELECT * FROM coordination_records ORDER BY date DESC,updated_at DESC,id DESC').all();
   const centers=allCenters
    ?sql.prepare('SELECT name FROM ems_centers ORDER BY name').all().map(row=>row.name)
    :[regionScope];
   return out({records:rows,centers});
  }
  if(!['POST','DELETE'].includes(req.method))return out({error:'طريقة الطلب غير مدعومة'},405);
  let body={};try{body=await req.json()}catch{return out({error:'بيانات النموذج غير صالحة'},400)}
  const id=cleanText(body.id,100);
  if(req.method==='DELETE'||body.action==='delete'||body.delete===true){
   if(!id)return out({error:'اختر سجلًا لحذفه'},400);
   const existing=sql.prepare('SELECT region FROM coordination_records WHERE id=?').get(id);
   if(!existing)return out({error:'السجل غير موجود'},404);
   if(regionScope&&existing.region!==regionScope)return out({error:'لا تملك صلاحية هذا السجل'},403);
   sql.prepare('DELETE FROM coordination_records WHERE id=?').run(id);
   return out({deleted:true});
  }
  const category=cleanText(body.category,40),region=regionScope||cleanText(body.region,160);
  const requestName=cleanText(body.request_name,180),agency=cleanText(body.coordinating_agency,180);
  const destination=cleanText(body.destination,180),coordinationType=cleanText(body.coordination_type,180);
  const date=cleanText(body.date,10),patientCount=count(body.patient_count),companionCount=count(body.companion_count);
  const busPatientCount=count(body.bus_patient_count),vehicleCount=count(body.vehicle_count);
  const success=asFlag(body.success)?1:0,failure=asFlag(body.failure)?1:0;
  if(!categories.includes(category)||!validDate(date)||!region||region.length>160||!requestName||!agency||!destination||!coordinationType||
     category==='تنسيق إسعاف'&&!ambulanceTypes.includes(coordinationType)||
     ![patientCount,companionCount,busPatientCount,vehicleCount].every(value=>Number.isSafeInteger(value)&&value>=0&&value<=100000)||
     success+failure>1)return out({error:'تحقق من الحقول المطلوبة والقيم المدخلة'},400);
  if(allCenters&&!sql.prepare('SELECT 1 FROM ems_centers WHERE name=?').get(region))return out({error:'اختر مركز إسعاف مسجلًا في النظام'},400);
  if(id){
   const existing=sql.prepare('SELECT region FROM coordination_records WHERE id=?').get(id);
   if(!existing)return out({error:'السجل غير موجود'},404);
   if(regionScope&&existing.region!==regionScope)return out({error:'لا تملك صلاحية تعديل هذا السجل'},403);
  }
  const values=[category,date,region,requestName,agency,destination,cleanText(body.address,500),cleanText(body.coordinates,240),coordinationType,cleanText(body.result_text,1000),patientCount,companionCount,busPatientCount,success,failure,cleanText(body.failure_reason,1000),vehicleCount,cleanText(body.vehicle_numbers,1000),cleanText(body.violation,1000),cleanText(body.notes,3000),user.id,new Date().toISOString()];
  const recordId=id||randomUUID();
  if(id){
   sql.prepare('UPDATE coordination_records SET category=?,date=?,region=?,request_name=?,coordinating_agency=?,destination=?,address=?,coordinates=?,coordination_type=?,result_text=?,patient_count=?,companion_count=?,bus_patient_count=?,success=?,failure=?,failure_reason=?,vehicle_count=?,vehicle_numbers=?,violation=?,notes=?,updated_by=?,updated_at=? WHERE id=?').run(...values,id);
  }else{
   sql.prepare('INSERT INTO coordination_records(category,date,region,request_name,coordinating_agency,destination,address,coordinates,coordination_type,result_text,patient_count,companion_count,bus_patient_count,success,failure,failure_reason,vehicle_count,vehicle_numbers,violation,notes,updated_by,updated_at,id) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run(...values,recordId);
  }
  return out({saved:true,id:recordId},id?200:201);
 };
}
