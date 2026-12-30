const PHC={data:null,settings:null,busy:false,error:'',kind:'summary',region:'',clinic:'',from:'',to:'',page:1,pageSize:25,edit:null,detailId:'',facilityDetailOpen:false};
nav.splice(2,0,['phc','إحصائيات الرعاية الأولية','health'],['phc-entry','إدخال إحصائيات الرعاية الأولية','entry']);
function phcName(id){return PHC.data.clinics.find(c=>c.id===id)?.name||id}
function phcRows(){const view=PHC.recordsView||'daily',clinicId=PHC.facilityViewId||PHC.clinic;return PHC.data.records.filter(r=>(view==='daily'?(r.kind==='daily'&&r.source_id==='manual'):(r.kind!=='daily'||r.source_id!=='manual'))&&(!clinicId||r.clinic_id===clinicId)&&(!PHC.region||PHC.data.clinics.find(c=>c.id===r.clinic_id)?.region===PHC.region)&&(!PHC.from||r.date>=PHC.from)&&(!PHC.to||r.period_end<=PHC.to))}
function phcSum(rows){return rows.reduce((s,r)=>s+(r.total||0),0)}
async function phcLoad(){PHC.busy=true;try{let p=(await api('phc-status')).progress;while(!p?.done){p=await api('phc-import',{});const el=document.getElementById('phc-loading');if(el)el.textContent=`استيراد إحصائيات الرعاية الأولية: ${Math.round(100*p.cursor/p.total)}%`}PHC.data=await api('phc-report');PHC.settings=await api('phc-settings');PHC.error=''}catch(e){PHC.error=e.message}finally{PHC.busy=false;if(location.hash.startsWith('#phc'))render()}}
function phcLoading(){main.innerHTML=`<div class="panel empty"><h2>الرعاية الأولية</h2><p id="phc-loading" role="status">${PHC.error?esc(PHC.error):'تحميل إحصائيات العيادات والنقاط الطبية…'}</p>${PHC.error?'<button class="btn" id="phc-retry">إعادة المحاولة</button>':''}</div>`;if(PHC.error)document.getElementById('phc-retry').onclick=()=>{PHC.error='';phcLoad();render()};else if(!PHC.busy)phcLoad()}
function phcArchiveTitle(rows){return PHC.kind==='daily'&&PHC.clinic?'أرشيف الإحصائيات اليومية · '+esc(phcName(PHC.clinic)):'سجل الإحصائيات · '+num(rows.length)}
function phcPageNumbers(pages){const start=Math.max(1,PHC.page-2),nums=[...new Set([1,...Array.from({length:5},(_,i)=>Math.min(pages,start+i)),pages])].sort((a,b)=>a-b);return nums.map((n,i)=>((i&&n-nums[i-1]>1)?'<span class="page-gap">…</span>':'')+'<button class="phc-page-number '+(PHC.page===n?'active':'')+'" data-page="'+n+'">'+n+'</button>').join('')}
const PHCColumnPrefs=new Map();
function phcServiceLabel(key,clinicId){
 if(key==='vaccine_total')return 'عدد المطعّمين';
 const clinics=PHC.data?.clinics||[],service=(clinicId?clinics.find(c=>c.id===clinicId)?.services||[]:[]).find(s=>s.metricKey===key)||clinics.flatMap(c=>c.services||[]).find(s=>s.metricKey===key);
 if(service?.name)return service.name;
 if(typeof PHC_SERVICE_CATALOG!=='undefined')for(const section of PHC_SERVICE_CATALOG)for(const [name,,metricKey]of section.items)if(metricKey===key)return name;
 const metric=PHC.settings?.metrics?.find(m=>m.key===key);
 const known={medical_total:'الطب العام',nursing_total:'التمريض',clinic_total:'إجمالي العيادة',nutrition_total:'إجمالي التغذية',vaccine_total:'إجمالي التطعيم'};
 return known[key]||metric?.label||key;
}
function phcColumnState(view=PHC.recordsView||'daily'){
 const account=Account.user,key=JSON.stringify([account?.id||account?.username||'guest',view]);
 if(!PHCColumnPrefs.has(key))PHCColumnPrefs.set(key,{hidden:new Set(),detailVisible:new Set(),overall:true});
 return PHCColumnPrefs.get(key);
}
function phcExportLabel(key,clinicId){
 const labelFor=base=>phcServiceLabel(base,clinicId);
 let match=key.match(/^(.*)__age_(0_18|18_60|band3)$/);
 if(match)return labelFor(match[1])+' · '+({'0_18':'0–18 سنة','18_60':'18–60 سنة','band3':'أكبر من 60 سنة'}[match[2]]);
 match=key.match(/^(.*)__gender_(male|female)$/);
 if(match)return labelFor(match[1])+' · '+(match[2]==='male'?'ذكور':'إناث');
 match=key.match(/^(.*)__both_(male|female)_(0_18|18_60|band3)$/);
 if(match)return labelFor(match[1])+' · '+(match[2]==='male'?'ذكور':'إناث')+' · '+({'0_18':'0–18 سنة','18_60':'18–60 سنة','band3':'أكبر من 60 سنة'}[match[3]]);
 match=key.match(/^(child_(?:normal_muac|sam|mam))_(0_6m|6m_5y)$/);
 if(match)return labelFor(match[1])+' · '+({'0_6m':'0–6 أشهر','6m_5y':'6 أشهر–5 سنوات'}[match[2]]);
 match=key.match(/^(.*)_(male|female)_(0_18|18_60|band3)$/);
 if(match)return labelFor(match[1])+' · '+(match[2]==='male'?'ذكور':'إناث')+' · '+({'0_18':'0–18 سنة','18_60':'18–60 سنة','band3':'أكبر من 60 سنة'}[match[3]]);
 match=key.match(/^(.*)_(male|female)$/);
 if(match)return labelFor(match[1])+' · '+(match[2]==='male'?'ذكور':'إناث');
 return labelFor(key);
}
function phcServiceTotal(record,service){
 const key=service.metricKey,detail=record.details||{};
 if(typeof detail[key]==='number')return detail[key];
 const prefix=key+'__',parts=Object.entries(detail).filter(([k,v])=>k.startsWith(prefix)&&typeof v==='number');
 return parts.length?parts.reduce((sum,[,value])=>sum+value,0):0;
}
function phcColumnCatalog(rows){
 const selectedIds=new Set(rows.map(r=>r.clinic_id));if(PHC.facilityViewId)selectedIds.add(PHC.facilityViewId);if(PHC.clinic)selectedIds.add(PHC.clinic);
 if(!selectedIds.size)for(const clinic of PHC.data.clinics)selectedIds.add(clinic.id);
 let services=PHC.data.clinics.filter(c=>selectedIds.has(c.id)).flatMap(c=>(c.services||[]).filter(s=>s.metricKey&&s.active!==false));
 if(!services.length&&typeof PHC_SERVICE_CATALOG!=='undefined')services=PHC_SERVICE_CATALOG.flatMap(section=>section.items.map(([name,,metricKey,showAge=false,showGender=false])=>({name,mainService:section.category,metricKey,showAge,showGender,active:true,excludeFromTotal:false})));
 const byCategory=new Map();
 for(const service of services){const category=service.mainService||'الخدمات الإحصائية';if(!byCategory.has(category))byCategory.set(category,new Map());if(!byCategory.get(category).has(service.metricKey))byCategory.get(category).set(service.metricKey,service)}
 return [...byCategory].map(([label,map])=>({key:'section:'+label,label,nutrition:[...map.keys()].some(key=>['child_normal_muac','child_sam','child_mam','plw_normal_muac','plw_sam','plw_mam'].includes(key)),services:[...map.values()].map(service=>{const childNutrition=['child_normal_muac','child_sam','child_mam'].includes(service.metricKey),details=[];if(childNutrition){if(service.metricKey==='child_normal_muac')details.push({key:service.metricKey+'_6m_5y',label:'6 أشهر–5 سنوات'});else details.push({key:service.metricKey+'_0_6m',label:'0–6 أشهر'},{key:service.metricKey+'_6m_5y',label:'6 أشهر–5 سنوات'})}else{const ages=[['0_18','0–18 سنة'],['18_60','18–60 سنة'],['band3','أكبر من 60 سنة']],sexes=[['male','ذكور'],['female','إناث']];if(service.showAge&&service.showGender)for(const [age,ageLabel]of ages)for(const [sex,sexLabel]of sexes)details.push({key:service.metricKey+'__both_'+sex+'_'+age,label:sexLabel+' · '+ageLabel});else if(service.showAge)for(const [age,ageLabel]of ages)details.push({key:service.metricKey+'__age_'+age,label:ageLabel});else if(service.showGender)for(const [sex,sexLabel]of sexes)details.push({key:service.metricKey+'__gender_'+sex,label:sexLabel})}return {key:'metric:'+service.metricKey,metricKey:service.metricKey,label:phcServiceLabel(service.metricKey,PHC.facilityViewId||PHC.clinic),excludeFromTotal:service.excludeFromTotal===true,showAge:childNutrition||service.showAge===true,showGender:childNutrition?false:service.showGender===true,details}})}));
}

function phcColumnGroups(rows,view=PHC.recordsView||'daily'){
 const prefs=phcColumnState(view),catalog=phcColumnCatalog(rows),groups=[
  {label:'التاريخ',columns:[{key:'date',label:'التاريخ',kind:'date',value:r=>r.date}]},
  {label:'العيادة / النقطة الطبية',columns:[{key:'clinic',label:'العيادة / النقطة الطبية',kind:'hospital',value:r=>phcName(r.clinic_id)}]},
  {label:'المحافظة',columns:[{key:'region',label:'المحافظة',kind:'archive',value:r=>PHC.data.clinics.find(c=>c.id===r.clinic_id)?.region||''}]}
 ];
 if(view==='archive')groups.push({label:'نوع الإحصائية',columns:[{key:'kind',label:'نوع الإحصائية',kind:'archive',value:r=>r.kind==='monthly'?'شهري':r.kind==='historical'?'فترة تاريخية':r.kind==='daily'?'يومي مستورد':'—'}]});
 for(const category of catalog){
  const columns=[];
  for(const service of category.services){
   if(!prefs.hidden.has(service.key))columns.push({key:service.key,label:service.label,kind:'archive',value:r=>{const raw=phcServiceTotal(r,service);return (r.details&&Object.prototype.hasOwnProperty.call(r.details,service.metricKey))||Object.keys(r.details||{}).some(k=>k.startsWith(service.metricKey+'__'))?raw:'—'}});
   if(prefs.detailVisible.has(service.metricKey))for(const detail of service.details)columns.push({key:'detail:'+detail.key,label:service.label+' · '+detail.label,kind:'breakdown',value:r=>r.details?.[detail.key]??'—'});
  }
  if(columns.length)groups.push({label:category.label,columns,subgroup:columns.length>1});
 }
 if(prefs.overall)groups.push({label:'الإجمالي',columns:[{key:'total',label:'الإجمالي الكلي',kind:'total',value:r=>r.total??0}]});
 return groups;
}
function phcColumnPicker(rows,view=PHC.recordsView||'daily'){
 const prefs=phcColumnState(view),catalog=phcColumnCatalog(rows),shown=phcColumnGroups(rows,view).flatMap(g=>g.columns).length;
 return '<div class="hospital-table-tools"><details class="column-picker hospital-daily-column-picker"><summary class="btn">اختيار الأعمدة (<span id="phc-column-count">'+shown+'</span>)</summary><div class="column-options hospital-daily-column-options"><div class="hospital-column-toolbar phc-column-picker-toolbar"><strong>الأقسام والخدمات</strong><div class="phc-column-picker-actions"><button type="button" class="btn" id="phc-columns-reset">استعادة الافتراضي</button><button type="button" class="btn primary" id="phc-columns-done">تم</button></div></div><small>التاريخ والعيادة والمحافظة ثابتة لتعريف السجلات. حدد الأعمدة المطلوبة ثم اضغط تم.</small><label><input type="checkbox" data-phc-overall '+(prefs.overall?'checked':'')+'> الإجمالي الكلي</label>'+catalog.map(group=>'<div class="hospital-column-group"><label class="hospital-column-main"><input type="checkbox" data-phc-section="'+esc(group.label)+'" '+(!prefs.hidden.has('total:'+group.label)?'checked':'')+'> إجمالي '+esc(group.label)+'</label>'+(group.nutrition?'<label class="hospital-column-main"><input type="checkbox" data-phc-nutrition '+(!prefs.hidden.has('summary:nutrition')?'checked':'')+'> إجمالي التغذية</label>':'')+group.services.map(service=>'<div class="hospital-column-branch-row"><label class="hospital-column-branch"><input type="checkbox" data-phc-service="'+esc(service.metricKey)+'" '+(!prefs.hidden.has(service.key)?'checked':'')+'> '+esc(service.label)+'</label>'+(service.details.length?'<label class="hospital-column-demographic"><input type="checkbox" data-phc-details="'+esc(service.metricKey)+'" '+(prefs.detailVisible.has(service.metricKey)?'checked':'')+'> تفاصيل العمر والجنس</label>':'')+'</div>').join('')+'</div>').join('')+'</div></details><small>التصدير يشمل الأعمدة المعروضة والسجلات المطابقة للفلاتر.</small></div>';
}
function phcExport(rows,format,button){
 if(!rows.length){toast('لا توجد إحصائيات مطابقة للتصدير');return}
 if(typeof downloadHospitalStatisticsExcel!=='function'||typeof printHospitalStatisticsPDF!=='function'){toast('ميزة التصدير غير متاحة الآن');return}
 button.disabled=true;
 try{
  const model={title:(PHC.recordsView||'daily')==='daily'?'الإحصائيات اليومية للرعاية الأولية':'أرشيف إحصائيات الرعاية الأولية',caption:'جمعية الهلال الأحمر الفلسطيني – قطاع غزة · '+num(rows.length)+' سجل',filename:(PHC.recordsView||'daily')==='daily'?'phc-daily-statistics':'phc-statistics-archive',groups:phcColumnGroups(rows),rows};
  if(format==='xlsx')downloadHospitalStatisticsExcel(model);else printHospitalStatisticsPDF(model);
 }catch(error){toast(error.message||'تعذر تصدير الملف')}finally{button.disabled=false}
}
function phcPage(){
 PHC.edit=null;if(!PHC.data)return phcLoading();
 const d=PHC.data,view=PHC.recordsView||'daily',rows=phcRows(),regions=[...new Set(d.clinics.map(c=>c.region))],pages=Math.max(1,Math.ceil(rows.length/PHC.pageSize));
 PHC.page=Math.min(PHC.page,pages);
 const visible=rows.slice((PHC.page-1)*PHC.pageSize,PHC.page*PHC.pageSize),daily=view==='daily',groups=phcColumnGroups(rows,view),flat=groups.flatMap(g=>g.columns);
 const tableRows=visible.map(r=>'<tr>'+flat.map(col=>{const value=col.value(r);return '<td>'+(col.kind==='date'?'<span dir="ltr">'+esc(value)+'</span>':col.kind==='hospital'?'<a class="clinic-name-link" href="#phc-clinic/'+encodeURIComponent(r.clinic_id)+'">'+esc(value)+'</a>':col.kind==='total'?'<strong>'+num(value)+'</strong>':typeof value==='number'?num(value):esc(value??'—'))+'</td>'}).join('')+'<td><div class="ems-actions"><button class="btn phc-details" data-id="'+esc(r.id)+'">'+(r.details?'عرض التفاصيل':'عرض السجل')+'</button><button class="ems-action phc-edit" data-id="'+esc(r.id)+'" aria-label="تعديل إحصائية '+esc(phcName(r.clinic_id))+' '+esc(r.date)+'" title="تعديل">'+emsActionIcon('edit')+'</button><button class="ems-action ems-delete phc-delete" data-id="'+esc(r.id)+'" aria-label="حذف إحصائية '+esc(phcName(r.clinic_id))+' '+esc(r.date)+'" title="حذف">'+emsActionIcon('delete')+'</button></div></td></tr>').join('');
 main.innerHTML='<div class="page-head"><div><h1>إحصائيات الرعاية الأولية</h1><p class="subtitle">'+(daily?'الإحصائيات اليومية المدخلة بالتفاصيل':'أرشيف الإحصائيات المستوردة والسجلات الشهرية والتاريخية')+'</p></div><div class="ems-toolbar"><a class="btn" href="#phc-facilities">المنشآت</a><a class="btn primary" href="#phc-clinics">إعدادات العيادات والخدمات</a><a class="btn" href="#phc-clinic-new">إضافة عيادة</a><a class="btn primary" href="#phc-entry">إضافة إحصائية</a>'+(Account.user?.role==='admin'?'<a class="btn" href="#phc-settings">تعريفات الحقول العامة</a>':'')+'</div></div>'+
 '<section class="panel section-gap"><div class="tabs activity-tabs"><button class="tab '+(daily?'active':'')+'" data-phc-view="daily">الإحصائيات اليومية</button><button class="tab '+(!daily?'active':'')+'" data-phc-view="archive">أرشيف الإحصائيات</button></div><div class="filters"><label>المحافظة<select class="control" id="phc-region"><option value="">كل المحافظات</option>'+regions.map(x=>'<option '+(PHC.region===x?'selected':'')+'>'+esc(x)+'</option>').join('')+'</select></label><label>العيادة<select class="control" id="phc-clinic"><option value="">كل العيادات</option>'+d.clinics.filter(c=>!PHC.region||c.region===PHC.region).map(c=>'<option value="'+esc(c.id)+'" '+(PHC.clinic===c.id?'selected':'')+'>'+esc(c.name)+'</option>').join('')+'</select></label><label>من<input class="control" id="phc-from" type="date" value="'+PHC.from+'"></label><label>إلى<input class="control" id="phc-to" type="date" value="'+PHC.to+'"></label><button class="btn" id="phc-reset">مسح الفلاتر</button></div><div class="metrics">'+metric('إجمالي الحالات المسجلة',num(phcSum(rows)))+metric('عيادات لها حالات ضمن الفلاتر',num(new Set(rows.filter(r=>r.total>0).map(r=>r.clinic_id)).size))+metric('سجلات ضمن الفلاتر',num(rows.length))+metric('عيادات ونقاط في الملف',num(d.clinics.length))+'</div><div class="panel-head"><h2>'+(daily?'الإحصائيات اليومية':'أرشيف الإحصائيات')+'</h2><div class="hospital-export-actions"><button type="button" class="btn" id="phc-export-xlsx">تصدير Excel</button><button type="button" class="btn" id="phc-export-pdf">تصدير PDF</button></div><label class="phc-page-size">عدد الصفوف <select class="control" id="phc-page-size">'+[10,25,50,100].map(n=>'<option '+(n===PHC.pageSize?'selected':'')+'>'+n+'</option>').join('')+'</select></label></div>'+phcColumnPicker(rows,view)+'<div class="table-wrap"><table class="hospital-daily-grid-table" data-keep-zero-stat-rows>'+hospitalGroupedTableHead(groups,'التفاصيل والإجراءات')+'<tbody>'+tableRows+(tableRows?'':'<tr><td colspan="'+(flat.length+1)+'">لا توجد إحصائيات ضمن هذا التبويب والفلاتر المختارة.</td></tr>')+'</tbody></table></div><div class="table-foot"><span>عرض '+num(rows.length)+' سجل · صفحة '+PHC.page+' من '+pages+'</span><div class="numbers"><button id="phc-prev">السابق</button>'+phcPageNumbers(pages)+'<button id="phc-next">التالي</button></div></div></section>';
 document.querySelectorAll('[data-phc-view]').forEach(b=>b.onclick=()=>{PHC.recordsView=b.dataset.phcView;PHC.page=1;PHC.detailId='';render()});
 for(const k of ['region','clinic','from','to'])document.getElementById('phc-'+k).onchange=e=>{PHC[k]=e.target.value;if(k==='region')PHC.clinic='';PHC.page=1;render()};
 document.getElementById('phc-reset').onclick=()=>{PHC.region=PHC.clinic=PHC.from=PHC.to='';PHC.page=1;render()};
 document.getElementById('phc-page-size').onchange=e=>{PHC.pageSize=Number(e.target.value);PHC.page=1;render()};
 document.querySelectorAll('.phc-page-number').forEach(el=>el.onclick=()=>{PHC.page=Number(el.dataset.page);render()});
 document.getElementById('phc-prev').onclick=()=>{PHC.page=Math.max(1,PHC.page-1);render()};
 document.getElementById('phc-next').onclick=()=>{PHC.page=Math.min(pages,PHC.page+1);render()};
 document.getElementById('phc-export-xlsx').onclick=e=>phcExport(rows,'xlsx',e.currentTarget);
 document.getElementById('phc-export-pdf').onclick=e=>phcExport(rows,'pdf',e.currentTarget);
 document.getElementById('phc-columns-reset').onclick=()=>{PHCColumnPrefs.delete(JSON.stringify([Account.user?.id||Account.user?.username||'guest',view]));render()};
 document.querySelectorAll('[data-phc-overall]').forEach(el=>el.onchange=()=>{phcColumnState(view).overall=el.checked});
 document.querySelectorAll('[data-phc-service]').forEach(el=>el.onchange=()=>{const prefs=phcColumnState(view),key='metric:'+el.dataset.phcService;if(el.checked)prefs.hidden.delete(key);else prefs.hidden.add(key)});
 document.querySelectorAll('[data-phc-section]').forEach(el=>el.onchange=()=>{const prefs=phcColumnState(view),key='total:'+el.dataset.phcSection;if(el.checked)prefs.hidden.delete(key);else prefs.hidden.add(key)});
 document.querySelectorAll('[data-phc-nutrition]').forEach(el=>el.onchange=()=>{const prefs=phcColumnState(view),key='summary:nutrition';if(el.checked)prefs.hidden.delete(key);else prefs.hidden.add(key)});
 document.querySelectorAll('[data-phc-details]').forEach(el=>el.onchange=()=>{const prefs=phcColumnState(view),key=el.dataset.phcDetails;if(el.checked)prefs.detailVisible.add(key);else prefs.detailVisible.delete(key)});
 document.getElementById('phc-columns-done').onclick=()=>{const picker=document.querySelector('.hospital-daily-column-picker');if(picker)picker.open=false;render()};
 document.getElementById('phc-columns-reset').onclick=()=>{const prefs=phcColumnState(view);prefs.hidden.clear();prefs.detailVisible.clear();prefs.overall=true;document.querySelector('[data-phc-overall]').checked=true;document.querySelectorAll('[data-phc-section],[data-phc-service],[data-phc-nutrition]').forEach(el=>el.checked=true);document.querySelectorAll('[data-phc-details]').forEach(el=>el.checked=false)};
 document.querySelectorAll('.phc-details').forEach(el=>el.onclick=()=>{const record=d.records.find(r=>r.id===el.dataset.id);if(record)phcOpenDetails(record)});
 document.querySelectorAll('.phc-edit').forEach(el=>el.onclick=()=>{PHC.edit=d.records.find(r=>r.id===el.dataset.id);location.hash='phc-entry'});
 document.querySelectorAll('.phc-delete').forEach(el=>el.onclick=async()=>{const r=d.records.find(r=>r.id===el.dataset.id);if(!confirm(`حذف إحصائية ${phcName(r.clinic_id)} للفترة ${r.date}؟${r.kind==='monthly'?' سيتم أيضًا حذف التفاصيل اليومية لهذه العيادة خلال الشهر.':''}`))return;el.disabled=true;try{await api('phc-records',{action:'delete',id:r.id});PHC.data=await api('phc-report');toast('تم حذف الإحصائية وتحديث المؤشرات');render()}catch(e){toast(e.message);el.disabled=false}});
}
function phcMetricInput(metric,value){
 const key=esc(metric.key),raw=value??'',computed=metric.derived===1||metric.derived===true;
 return `<div class="phc-stat-field"><label for="phc-stat-${key}">${esc(metric.label)}${computed?'<small>محسوب تلقائيًا</small>':''}</label><input class="control" id="phc-stat-${key}" data-phc-stat="${key}" type="number" min="0" step="1" inputmode="numeric" dir="ltr" value="${raw==null?'':esc(raw)}" placeholder="${computed?'يُحسب من فئات التغذية':'فارغ = غير متوفر · 0 = لا توجد حالات'}" ${computed?'readonly':''}></div>`;
}
function phcDetailValue(record,key){
 const d=record.details||{},value=d[key];
 if(value!=null)return value;
 const legacy=d[key.replace('__both_','_')];
 return legacy??null;
}
function phcServiceDetailsTable(record,service){
 const base=service.metricKey,details=record.details||{},ageRows=[['0_18','0–18 سنة'],['18_60','18–60 سنة'],['band3','أكبر من 60 سنة']],total=phcServiceTotal(record,service),valueCell=value=>value==null?'<span class="phc-detail-empty">—</span>':num(value),childNutrition=['child_normal_muac','child_sam','child_mam'].includes(base),serviceName=base==='vaccine_total'?'عدد المطعّمين':service.name||phcServiceLabel(base,record.clinic_id);
 let table='';
 if(childNutrition){const childAges=base==='child_normal_muac'?[['6m_5y','6 أشهر–5 سنوات']]:[['0_6m','0–6 أشهر'],['6m_5y','6 أشهر–5 سنوات']];table='<div class="table-wrap"><table class="phc-modal-table"><thead><tr><th>الفئة العمرية</th><th>العدد</th></tr></thead><tbody>'+childAges.map(([age,label])=>'<tr><th>'+label+'</th><td>'+valueCell(details[base+'_'+age])+'</td></tr>').join('')+'</tbody></table></div>'}
 else if(service.showAge&&service.showGender){
  table='<div class="table-wrap"><table class="phc-modal-table"><thead><tr><th>الفئة العمرية</th><th>ذكور</th><th>إناث</th></tr></thead><tbody>'+ageRows.map(([age,label])=>'<tr><th>'+label+'</th><td>'+valueCell(details[base+'__both_male_'+age]??details[base+'_male_'+age])+'</td><td>'+valueCell(details[base+'__both_female_'+age]??details[base+'_female_'+age])+'</td></tr>').join('')+'</tbody></table></div>';
 }else if(service.showAge){
  table='<div class="table-wrap"><table class="phc-modal-table"><thead><tr><th>الفئة العمرية</th><th>الإجمالي</th></tr></thead><tbody>'+ageRows.map(([age,label])=>'<tr><th>'+label+'</th><td>'+valueCell(details[base+'__age_'+age]??details[base+'_'+age])+'</td></tr>').join('')+'</tbody></table></div>';
 }else if(service.showGender){
  table='<div class="table-wrap"><table class="phc-modal-table"><thead><tr><th>الجنس</th><th>الإجمالي</th></tr></thead><tbody><tr><th>ذكور</th><td>'+valueCell(details[base+'__gender_male']??details[base+'_male'])+'</td></tr><tr><th>إناث</th><td>'+valueCell(details[base+'__gender_female']??details[base+'_female'])+'</td></tr></tbody></table></div>';
 }else{const entered=Object.prototype.hasOwnProperty.call(details,base);table='<div class="table-wrap"><table class="phc-modal-table"><thead><tr><th>الخدمة</th><th>الإجمالي</th></tr></thead><tbody><tr><th>'+esc(serviceName)+'</th><td>'+valueCell(entered?details[base]:null)+'</td></tr></tbody></table></div>'}
 return '<article class="phc-modal-service"><header><h4>'+esc(serviceName)+'</h4><span>إجمالي الخدمة: <b>'+num(total)+'</b></span></header>'+table+'</article>';
}

function phcDetailsModalMarkup(record){
 const clinic=PHC.data.clinics.find(c=>c.id===record.clinic_id),configured=(clinic?.services||[]).filter(s=>s.metricKey&&s.active!==false);
 let services=configured;
 if(!services.length&&typeof PHC_SERVICE_CATALOG!=='undefined')services=PHC_SERVICE_CATALOG.flatMap(section=>section.items.map(([name,,metricKey,showAge=false,showGender=false])=>({name,mainService:section.category,metricKey,showAge,showGender,active:true,excludeFromTotal:false})));
 if(!record.details)return '<div class="phc-detail-modal-note">لا توجد تفاصيل محفوظة لهذا السجل. الإجمالي المسجل: <strong>'+num(record.total)+'</strong>.</div>';
 const sections=[...new Set(services.map(s=>s.mainService||'الخدمات الإحصائية'))];
 const groups=sections.map(section=>{const list=services.filter(s=>(s.mainService||'الخدمات الإحصائية')===section),total=list.filter(s=>s.excludeFromTotal!==true).reduce((sum,s)=>sum+phcServiceTotal(record,s),0);return '<section class="phc-modal-section"><header><h3>'+esc(section)+'</h3><span>إجمالي القسم: <b>'+num(total)+'</b></span></header>'+list.map(s=>phcServiceDetailsTable(record,s)).join('')+'</section>'}).join('');
 const serviceKeys=new Set(services.map(s=>s.metricKey)),extras=Object.entries(record.details).filter(([key,value])=>value!=null&&key!=='clinic_total'&&!serviceKeys.has(key)&&!services.some(s=>key.startsWith(s.metricKey+'__')||key.startsWith(s.metricKey+'_')));
 const extraBlock=extras.length?'<section class="phc-modal-section"><header><h3>تفاصيل أخرى</h3></header><div class="table-wrap"><table class="phc-modal-table"><thead><tr><th>الخدمة</th><th>الإجمالي</th></tr></thead><tbody>'+extras.map(([key,value])=>'<tr><th>'+esc(phcExportLabel(key,record.clinic_id))+'</th><td>'+num(value)+'</td></tr>').join('')+'</tbody></table></div></section>':'';
 return groups+extraBlock||'<div class="phc-detail-modal-note">لا توجد تفاصيل محفوظة لهذا السجل.</div>';
}
function phcOpenDetails(record){
 document.getElementById('phc-details-modal')?.remove();
 const modal=document.createElement('div');modal.id='phc-details-modal';modal.className='phc-detail-modal-backdrop';modal.setAttribute('role','presentation');
 modal.innerHTML='<section class="phc-detail-modal-window" role="dialog" aria-modal="true" aria-labelledby="phc-detail-modal-title"><header class="phc-detail-modal-head"><div><span>تفاصيل الإحصائية</span><h2 id="phc-detail-modal-title">'+esc(phcName(record.clinic_id))+'</h2><p dir="ltr">'+esc(record.date)+(record.period_end!==record.date?' – '+esc(record.period_end):'')+'</p></div><button type="button" class="btn" data-phc-modal-close aria-label="إغلاق نافذة التفاصيل">إغلاق ×</button></header><div class="phc-detail-modal-body">'+phcDetailsModalMarkup(record)+'</div></section>';
 document.body.appendChild(modal);
 const close=()=>{modal.remove();document.removeEventListener('keydown',onKey)},onKey=e=>{if(e.key==='Escape')close()};
 modal.querySelector('[data-phc-modal-close]').onclick=close;modal.addEventListener('click',e=>{if(e.target===modal)close()});document.addEventListener('keydown',onKey);
}
function phcSettingsPage(){
 if(Account.user?.role!=='admin'){main.innerHTML='<section class="panel empty"><h2>إعدادات الرعاية الأولية</h2><p>هذه الصفحة متاحة لمدير النظام فقط.</p><a class="btn" href="#phc">العودة للإحصائيات</a></section>';return}
 if(!PHC.settings){phcLoading();return}
 const {groups,metrics}=PHC.settings;
 main.innerHTML=`<div class="page-head"><div><h1>تعريفات الحقول الإحصائية</h1><p class="subtitle">تُستخدم هذه الحقول المشتركة داخل مجموعات الإحصاء. تفعيلها وربطها يتم من إعدادات كل عيادة وخدماتها.</p></div><a class="btn" href="#phc">العودة للإحصائيات</a></div><section class="panel form-panel clinic-settings-panel"><div class="form-section"><div class="clinic-services-heading"><div><h2>إعدادات كل عيادة</h2><p class="subtitle">اختر العيادة من البلوكات لإدارة خدماتها ومجموعات الإحصاء الخاصة بها. هذه الصفحة مخصصة لتعريف الحقول المشتركة فقط.</p></div><div class="clinic-settings-actions"><a class="btn" href="#phc-clinics">دليل العيادات</a><a class="btn primary" href="#phc-clinic-new">＋ إضافة عيادة</a></div></div></div></section><section class="panel form-panel"><div class="form-section"><h2>حقول الإحصائيات التفصيلية</h2><div class="table-wrap"><table class="phc-settings-table"><thead><tr><th>المجموعة</th><th>اسم الحقل</th><th>طريقة الإدخال</th><th>الحالة</th><th></th></tr></thead><tbody>${metrics.map(m=>`<tr data-metric-row="${esc(m.key)}"><td>${esc(groups.find(g=>g.key===m.group_key)?.label||m.group_key)}</td><td><input class="control phc-setting-label" maxlength="120" value="${esc(m.label)}" aria-label="اسم ${esc(m.label)}"></td><td>${m.derived?'محسوب من المدخلات':'يدوي'}</td><td><label class="phc-setting-toggle"><input class="phc-setting-enabled" type="checkbox" ${m.enabled?'checked':''} ${m.derived?'disabled':''}><span>${m.enabled?'مفعل':'معطل'}</span></label></td><td><button class="btn phc-setting-save" data-key="${esc(m.key)}">حفظ</button></td></tr>`).join('')}</tbody></table></div></div><div class="form-section"><h2>إضافة حقل جديد</h2><form id="phc-metric-add" class="form-grid phc-add-metric"><label>المجموعة<select class="control" name="group_key" required>${groups.map(g=>`<option value="${esc(g.key)}">${esc(g.label)}</option>`).join('')}</select></label><label>اسم الحقل<input class="control" name="label" maxlength="120" required placeholder="مثال: جلسات التثقيف الصحي"></label><div class="form-actions"><button class="btn primary">إضافة الحقل</button><span id="phc-settings-status" role="status"></span></div></form></div></section><div class="db-banner">الملف المرفق يحدد توفر خدمات المرفق؛ أعداد الحالات التفصيلية تُسجل يوميًا من نموذج الرعاية الأولية. اربط كل خدمة بالمجموعة الإحصائية المناسبة في إعدادات العيادة.</div>`;
 document.querySelectorAll('.phc-setting-save').forEach(button=>button.onclick=async()=>{const row=button.closest('tr'),label=row.querySelector('.phc-setting-label').value,enabled=row.querySelector('.phc-setting-enabled').checked;button.disabled=true;try{await api('phc-settings',{action:'save',key:button.dataset.key,label,enabled});PHC.settings=await api('phc-settings');toast('تم حفظ إعداد الحقل');phcSettingsPage()}catch(e){document.getElementById('phc-settings-status').textContent=e.message;button.disabled=false}});
 document.getElementById('phc-metric-add').onsubmit=async e=>{e.preventDefault();const button=e.target.querySelector('button');button.disabled=true;try{await api('phc-settings',{action:'add',group_key:e.target.group_key.value,label:e.target.label.value});PHC.settings=await api('phc-settings');toast('تمت إضافة الحقل');phcSettingsPage()}catch(err){document.getElementById('phc-settings-status').textContent=err.message;button.disabled=false}};
}
function phcStatTable(group,fields,values,totalAttrs=''){
 const input=(metric,extra='')=>`<input class="control activity-matrix-value" type="number" min="0" step="1" inputmode="numeric" dir="ltr" data-phc-stat="${esc(metric.key)}" value="${values?.[metric.key]??''}" placeholder="—" ${metric.derived?'readonly':''} ${extra} aria-label="${esc(metric.label)}">`;
 const table=(headers,rows)=>`<div class="activity-table-scroll"><table class="activity-breakdown-table phc-breakdown-table"><thead><tr>${headers.map(h=>`<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
 if(['medical','nursing'].includes(group.key)){
  const prefix=group.key,ageRows=[['0_18','0–18 سنة'],['18_60','18–60 سنة'],['band3','&gt; 60']],get=k=>fields.find(m=>m.key===prefix+'_'+k),total=get('total'),keys=ageRows.flatMap(([age])=>['male','female'].map(sex=>prefix+'_'+sex+'_'+age));
  return `<div class="activity-table-help">أدخل عدد الذكور والإناث لكل فئة عمرية. الإجمالي يُحسب تلقائيًا.</div>${table(['الفئة العمرية','ذكور','إناث'],[...ageRows.map(([age,label],i)=>`<tr><th scope="row" class="${i?'activity-age-divider':''}">${label}</th><td class="${i?'activity-age-divider':''}">${get('male_'+age)?input(get('male_'+age)):''}</td><td>${get('female_'+age)?input(get('female_'+age)):''}</td></tr>`),...(total?[`<tr class="phc-total-row"><th>الإجمالي</th><td colspan="2">${input(total,`data-phc-total-children="${keys.join(',')}" data-phc-preserved-total="${values?.[total.key]??''}"`)}</td></tr>`]:[])])}${fields.filter(m=>!m.derived&&!m.key.startsWith(prefix+'_')).length?`<div class="phc-custom-fields">${fields.filter(m=>!m.derived&&!m.key.startsWith(prefix+'_')).map(m=>`<label class="phc-stat-field"><span>${esc(m.label)}</span>${input(m)}</label>`).join('')}</div>`:''}`;
 }
 const ageBands=['0_18','18_60','band3'],sexes=['male','female'];
 if(group.key==='conditions'){
  const base=fields.filter(m=>m.derived&&!m.key.endsWith('_total')&&m.key!=='nutrition_total'),rows=base.map(m=>{const children=ageBands.flatMap(age=>sexes.map(sex=>m.key+'_'+sex+'_'+age));return `<tr><th scope="row">${esc(m.label)}${values?.[m.key]!=null&&!children.some(k=>values?.[k]!=null)?'<small class="activity-legacy-note">إجمالي محفوظ سابقًا دون تفصيل</small>':''}</th>${children.map((key,i)=>{const field=fields.find(x=>x.key===key);return `<td class="${i%2===0&&i>0?'activity-age-divider':''}">${field?input(field):''}</td>`}).join('')}<td class="activity-matrix-total">${input(m,`data-phc-total-children="${children.join(',')}" data-phc-preserved-total="${values?.[m.key]??''}"`)}</td></tr>`});
  const ageLabels=['0–18 سنة','18–60 سنة','&gt; 60'];
  const extras=fields.filter(m=>!m.derived&&!base.some(b=>m.key.startsWith(b.key+'_')));
  const matrix=`<div class="activity-table-scroll"><table class="activity-breakdown-table phc-breakdown-table phc-conditions-table"><thead><tr><th rowspan="2">الحالة / الخدمة</th>${ageLabels.map((label,i)=>`<th colspan="2" class="${i?'activity-age-divider':''}">${label}</th>`).join('')}<th rowspan="2">الإجمالي</th></tr><tr>${ageLabels.map((_,i)=>`<th class="${i?'activity-age-divider':''}">ذكور</th><th>إناث</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
  return `<div class="activity-table-help">أدخل أعداد كل حالة أو خدمة موزعة حسب العمر والجنس. المجاميع لكل صف تُحسب تلقائيًا.</div>${matrix}${extras.length?`<div class="phc-custom-fields">${extras.map(m=>`<label class="phc-stat-field"><span>${esc(m.label)}</span>${input(m)}</label>`).join('')}</div>`:''}`;
 }
 if(group.key==='vaccine'){
  const total=fields.find(m=>m.key==='vaccine_total'),male=fields.find(m=>m.key==='vaccine_male'),female=fields.find(m=>m.key==='vaccine_female'),children=['vaccine_male','vaccine_female'];
  return `<div class="activity-table-help">أدخل عدد الأشخاص المطعّمين حسب الجنس.</div>${table(['المؤشر','ذكور','إناث','الإجمالي'],[`<tr><th>عدد المطعّمين</th><td>${male?input(male):''}</td><td>${female?input(female):''}</td><td class="activity-matrix-total">${total?input(total,`data-phc-total-children="${children.join(',')}" data-phc-preserved-total="${values?.[total.key]??''}"`):''}</td></tr>`])}`;
 }
 if(group.key==='child_nutrition'){
  const categories=fields.filter(m=>m.derived&&m.key.startsWith('child_')),rows=categories.map(m=>{const children=m.key==='child_normal_muac'?[m.key+'_6m_5y']:[m.key+'_0_6m',m.key+'_6m_5y'],cells=m.key==='child_normal_muac'?['',children[0]]:children;return `<tr><th scope="row">${esc(m.label)}${values?.[m.key]!=null&&!children.some(k=>values?.[k]!=null)?'<small class="activity-legacy-note">إجمالي سابق محفوظ دون تفصيل الفئة العمرية</small>':''}</th>${cells.map(k=>`<td>${k&&fields.find(x=>x.key===k)?input(fields.find(x=>x.key===k)):''}</td>`).join('')}<td class="activity-matrix-total">${input(m,`data-phc-total-children="${children.join(',')}" data-phc-preserved-total="${values?.[m.key]??''}"`)}</td></tr>`});
  const allNutrition=['child_normal_muac','child_sam','child_mam','plw_normal_muac','plw_sam','plw_mam'],nutritionTotal=fields.find(m=>m.key==='nutrition_total');
  if(nutritionTotal)rows.push(`<tr class="phc-total-row"><th>إجمالي التغذية (يشمل الحوامل والمرضعات)</th><td colspan="2"></td><td>${input(nutritionTotal,`data-phc-total-children="${allNutrition.join(',')}" data-phc-preserved-total="${values?.[nutritionTotal.key]??''}"`)}</td></tr>`);
  return `<div class="activity-table-help">تُسجّل مؤشرات تغذية الأطفال ضمن فئتي 0–6 أشهر و6 أشهر–5 سنوات. وتُسجّل مؤشرات MUAC للأطفال من 6 أشهر إلى 5 سنوات.</div>${table(['المؤشر','0–6 أشهر','6 أشهر–5 سنوات','الإجمالي'],rows)}`;
 }
 if(group.key==='plw_nutrition'){
  const categories=fields.filter(m=>m.derived&&m.key.startsWith('plw_')),rows=categories.map(m=>{const children=[m.key+'_under18',m.key+'_over18'];return `<tr><th scope="row">${esc(m.label)}${values?.[m.key]!=null&&!children.some(k=>values?.[k]!=null)?'<small class="activity-legacy-note">إجمالي محفوظ سابقًا دون تفصيل</small>':''}</th>${children.map(k=>`<td>${fields.find(x=>x.key===k)?input(fields.find(x=>x.key===k)):''}</td>`).join('')}<td class="activity-matrix-total">${input(m,`data-phc-total-children="${children.join(',')}" data-phc-preserved-total="${values?.[m.key]??''}"`)}</td></tr>`});
  return `<div class="activity-table-help">أدخل الأعداد حسب العمر: أقل من 18 سنة، و18 سنة فأكثر.</div>${table(['المؤشر','أقل من 18 سنة','18 سنة فأكثر','الإجمالي'],rows)}`;
 }
 return table(['المؤشر','العدد'],fields.map(m=>`<tr><th>${esc(m.label)}</th><td>${input(m,m.key==='clinic_total'?totalAttrs:'')}</td></tr>`));
}
function phcLegacyStatsMarkup(clinicId,values={}){
 const clinic=PHC.data.clinics.find(c=>c.id===clinicId),groups=PHC.settings.groups,metrics=PHC.settings.metrics.filter(m=>m.enabled);
 const configured=(clinic?.services||[]).some(s=>s.statisticsConfigured===true);
 const activeKeys=[...new Set((clinic?.services||[]).flatMap(s=>s.statisticsConfigured?s.statisticsGroups||[]:[]))];
 const visible=configured?groups.filter(g=>(activeKeys.includes(g.key)||g.key==='clinic_summary')&&metrics.some(m=>m.group_key===g.key)):[];
 const warning=`تظهر فقط مجموعات الإحصاء المرتبطة بخدمات ${esc(clinic?.name||'العيادة')}.`;
 if(!configured||!visible.length)return `<div class="db-banner warn">لم تُربط مجموعات إحصائية بخدمات هذه العيادة بعد؛ لا توجد حقول عامة ستظهر تلقائيًا. افتح إعدادات العيادة، ثم اختر مجموعات الإحصاء تحت كل خدمة.</div>`;
 return `<div class="db-banner">${warning}</div>${visible.map((g,i)=>{const fields=metrics.filter(m=>m.group_key===g.key);const count=g.key==='conditions'?fields.filter(m=>m.derived&&!m.key.endsWith('_total')&&m.key!=='nutrition_total').length:fields.filter(m=>!m.derived).length;const clinicChildren=['medical_total','nursing_total',...metrics.filter(m=>m.group_key==='conditions'&&m.derived&&!m.key.endsWith('_total')).map(m=>m.key),'vaccine_total','nutrition_total',...metrics.filter(m=>m.enabled&&!m.derived&&(m.key.startsWith('custom_')||['reproductive_health','pharmacy','laboratory','diagnostics','mental_health','health_promotion','injury_management'].includes(m.group_key))).map(m=>m.key)];return `<details class="activity-department phc-entry-group" ${i===0?'open':''}><summary class="activity-department-head"><span class="activity-department-name">${esc(g.label)}</span><span class="activity-department-meta">${num(count)} ${g.key==='conditions'?'حالة أو خدمة':'حقول'} <b class="activity-chevron" aria-hidden="true">⌄</b></span></summary><div class="activity-department-content">${['medical','nursing'].includes(g.key)?'<p class="phc-age-warning">ملاحظة: الفئة الثالثة هي أكبر من 60 سنة.</p>':''}${g.key==='clinic_summary'?`<div class="activity-table-help">يُحسب تلقائيًا من إجماليات مجموعات الخدمات المدخلة.</div>${phcStatTable(g,fields,values,`data-phc-total-children="${clinicChildren.join(',')}"`)}`:phcStatTable(g,fields,values)}</div></details>`}).join('')}`;
}
function phcDetailVariantKeys(base){const ages=['0_18','18_60','band3'],sexes=['male','female'];return [...ages.map(age=>base+'__age_'+age),...sexes.map(sex=>base+'__gender_'+sex),...ages.flatMap(age=>sexes.map(sex=>base+'__both_'+sex+'_'+age))]}
function phcCanonicalKeys(base){
 if(base==='medical_total'||base==='nursing_total'){const prefix=base==='medical_total'?'medical':'nursing';return ['0_18','18_60','band3'].flatMap(age=>['male','female'].map(sex=>prefix+'_'+sex+'_'+age))}
 if(base==='vaccine_total')return ['vaccine_male','vaccine_female'];
 if(['child_normal_muac','child_sam','child_mam'].includes(base))return (base==='child_normal_muac'?[base+'_6m_5y']:[base+'_0_6m',base+'_6m_5y']);
 if(base.startsWith('plw_')&&['plw_normal_muac','plw_sam','plw_mam'].includes(base))return [base+'_under18',base+'_over18'];
 if(['disabilities','skin','respiratory','gastroenteritis','hav','chronic','ent','orthopedic','ophthalmology','neurology','gynecology_obstetrics','urology','ultrasound','conditions_other'].includes(base))return ['0_18','18_60','band3'].flatMap(age=>['male','female'].map(sex=>base+'_'+sex+'_'+age));
 return [];
}
function phcInitialDetailValue(base,mode,sex,age,values){
 const synthetic=mode==='both'?base+'__both_'+sex+'_'+age:mode==='age'?base+'__age_'+age:base+'__gender_'+sex;
 if(values?.[synthetic]!=null)return values[synthetic];
 const keys=phcCanonicalKeys(base),ages=['0_18','18_60','band3'];
 if(mode==='both'){
  if(base==='medical_total'||base==='nursing_total'){const prefix=base==='medical_total'?'medical':'nursing';return values?.[prefix+'_'+sex+'_'+age]??''}
  if(base==='vaccine_total')return values?.['vaccine_'+sex]??'';
  if(['child_normal_muac','child_sam','child_mam'].includes(base))return values?.[base+'_'+sex]??'';
  if(['plw_normal_muac','plw_sam','plw_mam'].includes(base))return age==='0_18'?(values?.[base+'_under18']??''):(age==='18_60'?(values?.[base+'_over18']??''):'');
  return values?.[base+'_'+sex+'_'+age]??'';
 }
 if(mode==='age'){
  if(['plw_normal_muac','plw_sam','plw_mam'].includes(base))return age==='0_18'?(values?.[base+'_under18']??''):(age==='18_60'?(values?.[base+'_over18']??''):'');
  const prefix=base==='medical_total'?'medical':base==='nursing_total'?'nursing':base;
  const sum=['male','female'].reduce((n,s)=>{const v=values?.[prefix+'_'+s+'_'+age];return n+(v==null?0:Number(v))},0);return keys.some(k=>k.endsWith('_'+age)&&values?.[k]!=null)?sum:'';
 }
 if(mode==='gender'){
  if(base==='vaccine_total')return values?.['vaccine_'+sex]??'';
  if(['child_normal_muac','child_sam','child_mam'].includes(base))return values?.[base+'_'+sex]??'';
  const prefix=base==='medical_total'?'medical':base==='nursing_total'?'nursing':base;
  const sum=ages.reduce((n,a)=>{const v=values?.[prefix+'_'+sex+'_'+a];return n+(v==null?0:Number(v))},0);return keys.some(k=>k.includes('_'+sex+'_')&&values?.[k]!=null)?sum:''
 }
 return values?.[base]??'';
}
function phcServiceMarkup(service,metric,values){
 const base=service.metricKey,childNutrition=['child_normal_muac','child_sam','child_mam'].includes(base),age=childNutrition||service.showAge===true,gender=childNutrition?false:service.showGender===true,mode=age&&gender?'both':age?'age':gender?'gender':'total',serviceLabel=base==='vaccine_total'?'إجمالي عدد المطعّمين':metric.label;
 const input=(key,label,value='',readonly=false,extra='')=>'<input class="control activity-matrix-value" type="number" min="0" step="1" inputmode="numeric" dir="ltr" data-phc-stat="'+esc(key)+'" value="'+(value===''?'':esc(value))+'" placeholder="—" '+(readonly?'readonly':'')+' '+extra+' aria-label="'+esc(label)+'">';
 const variants=phcDetailVariantKeys(base),canonical=phcCanonicalKeys(base),childKeys=childNutrition?(base==='child_normal_muac'?[base+'_6m_5y']:[base+'_0_6m',base+'_6m_5y']):[],visible=childNutrition?childKeys:mode==='both'?['0_18','18_60','band3'].flatMap(a=>['male','female'].map(s=>base+'__both_'+s+'_'+a)):mode==='age'?['0_18','18_60','band3'].map(a=>base+'__age_'+a):mode==='gender'?['male','female'].map(s=>base+'__gender_'+s):[],totalExtra=mode==='total'?'':'data-phc-total-children="'+visible.join(',')+'" data-phc-preserved-total="'+(values?.[base]??'')+'"',total=input(base,serviceLabel,values?.[base]??'',mode!=='total',totalExtra);
 let details='';
 if(childNutrition){const ages=base==='child_normal_muac'?[['6m_5y','6 أشهر–5 سنوات']]:[['0_6m','0–6 أشهر'],['6m_5y','6 أشهر–5 سنوات']];details='<table class="clinic-entry-detail-table"><thead><tr><th>الفئة العمرية</th><th>العدد</th></tr></thead><tbody>'+ages.map(([band,label])=>{const key=base+'_'+band;return '<tr><th>'+label+'</th><td>'+input(key,metric.label+' · '+label,values?.[key]??'')+'</td></tr>'}).join('')+'</tbody></table>'}
 else if(mode==='both'){const ages=[['0_18','0–18 سنة'],['18_60','18–60 سنة'],['band3','&gt; 60']];details='<table class="clinic-entry-detail-table"><thead><tr><th>الفئة العمرية</th><th>ذكور</th><th>إناث</th></tr></thead><tbody>'+ages.map(([a,label])=>'<tr><th>'+label+'</th>'+['male','female'].map(sex=>{const key=base+'__both_'+sex+'_'+a;return '<td>'+input(key,metric.label+' '+label+' '+sex,phcInitialDetailValue(base,'both',sex,a,values))+'</td>'}).join('')+'</tr>').join('')+'</tbody></table>'}
 else if(mode==='age'){const ages=[['0_18','0–18 سنة'],['18_60','18–60 سنة'],['band3','&gt; 60']];details='<table class="clinic-entry-detail-table"><thead><tr><th>الفئة العمرية</th><th>العدد</th></tr></thead><tbody>'+ages.map(([a,label])=>'<tr><th>'+label+'</th><td>'+input(base+'__age_'+a,metric.label+' '+label,phcInitialDetailValue(base,'age','',a,values))+'</td></tr>').join('')+'</tbody></table>'}
 else if(mode==='gender'){details='<table class="clinic-entry-detail-table"><thead><tr><th>الجنس</th><th>العدد</th></tr></thead><tbody>'+['male','female'].map((sex,i)=>'<tr><th>'+(i?'إناث':'ذكور')+'</th><td>'+input(base+'__gender_'+sex,metric.label+' '+(i?'إناث':'ذكور'),phcInitialDetailValue(base,'gender',sex,'',values))+'</td></tr>').join('')+'</tbody></table>'}
 const clear=[base,...variants,...canonical].join(''),excluded=service.excludeFromTotal===true;
 return '<article class="clinic-entry-service '+(mode==='total'?'is-compact':'is-detailed')+'" data-phc-clear-keys="'+esc(clear)+'"><div class="clinic-entry-service-head"><h4>'+esc(serviceLabel)+'</h4>'+(excluded?'<span class="clinic-excluded-badge">مستثنى من المجموع</span>':'')+'</div>'+(mode==='total'?'<div class="clinic-entry-total">'+total+'</div>':'<div class="clinic-entry-breakdown">'+details+'<div class="clinic-entry-total-line"><span>الإجمالي</span>'+total+'</div></div>')+'</article>';
}

function phcStatsMarkup(clinicId,values={}){
 const clinic=PHC.data.clinics.find(c=>c.id===clinicId),services=(clinic?.services||[]).filter(s=>s.metricKey&&s.active!==false),metrics=PHC.settings.metrics.filter(m=>m.enabled);
 if(!(clinic?.services||[]).some(s=>s.metricKey))return phcLegacyStatsMarkup(clinicId,values);
 const rows=services.map(s=>({service:s,metric:metrics.find(m=>m.key===s.metricKey)})).filter(x=>x.metric);
 if(!rows.length)return '<div class="db-banner warn">لم تُفعّل أي خدمة إحصائية لهذه العيادة. راجع إعدادات العيادة لتحديد الخدمات التي تظهر في النموذج.</div>';
 const sections=[...new Set(rows.map(x=>x.service.mainService||'الخدمات الإحصائية'))],hasAgeBand=rows.some(x=>x.service.metricKey==='medical_total'||x.service.metricKey==='nursing_total'),ageNote=hasAgeBand?'<p class="phc-age-warning">ملاحظة: الفئة الثالثة هي أكبر من 60 سنة.</p>':'';
 const content=sections.map((section,i)=>{
  const sectionRows=rows.filter(x=>(x.service.mainService||'الخدمات الإحصائية')===section),compact=sectionRows.filter(x=>!['child_normal_muac','child_sam','child_mam'].includes(x.service.metricKey)&&x.service.showAge!==true&&x.service.showGender!==true),detailed=sectionRows.filter(x=>['child_normal_muac','child_sam','child_mam'].includes(x.service.metricKey)||x.service.showAge===true||x.service.showGender===true),sectionKeys=[...new Set(sectionRows.filter(x=>x.service.metricKey==='medical_total'||x.service.excludeFromTotal!==true).map(x=>x.service.metricKey))],sectionValue=sectionKeys.reduce((sum,key)=>sum+(Number(values?.[key])||0),0);
  const sectionTotal='<div class="clinic-entry-section-total"><strong>إجمالي القسم</strong><input class="control activity-matrix-value" type="number" min="0" step="1" inputmode="numeric" dir="ltr" readonly data-phc-total-children="'+sectionKeys.join(',')+'" data-phc-preserved-total="'+sectionValue+'" value="'+sectionValue+'" aria-label="إجمالي '+esc(section)+'"></div>';
  const compactMarkup=compact.length?'<div class="clinic-entry-compact-grid">'+compact.map(x=>phcServiceMarkup(x.service,x.metric,values)).join('')+'</div>':'';
  const specialtyRows=sectionRows.filter(x=>x.service.excludeFromTotal===true&&x.service.metricKey!=='medical_total'),specialtyKeys=[...new Set(specialtyRows.map(x=>x.service.metricKey))],specialtySum=specialtyKeys.reduce((sum,key)=>sum+(Number(values?.[key])||0),0),medicineCheck=sectionRows.some(x=>x.service.metricKey==='medical_total')&&specialtyKeys.length?'<div class="clinic-entry-section-total phc-medical-check"><strong>مجموع التخصصات الفرعية</strong><input class="control activity-matrix-value" type="number" min="0" step="1" inputmode="numeric" dir="ltr" readonly data-phc-check="specialties" data-phc-total-children="'+specialtyKeys.join(',')+'" data-phc-preserved-total="'+specialtySum+'" value="'+specialtySum+'" aria-label="مجموع التخصصات الفرعية"><strong>إجمالي الطب العام حسب العمر والجنس</strong><input class="control activity-matrix-value" type="number" min="0" step="1" inputmode="numeric" dir="ltr" readonly data-phc-total-children="medical_total" data-phc-preserved-total="'+(Number(values?.medical_total)||0)+'" value="'+(Number(values?.medical_total)||0)+'" aria-label="إجمالي الطب العام حسب العمر والجنس"><span class="phc-medical-check-status" data-phc-compare="specialties">تظهر المقارنة بعد إدخال الأعداد</span></div>':'';
  const detailedMarkup=detailed.map(x=>phcServiceMarkup(x.service,x.metric,values)+(x.service.metricKey==='medical_total'?medicineCheck:'')).join('');
  return '<details class="activity-department phc-entry-group" '+(i===0?'open':'')+'><summary class="activity-department-head"><span class="activity-department-name">'+esc(section)+'</span><span class="activity-department-meta">'+num(sectionRows.length)+' خدمات <b class="activity-chevron" aria-hidden="true">⌄</b></span></summary><div class="activity-department-content clinic-entry-services">'+compactMarkup+detailedMarkup+sectionTotal+'</div></details>'
 }).join('');
 const countableRows=rows.filter(x=>x.service.metricKey==='medical_total'||x.service.excludeFromTotal!==true),totalKeys=[...new Set(countableRows.map(x=>x.service.metricKey))],totalMetric=metrics.find(m=>m.key==='clinic_total'),totalValue=totalKeys.reduce((sum,key)=>sum+(Number(values?.[key])||0),0);
 const total=totalMetric?'<section class="clinic-entry-grand-total"><h3>'+esc(totalMetric.label)+'</h3><input class="control activity-matrix-value" type="number" min="0" step="1" inputmode="numeric" dir="ltr" data-phc-stat="clinic_total" readonly data-phc-total-children="'+totalKeys.join(',')+'" data-phc-preserved-total="'+totalValue+'" value="'+totalValue+'" aria-label="'+esc(totalMetric.label)+'"></section>':'';
 return '<div class="db-banner">تظهر الخدمات والتفاصيل التي فُعّلت في إعدادات هذه العيادة.</div>'+ageNote+content+total;
}
function phcToday(kind='daily'){const parts=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Hebron',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()).filter(p=>p.type!=='literal').map(p=>[p.type,p.value]));const date=parts.year+'-'+parts.month+'-'+parts.day;return kind==='monthly'?date.slice(0,7):date}
function phcEntry(){
 if(!PHC.data)return phcLoading();if(!PHC.settings)return phcLoading();
 const r=PHC.edit,d=PHC.data,kind=r?.kind||'daily',legacy=!!r&&!r.details,account=Account.user;
 const available=d.clinics.filter(c=>c.status!=='closed'||c.id===r?.clinic_id),clinics=account?.role==='entry'&&account.scope==='phc'&&account.facility&&account.facility!=='all'&&!account.permissions?.includes('all_clinics')?available.filter(c=>c.id===account.facility):available;
 const allClinics=account?.scope==='phc'&&(account?.facility==='all'||account?.permissions?.includes('all_clinics')),preferredClinic=PHC.clinic&&clinics.some(c=>c.id===PHC.clinic)?PHC.clinic:'',initialClinic=r?.clinic_id||preferredClinic||(allClinics?'':(account?.facility&&account.facility!=='all'?account.facility:'')||clinics[0]?.id||'');
 const initialValues=r?.details||{};
 main.innerHTML=`<div class="page-head"><div><h1>${r?'تعديل إحصائية الرعاية الأولية':'إدخال إحصائيات الرعاية الأولية'}</h1><p class="subtitle">تتغير الحقول حسب الخدمات الإحصائية المرتبطة بالعيادة. اترك الحقل فارغًا عند عدم توفر المعلومة، وأدخل 0 إذا لم توجد حالات.</p></div><a class="btn" href="#phc">العودة للتقرير</a></div><form id="phc-form" class="panel form-panel phc-form-panel"><div class="form-section"><h2>العيادة والفترة</h2><div class="form-grid"><div><label for="phc-form-clinic">العيادة / النقطة الطبية <span class="required">*</span></label><select class="control" id="phc-form-clinic" required ${r?'disabled':''}><option value="">اختر العيادة</option>${clinics.map(c=>`<option value="${esc(c.id)}" ${initialClinic===c.id?'selected':''}>${esc(c.name)} — ${esc(c.region)}</option>`).join('')}</select></div><div><label for="phc-form-kind">نوع الإحصائية</label><select class="control" id="phc-form-kind" ${r?'disabled':''}><option value="daily" ${kind==='daily'?'selected':''}>يومية</option><option value="monthly" ${kind==='monthly'?'selected':''}>شهرية</option>${kind==='historical'?'<option value="historical" selected>فترة تاريخية</option>':''}</select></div><div><label id="phc-date-label" for="phc-form-date">${kind==='monthly'?'الشهر':'التاريخ'} <span class="required">*</span></label><input class="control" id="phc-form-date" type="${kind==='monthly'?'month':'date'}" required value="${r?(kind==='monthly'?r.date.slice(0,7):r.date):phcToday(kind)}" ${r?'disabled':''}></div>${legacy?`<div><label for="phc-form-total">إجمالي الحالات من الأرشيف <span class="required">*</span></label><input class="control" id="phc-form-total" type="number" min="0" step="1" inputmode="numeric" dir="ltr" required value="${r?.total??''}"></div>`:''}</div>${kind==='historical'?'<p class="subtitle">لا تُجزّأ الفترة التاريخية على أشهر دون تفاصيل المصدر.</p>':''}${legacy?'<div class="db-banner warn">هذا سجل أرشيف قديم يحتوي على الإجمالي فقط. لن نضيف إليه تفاصيل غير موجودة في الملف.</div>':''}</div>${legacy?'':`<div id="phc-stat-groups">${phcStatsMarkup(initialClinic,initialValues)}</div>`}<div class="form-section"><label for="phc-notes">ملاحظات</label><textarea class="control" id="phc-notes" maxlength="3000">${esc(r?.notes||'')}</textarea></div><div class="form-actions"><button class="btn primary" id="phc-save">حفظ الإحصائية</button><a class="btn" href="#phc">إلغاء</a><span id="phc-save-status" role="status" aria-live="polite"></span></div></form>`;
 const bindTotals=container=>{const recalculate=()=>{container.querySelectorAll('[data-phc-total-children]').forEach(total=>{const keys=total.dataset.phcTotalChildren.split(','),values=keys.map(k=>container.querySelector('[data-phc-stat="'+k+'"]')?.value??''),entered=values.some(v=>v!==''&&Number.isFinite(Number(v)));total.value=entered?values.reduce((n,v)=>n+(v===''?0:Number(v)),0):(total.dataset.phcPreservedTotal||'')});container.querySelectorAll('[data-phc-compare="specialties"]').forEach(status=>{const specialty=container.querySelector('[data-phc-check="specialties"]')?.value??'',medical=container.querySelector('[data-phc-stat="medical_total"]')?.value??'';status.textContent=specialty===''||medical===''?'تظهر المقارنة بعد إدخال الأعداد':Number(specialty)===Number(medical)?'متطابق: مجموع التخصصات يساوي إجمالي العمر والجنس':'غير متطابق: راجع مجموع التخصصات والعمر والجنس';status.classList.toggle('is-match',specialty!==''&&medical!==''&&Number(specialty)===Number(medical));status.classList.toggle('is-mismatch',specialty!==''&&medical!==''&&Number(specialty)!==Number(medical))})};container.addEventListener('input',e=>{if(e.target.matches('[data-phc-stat]'))recalculate()});container.addEventListener('change',e=>{if(e.target.matches('[data-phc-stat]'))recalculate()});recalculate()};
 const stats=document.getElementById('phc-stat-groups');if(stats)bindTotals(stats);
 const clinicSelect=document.getElementById('phc-form-clinic');if(!r&&clinicSelect)clinicSelect.onchange=()=>{PHC.clinic=clinicSelect.value;stats.innerHTML=phcStatsMarkup(clinicSelect.value,{});bindTotals(stats)};
 document.getElementById('phc-form-kind').onchange=e=>{const month=e.target.value==='monthly',input=document.getElementById('phc-form-date');input.type=month?'month':'date';input.value=phcToday(e.target.value);document.getElementById('phc-date-label').textContent=month?'الشهر *':'التاريخ *'};
 document.getElementById('phc-form').onsubmit=async e=>{e.preventDefault();const button=document.getElementById('phc-save'),message=document.getElementById('phc-save-status'),type=document.getElementById('phc-form-kind').value,date=document.getElementById('phc-form-date').value;button.disabled=true;message.textContent='جاري الحفظ…';try{const body={id:r?.id,clinic:clinicSelect.value,kind:type,date:type==='monthly'?date+'-01':date,notes:document.getElementById('phc-notes').value};if(legacy)body.total=Number(document.getElementById('phc-form-total').value);else{body.details={};document.querySelectorAll('[data-phc-clear-keys]').forEach(row=>row.dataset.phcClearKeys.split(',').forEach(key=>body.details[key]=null));document.querySelectorAll('[data-phc-stat]').forEach(el=>body.details[el.dataset.phcStat]=el.value===''?null:Number(el.value))}await api('phc-records',body);PHC.data=await api('phc-report');PHC.settings=await api('phc-settings');PHC.edit=null;PHC.recordsView=body.kind==='daily'?'daily':'archive';PHC.clinic=body.clinic;PHC.region='';PHC.from='';PHC.to='';PHC.page=1;PHC.detailId='';toast('تم حفظ إحصائية الرعاية الأولية');location.hash='phc';render()}catch(err){message.textContent=err.message;button.disabled=false}};
}

const beforePHCRender=render;render=function(){beforePHCRender();if(DBState.loading)return;const hash=location.hash.slice(1);if(hash.startsWith('facility/phc/'))PHC.facilityDetailOpen=true;else if(hash==='phc'&&PHC.facilityDetailOpen){PHC.clinic='';PHC.region='';PHC.kind='summary';PHC.from='';PHC.to='';PHC.page=1;PHC.facilityDetailOpen=false}if(['phc','phc-entry','phc-settings'].includes(hash)){route=hash;if(hash==='phc'){if(PHC.data)clinicDirectory();else phcLoading();}else if(hash==='phc-settings')phcSettingsPage();else phcEntry();document.querySelector('#breadcrumb').textContent='الرئيسية / '+(hash==='phc'?'إحصائيات الرعاية الأولية':hash==='phc-settings'?'تعريفات الحقول الإحصائية':'إدخال إحصائيات الرعاية الأولية')}else if(route==='entry')main.insertAdjacentHTML('afterbegin','<div class="db-banner"><a href="#phc-entry" class="btn">إدخال إحصائيات الرعاية الأولية</a></div>')};

