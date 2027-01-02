(()=>{'use strict';
const COORD={category:'تنسيق إسعاف',records:[],centers:[],ready:false,busy:false,query:''};
const ambulanceTypes=['إنقاذ حياة','إجلاء مرضى','نقل عائدين'];
const coordinationAllowed=()=>Account.user?.role==='admin'||Account.user?.scope==='ems';
const coordinationAllCenters=()=>Account.user?.role==='admin'||Account.user?.facility==='all'||Account.user?.permissions?.includes('all_ems_centers');
const coordinationCan=key=>Account.user?.role==='admin'||Account.user?.permissions?.includes(key);
const coordinationText=(value)=>esc(value??'');
const coordinationDate=()=>new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Hebron'});
async function coordinationLoad(){COORD.busy=true;try{const data=await api('coordination-records');COORD.records=Array.isArray(data.records)?data.records:[];COORD.centers=Array.isArray(data.centers)?data.centers:[];COORD.ready=true}catch(error){toast(error.message||'تعذر تحميل التنسيقات')}finally{COORD.busy=false;if(location.hash==='#coordination')render()}}
function coordinationTableRows(category){
 const rows=COORD.records.filter(r=>r.category===category&&(!COORD.query||[r.request_name,r.coordinating_agency,r.destination,r.coordination_type,r.region].some(v=>String(v||'').includes(COORD.query))));
 if(!rows.length)return '<tr><td class="coord-empty" colspan="20">لا توجد تنسيقات مسجلة في هذا الجدول</td></tr>';
 const canEdit=coordinationCan('edit'),canDelete=coordinationCan('delete');
 return rows.map(r=>`<tr>
<td dir="ltr">${coordinationText(r.date)}</td><td>${coordinationText(r.region)}</td><td>${coordinationText(r.request_name)}</td><td>${coordinationText(r.coordinating_agency)}</td><td>${coordinationText(r.destination)}</td><td>${coordinationText(r.address)}</td><td>${coordinationText(r.coordinates)}</td><td>${coordinationText(r.coordination_type)}</td><td>${coordinationText(r.result_text)}</td><td>${Number(r.patient_count)||0}</td><td>${Number(r.companion_count)||0}</td><td>${Number(r.bus_patient_count)||0}</td><td class="coord-flag">${r.success?'✓':'—'}</td><td class="coord-flag">${r.failure?'✓':'—'}</td><td>${coordinationText(r.failure_reason)}</td><td>${Number(r.vehicle_count)||0}</td><td>${coordinationText(r.vehicle_numbers)}</td><td>${coordinationText(r.violation)}</td><td>${coordinationText(r.notes)}</td>
<td class="coord-actions">${canEdit?`<button class="btn small" type="button" data-coord-edit="${coordinationText(r.id)}">تعديل</button>`:''}${canDelete?`<button class="btn small danger" type="button" data-coord-delete="${coordinationText(r.id)}">حذف</button>`:''}</td></tr>`).join('');
}
function coordinationPage(){
 if(!coordinationAllowed()){main.innerHTML='<section class="panel empty"><h2>التنسيقات</h2><p>هذه الصفحة مخصصة لقسم الإسعاف والطوارئ.</p></section>';return}
 if(!COORD.ready){main.innerHTML='<section class="panel empty"><h2>التنسيقات</h2><p>جارٍ تحميل السجلات…</p></section>';if(!COORD.busy)coordinationLoad();return}
 const category=COORD.category,records=COORD.records.filter(r=>r.category===category);
 const success=records.filter(r=>r.success).length,failed=records.filter(r=>r.failure).length;
 const add=coordinationCan('create')?'<button class="btn primary" id="coord-add" type="button">＋ إضافة تنسيق</button>':'';
 main.innerHTML=`<div class="coordination-page">
<header class="coordination-hero"><div><span class="coordination-kicker">قطاع الصحة · الإسعاف والطوارئ</span><h1>التنسيقات</h1><p>سجل مستقل لتنسيقات الإسعاف والتنسيق اللوجستي</p></div><div class="coordination-toolbar">${add}<a class="btn" href="#ems">العودة لإحصائيات الإسعاف</a></div></header>
<section class="coordination-metrics"><div><small>السجلات في الجدول</small><b>${num(records.length)}</b></div><div><small>تنسيقات ناجحة</small><b>${num(success)}</b></div><div><small>تنسيقات فاشلة</small><b>${num(failed)}</b></div></section>
<section class="panel coord-records-panel"><div class="coord-tabs" role="tablist" aria-label="نوع التنسيق"><button type="button" role="tab" aria-selected="${category==='تنسيق إسعاف'}" class="${category==='تنسيق إسعاف'?'active':''}" data-coord-category="تنسيق إسعاف">تنسيق إسعاف <span>${num(COORD.records.filter(r=>r.category==='تنسيق إسعاف').length)}</span></button><button type="button" role="tab" aria-selected="${category==='تنسيق لوجيستي'}" class="${category==='تنسيق لوجيستي'?'active':''}" data-coord-category="تنسيق لوجيستي">تنسيق لوجيستي <span>${num(COORD.records.filter(r=>r.category==='تنسيق لوجيستي').length)}</span></button></div>
<div class="coord-table-head"><div><h2>${category}</h2><p>${category==='تنسيق إسعاف'?'إنقاذ حياة، إجلاء مرضى، أو نقل عائدين':'سجلات التنسيق اللوجستي'}</p></div><label class="coord-search">بحث في السجلات<input id="coord-search" class="control" type="search" value="${coordinationText(COORD.query)}" placeholder="الجهة، الوجهة، المركز…"></label></div>
<div class="coord-table-wrap"><table class="coord-table"><thead><tr><th>التاريخ</th><th>مركز الإسعاف</th><th>طلب التنسيق</th><th>جهة التنسيق</th><th>الوجهة</th><th>العنوان</th><th>الإحداثيات</th><th>طبيعة التنسيق</th><th>نتيجة التنسيق</th><th>عدد المرضى</th><th>عدد المرافقين</th><th>مرضى الحافلة</th><th>نجح</th><th>فشل</th><th>سبب الفشل</th><th>عدد السيارات</th><th>أرقام المركبات المشاركة</th><th>انتهاك</th><th>ملاحظات</th><th>إجراءات</th></tr></thead><tbody>${coordinationTableRows(category)}</tbody></table></div>
<div class="coord-table-foot">إجمالي السجلات المعروضة: ${num(records.filter(r=>!COORD.query||[r.request_name,r.coordinating_agency,r.destination,r.coordination_type,r.region].some(v=>String(v||'').includes(COORD.query))).length)}</div></section></div>`;
 document.querySelectorAll('[data-coord-category]').forEach(button=>button.onclick=()=>{COORD.category=button.dataset.coordCategory;render()});
 document.getElementById('coord-add')?.addEventListener('click',()=>coordinationForm());
 document.getElementById('coord-search').oninput=event=>{COORD.query=event.target.value;const body=document.querySelector('.coord-table tbody');body.innerHTML=coordinationTableRows(COORD.category);coordinationBindRows()};
 coordinationBindRows();
}
function coordinationBindRows(){
 document.querySelectorAll('[data-coord-edit]').forEach(button=>button.onclick=()=>{const row=COORD.records.find(r=>r.id===button.dataset.coordEdit);if(row)coordinationForm(row)});
 document.querySelectorAll('[data-coord-delete]').forEach(button=>button.onclick=async()=>{const row=COORD.records.find(r=>r.id===button.dataset.coordDelete);if(!row||!confirm('تأكيد حذف سجل التنسيق؟'))return;button.disabled=true;try{await api('coordination-records',{action:'delete',id:row.id});COORD.records=COORD.records.filter(r=>r.id!==row.id);toast('تم حذف سجل التنسيق');render()}catch(error){toast(error.message||'تعذر حذف السجل');button.disabled=false}});
}
function coordinationField(label,key,value='',type='text',required=false,attrs=''){
 return `<label class="coord-field"><span>${label}${required?' <b>*</b>':''}</span><input class="control" name="${key}" type="${type}" value="${coordinationText(value)}" ${required?'required':''} ${attrs}></label>`;
}
function coordinationArea(label,key,value='',attrs=''){
 return `<label class="coord-field coord-wide"><span>${label}</span><textarea class="control" name="${key}" ${attrs}>${coordinationText(value)}</textarea></label>`;
}
function coordinationForm(row=null){
 const category=row?.category||COORD.category,all=coordinationAllCenters(),fixed=Account.user?.scope==='ems'&&Account.user?.facility!=='all'&&!Account.user?.permissions?.includes('all_ems_centers');
 const region=row?.region||(fixed?Account.user.facility:'');
 const centerField=all?`<label class="coord-field"><span>مركز الإسعاف <b>*</b></span><select class="control" name="region" required><option value="">اختر المركز</option>${COORD.centers.map(c=>`<option value="${coordinationText(c)}" ${c===region?'selected':''}>${coordinationText(c)}</option>`).join('')}</select></label>`:`<label class="coord-field"><span>مركز الإسعاف</span><input class="control" value="${coordinationText(region)}" disabled><input type="hidden" name="region" value="${coordinationText(region)}"></label>`;
 const typeField=category==='تنسيق إسعاف'? `<label class="coord-field"><span>طبيعة التنسيق <b>*</b></span><select class="control" name="coordination_type" required><option value="">اختر النوع</option>${ambulanceTypes.map(t=>`<option value="${t}" ${row?.coordination_type===t?'selected':''}>${t}</option>`).join('')}</select></label>` : coordinationField('طبيعة التنسيق','coordination_type',row?.coordination_type||'', 'text', true, 'maxlength="180"');
 const dialog=document.createElement('dialog');dialog.className='coord-dialog';dialog.innerHTML=`<div class="coord-dialog-head"><div><span>إدارة سجلات التنسيق</span><h2>${row?'تعديل تنسيق':'إضافة تنسيق'} · ${category}</h2></div><button class="btn" type="button" data-coord-close>إغلاق</button></div><form class="coord-form" id="coord-form"><input type="hidden" name="category" value="${category}"><div class="coord-form-grid">
${coordinationField('التاريخ','date',row?.date||coordinationDate(),'date',true)}${centerField}
${coordinationField('طلب التنسيق','request_name',row?.request_name||'','text',true,'maxlength="180"')}${coordinationField('جهة التنسيق','coordinating_agency',row?.coordinating_agency||'','text',true,'maxlength="180"')}
${coordinationField('الوجهة','destination',row?.destination||'','text',true,'maxlength="180"')}${typeField}
${coordinationField('العنوان','address',row?.address||'','text',false,'maxlength="500"')}${coordinationField('الإحداثيات إن وجدت','coordinates',row?.coordinates||'','text',false,'maxlength="240"')}
${coordinationField('نتيجة التنسيق','result_text',row?.result_text||'','text',false,'maxlength="1000"')}
<div class="coord-field coord-status"><span>حالة التنسيق</span><div><label><input name="success" type="checkbox" ${row?.success?'checked':''}> نجح</label><label><input name="failure" type="checkbox" ${row?.failure?'checked':''}> فشل</label></div></div>
${coordinationField('عدد المرضى','patient_count',row?.patient_count??0,'number',false,'min="0" step="1" inputmode="numeric"')}${coordinationField('عدد المرافقين','companion_count',row?.companion_count??0,'number',false,'min="0" step="1" inputmode="numeric"')}
${coordinationField('عدد المرضى المنقولين بالحافلة','bus_patient_count',row?.bus_patient_count??0,'number',false,'min="0" step="1" inputmode="numeric"')}${coordinationField('عدد السيارات','vehicle_count',row?.vehicle_count??0,'number',false,'min="0" step="1" inputmode="numeric"')}
${coordinationField('أرقام المركبات التي شاركت','vehicle_numbers',row?.vehicle_numbers||'','text',false,'maxlength="1000"')}${coordinationField('انتهاك إن وجد','violation',row?.violation||'','text',false,'maxlength="1000"')}
${coordinationArea('سبب فشل التنسيق','failure_reason',row?.failure_reason||'','maxlength="1000"')}${coordinationArea('ملاحظات','notes',row?.notes||'','maxlength="3000"')}
</div><div class="coord-form-actions"><button class="btn primary" type="submit">${row?'حفظ التعديلات':'حفظ التنسيق'}</button><button class="btn" type="button" data-coord-close>إلغاء</button></div></form>`;
 document.body.append(dialog);dialog.querySelectorAll('[data-coord-close]').forEach(button=>button.onclick=()=>dialog.close());
 const successBox=dialog.querySelector('[name="success"]'),failureBox=dialog.querySelector('[name="failure"]');successBox.onchange=()=>{if(successBox.checked)failureBox.checked=false};failureBox.onchange=()=>{if(failureBox.checked)successBox.checked=false};
 dialog.querySelector('#coord-form').onsubmit=async event=>{event.preventDefault();const form=event.currentTarget,submit=form.querySelector('[type="submit"]'),data=Object.fromEntries(new FormData(form));submit.disabled=true;try{await api('coordination-records',{...(row?{id:row.id}:{}),...data,success:successBox.checked,failure:failureBox.checked,patient_count:Number(data.patient_count||0),companion_count:Number(data.companion_count||0),bus_patient_count:Number(data.bus_patient_count||0),vehicle_count:Number(data.vehicle_count||0)});COORD.category=category;const result=await api('coordination-records');COORD.records=result.records||[];COORD.centers=result.centers||[];dialog.close();toast(row?'تم تحديث سجل التنسيق':'تم حفظ سجل التنسيق');render()}catch(error){toast(error.message||'تعذر حفظ سجل التنسيق');submit.disabled=false}};
 dialog.addEventListener('close',()=>dialog.remove());dialog.showModal();
}
nav.splice(3,0,['coordination','التنسيقات','entry']);
const previousRender=render;
render=function(){previousRender();const allowed=coordinationAllowed(),link=document.querySelector('#nav a[href="#coordination"]');if(link&&!allowed)link.remove();if(location.hash==='#coordination'){if(!allowed){location.hash='#home';return}route='coordination';coordinationPage();document.querySelector('#breadcrumb').textContent='الرئيسية / الإسعاف والطوارئ / التنسيقات';document.querySelectorAll('#nav a').forEach(a=>a.classList.toggle('active',a.getAttribute('href')==='#coordination'))}};
render();
})();