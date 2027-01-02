CREATE TABLE coordination_records (
  id TEXT PRIMARY KEY,
  category TEXT NOT NULL CHECK (category IN ('تنسيق إسعاف','تنسيق لوجيستي')),
  date TEXT NOT NULL,
  region TEXT NOT NULL,
  request_name TEXT NOT NULL,
  coordinating_agency TEXT NOT NULL,
  destination TEXT NOT NULL,
  address TEXT NOT NULL DEFAULT '',
  coordinates TEXT NOT NULL DEFAULT '',
  coordination_type TEXT NOT NULL,
  result_text TEXT NOT NULL DEFAULT '',
  patient_count INTEGER NOT NULL DEFAULT 0 CHECK (patient_count >= 0),
  companion_count INTEGER NOT NULL DEFAULT 0 CHECK (companion_count >= 0),
  bus_patient_count INTEGER NOT NULL DEFAULT 0 CHECK (bus_patient_count >= 0),
  success INTEGER NOT NULL DEFAULT 0 CHECK (success IN (0,1)),
  failure INTEGER NOT NULL DEFAULT 0 CHECK (failure IN (0,1)),
  failure_reason TEXT NOT NULL DEFAULT '',
  vehicle_count INTEGER NOT NULL DEFAULT 0 CHECK (vehicle_count >= 0),
  vehicle_numbers TEXT NOT NULL DEFAULT '',
  violation TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  updated_by TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  CHECK (success + failure <= 1),
  CHECK (category <> 'تنسيق إسعاف' OR coordination_type IN ('إنقاذ حياة','إجلاء مرضى','نقل عائدين'))
);
CREATE INDEX coordination_records_category_date ON coordination_records(category,date DESC);
CREATE INDEX coordination_records_region_date ON coordination_records(region,date DESC);
