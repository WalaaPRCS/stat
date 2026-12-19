(function () {
  const R = ['شمال غزة', 'غزة', 'الوسطى', 'خانيونس', 'رفح'];
  const D = ['دائرة الإسعاف والطوارئ', 'دائرة إدارة مخاطر الكوارث', 'دائرة الصحة النفسية', 'دائرة العمل المجتمعي', 'دائرة التأهيل', 'دائرة العلاقات العامة والإعلام', 'المستشفيات', 'النقاط الطبية', 'فرع جباليا', 'فرع غزة', 'فرع دير البلح', 'فرع خانيونس', 'فرع رفح', 'الكوارث + المتطوعين (مجموعة الوسطى)', 'الكوارث + المتطوعين (مجموعة خانيونس)', 'الكوارث + المتطوعين (شمال غزة)'];
  const S = { rows: [], edit: null, from: '', to: '', region: '', search: '', page: 1, size: 10 };
  const can = k => Account.user?.role === 'admin' || Account.user?.permissions?.includes(k);
  const N = x => Number(x || 0).toLocaleString('en-US');
  const E = x => esc(String(x ?? ''));
  const opts = v => R.map(x => `<option ${x === v ? 'selected' : ''}>${x}</option>`).join('');
  const deptOpts = v => (v && !D.includes(v) ? `<option selected>${E(v)}</option>` : '') + '<option value="">اختر الدائرة / القسم</option>' + D.map(x => `<option ${x === v ? 'selected' : ''}>${x}</option>`).join('');

  async function load() { const r = await fetch('/api/youth-records'); S.rows = await r.json(); renderYouth(); }

  function form() {
    const r = S.edit || {}, d = r.date || new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Hebron' }).format(new Date());
    return `<section class="panel youth-form"><div class="panel-head"><h2>${r.id ? 'تعديل سجل' : 'إضافة إحصائية يومية'}</h2><button class="btn" id="y-cancel" type="button">إغلاق النموذج</button></div><form id="y-form"><div class="form-grid">
      <label>التاريخ<input class="control" type="date" name="date" value="${d}" required></label><label>الدائرة / القسم<select class="control" name="department" required>${deptOpts(r.department)}</select></label>
      <label>محافظة تبعية المتطوع<select class="control" name="volunteer_region" required>${opts(r.volunteer_region)}</select></label><label>محافظة تنفيذ النشاط<select class="control" name="activity_region" required>${opts(r.activity_region)}</select></label>
      <label>ذكور المتطوعين<input class="control" type="number" min="0" name="volunteer_male" value="${r.volunteer_male || 0}" required></label><label>إناث المتطوعين<input class="control" type="number" min="0" name="volunteer_female" value="${r.volunteer_female || 0}" required></label>
      <label>ذكور النشاط<input class="control" type="number" min="0" name="activity_male" value="${r.activity_male || 0}" required></label><label>إناث النشاط<input class="control" type="number" min="0" name="activity_female" value="${r.activity_female || 0}" required></label>
      <label class="full">شرح المهمة أو النشاط<textarea class="control" name="activity_desc" rows="2">${E(r.activity_desc)}</textarea></label><label class="full">ملاحظات<textarea class="control" name="notes" rows="2">${E(r.notes)}</textarea></label>
      </div><div class="form-actions"><button class="btn primary" type="submit" value="close">حفظ السجل</button>${r.id ? '' : '<button class="btn" type="submit" value="another">حفظ وإضافة إحصائية أخرى</button>'}<span id="y-status"></span></div></form></section>`;
  }

  function filtered() { return S.rows.filter(r => (!S.from || r.date >= S.from) && (!S.to || r.date <= S.to) && (!S.region || r.activity_region === S.region) && (!S.search || Object.values(r).join(' ').includes(S.search))); }
  function grouped(rows) { const map = new Map(); rows.forEach(r => { if (!map.has(r.date)) map.set(r.date, []); map.get(r.date).push(r); }); return [...map.entries()].sort((a, b) => b[0].localeCompare(a[0])); }
  function sums(rows, region, kind) { const match = rows.filter(r => r[kind + '_region'] === region); return [match.reduce((n, r) => n + r[kind + '_male'], 0), match.reduce((n, r) => n + r[kind + '_female'], 0)]; }

  function archiveTable(days) {
    if (!days.length) return '<div class="empty">لا توجد سجلات مطابقة</div>';
    const regionHeads = R.map(region => `<th colspan="2">${region}</th>`).join('') + '<th colspan="2" class="youth-total-head">المجموع</th>';
    const sexHeads = [...R, 'total'].map(() => '<th>ذكور</th><th>إناث</th>').join('');
    return `<div class="table-wrap youth-archive-table"><table><thead><tr><th rowspan="3" class="youth-sticky-date">التاريخ</th><th colspan="12" class="youth-follow-head">المحافظات التي يتبع لها المتطوع</th><th colspan="12" class="youth-activity-head">المحافظات التي يعمل فيها المتطوع</th></tr><tr>${regionHeads}${regionHeads}</tr><tr>${sexHeads}${sexHeads}</tr></thead><tbody>${days.map(([date, dayRows]) => {
      const followCells = R.map(region => sums(dayRows, region, 'volunteer')).flat().map(N);
      const activityCells = R.map(region => sums(dayRows, region, 'activity')).flat().map(N);
      const followMale = dayRows.reduce((n, r) => n + r.volunteer_male, 0), followFemale = dayRows.reduce((n, r) => n + r.volunteer_female, 0), activityMale = dayRows.reduce((n, r) => n + r.activity_male, 0), activityFemale = dayRows.reduce((n, r) => n + r.activity_female, 0);
      const cells = [...followCells, N(followMale), N(followFemale), ...activityCells, N(activityMale), N(activityFemale)];
      return `<tr><td class="youth-date-cell"><button class="y-date-link" data-y-date="${E(date)}">${E(date)}</button><small>${N(dayRows.length)} سجل</small></td>${cells.map((value, index) => `<td class="${index === 10 || index === 11 || index === 22 || index === 23 ? 'youth-total-cell' : ''}">${value}</td>`).join('')}</tr>`;
    }).join('')}</tbody></table></div>`;
  }

  function pager(total) {
    const pages = Math.max(1, Math.ceil(total / S.size)), from = total ? (S.page - 1) * S.size + 1 : 0, to = Math.min(S.page * S.size, total);
    const pageButtons = Array.from({ length: pages }, (_, i) => i + 1).map(page => `<button class="${page === S.page ? 'active' : ''}" data-y-page="${page}" ${page === S.page ? 'aria-current="page"' : ''}>${page}</button>`).join('');
    return `<div class="youth-pager"><div class="youth-page-count">عرض <b>${N(from)}–${N(to)}</b> من <b>${N(total)}</b> سجل</div><label>عدد السجلات<select class="control" id="y-page-size">${[10, 25, 50].map(size => `<option value="${size}" ${S.size === size ? 'selected' : ''}>${size}</option>`).join('')}</select></label><div class="youth-page-controls"><button class="btn" id="y-prev" ${S.page === 1 ? 'disabled' : ''}>السابق</button><div class="youth-page-numbers">${pageButtons}</div><button class="btn" id="y-next" ${S.page === pages ? 'disabled' : ''}>التالي</button></div><span>صفحة ${N(S.page)} من ${N(pages)}</span></div>`;
  }

  function openDetails(date) {
    const rows = S.rows.filter(r => r.date === date);
    const html = `<div class="youth-modal-backdrop" id="y-modal"><section class="youth-modal" role="dialog" aria-modal="true" aria-labelledby="y-modal-title"><header><div><h2 id="y-modal-title">تفاصيل إحصائيات ${E(date)}</h2><p>${N(rows.length)} سجل من الأقسام والمهام</p></div><button class="btn" id="y-modal-close">إغلاق</button></header><div class="table-wrap"><table><thead><tr><th>القسم</th><th>محافظة التبعية</th><th>ذكور</th><th>إناث</th><th>محافظة النشاط</th><th>ذكور</th><th>إناث</th><th>شرح المهمة أو النشاط</th><th>ملاحظات</th><th>إجراءات</th></tr></thead><tbody>${rows.map(r => `<tr><td>${E(r.department)}</td><td>${E(r.volunteer_region)}</td><td>${N(r.volunteer_male)}</td><td>${N(r.volunteer_female)}</td><td>${E(r.activity_region)}</td><td>${N(r.activity_male)}</td><td>${N(r.activity_female)}</td><td class="youth-description">${E(r.activity_desc) || '—'}</td><td>${E(r.notes) || '—'}</td><td><button class="btn y-modal-edit" data-id="${E(r.id)}">تعديل</button>${can('delete') ? ` <button class="btn danger y-modal-delete" data-id="${E(r.id)}">حذف</button>` : ''}</td></tr>`).join('')}</tbody></table></div></section></div>`;
    main.insertAdjacentHTML('beforeend', html);
    const close = () => document.querySelector('#y-modal')?.remove();
    document.querySelector('#y-modal-close').onclick = close;
    document.querySelector('#y-modal').onclick = e => { if (e.target.id === 'y-modal') close(); };
    document.querySelectorAll('.y-modal-edit').forEach(b => b.onclick = () => { S.edit = S.rows.find(x => x.id === b.dataset.id); close(); location.hash = '#sector-entry/youth'; renderYouth(); });
    document.querySelectorAll('.y-modal-delete').forEach(b => b.onclick = async () => { if (confirm('حذف السجل؟')) { await api('youth-records', { id: b.dataset.id, delete: true }); close(); await load(); } });
  }

  function renderYouth() {
    if (!['#youth', '#youth-entry', '#sector-view/youth', '#sector-entry/youth'].includes(location.hash)) return;
    const rows = filtered(), days = grouped(rows), pages = Math.max(1, Math.ceil(days.length / S.size)), tot = rows.reduce((n, r) => n + r.activity_total, 0), vol = rows.reduce((n, r) => n + r.volunteer_total, 0);
    if (S.page > pages) S.page = pages;
    const visibleDays = days.slice((S.page - 1) * S.size, S.page * S.size);
    document.querySelector('#breadcrumb').textContent = 'الرئيسية / الشباب والمتطوعون';
    main.innerHTML = `<div class="page-head"><div><h1>إحصائيات الشباب والمتطوعين</h1><p class="subtitle">القدرة التشغيلية اليومية والمهام والأنشطة</p></div><div class="youth-head-actions">${can('create') ? '<button class="btn" id="y-import">استيراد الأرشيف كاملًا</button>' : ''}<button class="btn primary" id="y-add">＋ إضافة إحصائية</button></div></div>${S.edit ? form() : ''}
      <section class="panel youth-filters"><div class="panel-head"><h2>تصفية السجلات</h2><button class="btn" id="y-reset">مسح الفلاتر</button></div><div class="form-grid"><label>من تاريخ<input class="control" id="y-from" type="date" value="${S.from}"></label><label>إلى تاريخ<input class="control" id="y-to" type="date" value="${S.to}"></label><label>محافظة تنفيذ النشاط<select class="control" id="y-region"><option value="">كل المحافظات</option>${opts(S.region)}</select></label><label>بحث<input class="control" id="y-search" value="${E(S.search)}" placeholder="القسم أو شرح النشاط"></label></div></section>
      <div class="metrics"><div class="metric"><div class="metric-label">المتطوعون الفاعلون</div><b>${N(vol)}</b></div><div class="metric"><div class="metric-label">المشاركون في الأنشطة</div><b>${N(tot)}</b></div><div class="metric"><div class="metric-label">عدد أيام الأرشيف</div><b>${N(days.length)}</b></div></div>
      <section class="panel youth-archive-panel"><div class="panel-head"><div><h2>الأرشيف اليومي</h2><small>اضغط على التاريخ لعرض تفاصيل الأقسام والمهام</small></div><span>${N(days.length)} سجل يومي · ${N(rows.length)} سجل تفصيلي</span></div>${archiveTable(visibleDays)}${pager(days.length)}</section>`;

    document.querySelector('#y-add').onclick = () => { S.edit = {}; location.hash = '#sector-entry/youth'; renderYouth(); };
    document.querySelectorAll('[data-y-date]').forEach(b => b.onclick = () => openDetails(b.dataset.yDate));
    document.querySelector('#y-page-size').onchange = e => { S.size = Number(e.target.value); S.page = 1; renderYouth(); };
    document.querySelector('#y-prev').onclick = () => { if (S.page > 1) { S.page--; renderYouth(); } };
    document.querySelector('#y-next').onclick = () => { if (S.page < pages) { S.page++; renderYouth(); } };
    document.querySelectorAll('[data-y-page]').forEach(b => b.onclick = () => { S.page = Number(b.dataset.yPage); renderYouth(); });
    document.querySelector('#y-import')?.addEventListener('click', async e => {
      if (!confirm('استيراد جميع سجلات أرشيف الشباب والمتطوعين لأغسطس وسبتمبر 2024؟')) return;
      const button = e.currentTarget; button.disabled = true; button.textContent = 'جاري استيراد الأرشيف…';
      try { const archive = await fetch('/youth-archive.json').then(r => { if (!r.ok) throw new Error('تعذر تحميل ملف الأرشيف'); return r.json(); }); const result = await api('youth-records', { action: 'import', records: archive.records }); await load(); toast(`تم استيراد ${N(result.imported)} سجل من ${N(archive.source_files)} ملفًا`); }
      catch (error) { toast(error.message); button.disabled = false; button.textContent = 'استيراد الأرشيف كاملًا'; }
    });
    document.querySelector('#y-cancel')?.addEventListener('click', () => { S.edit = null; location.hash = '#sector-view/youth'; renderYouth(); });
    [['y-from', 'from'], ['y-to', 'to'], ['y-region', 'region'], ['y-search', 'search']].forEach(([id, k]) => document.querySelector('#' + id)?.addEventListener('input', e => { S[k] = e.target.value; S.page = 1; renderYouth(); }));
    document.querySelector('#y-reset').onclick = () => { Object.assign(S, { from: '', to: '', region: '', search: '', page: 1 }); renderYouth(); };
    document.querySelector('#y-form')?.addEventListener('submit', async e => {
      e.preventDefault(); const keepAdding = e.submitter?.value === 'another', b = Object.fromEntries(new FormData(e.currentTarget)); if (S.edit?.id) b.id = S.edit.id;
      try { await api('youth-records', b); if (keepAdding) { S.edit = { date: b.date }; await load(); toast('تم حفظ السجل؛ اختر القسم والمحافظات للإحصائية التالية'); } else { S.edit = null; location.hash = '#youth'; await load(); toast('تم حفظ السجل'); } }
      catch (x) { document.querySelector('#y-status').textContent = x.message; }
    });
  }
  const old = render;
  render = function () { old(); if (['#youth', '#youth-entry', '#sector-view/youth', '#sector-entry/youth'].includes(location.hash)) { renderYouth(); if (!S.rows.length) load(); } };
})();
