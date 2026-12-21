import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getPengangkutanPeriodLabel,
  getPengangkutanPeriodRange,
} from '../src/lib/limbah/pengangkutanPeriod.js';
import { buildPengangkutanPrintHTML } from '../src/components/limbah/pengangkutan/pengangkutanPrintTemplate.js';

test('rentang periode bulanan dan tahunan pengangkutan valid', () => {
  assert.deepEqual(getPengangkutanPeriodRange('month', '2024-02'), {
    start: '2024-02-01',
    end: '2024-02-29',
  });
  assert.deepEqual(getPengangkutanPeriodRange('month', '2026-12'), {
    start: '2026-12-01',
    end: '2026-12-31',
  });
  assert.deepEqual(getPengangkutanPeriodRange('year', '2026'), {
    start: '2026-01-01',
    end: '2026-12-31',
  });
  assert.equal(getPengangkutanPeriodRange('month', '2026-13'), null);
  assert.equal(getPengangkutanPeriodRange('year', '26'), null);
  assert.equal(getPengangkutanPeriodRange('week', '2026-01'), null);
  assert.equal(getPengangkutanPeriodLabel('month', '2026-08'), 'Agustus 2026');
  assert.equal(getPengangkutanPeriodLabel('year', '2026'), 'Tahun 2026');
});

test('laporan bulanan menampilkan data dan total tanpa kolom keterangan/petugas', () => {
  const html = buildPengangkutanPrintHTML([
    { tanggal: '2026-08-10', jumlah_kg: '12.5', keterangan: '<b>rutin</b>', petugas: 'A & B' },
    { tanggal: '2026-08-20', jumlah_kg: 7.5, keterangan: '', petugas: 'C' },
  ], {
    mode: 'month',
    period: '2026-08',
    kepalaUnit: { nama: 'Kepala <Unit>', nip: '123', nipVerified: true },
    printedDate: new Date(2026, 7, 21),
  });

  assert.match(html, /Periode: Agustus 2026/);
  assert.match(html, /10\/08\/2026/);
  assert.match(html, /<td class="number">13<\/td>/);
  assert.match(html, /<td class="number">8<\/td>/);
  assert.match(html, /TOTAL BULAN AGUSTUS 2026/);
  assert.match(html, /<td class="number">20<\/td>/);
  assert.match(html, /Kepala &lt;Unit&gt;/);
  assert.match(html, /NIP\. 123/);
  assert.match(html, /Kupang, 21 Agustus 2026/);
  assert.doesNotMatch(html, /Keterangan|Petugas/);
  assert.doesNotMatch(html, /rutin|A &amp; B/);
  assert.doesNotMatch(html, /\.\d{2}/);
});

test('laporan tahunan menampilkan rincian, subtotal bulan, dan total tahun', () => {
  const html = buildPengangkutanPrintHTML([
    { tanggal: '2026-01-05', jumlah_kg: 10, keterangan: 'awal', petugas: 'A' },
    { tanggal: '2026-01-20', jumlah_kg: 5, keterangan: 'tengah', petugas: 'B' },
    { tanggal: '2026-02-03', jumlah_kg: 3, keterangan: 'akhir', petugas: 'C' },
  ], {
    mode: 'year',
    period: '2026',
    printedDate: '21 Desember 2026',
  });

  assert.match(html, /Periode: Tahun 2026/);
  assert.match(html, /Januari 2026/);
  assert.match(html, /Februari 2026/);
  assert.match(html, /Subtotal Januari 2026/);
  assert.match(html, /Subtotal Februari 2026/);
  assert.match(html, /TOTAL TAHUN 2026/);
  assert.match(html, /<td class="number">15<\/td>/);
  assert.match(html, /<td class="number">18<\/td>/);
  assert.ok(html.indexOf('>15<') < html.indexOf('>18<'));
});

test('template cetak menolak periode tidak valid', () => {
  assert.throws(
    () => buildPengangkutanPrintHTML([], { mode: 'year', period: 'invalid' }),
    /tidak valid/
  );
});
