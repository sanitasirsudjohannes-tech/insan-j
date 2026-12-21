import { formatDate, formatNumber as format } from '../formatters/wasteAnswerFormatters.js';
import { summarizeOfficerInputs } from '../../rekap/domain/officerInputSummary.js';

const normalizeText = value => String(value || '').replace(/\s+/g, ' ').trim().toLocaleLowerCase('id-ID');

function officerEntries(parsed, recap) {
  const roomFilter = normalizeText(parsed.roomName);
  const officerFilter = normalizeText(parsed.officerName);
  const entries = Array.isArray(recap.officerInputs)
    ? recap.officerInputs
    : (recap.diagnostics?.officerRecords || []).map(row => ({ tanggal: row.date, petugas: row.officer, ruangan: row.roomName, jenis: 'Limbah per Ruangan' }));
  return entries.filter(entry =>
    (!roomFilter || normalizeText(entry?.ruangan) === roomFilter)
    && (!officerFilter || normalizeText(entry?.petugas) === officerFilter)
  );
}

const officerScope = parsed => `${parsed.roomName ? ` — ${parsed.roomName}` : ''}${parsed.officerName ? ` — ${parsed.officerName}` : ''}`;

const formatOfficerTime = value => {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return `${new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Makassar' }).format(date)} WITA`;
};

const offlineNote = entries => {
  const offlineCount = entries.filter(entry => entry.isOffline).length;
  return offlineCount ? `${offlineCount} catatan masih berupa draf offline dan belum tersinkron.` : '';
};

const uniqueValues = (entries, key) => [...new Set(entries.map(entry => entry?.[key]).filter(Boolean))]
  .sort((a, b) => a.localeCompare(b, 'id-ID', { sensitivity: 'base' }));

function buildOfficerAnswer(parsed, recap) {
  const period = parsed.period.label;
  const entries = officerEntries(parsed, recap);
  const title = `Petugas input${officerScope(parsed)} — ${period}`;
  if (!entries.length) {
    return `${title}\n\nBelum ada catatan input${parsed.roomName ? ` untuk ruangan ${parsed.roomName}` : ''}${parsed.officerName ? ` oleh petugas ${parsed.officerName}` : ''} pada ${period}.`;
  }

  const describe = scopedEntries => summarizeOfficerInputs(scopedEntries).officers.map(officer => {
    const sources = [...new Set(officer.records.map(row => row.jenis).filter(Boolean))];
    const rooms = [...new Set(officer.records.map(row => row.ruangan).filter(Boolean))]
      .sort((a, b) => a.localeCompare(b, 'id-ID', { sensitivity: 'base' }));
    const details = [sources.join(', '), rooms.length ? `ruangan: ${rooms.join(', ')}` : ''].filter(Boolean).join('; ');
    return `• ${officer.name} — ${officer.recordCount} catatan${details ? ` (${details})` : ''}`;
  }).join('\n');

  const dates = [...new Set(entries.map(entry => entry.tanggal).filter(Boolean))].sort();
  const body = parsed.period.scope === 'day' || dates.length <= 1
    ? describe(entries)
    : dates.map(date => `${formatDate(date)}\n${describe(entries.filter(entry => entry.tanggal === date))}`).join('\n\n');

  const summary = summarizeOfficerInputs(entries);
  const notes = [];
  if (summary.officerCount) notes.push(`Total: ${summary.totalRecords} catatan dari ${summary.officerCount} petugas.`);
  const offline = offlineNote(entries);
  if (offline) notes.push(offline);
  return `${title}\n\n${body}${notes.length ? `\n\n${notes.join(' ')}` : ''}`;
}

function buildOfficerCountAnswer(parsed, recap) {
  const entries = officerEntries(parsed, recap);
  const title = `Jumlah petugas input${officerScope(parsed)} — ${parsed.period.label}`;
  if (!entries.length) return `${title}\n\nBelum ada catatan input${parsed.roomName ? ` untuk ruangan ${parsed.roomName}` : ''} pada ${parsed.period.label}.`;
  const summary = summarizeOfficerInputs(entries);
  const notes = [
    `• Petugas: ${summary.officerCount} orang`,
    `• Catatan: ${summary.totalRecords} catatan`,
    summary.missingOfficerCount ? `• Tanpa nama petugas: ${summary.missingOfficerCount} catatan` : '',
    offlineNote(entries) ? `• ${offlineNote(entries)}` : '',
  ].filter(Boolean);
  return `${title}\n\n${notes.join('\n')}`;
}

function buildOfficerRankingAnswer(parsed, recap) {
  const entries = officerEntries(parsed, recap);
  const title = `Petugas dengan catatan input terbanyak${officerScope(parsed)} — ${parsed.period.label}`;
  if (!entries.length) return `${title}\n\nBelum ada catatan input pada ${parsed.period.label}.`;
  const summary = summarizeOfficerInputs(entries);
  const ranked = summary.officers
    .filter(officer => !officer.missing)
    .sort((a, b) => b.recordCount - a.recordCount || b.totalKg - a.totalKg || a.name.localeCompare(b.name, 'id-ID', { sensitivity: 'base' }));
  if (!ranked.length) return `${title}\n\nSeluruh catatan pada ${parsed.period.label} belum memiliki nama petugas.`;
  const lines = ranked.slice(0, 5).map((officer, index) =>
    `${index + 1}. ${officer.name} — ${officer.recordCount} catatan, ${format(officer.totalKg)} kg`
  );
  const more = ranked.length > 5 ? `\n\nMenampilkan 5 dari ${ranked.length} petugas.` : '';
  const missing = summary.missingOfficerCount ? `\n\nCatatan tanpa nama petugas: ${summary.missingOfficerCount} catatan.` : '';
  return `${title}\n\n${lines.join('\n')}${more}${missing}`;
}

function buildOfficerDetailAnswer(parsed, recap) {
  const entries = officerEntries(parsed, recap);
  const period = parsed.period.label;
  const title = `Rincian petugas${officerScope(parsed)} — ${period}`;
  if (!entries.length) {
    return `Tidak ada catatan input${parsed.officerName ? ` petugas ${parsed.officerName}` : ''}${parsed.roomName ? ` pada ruangan ${parsed.roomName}` : ''} untuk ${period}.`;
  }
  const officer = summarizeOfficerInputs(entries).officers[0];
  const sources = uniqueValues(officer.records, 'jenis');
  const rooms = uniqueValues(officer.records, 'ruangan');
  const dates = [...new Set(officer.records.map(record => record.tanggal).filter(Boolean))].sort();
  const lines = [
    `• Catatan: ${officer.recordCount}`,
    sources.length ? `• Sumber: ${sources.join(', ')}` : '',
    rooms.length ? `• Ruangan: ${rooms.join(', ')}` : '',
    `• Total berat: ${format(officer.totalKg)} kg`,
    dates.length > 1 ? `• Tanggal: ${dates.map(formatDate).join(', ')}` : '',
    officer.lastInputAt ? `• Input terakhir: ${formatOfficerTime(officer.lastInputAt)}` : '',
    offlineNote(entries) ? `• ${offlineNote(entries)}` : '',
  ].filter(Boolean);
  return `${title}\n\n${lines.join('\n')}`;
}

function buildOfficerLastInputAnswer(parsed, recap) {
  const entries = officerEntries(parsed, recap);
  const period = parsed.period.label;
  const title = `Input petugas terakhir${officerScope(parsed)} — ${period}`;
  if (!entries.length) {
    return `Belum ada catatan input${parsed.officerName ? ` petugas ${parsed.officerName}` : ''}${parsed.roomName ? ` pada ruangan ${parsed.roomName}` : ''} untuk ${period}.`;
  }
  const timeKey = entry => entry.waktuInput || (entry.tanggal ? `${entry.tanggal}T23:59:59` : '');
  const latest = [...entries].sort((a, b) => timeKey(b).localeCompare(timeKey(a)))[0];
  const sources = uniqueValues([latest], 'jenis');
  const when = formatOfficerTime(latest.waktuInput) || formatDate(latest.tanggal);
  const lines = [
    `• ${latest.petugas || 'Tanpa nama petugas'} — ${when}`,
    sources.length ? `• Sumber: ${sources.join(', ')}` : '',
    latest.ruangan ? `• Ruangan: ${latest.ruangan}` : '',
    latest.isOffline ? '• Catatan ini masih berupa draf offline dan belum tersinkron.' : '',
  ].filter(Boolean);
  return `${title}\n\n${lines.join('\n')}`;
}

function buildOfficerPresenceAnswer(parsed, recap) {
  const entries = officerEntries(parsed, recap);
  const period = parsed.period.label;
  const during = parsed.period.scope === 'day' ? `pada ${period}` : `selama ${period}`;
  const name = parsed.officerName || 'Petugas tersebut';
  if (!entries.length) {
    return `Petugas ${name} tidak tercatat input${parsed.roomName ? ` pada ruangan ${parsed.roomName}` : ''} ${during}.\n\nTidak adanya catatan belum tentu berarti petugas tidak bertugas.`;
  }
  const summary = summarizeOfficerInputs(entries);
  const officer = summary.officers[0];
  const rooms = uniqueValues(officer.records, 'ruangan');
  const sources = uniqueValues(officer.records, 'jenis');
  return `Petugas ${officer.name} tercatat input${parsed.roomName ? ` pada ruangan ${parsed.roomName}` : ''} ${during}.\n\n• ${officer.recordCount} catatan${sources.length ? ` — ${sources.join(', ')}` : ''}${rooms.length ? `\n• Ruangan: ${rooms.join(', ')}` : ''}${offlineNote(entries) ? `\n• ${offlineNote(entries)}` : ''}`;
}

export function buildOperationalAnswer(parsed, recap) {
  const d = recap.diagnostics || {}, period = parsed.period.label;
  const normalize = value => String(value || '').trim().toLocaleLowerCase('id-ID');
  const match = name => !parsed.roomName || normalize(name) === normalize(parsed.roomName);
  const lines = rows => rows.length ? rows.map(row => `• ${formatDate(row.date)} — ${row.roomName || 'catatan manual'}${row.count ? `: ${row.count} catatan` : ''}`).join('\n') : 'Tidak ditemukan catatan sesuai pemeriksaan pada periode ini.';
  const inputs = d.roomInputs || [];
  const timeline = recap.charts.timeline || [];
  const collections = {
    exact_duplicates: ['Kemungkinan catatan identik', d.exactDuplicates],
    negative_records: ['Catatan bernilai negatif', d.negativeRows],
    zero_rooms: ['Catatan ruangan dengan semua jenis bernilai nol', d.zeroRooms],
    missing_officers: ['Catatan ruangan tanpa nama petugas', d.missingOfficers],
    future_records: ['Catatan bertanggal setelah hari ini', d.futureRows],
  };
  if (collections[parsed.intent]) {
    const [title, rows = []] = collections[parsed.intent];
    return `${title} — ${period}\n\n${lines(rows.filter(row => match(row.roomName)))}\n\nTemuan perlu dikonfirmasi; jangan langsung dianggap salah atau dihapus.`;
  }
  switch (parsed.intent) {
    case 'transport_vs_generated':
    case 'transport_vs_available': {
      const available = parsed.intent === 'transport_vs_available';
      const base = recap.facts.totalGeneratedKg + (available ? recap.facts.openingBalanceKg : 0);
      const delta = recap.facts.totalTransportedKg - base;
      return `Perbandingan pengangkutan — ${period}\n\n• Diangkut: ${format(recap.facts.totalTransportedKg)} kg.\n• ${available ? 'Sisa awal + timbulan' : 'Timbulan'}: ${format(base)} kg.\n• Pengangkutan ${delta > 0 ? `lebih besar ${format(delta)} kg` : delta === 0 ? 'sama besar' : `lebih kecil ${format(-delta)} kg`}.\n\n${available ? 'Jika melebihi limbah tersedia, periksa kelengkapan data.' : 'Pengangkutan dapat berasal dari sisa periode sebelumnya; melebihi timbulan periode ini belum tentu salah.'}`;
    }
    case 'day_extremes': {
      const days = timeline.filter(row => row.generated > 0).sort((a, b) => a.generated - b.generated);
      return days.length ? `Timbulan harian — ${period}\n\n• Terendah: ${formatDate(days[0].date)}, ${format(days[0].generated)} kg.\n• Tertinggi: ${formatDate(days.at(-1).date)}, ${format(days.at(-1).generated)} kg.\n\nTanggal tanpa input dan nilai nol tidak disertakan.` : 'Belum ada timbulan positif tercatat.';
    }
    case 'input_officers': return buildOfficerAnswer(parsed, recap);
    case 'officer_count': return buildOfficerCountAnswer(parsed, recap);
    case 'officer_ranking': return buildOfficerRankingAnswer(parsed, recap);
    case 'officer_detail': return buildOfficerDetailAnswer(parsed, recap);
    case 'officer_last_input': return buildOfficerLastInputAnswer(parsed, recap);
    case 'officer_presence': return buildOfficerPresenceAnswer(parsed, recap);
    case 'room_input_history': return `Jumlah ruangan unik per hari — ${period}\n\n${inputs.map(row => `• ${formatDate(row.date)}: ${row.count} ruangan`).join('\n') || 'Tidak ada tanggal yang dapat diperiksa.'}`;
    case 'fewest_room_inputs': {
      const minimum = Math.min(...inputs.map(row => row.count));
      return inputs.length ? `Jumlah input paling sedikit — ${period}\n\n${inputs.filter(row => row.count === minimum).map(row => `• ${formatDate(row.date)}: ${row.count} ruangan`).join('\n')}\n\nNol berarti tidak ada nama ruangan tercatat, bukan berat limbah nol.` : 'Tidak ada tanggal yang dapat diperiksa.';
    }
    case 'room_record_days': {
      const days = inputs.filter(row => parsed.roomName ? row.names.some(match) : row.count > 0);
      return `${parsed.roomName || 'Ruangan'} memiliki catatan pada ${days.length} hari selama ${period}. Catatan dengan berat nol tetap dihitung.\n\n${days.map(row => `• ${formatDate(row.date)}`).join('\n')}`;
    }
    case 'unknown_rooms': return d.unknownRooms === null ? 'Daftar ruangan resmi belum tersedia sehingga nama ruangan belum dapat diverifikasi.' : `Nama di luar daftar ruangan resmi — ${period}\n\n${d.unknownRooms?.length ? d.unknownRooms.map(name => `• ${name}`).join('\n') : 'Tidak ditemukan.'}`;
    case 'room_outliers': {
      if (!(d.roomPatternNames || []).some(match)) return `Belum cukup data untuk memeriksa pola ruangan selama ${period}. Diperlukan minimal 6 hari tercatat per ruangan.`;
      const rows = (d.roomOutliers || []).filter(row => match(row.roomName));
      return `Pemeriksaan pola ruangan — ${period}\n\n${rows.length ? rows.map(row => `• ${formatDate(row.date)} — ${row.roomName}: ${format(row.amount)} kg; median hari pembanding ${format(row.median)} kg.`).join('\n') : 'Tidak ditemukan lonjakan dengan kriteria ini pada ruangan yang memiliki data cukup.'}\n\nIndikator: lebih dari 3 kali median minimal 5 hari tercatat lainnya dalam periode yang sama. Hari tanpa input tidak dianggap nol. Ini bukan bukti data salah.`;
    }
    case 'negative_balance_dates': return `Tanggal sisa akhir harian negatif — ${period}\n\n${timeline.filter(row => row.balance < 0).map(row => `• ${formatDate(row.date)}: ${format(row.balance)} kg`).join('\n') || 'Tidak ditemukan pada tanggal dengan transaksi dalam periode ini.'}`;
    case 'recorded_day_average': return `Rata-rata timbulan per hari tercatat — ${period}\n\n${d.recordedWasteDays ? `${format(recap.facts.totalGeneratedKg / d.recordedWasteDays)} kg dari ${d.recordedWasteDays} hari. Hari dengan input nol tetap dihitung; tanggal tanpa input tidak dihitung.` : 'Belum ada input timbulan.'}`;
    case 'since_transport': {
      const last = timeline.filter(row => row.transported > 0).at(-1);
      return last ? `Timbulan setelah tanggal pengangkutan terakhir dalam ${period}\n\n• Pengangkutan: ${formatDate(last.date)}.\n• Timbulan setelah tanggal tersebut sampai akhir periode: ${format(timeline.filter(row => row.date > last.date).reduce((sum, row) => sum + row.generated, 0))} kg.\n\nTimbulan pada hari pengangkutan tidak dimasukkan karena urutan waktu input dan pengangkutan tidak diketahui.` : `Tidak ditemukan pengangkutan dalam ${period}. Pilih periode lebih panjang untuk mencari pengangkutan sebelumnya.`;
    }
    case 'transport_balance': {
      const last = timeline.filter(row => row.transported > 0).at(-1);
      return last ? `Perhitungan pada tanggal pengangkutan terakhir dalam ${period}\n\n• ${formatDate(last.date)}: sisa akhir hari ${format(last.balance)} kg.\n• Pengangkutan hari itu: ${format(last.transported)} kg.\n• Sisa sebelum pengurangan pengangkutan, setelah seluruh timbulan hari itu dihitung: ${format(last.balance + last.transported)} kg.\n\nIni perhitungan harian, bukan stok tepat sesaat sebelum dan sesudah truk datang; urutan waktunya tidak tersedia.` : `Tidak ada pengangkutan tercatat selama ${period}.`;
    }
    case 'daily_details': {
      const transport = /transport/.test(parsed.detailIntent || '');
      const rows = parsed.roomName ? (recap.charts.roomTypeTimeline || []).filter(row => match(row.roomName)) : timeline;
      const total = row => parsed.type ? Number(row[parsed.type.key]) || 0 : transport ? row.transported : parsed.roomName ? ['infectiousKg', 'sharpsKg', 'bottleKg', 'cytotoxicKg'].reduce((sum, key) => sum + (Number(row[key]) || 0), 0) : row.generated;
      return `Rincian ${transport ? 'pengangkutan' : parsed.type?.label || 'timbulan'}${parsed.roomName ? ` — ${parsed.roomName}` : ''} — ${period}\n\n${rows.map(row => `• ${formatDate(row.date)}: ${format(total(row))} kg`).join('\n') || 'Belum ada catatan.'}`;
    }
    default: return null;
  }
}
