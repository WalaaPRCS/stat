import {randomUUID} from 'node:crypto';

const norm=value=>String(value??'').normalize('NFKC').replace(/[\u064B-\u065F\u0670\u0640]/g,'').replace(/[أإآ]/g,'ا').replace(/ى/g,'ي').replace(/\s+/g,' ').trim().toLowerCase();
const validName=value=>typeof value==='string'&&value.trim().length>0&&value.trim().length<=160;
const regions=['شمال غزة','غزة','الوسطى','خانيونس','رفح'];
const inputModeForBranch=name=>{const value=norm(name);if(['صيدل','مختبر','اشع'].some(token=>value.includes(token)))return 'total';return (value.includes('اطفال')&&(value.includes('عياد')||value.includes('جراح')))?'gender':'age_gender'};

export function hospitalSettingsService(sql,out,canManageSettings=()=>false){
  sql.exec(`
    CREATE TABLE IF NOT EXISTS hospital_service_types(
      id TEXT PRIMARY KEY,name TEXT NOT NULL,norm TEXT NOT NULL UNIQUE
    );
    CREATE TABLE IF NOT EXISTS hospital_service_type_links(
      hospital_id TEXT NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE,
      service_type_id TEXT NOT NULL REFERENCES hospital_service_types(id) ON DELETE CASCADE,
      PRIMARY KEY(hospital_id,service_type_id)
    );
    CREATE TABLE IF NOT EXISTS hospital_department_catalog(
      id TEXT PRIMARY KEY,name TEXT NOT NULL,norm TEXT NOT NULL UNIQUE,description TEXT NOT NULL DEFAULT ''
    );
    CREATE TABLE IF NOT EXISTS hospital_department_links(
      hospital_id TEXT NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE,
      service_type_id TEXT NOT NULL REFERENCES hospital_service_types(id),
      department_id TEXT NOT NULL REFERENCES hospital_department_catalog(id),
      sort_order INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY(hospital_id,service_type_id,department_id),
      FOREIGN KEY(hospital_id,service_type_id) REFERENCES hospital_service_type_links(hospital_id,service_type_id) ON DELETE CASCADE
    );
    CREATE TABLE IF NOT EXISTS hospital_branch_catalog(
      id TEXT PRIMARY KEY,department_id TEXT NOT NULL REFERENCES hospital_department_catalog(id) ON DELETE CASCADE,
      name TEXT NOT NULL,norm TEXT NOT NULL,UNIQUE(department_id,norm)
    );
    CREATE TABLE IF NOT EXISTS hospital_branch_links(
      hospital_id TEXT NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE,
      service_type_id TEXT NOT NULL REFERENCES hospital_service_types(id) ON DELETE CASCADE,
      department_id TEXT NOT NULL REFERENCES hospital_department_catalog(id) ON DELETE CASCADE,
      branch_id TEXT NOT NULL REFERENCES hospital_branch_catalog(id) ON DELETE CASCADE,
      PRIMARY KEY(hospital_id,service_type_id,department_id,branch_id)
    );
  `);
  sql.exec('PRAGMA foreign_keys=ON');
  if(!sql.prepare('PRAGMA table_info(hospital_department_links)').all().some(c=>c.name==='age_gender_breakdown')){sql.exec('ALTER TABLE hospital_department_links ADD COLUMN age_gender_breakdown INTEGER NOT NULL DEFAULT 0');sql.exec("UPDATE hospital_department_links SET age_gender_breakdown=1 WHERE department_id IN (SELECT id FROM hospital_department_catalog WHERE name LIKE '%العيادات الخارجية%')");}
  if(!sql.prepare('PRAGMA table_info(hospital_department_links)').all().some(c=>c.name==='input_mode'))sql.exec("ALTER TABLE hospital_department_links ADD COLUMN input_mode TEXT NOT NULL DEFAULT 'age_gender'");
  if(!sql.prepare('PRAGMA table_info(hospital_branch_catalog)').all().some(c=>c.name==='input_mode'))sql.exec("ALTER TABLE hospital_branch_catalog ADD COLUMN input_mode TEXT NOT NULL DEFAULT 'age_gender'");
  if(!sql.prepare('PRAGMA table_info(hospital_branch_links)').all().some(c=>c.name==='display_name'))sql.exec('ALTER TABLE hospital_branch_links ADD COLUMN display_name TEXT');
  if(!sql.prepare('PRAGMA table_info(hospital_branch_links)').all().some(c=>c.name==='input_mode'))sql.exec("ALTER TABLE hospital_branch_links ADD COLUMN input_mode TEXT NOT NULL DEFAULT 'age_gender'");
  if(!sql.prepare('PRAGMA table_info(hospital_branch_links)').all().some(c=>c.name==='exclude_from_total'))sql.exec('ALTER TABLE hospital_branch_links ADD COLUMN exclude_from_total INTEGER NOT NULL DEFAULT 0');
  sql.prepare("UPDATE hospital_branch_links SET display_name=(SELECT name FROM hospital_branch_catalog WHERE id=hospital_branch_links.branch_id) WHERE display_name IS NULL OR trim(display_name)='' ").run();
  sql.prepare("UPDATE hospital_branch_links SET input_mode=COALESCE((SELECT input_mode FROM hospital_branch_catalog WHERE id=hospital_branch_links.branch_id),'age_gender') WHERE input_mode IS NULL OR input_mode NOT IN ('age_gender','age','gender','total')").run();
  // Keep normalized hospital names available for duplicate checks across application restarts.
  if(!sql.prepare('PRAGMA table_info(hospitals)').all().some(c=>c.name==='norm_name'))sql.exec('ALTER TABLE hospitals ADD COLUMN norm_name TEXT');
  for(const h of sql.prepare('SELECT id,name FROM hospitals WHERE norm_name IS NULL').all())sql.prepare('UPDATE hospitals SET norm_name=? WHERE id=?').run(norm(h.name),h.id);
  // The two service types are a shared starter vocabulary and are linked once to all current hospitals.
  for(const name of ['الخدمات المباشرة','الخدمات المساندة']){
    let row=sql.prepare('SELECT id FROM hospital_service_types WHERE norm=?').get(norm(name));
    if(!row){row={id:'service-type-'+randomUUID()};sql.prepare('INSERT INTO hospital_service_types(id,name,norm) VALUES(?,?,?)').run(row.id,name,norm(name))}
    sql.prepare('INSERT OR IGNORE INTO hospital_service_type_links(hospital_id,service_type_id) SELECT id,? FROM hospitals').run(row.id);
  }
  // Branch visibility is facility-scoped. Never recreate removed links from the shared catalog.
  // Cardiac catheterization is a Quds-only service in the current data model.
  const quds=sql.prepare("SELECT id FROM hospitals WHERE name LIKE '%القدس%' OR id='quds' LIMIT 1").get();
  if(quds){for(const b of sql.prepare("SELECT id FROM hospital_branch_catalog WHERE name LIKE '%قسطرة%'").all()){sql.prepare('DELETE FROM hospital_branch_links WHERE branch_id=? AND hospital_id<>?').run(b.id,quds.id);}}
  sql.exec('CREATE TABLE IF NOT EXISTS hospital_branch_repairs(key TEXT PRIMARY KEY,completed_at TEXT NOT NULL)');
  if(!sql.prepare('SELECT 1 FROM hospital_branch_repairs WHERE key=?').get('branch-link-settings-v1')){sql.prepare("UPDATE hospital_branch_links SET display_name=(SELECT name FROM hospital_branch_catalog WHERE id=hospital_branch_links.branch_id),input_mode=COALESCE((SELECT input_mode FROM hospital_branch_catalog WHERE id=hospital_branch_links.branch_id),'age_gender')").run();sql.prepare('INSERT INTO hospital_branch_repairs(key,completed_at) VALUES(?,?)').run('branch-link-settings-v1',new Date().toISOString());}
  if(!sql.prepare('SELECT 1 FROM hospital_branch_repairs WHERE key=?').get('restore-dental-links-v1')){sql.prepare("INSERT OR IGNORE INTO hospital_branch_links(hospital_id,service_type_id,department_id,branch_id) SELECT dl.hospital_id,dl.service_type_id,dl.department_id,b.id FROM hospital_department_links dl JOIN hospital_branch_catalog b ON b.department_id=dl.department_id WHERE b.name LIKE '%أسنان%' OR b.name LIKE '%اسنان%'").run();sql.prepare('INSERT INTO hospital_branch_repairs(key,completed_at) VALUES(?,?)').run('restore-dental-links-v1',new Date().toISOString());}
  if(!sql.prepare('SELECT 1 FROM hospital_branch_repairs WHERE key=?').get('restore-dental-catalog-v2')){let dental=sql.prepare("SELECT b.id FROM hospital_branch_catalog b WHERE b.name LIKE '%أسنان%' OR b.name LIKE '%اسنان%' LIMIT 1").get();const dep=sql.prepare("SELECT id FROM hospital_department_catalog WHERE name LIKE '%العيادات الخارجية%' LIMIT 1").get();if(!dental&&dep){const id='branch-'+randomUUID();sql.prepare('INSERT INTO hospital_branch_catalog(id,department_id,name,norm,input_mode) VALUES(?,?,?,?,?)').run(id,dep.id,'الأسنان',norm('الأسنان'),'age_gender');dental={id}}if(dental&&dep)sql.prepare('INSERT OR IGNORE INTO hospital_branch_links(hospital_id,service_type_id,department_id,branch_id) SELECT dl.hospital_id,dl.service_type_id,dl.department_id,? FROM hospital_department_links dl WHERE dl.department_id=?').run(dental.id,dep.id);sql.prepare('INSERT INTO hospital_branch_repairs(key,completed_at) VALUES(?,?)').run('restore-dental-catalog-v2',new Date().toISOString());}
  // Add deaths beside martyrs wherever the martyrs statistic is configured.
  if(!sql.prepare('SELECT 1 FROM hospital_branch_repairs WHERE key=?').get('add-deaths-beside-martyrs-v1')){
    for(const martyr of sql.prepare("SELECT id,department_id FROM hospital_branch_catalog WHERE name LIKE '%شهداء%' OR name LIKE '%شهيد%'").all()){
      let deaths=sql.prepare('SELECT id FROM hospital_branch_catalog WHERE department_id=? AND norm=?').get(martyr.department_id,norm('حالات الوفاة'));
      if(!deaths){deaths={id:'branch-'+randomUUID()};sql.prepare('INSERT INTO hospital_branch_catalog(id,department_id,name,norm,input_mode) VALUES(?,?,?,?,?)').run(deaths.id,martyr.department_id,'حالات الوفاة',norm('حالات الوفاة'),'age_gender')}
      sql.prepare('INSERT OR IGNORE INTO hospital_branch_links(hospital_id,service_type_id,department_id,branch_id) SELECT hospital_id,service_type_id,department_id,? FROM hospital_branch_links WHERE branch_id=?').run(deaths.id,martyr.id);
    }
    sql.prepare('INSERT INTO hospital_branch_repairs(key,completed_at) VALUES(?,?)').run('add-deaths-beside-martyrs-v1',new Date().toISOString());
  }

  const getHospital=id=>sql.prepare('SELECT * FROM hospitals WHERE id=?').get(id);
  const getService=id=>sql.prepare('SELECT * FROM hospital_service_types WHERE id=?').get(id);
  const getDepartment=id=>sql.prepare('SELECT * FROM hospital_department_catalog WHERE id=?').get(id);
  const getBranch=id=>sql.prepare('SELECT * FROM hospital_branch_catalog WHERE id=?').get(id);
  const linked=(hospitalId,typeId)=>!!sql.prepare('SELECT 1 FROM hospital_service_type_links WHERE hospital_id=? AND service_type_id=?').get(hospitalId,typeId);
  const assigned=(hospitalId,typeId,departmentId)=>!!sql.prepare('SELECT 1 FROM hospital_department_links WHERE hospital_id=? AND service_type_id=? AND department_id=?').get(hospitalId,typeId,departmentId);
  const transact=fn=>{sql.exec('SAVEPOINT hospital_settings_write');try{const result=fn();sql.exec('RELEASE hospital_settings_write');return result}catch(error){sql.exec('ROLLBACK TO hospital_settings_write; RELEASE hospital_settings_write');throw error}};
  const conflict=message=>Object.assign(new Error(message),{status:409});
  const bad=message=>Object.assign(new Error(message),{status:400});
  const catalogSave=(table,id,name,extra={})=>{
    if(!validName(name))throw bad('أدخل اسمًا صالحًا (حتى 160 حرفًا)');
    const existing=sql.prepare(`SELECT id FROM ${table} WHERE norm=? AND id<>?`).get(norm(name),id||'');
    if(existing)throw conflict('هذا الاسم موجود مسبقًا؛ اختره من القائمة بدل إضافته مرة أخرى');
    const stableId=id||'definition-'+randomUUID();
      const description=String(extra.description||'');if(description.length>1000)throw bad('الوصف أطول من المسموح');
    if(id){if(table==='hospital_department_catalog')sql.prepare('UPDATE hospital_department_catalog SET name=?,norm=?,description=? WHERE id=?').run(name.trim(),norm(name),description,id);else sql.prepare('UPDATE hospital_service_types SET name=?,norm=? WHERE id=?').run(name.trim(),norm(name),id)}
    else if(table==='hospital_department_catalog')sql.prepare('INSERT INTO hospital_department_catalog(id,name,norm,description) VALUES(?,?,?,?)').run(stableId,name.trim(),norm(name),description);
    else sql.prepare('INSERT INTO hospital_service_types(id,name,norm) VALUES(?,?,?)').run(stableId,name.trim(),norm(name));
    return {id:stableId,name:name.trim(),description};
  };
  const ensureHospital=(name,region,address,status,start,id)=>{
    if(!validName(name)||!regions.includes(region)||typeof address!=='string'||address.length>600||typeof status!=='string'||!status.trim()||status.length>100||!(start===''||/^\d{4}-\d{2}-\d{2}$/.test(start)))throw bad('تحقق من الاسم والمحافظة والعنوان والحالة والتاريخ');
    const hospitalId=id||'hospital-'+randomUUID();
    const dupe=sql.prepare('SELECT id FROM hospitals WHERE id<>? AND norm_name=?').get(hospitalId,norm(name));
    if(dupe)throw conflict('اسم المستشفى موجود مسبقًا');
    if(id){if(!getHospital(id))throw bad('المستشفى غير موجود');sql.prepare('UPDATE hospitals SET name=?,norm_name=?,region=?,location=?,status=?,start=? WHERE id=?').run(name.trim(),norm(name),region,address.trim(),status.trim(),start||null,id)}
    else {sql.prepare('INSERT INTO hospitals(id,name,norm_name,region,location,status,start) VALUES(?,?,?,?,?,?,?)').run(hospitalId,name.trim(),norm(name),region,address.trim(),status.trim(),start||null);sql.prepare('INSERT OR IGNORE INTO hospital_service_type_links(hospital_id,service_type_id) SELECT ?,id FROM hospital_service_types').run(hospitalId)}
    return {id:hospitalId};
  };
  async function handle(req,user){
    const scopedHospital=user?.role!=='admin'&&user?.scope==='hospital';if((req.method!=='GET'&&user?.role!=='admin'&&!canManageSettings(user))||(req.method==='GET'&&user?.role!=='admin'&&!(['entry','custom'].includes(user?.role)&&user.scope==='hospital')))return out({error:req.method==='GET'?'إعدادات المستشفيات متاحة للمرفق المخصص فقط':'تحتاج هذه العملية إلى صلاحية تعديل إعدادات الأقسام'},403);
    if(req.method==='GET'){
      const scoped=user?.role!=='admin'&&user?.scope==='hospital',hospitalId=scoped?user.facility:null;
      const hospitals=sql.prepare('SELECT id,name,region,location,status,start FROM hospitals ORDER BY name').all().filter(h=>!hospitalId||h.id===hospitalId);
      const serviceTypes=sql.prepare(`SELECT t.*,group_concat(l.hospital_id) AS hospital_ids FROM hospital_service_types t LEFT JOIN hospital_service_type_links l ON l.service_type_id=t.id GROUP BY t.id ORDER BY t.name`).all().map(x=>({...x,hospitalIds:x.hospital_ids?x.hospital_ids.split(','):[]})).filter(x=>!hospitalId||x.hospitalIds.includes(hospitalId)).map(x=>({...x,hospitalIds:hospitalId?[hospitalId]:x.hospitalIds}));
      const departmentLinks=sql.prepare(`SELECT * FROM hospital_department_links ORDER BY sort_order,department_id`).all().filter(x=>!hospitalId||x.hospital_id===hospitalId);
      const linkedDepartments=new Set(departmentLinks.map(x=>x.department_id));
      const departments=sql.prepare(`SELECT d.*,group_concat(l.hospital_id) AS hospital_ids FROM hospital_department_catalog d LEFT JOIN hospital_department_links l ON l.department_id=d.id GROUP BY d.id ORDER BY d.name`).all().map(x=>({...x,hospitalIds:x.hospital_ids?x.hospital_ids.split(','):[]})).filter(x=>!hospitalId||linkedDepartments.has(x.id)).map(x=>({...x,hospitalIds:hospitalId?[hospitalId]:x.hospitalIds}));
      const branches=sql.prepare(`SELECT b.*,group_concat(DISTINCT bl.hospital_id) AS hospital_ids,group_concat(DISTINCT bl.service_type_id) AS service_type_ids FROM hospital_branch_catalog b LEFT JOIN hospital_branch_links bl ON bl.branch_id=b.id GROUP BY b.id ORDER BY b.department_id,b.name`).all().map(x=>({...x,hospitalIds:x.hospital_ids?x.hospital_ids.split(','):[],serviceTypeIds:x.service_type_ids?x.service_type_ids.split(','):[],linkSettings:{}})).filter(x=>!hospitalId||x.hospitalIds.includes(hospitalId));
      const branchById=new Map(branches.map(x=>[x.id,x]));for(const link of sql.prepare('SELECT hospital_id,service_type_id,department_id,branch_id,display_name,input_mode,exclude_from_total FROM hospital_branch_links').all()){const branch=branchById.get(link.branch_id);if(branch)branch.linkSettings[link.hospital_id+'|'+link.service_type_id]={name:link.display_name||branch.name,inputMode:link.input_mode||branch.input_mode,excludeFromTotal:link.exclude_from_total===1}}
      return out({hospitals,serviceTypes,departments,departmentLinks,branches});
    }
    if(req.method!=='POST')return out({error:'طلب غير مدعوم'},405);
    let b;try{b=await req.json()}catch{return out({error:'بيانات غير صالحة'},400)}
    try{
      if(scopedHospital){
        const facility=b.hospitalId||b.hospital_id;
        if(facility&&facility!==user.facility)return out({error:'لا يمكنك تعديل إعدادات مرفق آخر'},403);
        if(['service.save','service.delete','department.delete','branch.delete'].includes(b.action)&&b.action!=='branch.delete')return out({error:'هذه العملية على القاموس العام متاحة لمدير النظام فقط'},403);
        if(b.action==='branch.delete'&&!b.hospitalId)b.hospitalId=user.facility;
      }
      if(scopedHospital&&b.hospitalId&&b.hospitalId!==user.facility)return out({error:'لا يمكنك تعديل إعدادات مستشفى آخر'},403);if(scopedHospital&&b.action==='hospital.save'&&b.id&&b.id!==user.facility)return out({error:'لا يمكنك تعديل مستشفى آخر'},403);return out(transact(()=>{
      if(b.action==='hospital.save')return ensureHospital(b.name,b.region,b.address||'',b.status||'فعال',b.start||'',b.id||null);
      if(b.action==='structure.import'){
        const hospitalId=b.hospitalId,groups=b.serviceTypes;
        if(!getHospital(hospitalId))throw bad('اختر مستشفى صالحًا للاستيراد');
        if(!Array.isArray(groups)||groups.length>20)throw bad('ملف الاستيراد غير صالح');
        let addedDepartments=0,linkedDepartments=0,skippedDepartments=0,addedBranches=0,skippedBranches=0,addedServiceTypes=0;
        let branchCount=0,departmentCount=0;
        for(const group of groups){
          if(!validName(group?.name)||!Array.isArray(group.departments))throw bad('تحقق من أسماء أنواع الخدمة والأقسام في الملف');
          let type=sql.prepare('SELECT * FROM hospital_service_types WHERE norm=?').get(norm(group.name));
          if(!type){const saved=catalogSave('hospital_service_types',null,group.name);type=getService(saved.id);addedServiceTypes++}
          sql.prepare('INSERT OR IGNORE INTO hospital_service_type_links(hospital_id,service_type_id) VALUES(?,?)').run(hospitalId,type.id);
          departmentCount+=group.departments.length;if(departmentCount>500)throw bad('يتجاوز الملف الحد الأقصى للأقسام');
          for(const item of group.departments){
            if(!validName(item?.name)||!Array.isArray(item.branches))throw bad('تحقق من أسماء الأقسام والفروع في الملف');
            let dep=sql.prepare('SELECT * FROM hospital_department_catalog WHERE norm=?').get(norm(item.name));
            if(!dep){const saved=catalogSave('hospital_department_catalog',null,item.name,{description:item.description||''});dep=getDepartment(saved.id);addedDepartments++}else skippedDepartments++;
            if(!assigned(hospitalId,type.id,dep.id)){sql.prepare('INSERT INTO hospital_department_links(hospital_id,service_type_id,department_id,sort_order) VALUES(?,?,?,?)').run(hospitalId,type.id,dep.id,Number(item.sortOrder)||0);linkedDepartments++}
            for(const branchName of item.branches){
              branchCount++;if(branchCount>5000)throw bad('يتجاوز الملف الحد الأقصى للفروع');
              if(!validName(branchName))throw bad('اسم فرع غير صالح في الملف');
              const branchNorm=norm(branchName),exists=sql.prepare('SELECT 1 FROM hospital_branch_catalog WHERE department_id=? AND norm=?').get(dep.id,branchNorm);
              if(exists){skippedBranches++;continue}
              const branchId='branch-'+randomUUID();sql.prepare('INSERT INTO hospital_branch_catalog(id,department_id,name,norm,input_mode) VALUES(?,?,?,?,?)').run(branchId,dep.id,branchName.trim(),branchNorm,inputModeForBranch(branchName));sql.prepare('INSERT OR IGNORE INTO hospital_branch_links(hospital_id,service_type_id,department_id,branch_id) VALUES(?,?,?,?)').run(hospitalId,type.id,dep.id,branchId);addedBranches++;
            }
          }
        }
        return {saved:true,addedServiceTypes,addedDepartments,linkedDepartments,skippedDepartments,addedBranches,skippedBranches};
      }
      if(b.action==='hospital.delete'){
        const h=getHospital(b.id);if(!h)throw bad('المستشفى غير موجود');
        const protectedTables=['hospital_records','source_rows','source_snapshots','import_issues'];
        if(protectedTables.some(t=>sql.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(t)&&sql.prepare('SELECT 1 FROM '+t+' WHERE hospital_id=? LIMIT 1').get(h.id)))throw conflict('لا يمكن حذف مستشفى لديه إحصائيات مسجلة');
        sql.prepare('DELETE FROM hospitals WHERE id=?').run(h.id);return {saved:true};
      }
      if(b.action==='service.save'){
        const row=catalogSave('hospital_service_types',b.id||null,b.name);const desired=[...new Set(Array.isArray(b.hospitalIds)?b.hospitalIds:[])];if(scopedHospital&&desired.some(id=>id!==user.facility))throw Object.assign(new Error('لا يمكنك ربط نوع الخدمة بمرفق آخر'),{status:403});
        if(desired.some(id=>!getHospital(id)))throw bad('يوجد مستشفى غير صالح في الاختيارات');
        const current=sql.prepare('SELECT hospital_id FROM hospital_service_type_links WHERE service_type_id=?').all(row.id).map(x=>x.hospital_id);
        for(const hid of current)if(!desired.includes(hid)&&sql.prepare('SELECT 1 FROM hospital_department_links WHERE hospital_id=? AND service_type_id=? LIMIT 1').get(hid,row.id))throw conflict('أزل الأقسام التابعة لهذا النوع من المستشفى أولًا');
        sql.prepare('DELETE FROM hospital_service_type_links WHERE service_type_id=?').run(row.id);for(const hid of desired)sql.prepare('INSERT INTO hospital_service_type_links VALUES(?,?)').run(hid,row.id);return {saved:true,id:row.id};
      }
      if(b.action==='service.delete'){
        if(!getService(b.id))throw bad('نوع الخدمة غير موجود');if(sql.prepare('SELECT 1 FROM hospital_department_links WHERE service_type_id=? LIMIT 1').get(b.id))throw conflict('احذف ارتباط الأقسام التابعة أولًا');sql.prepare('DELETE FROM hospital_service_type_links WHERE service_type_id=?').run(b.id);sql.prepare('DELETE FROM hospital_service_types WHERE id=?').run(b.id);return {saved:true};
      }
      if(b.action==='department.save'){
        const row=catalogSave('hospital_department_catalog',b.id||null,b.name,{description:b.description||''});const hospitalId=b.hospitalId,typeId=b.serviceTypeId;if(!getHospital(hospitalId)||!getService(typeId)||!linked(hospitalId,typeId))throw bad('اختر نوع خدمة مرتبطًا بالمستشفى');
        const sort=Number(b.sortOrder||0);if(!Number.isInteger(sort)||sort<0)throw bad('ترتيب العرض غير صالح');
        if(b.attach!==false){if(!assigned(hospitalId,typeId,row.id))sql.prepare('INSERT INTO hospital_department_links(hospital_id,service_type_id,department_id,sort_order) VALUES(?,?,?,?)').run(hospitalId,typeId,row.id,sort);else sql.prepare('UPDATE hospital_department_links SET sort_order=? WHERE hospital_id=? AND service_type_id=? AND department_id=?').run(sort,hospitalId,typeId,row.id)}
        return {saved:true,id:row.id};
      }
      if(b.action==='department.breakdown'){if(!assigned(b.hospitalId,b.serviceTypeId,b.departmentId))throw bad('القسم غير مرتبط بهذا المستشفى ونوع الخدمة');sql.prepare('UPDATE hospital_department_links SET age_gender_breakdown=? WHERE hospital_id=? AND service_type_id=? AND department_id=?').run(b.enabled?1:0,b.hospitalId,b.serviceTypeId,b.departmentId);return {saved:true}}
      if(b.action==='department.unlink'){
        if(sql.prepare('SELECT 1 FROM hospital_branch_catalog WHERE department_id=? LIMIT 1').get(b.departmentId))throw conflict('احذف فروع القسم أولًا');sql.prepare('DELETE FROM hospital_department_links WHERE hospital_id=? AND service_type_id=? AND department_id=?').run(b.hospitalId,b.serviceTypeId,b.departmentId);return {saved:true};
      }
      if(b.action==='department.delete'){
        if(scopedHospital)throw Object.assign(new Error('حذف القسم العام متاح لمدير النظام فقط من خلال إدارة القاموس'),{status:403});
        if(!getDepartment(b.id))throw bad('القسم الرئيسي غير موجود');if(sql.prepare('SELECT 1 FROM hospital_department_links WHERE department_id=? LIMIT 1').get(b.id))throw conflict('أزل ارتباط القسم من المستشفيات أولًا');if(sql.prepare('SELECT 1 FROM hospital_branch_catalog WHERE department_id=? LIMIT 1').get(b.id))throw conflict('احذف فروع القسم أولًا');sql.prepare('DELETE FROM hospital_department_catalog WHERE id=?').run(b.id);return {saved:true};
      }
      if(b.action==='branch.save'){
        if(!getDepartment(b.departmentId))throw bad('القسم الرئيسي غير موجود');
        if(!validName(b.name))throw bad('أدخل اسم فرع صالحًا');
        if(!b.hospitalId||!b.serviceTypeId||!getHospital(b.hospitalId)||!linked(b.hospitalId,b.serviceTypeId,b.departmentId)&&!assigned(b.hospitalId,b.serviceTypeId,b.departmentId))throw bad('اختر ارتباطًا صالحًا بالمستشفى ونوع الخدمة');
        const inputMode=b.inputMode||inputModeForBranch(b.name);
        if(b.excludeFromTotal!=null&&typeof b.excludeFromTotal!=='boolean')throw bad('إعداد استثناء المجموع غير صحيح');
        if(!['age_gender','age','gender','total'].includes(inputMode))throw bad('اختر طريقة إدخال الإحصائية');
        let id=b.id;
        const currentLink=id?sql.prepare('SELECT department_id FROM hospital_branch_links WHERE branch_id=? AND hospital_id=? AND service_type_id=?').get(id,b.hospitalId,b.serviceTypeId):null;
        if(id&&!getBranch(id))throw bad('الفرع غير موجود');
        if(id&&!currentLink)throw bad('الفرع غير مرتبط بالمستشفى ونوع الخدمة المحددين');
        const moving=!!currentLink&&currentLink.department_id!==b.departmentId;
        const localDupe=sql.prepare("SELECT bl.branch_id FROM hospital_branch_links bl JOIN hospital_branch_catalog c ON c.id=bl.branch_id WHERE bl.department_id=? AND bl.hospital_id=? AND bl.service_type_id=? AND lower(trim(COALESCE(bl.display_name,c.name)))=lower(trim(?)) AND bl.branch_id<>COALESCE(?, '')").get(b.departmentId,b.hospitalId,b.serviceTypeId,b.name,id||null);
        if(localDupe&&!moving)throw conflict('الفرع موجود تحت هذا القسم في هذا المستشفى');
        const excludeFromTotal=b.excludeFromTotal===true?1:0;
        if(!id){
          const shared=sql.prepare('SELECT id FROM hospital_branch_catalog WHERE department_id=? AND norm=?').get(b.departmentId,norm(b.name));
          id=shared?.id||'branch-'+randomUUID();
          if(!shared)sql.prepare('INSERT INTO hospital_branch_catalog(id,department_id,name,norm,input_mode) VALUES(?,?,?,?,?)').run(id,b.departmentId,b.name.trim(),norm(b.name),inputMode);
          sql.prepare('INSERT INTO hospital_branch_links(hospital_id,service_type_id,department_id,branch_id,display_name,input_mode,exclude_from_total) VALUES(?,?,?,?,?,?,?)').run(b.hospitalId,b.serviceTypeId,b.departmentId,id,b.name.trim(),inputMode,excludeFromTotal);
        }else if(moving){
          const catalogConflict=sql.prepare('SELECT id FROM hospital_branch_catalog WHERE department_id=? AND norm=? AND id<>?').get(b.departmentId,norm(b.name),id);
          const canonicalId=localDupe?.branch_id||catalogConflict?.id||id;
          if(canonicalId!==id){
            const existingLinks=sql.prepare('SELECT hospital_id,service_type_id,department_id,display_name,input_mode,exclude_from_total FROM hospital_branch_links WHERE branch_id=?').all(id);
            for(const link of existingLinks){
              const targetLink=sql.prepare('SELECT 1 FROM hospital_branch_links WHERE branch_id=? AND hospital_id=? AND service_type_id=? AND department_id=?').get(canonicalId,link.hospital_id,link.service_type_id,b.departmentId);
              if(targetLink)sql.prepare('DELETE FROM hospital_branch_links WHERE branch_id=? AND hospital_id=? AND service_type_id=? AND department_id=?').run(id,link.hospital_id,link.service_type_id,link.department_id);
              else sql.prepare('UPDATE hospital_branch_links SET branch_id=?,department_id=? WHERE branch_id=? AND hospital_id=? AND service_type_id=? AND department_id=?').run(canonicalId,b.departmentId,id,link.hospital_id,link.service_type_id,link.department_id);
            }
            const rows=sql.prepare("SELECT id,entries_json FROM hospital_activity_records WHERE entries_json LIKE ?").all('%'+id+'%');
            for(const row of rows){
              let entries;try{entries=JSON.parse(row.entries_json)}catch{continue}
              if(!Array.isArray(entries))continue;
              let changed=false;
              const movedEntries=[];
              for(const entry of entries){
                if(entry.key!=='b:'+id){movedEntries.push(entry);continue}
                changed=true;
                const replacement={...entry,key:'b:'+canonicalId,branchId:canonicalId,departmentId:b.departmentId,departmentName:getDepartment(b.departmentId).name,label:b.name.trim(),inputMode};
                const existingIndex=movedEntries.findIndex(item=>item.key==='b:'+canonicalId);
                if(existingIndex<0)movedEntries.push(replacement);
                else{
                  const target=movedEntries[existingIndex];
                  target.value=(Number(target.value)||0)+(Number(replacement.value)||0);
                  if(target.breakdown&&replacement.breakdown){
                    const merged={...target.breakdown};
                    for(const [key,value] of Object.entries(replacement.breakdown))merged[key]=(Number(merged[key])||0)+(Number(value)||0);
                    target.breakdown=merged;
                  }else target.breakdown=target.breakdown||replacement.breakdown||null;
                  target.departmentId=b.departmentId;target.departmentName=getDepartment(b.departmentId).name;target.label=b.name.trim();target.inputMode=inputMode;
                }
              }
              if(changed)sql.prepare('UPDATE hospital_activity_records SET entries_json=?,updated_at=? WHERE id=?').run(JSON.stringify(movedEntries),new Date().toISOString(),row.id);
            }
            sql.prepare('DELETE FROM hospital_branch_catalog WHERE id=?').run(id);
            id=canonicalId;
          }else{
            const existingLinks=sql.prepare('SELECT hospital_id,service_type_id,department_id FROM hospital_branch_links WHERE branch_id=?').all(id);
            for(const link of existingLinks){
              const targetLink=sql.prepare('SELECT 1 FROM hospital_branch_links WHERE branch_id=? AND hospital_id=? AND service_type_id=? AND department_id=?').get(id,link.hospital_id,link.service_type_id,b.departmentId);
              if(targetLink)sql.prepare('DELETE FROM hospital_branch_links WHERE branch_id=? AND hospital_id=? AND service_type_id=? AND department_id=?').run(id,link.hospital_id,link.service_type_id,link.department_id);
              else sql.prepare('UPDATE hospital_branch_links SET department_id=? WHERE branch_id=? AND hospital_id=? AND service_type_id=? AND department_id=?').run(b.departmentId,id,link.hospital_id,link.service_type_id,link.department_id);
            }
            sql.prepare('UPDATE hospital_branch_catalog SET department_id=?,name=?,norm=?,input_mode=? WHERE id=?').run(b.departmentId,b.name.trim(),norm(b.name),inputMode,id);
          }
          sql.prepare('INSERT OR IGNORE INTO hospital_department_links(hospital_id,service_type_id,department_id,sort_order) SELECT DISTINCT hospital_id,service_type_id,?,0 FROM hospital_branch_links WHERE branch_id=?').run(b.departmentId,id);
        }
        sql.prepare('UPDATE hospital_branch_links SET display_name=?,input_mode=?,exclude_from_total=? WHERE branch_id=? AND hospital_id=? AND service_type_id=? AND department_id=?').run(b.name.trim(),inputMode,excludeFromTotal,id,b.hospitalId,b.serviceTypeId,b.departmentId);
        return {saved:true,id,moved:!!currentLink&&currentLink.department_id!==b.departmentId};
      }
      if(b.action==='branch.delete'){if(!getBranch(b.id))throw bad('الفرع غير موجود');if(!b.hospitalId||!b.serviceTypeId)throw bad('حدد المستشفى ونوع الخدمة لإزالة الفرع من هذا المرفق');const result=sql.prepare('DELETE FROM hospital_branch_links WHERE branch_id=? AND hospital_id=? AND service_type_id=?').run(b.id,b.hospitalId,b.serviceTypeId);if(!result.changes)throw bad('الفرع غير مرتبط بالمستشفى ونوع الخدمة المحددين');return {saved:true,removed:true}}
      throw bad('الإجراء غير معروف');
    }))}catch(e){return out({error:e.message||'تعذر حفظ البيانات'},e.status||400)}
  }
  return handle;
}



export function hospitalActivityService(sql,out){
  sql.exec('CREATE TABLE IF NOT EXISTS hospital_activity_records(id TEXT PRIMARY KEY,hospital_id TEXT NOT NULL REFERENCES hospitals(id),service_type_id TEXT NOT NULL REFERENCES hospital_service_types(id),date TEXT NOT NULL,entries_json TEXT NOT NULL,notes TEXT NOT NULL,created_at TEXT NOT NULL,updated_at TEXT NOT NULL); CREATE UNIQUE INDEX IF NOT EXISTS hospital_activity_unique_date ON hospital_activity_records(hospital_id,service_type_id,date)');
  const validDate=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&!Number.isNaN(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value;
  const fieldsFor=(hospitalId,typeId)=>{
    const departments=sql.prepare('SELECT d.id,d.name,d.description,l.age_gender_breakdown FROM hospital_department_links l JOIN hospital_department_catalog d ON d.id=l.department_id WHERE l.hospital_id=? AND l.service_type_id=? ORDER BY l.sort_order,d.name').all(hospitalId,typeId);
    return departments.map(department=>{
      const allBranches=sql.prepare('SELECT b.id,COALESCE(bl.display_name,b.name) AS name,COALESCE(bl.input_mode,b.input_mode) AS input_mode,COALESCE(bl.exclude_from_total,0) AS exclude_from_total FROM hospital_branch_catalog b JOIN hospital_branch_links bl ON bl.branch_id=b.id AND bl.hospital_id=? AND bl.service_type_id=? AND bl.department_id=? WHERE b.department_id=? ORDER BY COALESCE(bl.display_name,b.name)').all(hospitalId,typeId,department.id,department.id);
      const departmentMode=inputModeForBranch(department.name);
      return {...department,fields:(allBranches.length?allBranches.map(branch=>({key:'b:'+branch.id,branchId:branch.id,label:branch.name,inputMode:branch.input_mode||inputModeForBranch(branch.name),excludeFromTotal:branch.exclude_from_total===1})): [{key:'d:'+department.id,branchId:null,label:departmentMode==='total'?'إجمالي المستفيدين':'عدد الحالات',inputMode:departmentMode,excludeFromTotal:false}])};
    });
  };
  const canWrite=(user,hospitalId)=>user?.role==='admin'||['entry','custom'].includes(user?.role)&&user.scope==='hospital'&&user.facility===hospitalId;
  async function handle(req,user){
    if(req.method==='GET'){
      const url=new URL(req.url),hospital=url.searchParams.get('hospital'),from=url.searchParams.get('from'),to=url.searchParams.get('to');
      const where=[],params=[];
      if(user?.role!=='admin'&&user?.scope==='hospital'){where.push('r.hospital_id=?');params.push(user.facility)}
      if(hospital){if(user?.role!=='admin'&&user?.scope==='hospital'&&hospital!==user.facility)return out({error:'السجلات خارج المنشأة المخصصة لك'},403);where.push('r.hospital_id=?');params.push(hospital)}
      if(from){where.push('r.date>=?');params.push(from)}
      if(to){where.push('r.date<=?');params.push(to)}
      const rows=sql.prepare('SELECT r.*,h.name AS hospital_name,t.name AS service_type_name FROM hospital_activity_records r JOIN hospitals h ON h.id=r.hospital_id JOIN hospital_service_types t ON t.id=r.service_type_id'+(where.length?' WHERE '+where.join(' AND '):'')+' ORDER BY r.date DESC,h.name,t.name').all(...params),exclusionCache=new Map();
      return out(rows.map(row=>{const linkKey=row.hospital_id+'|'+row.service_type_id;let flags=exclusionCache.get(linkKey);if(!flags){flags=new Map(fieldsFor(row.hospital_id,row.service_type_id).flatMap(department=>department.fields.map(field=>[field.key,field.excludeFromTotal===true])));exclusionCache.set(linkKey,flags)}const entries=JSON.parse(row.entries_json).map(entry=>({...entry,excludeFromTotal:flags.has(entry.key)?flags.get(entry.key):entry.excludeFromTotal===true}));return {...row,entries,entries_json:undefined,notes:user?.role==='admin'||user?.role==='entry'&&user.scope==='hospital'&&user.facility===row.hospital_id?row.notes:undefined}}));
    }
    if(req.method!=='POST')return out({error:'طلب غير مدعوم'},405);
    if(!user)return out({error:'سجل الدخول لإدخال البيانات'},401);
    let body;try{body=await req.json()}catch{return out({error:'بيانات غير صالحة'},400)}
    try{
      if(body.action==='delete'){
        const record=sql.prepare('SELECT * FROM hospital_activity_records WHERE id=?').get(body.id);
        if(!record)return out({error:'السجل غير موجود'},404);
        if(!canWrite(user,record.hospital_id)||body.hospital&&body.hospital!==record.hospital_id)return out({error:'السجل خارج المنشأة المخصصة لك'},403);
        sql.prepare('DELETE FROM hospital_activity_records WHERE id=?').run(record.id);
        return out({saved:true});
      }
      const hospital=sql.prepare('SELECT id FROM hospitals WHERE id=?').get(body.hospital);
      if(!hospital)return out({error:'اختر مستشفى صالحًا'},400);
      if(!canWrite(user,body.hospital))return out({error:'السجل خارج المنشأة المخصصة لك'},403);
      const service=sql.prepare('SELECT t.id FROM hospital_service_types t JOIN hospital_service_type_links l ON l.service_type_id=t.id WHERE t.id=? AND l.hospital_id=?').get(body.serviceTypeId,body.hospital);
      if(!service)return out({error:'اختر نوع خدمة مرتبطًا بالمستشفى'},400);
      if(!validDate(body.date)||body.date>new Date().toISOString().slice(0,10))return out({error:'أدخل تاريخًا صحيحًا غير مستقبلي'},400);
      if(!body.values||typeof body.values!=='object'||Array.isArray(body.values))return out({error:'أدخل بيانات الفروع'},400);
      const definitions=fieldsFor(body.hospital,body.serviceTypeId),fields=definitions.flatMap(department=>department.fields);
      if(!fields.length)return out({error:'أضف الأقسام والفروع من إعدادات المستشفيات أولًا'},400);
      if(fields.length>1500)return out({error:'عدد حقول الإعدادات يتجاوز الحد المسموح'},400);
      const allowed=new Set(fields.map(field=>field.key)),submitted=Object.keys(body.values);
      if(submitted.some(key=>!allowed.has(key)))return out({error:'توجد حقول لا تتبع إعدادات هذا المستشفى ونوع الخدمة'},400);
      const values={};
      for(const field of fields){
        let value=body.values[field.key];
        if(['age_gender','age','gender'].includes(field.inputMode)){
          if(value==null||value===''){values[field.key]={breakdown:null,total:null};continue}
          if(Number.isSafeInteger(value)&&value>=0){values[field.key]={breakdown:null,total:value};continue}
          if(!value||typeof value!=='object'||Array.isArray(value))return out({error:'أدخل تفاصيل الجنس والعمر المطلوبة لكل فرع'},400);
          if(value.male_18_65==null&&value.male_age18_65!=null)value.male_18_65=value.male_age18_65;
          if(value.female_18_65==null&&value.female_age18_65!=null)value.female_18_65=value.female_age18_65;
          const ageGenderKeys=['male_under18','female_under18','male_18_65','female_18_65','male_over65','female_over65'],ageOnlyKeys=['under18','age18_65','over65'];
          const keys=field.inputMode==='gender'?['male','female']:field.inputMode==='age'?ageOnlyKeys:ageGenderKeys;
          const compatible=['male','female',...ageOnlyKeys,...ageGenderKeys];
          // The browser can submit extra empty keys when sections are collapsed.
          // Ignore unknown/empty keys and validate only values that map to this field.
          const cleanValue={};
          for(const key of compatible){
            if(Object.prototype.hasOwnProperty.call(value,key)) cleanValue[key]=value[key];
          }
          value=cleanValue;
          const hasAgeGender=Object.keys(value).some(key=>ageGenderKeys.includes(key)),hasAgeOnly=Object.keys(value).some(key=>ageOnlyKeys.includes(key));
          const hasGender=Object.keys(value).some(key=>key==='male'||key==='female');
          if(field.inputMode==='gender'&&hasAgeGender){
            value={male:ageGenderKeys.filter(key=>key.startsWith('male_')).reduce((sum,key)=>sum+(Number.isSafeInteger(value[key])?value[key]:0),0),female:ageGenderKeys.filter(key=>key.startsWith('female_')).reduce((sum,key)=>sum+(Number.isSafeInteger(value[key])?value[key]:0),0)};
          }else if(field.inputMode==='age'&&hasAgeGender){
            value={under18:(Number(value.male_under18)||0)+(Number(value.female_under18)||0),age18_65:(Number(value.male_18_65)||0)+(Number(value.female_18_65)||0),over65:(Number(value.male_over65)||0)+(Number(value.female_over65)||0)};
          }else if((field.inputMode==='age_gender'&&hasGender&&!hasAgeGender)||(field.inputMode==='age'&&hasGender&&!hasAgeOnly)){
            values[field.key]={breakdown:null,total:(Number.isSafeInteger(value.male)?value.male:0)+(Number.isSafeInteger(value.female)?value.female:0)};continue
          }
          const detail={};for(const key of keys){const part=value[key];if(part==null||part===''){detail[key]=0;continue}if(!Number.isSafeInteger(part)||part<0)return out({error:'القيم يجب أن تكون أعدادًا صحيحة غير سالبة'},400);detail[key]=part}
          values[field.key]={breakdown:detail,total:Object.values(detail).reduce((sum,part)=>sum+part,0)};continue
        }
        if(value==null||value===''){values[field.key]={breakdown:null,total:null};continue}
        if(!Number.isSafeInteger(value)||value<0)return out({error:'القيم يجب أن تكون أعدادًا صحيحة غير سالبة'},400);
        values[field.key]={breakdown:null,total:value};
      }
      if(!Object.values(values).some(value=>value.total!==null))return out({error:'أدخل قيمة واحدة على الأقل'},400);
      const entries=definitions.flatMap(department=>department.fields.map(field=>({key:field.key,departmentId:department.id,departmentName:department.name,branchId:field.branchId,label:field.label,inputMode:field.inputMode,excludeFromTotal:field.excludeFromTotal===true,value:values[field.key].total,breakdown:values[field.key].breakdown})));
      if(typeof body.notes!=='string'||body.notes.length>3000)return out({error:'الملاحظات أطول من المسموح'},400);
      const existing=sql.prepare('SELECT * FROM hospital_activity_records WHERE hospital_id=? AND service_type_id=? AND date=?').get(body.hospital,body.serviceTypeId,body.date);
      if(body.id){
        const record=sql.prepare('SELECT * FROM hospital_activity_records WHERE id=?').get(body.id);
        if(!record||record.hospital_id!==body.hospital||record.service_type_id!==body.serviceTypeId||record.date!==body.date)return out({error:'تعذر العثور على السجل المطلوب تعديله'},404);
        sql.prepare('UPDATE hospital_activity_records SET entries_json=?,notes=?,updated_at=? WHERE id=?').run(JSON.stringify(entries),body.notes.trim(),new Date().toISOString(),record.id);
        return out({id:record.id,saved:true});
      }
      if(existing)return out({error:'توجد إحصائية مسجلة لهذا المستشفى ونوع الخدمة والتاريخ'},409);
      const id='activity-'+randomUUID(),now=new Date().toISOString();
      sql.prepare('INSERT INTO hospital_activity_records(id,hospital_id,service_type_id,date,entries_json,notes,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)').run(id,body.hospital,body.serviceTypeId,body.date,JSON.stringify(entries),body.notes.trim(),now,now);
      return out({id,saved:true});
    }catch(error){return out({error:error.message||'تعذر حفظ الإحصائية'},error.status||400)}
  }
  return handle;
}
