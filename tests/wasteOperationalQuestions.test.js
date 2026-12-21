import test from 'node:test';
import assert from 'node:assert/strict';
import { parseWasteQuestion as parse } from '../src/lib/wasteQuestionParser.js';
import { buildWasteDataDiagnostics } from '../src/features/waste-chat/diagnostics/wasteDataDiagnostics.js';
import { buildOperationalAnswer } from '../src/features/waste-chat/answers/operationalAnswers.js';
import { buildGeneratedDifferenceAnswer } from '../src/features/waste-chat/answers/generatedDifferenceAnswer.js';
import { findQuestionClarification } from '../src/features/waste-chat/presentation/questionPresentation.js';

const examples = [
  ['Siapa petugas yang menginput data hari ini?', 'input_officers'],
  ['Petugas tanggal 5 Desember 2026', 'input_officers'],
  ['Tampilkan petugas ruangan ICU tanggal 5 Desember 2026', 'input_officers'],
  ['Berapa jumlah petugas yang input tanggal 5 Desember 2026?', 'officer_count'],
  ['Petugas mana yang paling banyak input bulan ini?', 'officer_ranking'],
  ['Siapa yang terakhir input hari ini?', 'officer_last_input'],
  ['Apakah petugas Sunarsih input tanggal 5 Desember 2026?', 'officer_presence'],
  ['Berapa catatan petugas Sunarsih tanggal 5 Desember 2026?', 'officer_detail'],
  ['Pegawai bukan petugas?', 'unknown'],
  ['Tampilkan jumlah ruangan yang diinput setiap hari selama September', 'room_input_history'],
  ['Pada tanggal berapa jumlah ruangan yang diinput paling sedikit?', 'fewest_room_inputs'],
  ['Berapa hari ICU memiliki catatan bulan ini?', 'room_record_days'],
  ['Tampilkan catatan dengan ruangan, tanggal, jenis, dan berat yang sama', 'exact_duplicates'],
  ['Apakah ada nilai limbah negatif?', 'negative_records'],
  ['Ruangan mana yang mencatat semua jenis limbah nol hari ini?', 'zero_rooms'],
  ['Apakah ada nama ruangan yang tidak sesuai daftar resmi?', 'unknown_rooms'],
  ['Apakah ada catatan tanpa nama petugas?', 'missing_officers'],
  ['Apakah ada data bertanggal setelah hari ini?', 'future_records'],
  ['Apakah ada kenaikan berat yang jauh berbeda dari kebiasaan ruangan tersebut?', 'room_outliers'],
  ['Tanggal berapa perhitungan sisa limbah menjadi negatif?', 'negative_balance_dates'],
  ['Berapa timbulan sejak pengangkutan terakhir sampai hari ini?', 'since_transport'],
  ['Berapa sisa limbah sebelum dan setelah pengangkutan terakhir?', 'transport_balance'],
  ['Berapa rata-rata timbulan per hari yang memiliki catatan?', 'recorded_day_average'],
  ['Tanggal berapa timbulan paling tinggi dan paling rendah?', 'day_extremes'],
  ['Apakah pengangkutan bulan ini lebih besar daripada timbulannya?', 'transport_vs_generated'],
  ['Apakah pengangkutan melebihi sisa awal ditambah timbulan pada periode ini?', 'transport_vs_available'],
  ['Apa saja yang perlu diperiksa dari pencatatan hari ini?', 'data_anomalies'],
  ['Ruangan mana yang menyumbang penurunan terbesar?', 'generated_difference'],
  ['Berapa selisih timbulan jika hanya menghitung ruangan yang tercatat pada kedua tanggal?', 'generated_difference'],
];
for (const [question, expected] of examples) test(question, () => assert.equal(parse(question, null, ['ICU']).intent, expected));

test('petugas pada tanggal tertentu memakai periode satu hari dan filter ruangan', () => {
  const parsed = parse('Siapa petugas ruangan ICU tanggal 5 Desember 2026?', null, ['ICU', 'IGD']);
  assert.equal(parsed.intent, 'input_officers');
  assert.equal(parsed.period.start, '2026-12-05');
  assert.equal(parsed.period.end, '2026-12-05');
  assert.equal(parsed.period.scope, 'day');
  assert.equal(parsed.roomName, 'ICU');
  assert.equal(parse('Petugas 5/12/2026', null, []).period.start, '2026-12-05');
});

test('pertanyaan petugas tanpa tanggal meminta tanggal', () => {
  const parsed = parse('Siapa petugas?', null, []);
  assert.equal(parsed.intent, 'input_officers');
  assert.match(findQuestionClarification('Siapa petugas?', parsed).text, /tanggal/i);
  const explicit = parse('Siapa petugas hari ini?', null, []);
  assert.equal(findQuestionClarification('Siapa petugas hari ini?', explicit), null);
});

test('intent petugas mengekstrak nama dan fallback ke daftar bila tanpa nama', () => {
  const detail = parse('Berapa catatan petugas Sunarsih tanggal 5 Desember 2026?', null, []);
  assert.equal(detail.intent, 'officer_detail');
  assert.equal(detail.officerName, 'Sunarsih');
  const presence = parse('Apakah petugas Budi Santoso input tanggal 5 Desember 2026?', null, []);
  assert.equal(presence.intent, 'officer_presence');
  assert.equal(presence.officerName, 'Budi Santoso');
  const ranking = parse('Siapa petugas yang paling banyak input tanggal 5 Desember 2026?', null, []);
  assert.equal(ranking.intent, 'officer_ranking');
  assert.equal(ranking.officerName, null);
  assert.equal(parse('Tampilkan petugas ruangan ICU tanggal 5 Desember 2026', null, ['ICU']).intent, 'input_officers');
  assert.equal(parse('Petugas ICU input tanggal 5 Desember 2026?', null, ['ICU']).intent, 'input_officers');
});

test('jawaban jumlah, ranking, rincian, terakhir, dan kehadiran petugas', () => {
  const recap = {
    charts: { timeline: [] },
    diagnostics: {},
    officerInputs: [
      { tanggal: '2026-12-05', petugas: 'Sunarsih', ruangan: 'ICU', jenis: 'Limbah per Ruangan', totalKg: 2, waktuInput: '2026-12-05T02:00:00Z', isOffline: false },
      { tanggal: '2026-12-05', petugas: 'Sunarsih', ruangan: 'IGD', jenis: 'Limbah Anorganik', totalKg: 4, waktuInput: '2026-12-05T03:00:00Z', isOffline: false },
      { tanggal: '2026-12-05', petugas: 'Petugas B', ruangan: 'ICU', jenis: 'Limbah per Ruangan', totalKg: 2, waktuInput: '2026-12-05T04:00:00Z', isOffline: false },
      { tanggal: '2026-12-05', petugas: 'Petugas B', ruangan: 'ICU', jenis: 'Limbah Padat', totalKg: 1, waktuInput: '2026-12-05T06:00:00Z', isOffline: true },
      { tanggal: '2026-12-05', petugas: '', ruangan: 'ICU', jenis: 'Limbah per Ruangan', totalKg: 3, waktuInput: '2026-12-05T05:00:00Z', isOffline: false },
    ],
  };

  const count = buildOperationalAnswer(parse('Berapa jumlah petugas yang input tanggal 5 Desember 2026?', null, []), recap);
  assert.match(count, /Petugas: 2 orang/);
  assert.match(count, /Catatan: 5 catatan/);
  assert.match(count, /Tanpa nama petugas: 1 catatan/);

  const ranking = buildOperationalAnswer(parse('Petugas mana yang paling banyak input tanggal 5 Desember 2026?', null, []), recap);
  assert.match(ranking, /1\. Sunarsih — 2 catatan, 6 kg/);
  assert.match(ranking, /2\. Petugas B — 2 catatan, 3 kg/);
  assert.match(ranking, /tanpa nama petugas: 1 catatan/i);

  const detail = buildOperationalAnswer(parse('Berapa catatan petugas Sunarsih tanggal 5 Desember 2026?', null, []), recap);
  assert.match(detail, /Catatan: 2/);
  assert.match(detail, /Sumber: Limbah Anorganik, Limbah per Ruangan/);
  assert.match(detail, /Ruangan: ICU, IGD/);
  assert.match(detail, /Total berat: 6 kg/);

  const presence = buildOperationalAnswer(parse('Apakah petugas Sunarsih input tanggal 5 Desember 2026?', null, []), recap);
  assert.match(presence, /Petugas Sunarsih tercatat input pada 5 Desember 2026/);
  assert.match(presence, /2 catatan/);
  const absent = buildOperationalAnswer(parse('Apakah petugas Joko input tanggal 5 Desember 2026?', null, []), recap);
  assert.match(absent, /Petugas Joko tidak tercatat input/);

  const last = buildOperationalAnswer(parse('Siapa yang terakhir input tanggal 5 Desember 2026?', null, []), recap);
  assert.match(last, /Petugas B — .*WITA/);
  assert.match(last, /Limbah Padat/);
  assert.match(last, /draf offline/);
  const lastSunarsih = buildOperationalAnswer(parse('Kapan terakhir petugas Sunarsih input tanggal 5 Desember 2026?', null, []), recap);
  assert.match(lastSunarsih, /Sunarsih — .*WITA/);
  assert.doesNotMatch(lastSunarsih, /Petugas B/);
});

test('intent petugas baru tanpa tanggal meminta tanggal', () => {
  const parsed = parse('Berapa jumlah petugas yang input?', null, []);
  assert.equal(parsed.intent, 'officer_count');
  assert.match(findQuestionClarification('Berapa jumlah petugas yang input?', parsed).text, /tanggal/i);
});

test('jawaban petugas menggabungkan tiga sumber, filter ruangan, dan draf offline', () => {
  const parsed = parse('Siapa petugas tanggal 5 Desember 2026?', null, []);
  const recap = {
    charts: { timeline: [] },
    diagnostics: {},
    officerInputs: [
      { tanggal: '2026-12-05', petugas: 'Sunarsih', ruangan: 'ICU', jenis: 'Limbah per Ruangan', totalKg: 2, isOffline: false },
      { tanggal: '2026-12-05', petugas: 'sunarsih', ruangan: 'IGD', jenis: 'Limbah Anorganik', totalKg: 1, isOffline: true },
      { tanggal: '2026-12-05', petugas: 'Petugas B', ruangan: '', jenis: 'Limbah Padat', totalKg: 4, isOffline: false },
      { tanggal: '2026-12-05', petugas: '', ruangan: 'ICU', jenis: 'Limbah per Ruangan', totalKg: 3, isOffline: false },
    ],
  };
  const text = buildOperationalAnswer(parsed, recap);
  assert.match(text, /Sunarsih — 2 catatan \(Limbah per Ruangan, Limbah Anorganik; ruangan: ICU, IGD\)/);
  assert.match(text, /Petugas B — 1 catatan \(Limbah Padat\)/);
  assert.match(text, /Tanpa nama petugas — 1 catatan/);
  assert.match(text, /1 catatan masih berupa draf offline/);

  const roomParsed = parse('Siapa petugas ruangan ICU tanggal 5 Desember 2026?', null, ['ICU']);
  const roomText = buildOperationalAnswer(roomParsed, recap);
  assert.match(roomText, /Sunarsih — 1 catatan \(Limbah per Ruangan; ruangan: ICU\)/);
  assert.match(roomText, /Tanpa nama petugas — 1 catatan/);
  assert.doesNotMatch(roomText, /Petugas B|Limbah Padat|IGD|Limbah Anorganik/);
});

test('lanjutan singkat mempertahankan konteks jenis dan ruangan', () => {
  const context = parse('Timbulan infeksius ICU Agustus 2026', null, ['ICU']);
  assert.equal(parse('Kalau kemarin?', context, ['ICU']).intent, 'room_type_total');
  const previous = parse('Kalau bulan sebelumnya?', context, ['ICU']);
  assert.equal(previous.period.start, '2026-07-01');
  assert.equal(previous.type.key, 'infectiousKg');
  const daily = parse('Rinci per tanggal', context, ['ICU']);
  assert.equal(daily.intent, 'daily_details');
  assert.equal(daily.roomName, 'ICU');
  assert.equal(parse('Tampilkan semua ruangannya', context).allRooms, true);
});

test('diagnostik membedakan catatan identik, nol, dan hari tanpa input', () => {
  const roomRows = [
    { tanggal: '2026-01-01', ruangan: 'ICU', infeksius: 0, petugas: 'A' },
    { tanggal: '2026-01-02', ruangan: 'ICU', infeksius: 10, petugas: 'A' },
    { tanggal: '2026-01-02', ruangan: 'ICU', infeksius: 20, petugas: 'A' },
    { tanggal: '2026-01-02', ruangan: 'ICU', infeksius: 10, petugas: 'B' },
    { tanggal: '2026-01-03', ruangan: 'Tidak resmi', infeksius: -1, petugas: '' },
  ];
  const d = buildWasteDataDiagnostics({ start: '2026-01-01', end: '2026-01-04', roomRows, wasteRows: roomRows, knownRooms: ['ICU'] });
  assert.equal(d.exactDuplicates.length, 1);
  assert.equal(d.exactDuplicates[0].count, 2);
  assert.equal(d.duplicateRoomDates[0].count, 3);
  assert.equal(d.zeroRooms.length, 1);
  assert.equal(d.missingOfficers.length, 1);
  assert.deepEqual(d.unknownRooms, ['Tidak resmi']);
  assert.deepEqual(d.missingDates, ['2026-01-04']);
  assert.equal(d.recordedWasteDays, 3);
});

test('pola ruangan memerlukan lima hari pembanding dan tidak menjumlahkan duplikat sebagai hari berbeda', () => {
  const roomRows = Array.from({ length: 6 }, (_, i) => ({ tanggal: `2026-01-0${i + 1}`, ruangan: 'ICU', infeksius: i === 5 ? 40 : 10 }));
  const d = buildWasteDataDiagnostics({ start: '2026-01-01', end: '2026-01-06', roomRows, wasteRows: roomRows });
  assert.equal(d.roomOutliers.length, 1);
  assert.equal(d.roomOutliers[0].median, 10);
  const tooFew = buildWasteDataDiagnostics({ start: '2026-01-01', end: '2026-01-06', roomRows: roomRows.slice(1) });
  assert.equal(tooFew.roomOutliers.length, 0);
});

test('perbandingan hanya ruangan bersama mengecualikan ruangan baru dan manual', () => {
  const parsed = parse('Berapa selisih timbulan hanya menghitung ruangan yang tercatat pada kedua tanggal 1 dan 2 Januari 2026?', null, ['ICU', 'OK']);
  const before = { facts: { totalGeneratedKg: 999, manualGeneratedKg: 989 }, charts: { roomDetails: [{ name: 'ICU', totalKg: 10 }] } };
  const after = { facts: { totalGeneratedKg: 777, manualGeneratedKg: 657 }, charts: { roomDetails: [{ name: 'ICU', totalKg: 20 }, { name: 'OK', totalKg: 100 }] } };
  const text = buildGeneratedDifferenceAnswer(parsed, after, before);
  assert.match(text, /Selisih: naik 10 kg/);
  assert.doesNotMatch(text, /OK:|989|657/);
});

test('timbulan setelah pengangkutan tidak mengasumsikan urutan transaksi pada hari sama', () => {
  const parsed = parse('Berapa timbulan sejak pengangkutan terakhir Januari 2026?');
  const recap = { diagnostics: {}, facts: {}, charts: { timeline: [{ date: '2026-01-02', transported: 100, generated: 50 }, { date: '2026-01-03', transported: 0, generated: 20 }] } };
  assert.match(buildOperationalAnswer(parsed, recap), /20 kg/);
  assert.match(buildOperationalAnswer(parsed, recap), /urutan waktu.*tidak diketahui/);
});

test('pencarian masa depan memiliki batas periode eksplisit dan melewati hari ini', () => {
  const parsed = parse('Apakah ada data bertanggal setelah hari ini?');
  assert.ok(parsed.period.end > parsed.period.start);
  assert.equal(parsed.period.end, '2099-12-31');
});
