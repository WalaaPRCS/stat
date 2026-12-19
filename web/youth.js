(function () {
  const R = ['شمال غزة', 'غزة', 'الوسطى', 'خانيونس', 'رفح'];
  const D = ['دائرة الإسعاف والطوارئ', 'دائرة إدارة مخاطر الكوارث', 'دائرة الصحة النفسية', 'دائرة العمل المجتمعي', 'دائرة التأهيل', 'دائرة العلاقات العامة والإعلام', 'المستشفيات', 'النقاط الطبية', 'فرع جباليا', 'فرع غزة', 'فرع دير البلح', 'فرع خانيونس', 'فرع رفح', 'الكوارث + المتطوعين (مجموعة الوسطى)', 'الكوارث + المتطوعين (مجموعة خانيونس)', 'الكوارث + المتطوعين (شمال غزة)'];
  const S = { rows: [], edit: null, from: '', to: '', region: '', search: '', page: 1, size: 25 };
  const can = k => Account.user?.role === 'admin' || Account.user?.permissions?.includes(k);
  const N = x => Number(x || 0).toLocaleString('en-US');
  const E = x => esc(String(x ?? ''));
  const opts = v => R.map(x => `<option ${x === v ? 'selected' : ''}>${x}</option>`).join('');
  const deptOpts = v => (v && !D.includes(v) ? `<option selected>${E(v)}</option>` : '') + '<option value="">اختر الدائرة / القسم</option>' + D.map(x => `<option ${x === v ? 'selected' : ''}>${x}</option>`).join('');

  async function load() { const r = await fetch('/api/youth-records'); S.rows = await r.json(); renderYouth(); }

  function form() {
    const r = S.edit || {}, d = r.date || new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Hebron' }).format(new Date());
    return `<section class="panel youth-form"><div class="panel-head"><h2>${r.id ? 'تعديل سجل' : 'إضافة إحصائية يومية'}</h2><button class="btn" id="y-cancel" type="button">إغلاق النموذج</button></div><form id="y-form"><div class="form-grid">
      <label>التاريخ<input class="control" type="date" name="date" value="${d}" required></label>
      <label>الدائرة / القسم<select class="control" name="department" required>${deptOpts(r.department)}</select></label>
      <label>محافظة تبعية المتطوع<select class="control" name="volunteer_region" required>${opts(r.volunteer_region)}</select></label>
      <label>محافظة تنفيذ النشاط<select class="control" name="activity_region" required>${opts(r.activity_region)}</select></label>
      <label>ذكور المتطوعين<input class="control" type="number" min="0" name="volunteer_male" value="${r.volunteer_male || 0}" required></label>
      <label>إناث المتطوعين<input class="control" type="number" min="0" name="volunteer_female" value="${r.volunteer_female || 0}" required></label>
      <label>ذكور النشاط<input class="control" type="number" min="0" name="activity_male" value="${r.activity_male || 0}" required></label>
      <label>إناث النشاط<input class="control" type="number" min="0" name="activity_female" value="${r.activity_female || 0}" required></label>
      <label class="full">شرح المهمة أو النشاط<textarea class="control" name="activity_desc" rows="2">${E(r.activity_desc)}</textarea></label>
      <label class="full">ملاحظات<textarea class="control" name="notes" rows="2">${E(r.notes)}</textarea></label>
      </div><div class="form-actions"><button class="btn primary" type="submit" value="close">حفظ السجل</button>${r.id ? '' : '<button class="btn" type="submit" value="another">حفظ وإضافة إحصائية أخرى</button>'}<span id="y-status"></span></div></form></section>`;
  }

  function filtered() { return S.rows.filter(r => (!S.from || r.date >= S.from) && (!S.to || r.date <= S.to) && (!S.region || r.activity_region === S.region) && (!S.search || Object.values(r).join(' ').includes(S.search))); }

  function renderYouth() {
    if (!['#youth', '#youth-entry', '#sector-view/youth', '#sector-entry/youth'].includes(location.hash)) return;
    const rows = filtered(), tot = rows.reduce((n, r) => n + r.activity_total, 0), vol = rows.reduce((n, r) => n + r.volunteer_total, 0);
    document.querySelector('#breadcrumb').textContent = 'الرئيسية / الشباب والمتطوعون';
    main.innerHTML = `<div class="page-head"><div><h1>إحصائيات الشباب والمتطوعين</h1><p class="subtitle">القدرة التشغيلية اليومية والمهام والأنشطة</p></div><div class="youth-head-actions">${can('create') ? '<button class="btn" id="y-import">استيراد الأرشيف كاملًا</button>' : ''}<button class="btn primary" id="y-add">＋ إضافة إحصائية</button></div></div>${S.edit ? form() : ''}<section class="panel youth-filters"><div class="panel-head"><h2>تصفية السجلات</h2><button class="btn" id="y-reset">مسح الفلاتر</button></div><div class="form-grid"><label>من تاريخ<input class="control" id="y-from" type="date" value="${S.from}"></label><label>إلى تاريخ<input class="control" id="y-to" type="date" value="${S.to}"></label><label>محافظة تنفيذ النشاط<select class="control" id="y-region"><option value="">كل المحافظات</option>${opts(S.region)}</select></label><label>بحث<input class="control" id="y-search" value="${E(S.search)}" placeholder="القسم أو شرح النشاط"></label></div></section><div class="metrics"><div class="metric"><div class="metric-label">المتطوعون الفاعلون</div><b>${N(vol)}</b></div><div class="metric"><div class="metric-label">المشاركون في الأنشطة</div><b>${N(tot)}</b></div><div class="metric"><div class="metric-label">عدد السجلات</div><b>${N(rows.length)}</b></div></div><section class="panel"><div class="panel-head"><h2>السجلات اليومية</h2><span>${N(rows.length)} سجل</span></div><div class="table-wrap"><table><thead><tr><th>التاريخ</th><th>القسم</th><th>محافظة تبعية المتطوع</th><th>ذكور</th><th>إناث</th><th>إجمالي المتطوعين</th><th>محافظة النشاط</th><th>ذكور النشاط</th><th>إناث النشاط</th><th>الإجمالي</th><th>شرح النشاط</th><th>إجراءات</th></tr></thead><tbody>${rows.slice((S.page - 1) * S.size, S.page * S.size).map(r => `<tr><td>${E(r.date)}</td><td>${E(r.department)}</td><td>${E(r.volunteer_region)}</td><td>${N(r.volunteer_male)}</td><td>${N(r.volunteer_female)}</td><td><b>${N(r.volunteer_total)}</b></td><td>${E(r.activity_region)}</td><td>${N(r.activity_male)}</td><td>${N(r.activity_female)}</td><td><b>${N(r.activity_total)}</b></td><td>${E(r.activity_desc)}</td><td><button class="btn y-edit" data-id="${E(r.id)}">تعديل</button>${can('delete') ? ` <button class="btn danger y-del" data-id="${E(r.id)}">حذف</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="12">لا توجد سجلات مطابقة</td></tr>'}</tbody></table></div></section>`;
    document.querySelector('#y-add').onclick = () => { S.edit = {}; location.hash = '#sector-entry/youth'; renderYouth(); };
    document.querySelector('#y-import')?.addEventListener('click', async e => {
      if (!confirm('استيراد جميع سجلات أرشيف الشباب والمتطوعين لأغسطس وسبتمبر 2024؟')) return;
      const button = e.currentTarget; button.disabled = true; button.textContent = 'جاري استيراد الأرشيف…';
      try {
        const archive = await fetch('/youth-archive.json').then(r => { if (!r.ok) throw new Error('تعذر تحميل ملف الأرشيف'); return r.json(); });
        const result = await api('youth-records', { action: 'import', records: archive.records });
        await load(); toast(`تم استيراد ${N(result.imported)} سجل من ${N(archive.source_files)} ملفًا`);
      } catch (error) { toast(error.message); button.disabled = false; button.textContent = 'استيراد الأرشيف كاملًا'; }
    });
    document.querySelector('#y-cancel')?.addEventListener('click', () => { S.edit = null; location.hash = '#sector-view/youth'; renderYouth(); });
    [['y-from', 'from'], ['y-to', 'to'], ['y-region', 'region'], ['y-search', 'search']].forEach(([id, k]) => document.querySelector('#' + id)?.addEventListener('input', e => { S[k] = e.target.value; S.page = 1; renderYouth(); }));
    document.querySelector('#y-reset').onclick = () => { Object.assign(S, { from: '', to: '', region: '', search: '', page: 1 }); renderYouth(); };
    document.querySelectorAll('.y-edit').forEach(b => b.onclick = () => { S.edit = S.rows.find(x => x.id === b.dataset.id); location.hash = '#sector-entry/youth'; renderYouth(); });
    document.querySelectorAll('.y-del').forEach(b => b.onclick = async () => { if (confirm('حذف السجل؟')) { await api('youth-records', { id: b.dataset.id, delete: true }); await load(); } });
    document.querySelector('#y-form')?.addEventListener('submit', async e => {
      e.preventDefault(); const keepAdding = e.submitter?.value === 'another'; const b = Object.fromEntries(new FormData(e.currentTarget)); if (S.edit?.id) b.id = S.edit.id;
      try {
        await api('youth-records', b);
        if (keepAdding) { S.edit = { date: b.date }; await load(); toast('تم حفظ السجل؛ اختر القسم والمحافظات للإحصائية التالية'); }
        else { S.edit = null; location.hash = '#youth'; await load(); toast('تم حفظ السجل'); }
      } catch (x) { document.querySelector('#y-status').textContent = x.message; }
    });
  }
  const old = render;
  render = function () { old(); if (['#youth', '#youth-entry', '#sector-view/youth', '#sector-entry/youth'].includes(location.hash)) { renderYouth(); if (!S.rows.length) load(); } };
})();
