import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MISSING_OFFICER_LABEL,
  OFFICER_SOURCES,
  findOfficerMatches,
  listOfficerNames,
  normalizeOfficerInput,
  summarizeOfficerInputs,
} from '../src/features/rekap/domain/officerInputSummary.js';

const ruanganSource = OFFICER_SOURCES.find(source => source.table === 'limbah_ruangan');
const padatSource = OFFICER_SOURCES.find(source => source.table === 'limbah_padat');
const anorganikSource = OFFICER_SOURCES.find(source => source.table === 'limbah_anorganik');

test('petugas dinormalisasi dan digabung tanpa menggandakan kapitalisasi', () => {
  const summary = summarizeOfficerInputs([
    { petugas: ' Sunarsih ', ruangan: 'ICU', jenis: 'Limbah per Ruangan', totalKg: 2, waktuInput: '2026-08-01T02:00:00Z' },
    { petugas: 'sunarsih', ruangan: 'IGD', jenis: 'Limbah per Ruangan', totalKg: 3, waktuInput: '2026-08-01T03:00:00Z' },
    { petugas: 'Petugas B', ruangan: 'ICU', jenis: 'Limbah Anorganik', totalKg: 1, waktuInput: '2026-08-01T01:00:00Z' },
  ]);

  assert.equal(summary.officerCount, 2);
  assert.equal(summary.totalRecords, 3);
  assert.equal(summary.totalKg, 6);
  assert.equal(summary.officers[0].name, 'Sunarsih');
  assert.equal(summary.officers[0].recordCount, 2);
  assert.equal(summary.officers[0].roomCount, 2);
  assert.equal(summary.officers[0].totalKg, 5);
  assert.deepEqual(summary.officers[0].records.map(record => record.ruangan), ['IGD', 'ICU']);
});

test('catatan tanpa nama petugas dipisahkan dan dihitung', () => {
  const summary = summarizeOfficerInputs([
    { petugas: '', ruangan: 'ICU', jenis: 'Limbah Padat', totalKg: 4, waktuInput: '2026-08-01T05:00:00Z' },
    { petugas: '   ', ruangan: 'IGD', jenis: 'Limbah Padat', totalKg: 1, waktuInput: '2026-08-01T06:00:00Z' },
    { petugas: 'Petugas A', ruangan: 'ICU', jenis: 'Limbah Padat', totalKg: 2, waktuInput: '2026-08-01T04:00:00Z' },
  ]);

  assert.equal(summary.officerCount, 1);
  assert.equal(summary.missingOfficerCount, 2);
  assert.equal(summary.officers.at(-1).name, MISSING_OFFICER_LABEL);
  assert.equal(summary.officers.at(-1).missing, true);
  assert.equal(summary.officers.at(-1).recordCount, 2);
});

test('petugas diurutkan berdasarkan input terakhir, petugas kosong paling akhir', () => {
  const summary = summarizeOfficerInputs([
    { petugas: 'Lama', ruangan: 'ICU', jenis: 'Limbah per Ruangan', totalKg: 1, waktuInput: '2026-08-01T01:00:00Z' },
    { petugas: 'Baru', ruangan: 'ICU', jenis: 'Limbah per Ruangan', totalKg: 1, waktuInput: '2026-08-01T08:00:00Z' },
    { petugas: '', ruangan: 'ICU', jenis: 'Limbah per Ruangan', totalKg: 1, waktuInput: '2026-08-01T09:00:00Z' },
  ]);

  assert.deepEqual(summary.officers.map(officer => officer.name), ['Baru', 'Lama', MISSING_OFFICER_LABEL]);
});

test('total kg anorganik hanya menjumlahkan satuan kilogram', () => {
  const record = normalizeOfficerInput({
    tanggal: '2026-08-01',
    ruangan: 'Gudang',
    petugas: 'Petugas A',
    infus: 2,
    jerigen: 10,
    kertas: 1.5,
    kardus: 0.5,
    botol_mineral: 3,
    bayclin_dll: 1,
    waktu_input: '2026-08-01T04:00:00Z',
  }, anorganikSource);

  assert.equal(record.totalKg, 8);
  assert.equal(record.jenis, 'Limbah Anorganik');
  assert.equal(record.table, 'limbah_anorganik');
});

test('normalisasi limbah per ruangan menjumlahkan empat jenis limbah', () => {
  const record = normalizeOfficerInput({
    tanggal: '2026-08-01',
    ruangan: ' ICU ',
    petugas: 'Petugas A',
    infeksius: 1,
    jarum_suntik: 2,
    botol_obat: 3,
    sitotoksik: 4,
    waktu_input: '2026-08-01T04:00:00Z',
    isOffline: true,
  }, ruanganSource);

  assert.equal(record.ruangan, 'ICU');
  assert.equal(record.totalKg, 10);
  assert.equal(record.isOffline, true);
  assert.equal(record.jenis, 'Limbah per Ruangan');
});

test('catatan limbah padat tanpa kolom ruangan tetap dihitung', () => {
  assert.equal(padatSource.roomField, false);

  const record = normalizeOfficerInput({
    tanggal: '2026-08-01',
    petugas: 'Petugas A',
    infeksius: 2,
    jarum_suntik: 1,
    botol_obat: 2,
    sitotoksik: 1,
    waktu_input: '2026-08-01T04:00:00Z',
  }, padatSource);

  assert.equal(record.ruangan, '');
  assert.equal(record.totalKg, 6);
  assert.equal(record.jenis, 'Limbah Padat');

  const summary = summarizeOfficerInputs([record]);
  assert.equal(summary.officers[0].roomCount, 0);
  assert.equal(summary.totalRecords, 1);
});

test('ringkasan kosong memberi nilai nol', () => {
  const summary = summarizeOfficerInputs([]);
  assert.deepEqual(summary, {
    officers: [],
    officerCount: 0,
    totalRecords: 0,
    totalKg: 0,
    missingOfficerCount: 0,
  });
});

test('nama petugas dicocokkan persis, awalan, atau awal kata dengan kapitalisasi bebas', () => {
  const entries = [
    { petugas: 'Sunarsih', ruangan: 'ICU' },
    { petugas: 'Sunarsih Dewi', ruangan: 'IGD' },
    { petugas: 'Ns. Budi', ruangan: 'ICU' },
  ];
  assert.deepEqual(listOfficerNames(entries), ['Ns. Budi', 'Sunarsih', 'Sunarsih Dewi']);
  assert.deepEqual(findOfficerMatches(entries, 'sunarsih'), ['Sunarsih']);
  assert.deepEqual(findOfficerMatches(entries, 'Sunar'), ['Sunarsih', 'Sunarsih Dewi']);
  assert.deepEqual(findOfficerMatches(entries, 'Dewi'), ['Sunarsih Dewi']);
  assert.deepEqual(findOfficerMatches(entries, 'budi'), ['Ns. Budi']);
  assert.deepEqual(findOfficerMatches(entries, 'Tidak Ada'), []);
});
