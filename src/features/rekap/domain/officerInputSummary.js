/**
 * Ringkasan petugas penginput limbah untuk satu tanggal.
 * Modul ini murni (tanpa akses jaringan) agar mudah diuji.
 */
export const OFFICER_SOURCES = [
  {
    table: 'limbah_ruangan',
    label: 'Limbah per Ruangan',
    roomField: true,
    kgFields: ['infeksius', 'jarum_suntik', 'botol_obat', 'sitotoksik'],
  },
  {
    table: 'limbah_padat',
    label: 'Limbah Padat',
    roomField: false,
    kgFields: ['infeksius', 'jarum_suntik', 'botol_obat', 'sitotoksik'],
  },
  {
    table: 'limbah_anorganik',
    label: 'Limbah Anorganik',
    roomField: true,
    kgFields: ['infus', 'kertas', 'kardus', 'botol_mineral', 'bayclin_dll'],
  },
];

export const MISSING_OFFICER_LABEL = 'Tanpa nama petugas';

const collapseSpaces = value => String(value || '').replace(/\s+/g, ' ').trim();

export function normalizeOfficerName(value) {
  return collapseSpaces(value);
}

export function officerRecordTotalKg(row, source) {
  return (source.kgFields || []).reduce((total, field) => total + (parseFloat(row[field]) || 0), 0);
}

export function normalizeOfficerInput(row, source) {
  return {
    table: source.table,
    jenis: source.label,
    tanggal: row?.tanggal || '',
    petugas: normalizeOfficerName(row?.petugas),
    ruangan: collapseSpaces(row?.ruangan),
    totalKg: officerRecordTotalKg(row, source),
    waktuInput: row?.waktu_input || null,
    isOffline: Boolean(row?.isOffline || row?.offlineId),
  };
}

const compareRecordsDesc = (a, b) => String(b.waktuInput || '').localeCompare(String(a.waktuInput || ''));

const compareOfficers = (a, b) => {
  if (a.missing !== b.missing) return a.missing ? 1 : -1;
  const timeCompare = String(b.lastInputAt || '').localeCompare(String(a.lastInputAt || ''));
  if (timeCompare !== 0) return timeCompare;
  return a.name.localeCompare(b.name, 'id-ID');
};

const normalizeOfficerKey = value => normalizeOfficerName(value).toLocaleLowerCase('id-ID');

export function listOfficerNames(entries = []) {
  const names = new Map();
  entries.forEach(entry => {
    const name = normalizeOfficerName(entry?.petugas);
    if (!name) return;
    const key = normalizeOfficerKey(name);
    if (!names.has(key)) names.set(key, name);
  });
  return Array.from(names.values()).sort((a, b) => a.localeCompare(b, 'id-ID', { sensitivity: 'base' }));
}

/**
 * Mencocokkan nama yang disebut pengguna dengan nama petugas pada data.
 * Cocok persis didahulukan, lalu awalan nama atau awal salah satu kata nama.
 */
export function findOfficerMatches(entries = [], candidate) {
  const key = normalizeOfficerKey(candidate);
  if (!key) return [];
  const names = listOfficerNames(entries);
  const exact = names.find(name => normalizeOfficerKey(name) === key);
  if (exact) return [exact];
  return names.filter(name => {
    const normalized = normalizeOfficerKey(name);
    return normalized.startsWith(key) || normalized.split(/\s+/).some(token => token.startsWith(key));
  });
}

export function summarizeOfficerInputs(entries = []) {
  const groups = new Map();

  entries.forEach(entry => {
    const name = normalizeOfficerName(entry?.petugas);
    const key = name ? name.toLocaleLowerCase('id-ID') : '__missing__';
    if (!groups.has(key)) {
      groups.set(key, {
        key,
        name: name || MISSING_OFFICER_LABEL,
        missing: !name,
        records: [],
      });
    }
    groups.get(key).records.push(entry);
  });

  const officers = Array.from(groups.values()).map(group => {
    const rooms = new Set();
    const sources = new Set();
    let totalKg = 0;
    let lastInputAt = null;

    group.records.forEach(record => {
      totalKg += Number(record?.totalKg) || 0;
      if (record?.ruangan) rooms.add(record.ruangan);
      if (record?.jenis) sources.add(record.jenis);
      if (record?.waktuInput && (!lastInputAt || String(record.waktuInput) > String(lastInputAt))) {
        lastInputAt = record.waktuInput;
      }
    });

    return {
      key: group.key,
      name: group.name,
      missing: group.missing,
      recordCount: group.records.length,
      roomCount: rooms.size,
      totalKg,
      lastInputAt,
      sources: Array.from(sources),
      records: [...group.records].sort(compareRecordsDesc),
    };
  }).sort(compareOfficers);

  const missingOfficerCount = officers.reduce(
    (total, officer) => total + (officer.missing ? officer.recordCount : 0),
    0
  );

  return {
    officers,
    officerCount: officers.filter(officer => !officer.missing).length,
    totalRecords: entries.length,
    totalKg: officers.reduce((total, officer) => total + officer.totalKg, 0),
    missingOfficerCount,
  };
}
