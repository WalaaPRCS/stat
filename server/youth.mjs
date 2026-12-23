import { createHash, randomUUID } from 'node:crypto';

const regions = ['شمال غزة', 'غزة', 'الوسطى', 'خانيونس', 'رفح'];

export function youthService(sql, out, hasPermission) {
  sql.exec(`CREATE TABLE IF NOT EXISTS youth_records(
    id TEXT PRIMARY KEY,date TEXT NOT NULL,department TEXT NOT NULL,
    volunteer_region TEXT NOT NULL,volunteer_male INTEGER NOT NULL DEFAULT 0,
    volunteer_female INTEGER NOT NULL DEFAULT 0,activity_region TEXT NOT NULL,
    activity_male INTEGER NOT NULL DEFAULT 0,activity_female INTEGER NOT NULL DEFAULT 0,
    activity_desc TEXT NOT NULL DEFAULT '',notes TEXT NOT NULL DEFAULT '',
    updated_by TEXT NOT NULL,updated_at TEXT NOT NULL
  )`);
  const decode = r => ({ ...r, volunteer_total: r.volunteer_male + r.volunteer_female, activity_total: r.activity_male + r.activity_female });
  const save = sql.prepare(`INSERT INTO youth_records(
    id,date,department,volunteer_region,volunteer_male,volunteer_female,
    activity_region,activity_male,activity_female,activity_desc,notes,updated_by,updated_at
  ) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET
    date=excluded.date,department=excluded.department,volunteer_region=excluded.volunteer_region,
    volunteer_male=excluded.volunteer_male,volunteer_female=excluded.volunteer_female,
    activity_region=excluded.activity_region,activity_male=excluded.activity_male,
    activity_female=excluded.activity_female,activity_desc=excluded.activity_desc,
    notes=excluded.notes,updated_by=excluded.updated_by,updated_at=excluded.updated_at`);

  const values = body => {
    const integer = key => {
      const value = Number(body[key] ?? 0);
      return Number.isSafeInteger(value) && value >= 0 ? value : null;
    };
    const counts = ['volunteer_male', 'volunteer_female'].map(integer);
    const activityMale = integer('activity_male') ?? 0, activityFemale = integer('activity_female') ?? 0;
    const valid = /^\d{4}-\d{2}-\d{2}$/.test(String(body.date || '')) &&
      regions.includes(body.volunteer_region) &&
      String(body.department || '').trim() && !counts.some(x => x === null);
    if (!valid) return null;
    return [body.date, String(body.department).trim(), body.volunteer_region, counts[0], counts[1],
      regions.includes(body.activity_region) ? body.activity_region : body.volunteer_region,
      activityMale, activityFemale, body.activity_desc || '', body.notes || ''];
  };

  return async (req, user) => {
    const allowed = user?.role === 'admin' || (user?.scope === 'youth' && ['entry', 'custom'].includes(user?.role));
    if (req.method === 'GET') return out(sql.prepare('SELECT * FROM youth_records ORDER BY date DESC,id DESC').all().map(decode));
    if (!allowed) return out({ error: 'ليست لديك صلاحية دائرة الشباب والمتطوعين' }, 403);
    let body = {};
    try { body = await req.json(); } catch { return out({ error: 'بيانات غير صالحة' }, 400); }

    if ((req.method === 'DELETE' || body.delete) && hasPermission(user, 'delete')) {
      const ids = Array.isArray(body.ids) ? body.ids : [body.id];
      sql.prepare('DELETE FROM youth_records WHERE id IN (' + ids.map(() => '?').join(',') + ')').run(...ids);
      return out({ deleted: true });
    }
    if (req.method === 'DELETE' || body.delete) return out({ error: 'لا تملك صلاحية الحذف' }, 403);

    if (body.action === 'import') {
      if (!hasPermission(user, 'create')) return out({ error: 'لا تملك صلاحية الاستيراد' }, 403);
      if (!Array.isArray(body.records) || !body.records.length || body.records.length > 5000) return out({ error: 'ملف الأرشيف غير صالح' }, 400);
      const prepared = [];
      for (const record of body.records) {
        const row = values(record);
        if (!row || !String(record.source_key || '').trim()) return out({ error: 'يوجد سجل غير صالح في ملف الأرشيف' }, 400);
        const id = 'youth-archive-' + createHash('sha256').update(String(record.source_key)).digest('hex').slice(0, 24);
        prepared.push([id, ...row]);
      }
      const importedAt = new Date().toISOString();
      sql.exec('BEGIN');
      try {
        prepared.forEach(row => save.run(...row, user.id, importedAt));
        sql.exec('COMMIT');
      } catch (error) {
        sql.exec('ROLLBACK');
        throw error;
      }
      return out({ imported: prepared.length });
    }

    const row = values(body);
    if (!row) return out({ error: 'تحقق من التاريخ والقسم ومحافظة تبعية المتطوع والأعداد' }, 400);
    const id = body.id || randomUUID(), action = body.id ? 'edit' : 'create';
    if (!hasPermission(user, action)) return out({ error: 'لا تملك صلاحية ' + (action === 'edit' ? 'التعديل' : 'الإضافة') }, 403);
    save.run(id, ...row, user.id, new Date().toISOString());
    return out({ saved: true, id });
  };
}
