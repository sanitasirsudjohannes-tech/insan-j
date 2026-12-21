import { fetchMedicalWasteRecap } from './reportRecap.js';
import { parseWasteQuestion } from './wasteQuestionParser.js';
import { buildWasteAnswer } from './wasteQuestionAnswer.js';
import { fetchDaftarRuangan, getCachedRuangan } from './api.js';
import { findRoomCandidates, findFuzzyRoomCandidates, resolveKnownRoom, normalizeRoomName } from '../features/waste-chat/parsers/roomNameResolver.js';
import { getOfflineQueue } from './offlineStorage.js';
import { findQuestionClarification } from '../features/waste-chat/presentation/questionPresentation.js';
import { OPERATIONAL_INTENTS, OFFICER_INTENTS } from '../features/waste-chat/parsers/operationalIntents.js';
import { buildSourceLink } from '../features/waste-chat/presentation/questionPresentation.js';
import { fetchSharedCachedResource } from './databaseAggregations';
import { normalizeConversationQuestion } from '../features/waste-chat/parsers/conversationMemory.js';
import { isWaterQuestion } from '../features/water-chat/parsers/waterQuestionParser.js';
import { answerWaterQuestion } from '../features/water-chat/services/answerWaterQuestion.js';
import { fetchWasteInputsByRange } from '../features/rekap/services/officerInputService.js';
import { findOfficerMatches, listOfficerNames } from '../features/rekap/domain/officerInputSummary.js';

export async function answerWasteQuestion(question, { context = null, contextPeriod = null, fetchRecap = fetchMedicalWasteRecap, fetchRooms = fetchDaftarRuangan, fetchOfficers = fetchWasteInputsByRange } = {}) {
  const conversationContext = context || (contextPeriod ? { period: contextPeriod } : null);
  if (isWaterQuestion(question, conversationContext)) {
    return answerWaterQuestion(question, { context: conversationContext });
  }
  const preliminary = parseWasteQuestion(question, conversationContext, []);
  if (preliminary.conversationClarification) return { text: preliminary.conversationClarification, clarification: true };
  if (preliminary.intent === 'calculation_help') return {
    text: conversationContext?.calculation || 'Tanyakan jumlah atau sisa limbah terlebih dahulu, kemudian minta penjelasan perhitungannya.',
    context: conversationContext,
    clarification: !conversationContext?.calculation,
  };
  if (preliminary.intent === 'source_records') {
    if (!conversationContext?.period) return { text: 'Tanyakan data terlebih dahulu agar catatan sumbernya dapat ditentukan.', clarification: true };
    return { text: 'Buka catatan sumber dari jawaban sebelumnya. Periksa filter periode pada halaman data.', sourceLink: buildSourceLink(conversationContext), context: conversationContext };
  }
  if (preliminary.invalidPeriod) {
    return {
      text: preliminary.invalidPeriod,
      parsed: preliminary,
      clarification: true,
      understanding: { status: 'clarification', intent: 'Tanggal tidak valid', period: null },
    };
  }
  if (preliminary.intent === 'capabilities') {
    return {
      text: 'Saya dapat membantu membaca data INSAN-J, antara lain:\n\n• Ringkasan timbulan, pengangkutan, dan sisa limbah.\n• Rincian jenis limbah dan data per ruangan.\n• Hasil pemeriksaan Air Bersih dan IPAL.\n• Parameter tidak memenuhi serta kelengkapan Inlet–Outlet.\n• Tanggal pengangkutan, pengangkutan terakhir, dan jeda pengangkutan.\n• Pemeriksaan data kosong, data ganda, dan angka tidak wajar.\n• Analisis tren dan perbandingan maksimal 3 bulan.\n\nUntuk laporan yang lebih lengkap, gunakan menu Rekap Limbah atau Asisten Laporan.',
      parsed: preliminary,
      actions: [
        { label: 'Ringkasan bulan ini', question: 'Rincian data limbah bulan ini' },
        { label: 'Cek data kosong', question: 'Apakah ada tanggal yang belum diinput bulan ini?' },
        { label: 'Pengangkutan terakhir', question: 'Kapan pengangkutan terakhir?' },
      ],
      understanding: { status: 'understood', intent: 'Daftar kemampuan', period: null },
      sourceLink: { label: 'Buka Rekap Limbah', to: '/rekap-limbah' },
    };
  }
  const preliminaryClarification = findQuestionClarification(question, preliminary);
  if (preliminaryClarification) {
    return {
      ...preliminaryClarification,
      clarification: true,
      understanding: { status: 'clarification', intent: 'Perlu konfirmasi', period: preliminary.period?.label },
    };
  }

  let roomNames = typeof localStorage === 'undefined' ? [] : getCachedRuangan();
  if (!roomNames.length) roomNames = await fetchRooms();
  const roomQuestion = normalizeConversationQuestion(question).text;
  const roomCandidates = findRoomCandidates(roomQuestion, roomNames);
  const fuzzyCandidates = roomCandidates.length ? [] : findFuzzyRoomCandidates(roomQuestion, roomNames);
  const resolvedRoom = resolveKnownRoom(roomQuestion, roomNames);
  if (!resolvedRoom && fuzzyCandidates.length > 1) {
    return {
      text: 'Nama ruangan mirip dengan beberapa ruangan resmi. Pilih ruangan yang dimaksud.',
      clarification: true,
      actions: fuzzyCandidates.slice(0, 6).map(name => ({ label: name, question: `${roomQuestion} ruangan ${name}` })),
    };
  }
  if (resolvedRoom && !(` ${normalizeRoomName(roomQuestion)} `).includes(` ${normalizeRoomName(resolvedRoom)} `)) {
    const prefix = normalizeConversationQuestion(question).correction ? 'Maksud saya ' : '';
    return { text: `Apakah maksud Anda ruangan ${resolvedRoom}? Konfirmasikan agar data yang dipilih tepat.`, clarification: true,
      actions: [{ label: resolvedRoom, question: `${prefix}${roomQuestion} ruangan ${resolvedRoom}` }] };
  }
  if (!resolvedRoom && roomCandidates.length > 1) {
    return {
      text: 'Nama ruangan belum spesifik. Pilih ruangan yang dimaksud agar data yang dihitung tepat.',
      clarification: true,
      actions: roomCandidates.slice(0, 6).map(name => ({ label: name, question: `${roomQuestion} ruangan ${name}` })),
    };
  }
  const parsed = parseWasteQuestion(question, conversationContext, roomNames);
  if (parsed.invalidPeriod) return { text: parsed.invalidPeriod, parsed, clarification: true, understanding: { status: 'clarification', intent: 'Tanggal tidak valid', period: null } };
  const clarification = findQuestionClarification(question, parsed);
  if (clarification) return { ...clarification, clarification: true, understanding: { status: 'clarification', intent: 'Perlu konfirmasi', period: parsed.period?.label } };
  if (parsed.intent === 'capabilities') {
    return {
      text: 'Saya dapat membantu membaca data INSAN-J, antara lain:\n\n• Ringkasan timbulan, pengangkutan, dan sisa limbah.\n• Rincian jenis limbah dan data per ruangan.\n• Hasil pemeriksaan Air Bersih dan IPAL.\n• Parameter tidak memenuhi serta kelengkapan Inlet–Outlet.\n• Tanggal pengangkutan, pengangkutan terakhir, dan jeda pengangkutan.\n• Pemeriksaan data kosong, data ganda, dan angka tidak wajar.\n• Analisis tren dan perbandingan maksimal 3 bulan.\n\nUntuk laporan yang lebih lengkap, gunakan menu Rekap Limbah atau Asisten Laporan.',
      parsed,
      actions: [
        { label: 'Ringkasan bulan ini', question: 'Rincian data limbah bulan ini' },
        { label: 'Cek data kosong', question: 'Apakah ada tanggal yang belum diinput bulan ini?' },
        { label: 'Pengangkutan terakhir', question: 'Kapan pengangkutan terakhir?' },
      ],
      understanding: { status: 'understood', intent: 'Daftar kemampuan', period: null },
      sourceLink: { label: 'Buka Rekap Limbah', to: '/rekap-limbah' },
    };
  }
  if (parsed.intent === 'unknown') {
    return {
      text: 'Pertanyaan tersebut belum tersedia dalam template Tanya INSAN-J. Coba tanyakan sisa limbah, timbulan, pengangkutan, rincian jenis, kelengkapan data, atau perbandingan maksimal 3 bulan.',
      parsed,
      actions: [
        { label: 'Ringkasan bulan ini', question: 'Rincian data limbah bulan ini' },
        { label: 'Cek data kosong', question: 'Apakah ada tanggal yang belum diinput bulan ini?' },
        { label: 'Pengangkutan terakhir', question: 'Kapan pengangkutan terakhir?' },
      ],
      understanding: { status: 'understood', intent: 'Template belum tersedia', period: null },
    };
  }
  if (['comparison', 'generated_difference'].includes(parsed.intent) && parsed.tooManyComparisonMonths) {
    return {
      text: `Perbandingan melalui Tanya INSAN-J dibatasi maksimal 3 bulan agar jawaban tetap ringkas dan mudah diperiksa. Anda meminta ${parsed.requestedComparisonCount} bulan. Untuk melihat periode yang lebih panjang dan lebih lengkap, buka menu Rekap Limbah lalu pilih periode yang diperlukan.`,
      parsed,
      limitExceeded: true,
      understanding: { status: 'understood', intent: 'Perbandingan periode', period: `${parsed.requestedComparisonCount} bulan` },
      sourceLink: { label: 'Buka Rekap Limbah', to: '/rekap-limbah' },
    };
  }

  const diagnosticIntents = new Set(['data_completeness', 'missing_rooms', 'room_input_count', 'room_input_comparison', 'duplicate_data', 'data_anomalies', 'last_transport', 'transport_gap', 'transport_count', 'average_transport', 'transport_dates']);
  const balanceIntents = new Set(['waste_summary', 'analysis', 'remaining', 'opening_balance', 'available_total', 'transport_coverage', 'transported', 'comparison', 'data_anomalies']);
  const transportIntents = new Set(['transported', 'last_transport', 'transport_gap', 'transport_count', 'average_transport', 'transport_dates', 'transport_coverage']);
  const recapOptions = {
    knownRooms: roomNames,
    includeBalance: balanceIntents.has(parsed.intent) || ['negative_balance_dates', 'transport_balance', 'transport_vs_available', 'daily_review'].includes(parsed.intent),
    includeTransport: balanceIntents.has(parsed.intent) || transportIntents.has(parsed.intent) || ['negative_balance_dates', 'since_transport', 'transport_balance', 'future_records', 'daily_details', 'transport_vs_available', 'transport_vs_generated', 'daily_review'].includes(parsed.intent),
    includePrevious: parsed.intent === 'analysis' || (parsed.intent === 'comparison' && !parsed.comparisonPeriod && !parsed.comparisonPeriods),
    includeDiagnostics: diagnosticIntents.has(parsed.intent) || OPERATIONAL_INTENTS.has(parsed.intent) || [
      'never_type_rooms', 'daily_review', 'generated', 'comparison', 'waste_summary', 'remaining',
      'type_total', 'room_total', 'room_type_total',
    ].includes(parsed.intent),
  };
  const isComparisonIntent = ['comparison', 'room_input_comparison', 'generated_difference'].includes(parsed.intent);
  const comparisonPeriods = parsed.intent === 'comparison' && parsed.comparisonPeriods?.length >= 2
    ? parsed.comparisonPeriods
    : null;
  const loadRecap = (start, end, options) => fetchRecap !== fetchMedicalWasteRecap
    ? fetchRecap(start, end, options)
    : fetchSharedCachedResource('waste-chat:recap', async () => ({
      ...await fetchRecap(start, end, options), queryFetchedAt: new Date().toISOString(),
    }), {
      parameters: { start, end, ...options },
      tables: ['limbah_padat', 'limbah_ruangan', 'pengangkutan_limbah', 'ruangan'],
    });
  const isOfficerQuestion = OFFICER_INTENTS.has(parsed.intent);
  const periodRecaps = comparisonPeriods
    ? await Promise.all(comparisonPeriods.map(period =>
      loadRecap(period.start, period.end, { ...recapOptions, includePrevious: false })
    ))
    : null;
  const [recap, comparisonRecap, officerInputs] = periodRecaps
    ? [periodRecaps.at(-1), periodRecaps[0], null]
    : await Promise.all([
      loadRecap(parsed.period.start, parsed.period.end, recapOptions),
      isComparisonIntent && parsed.comparisonPeriod
        ? loadRecap(parsed.comparisonPeriod.start, parsed.comparisonPeriod.end, { ...recapOptions, includePrevious: false })
        : null,
      isOfficerQuestion ? fetchOfficers(parsed.period.start, parsed.period.end) : null,
    ]);
  const pendingItems = typeof window === 'undefined'
    ? []
    : getOfflineQueue().filter(item => ['limbah_padat', 'limbah_ruangan', 'pengangkutan_limbah'].includes(item.table));
  const pendingCount = pendingItems.length;
  const answerRecap = isOfficerQuestion && Array.isArray(officerInputs)
    ? { ...recap, officerInputs }
    : recap;
  const availableOfficerInputs = Array.isArray(officerInputs) ? officerInputs : [];
  let answerParsed = parsed;
  if (isOfficerQuestion && parsed.officerName) {
    const roomKey = String(parsed.roomName || '').trim().toLocaleLowerCase('id-ID');
    const scoped = roomKey
      ? availableOfficerInputs.filter(entry => String(entry?.ruangan || '').trim().toLocaleLowerCase('id-ID') === roomKey)
      : availableOfficerInputs;
    const matches = findOfficerMatches(scoped, parsed.officerName);
    if (matches.length !== 1) {
      const names = listOfficerNames(scoped).slice(0, 6);
      const scope = `${parsed.roomName ? ` pada ruangan ${parsed.roomName}` : ''} untuk ${parsed.period.label}`;
      return {
        text: matches.length
          ? `Nama petugas “${parsed.officerName}” cocok dengan beberapa petugas${scope}. Pilih nama yang dimaksud.`
          : `Petugas “${parsed.officerName}” tidak ditemukan${scope}.${names.length ? ' Periksa ejaan nama atau pilih petugas yang tercatat.' : ''}`,
        clarification: true,
        actions: names.map(name => ({
          label: name,
          question: `Rincian input petugas ${name}${parsed.roomName ? ` ruangan ${parsed.roomName}` : ''} ${parsed.period.label}`,
        })),
        understanding: { status: 'clarification', intent: 'Nama petugas', period: parsed.period.label },
      };
    }
    answerParsed = { ...parsed, officerName: matches[0] };
  }
  const answer = buildWasteAnswer(answerParsed, answerRecap, comparisonRecap, periodRecaps);
  if (['room_input_count', 'room_input_comparison'].includes(parsed.intent)) {
    const requestedDates = new Set([parsed.period?.start, parsed.comparisonPeriod?.start].filter(Boolean));
    const pendingRoomCount = pendingItems.filter(item => {
      const itemDate = item.tanggal || item.data?.tanggal || item.payload?.tanggal;
      return item.table === 'limbah_ruangan' && requestedDates.has(itemDate);
    }).length;
    if (pendingRoomCount > 0) {
      const warning = `Terdapat ${pendingRoomCount} perubahan data ruangan pada tanggal yang diperiksa yang belum tersinkron. Jumlah pada jawaban ini hanya berasal dari data server dan dapat berubah setelah sinkronisasi selesai.`;
      answer.warnings = [...(answer.warnings || []), warning];
      answer.text = `${answer.text}\n\nCatatan sinkronisasi\n• ${warning}`;
    }
  }
  return {
    ...answer,
    dataStatus: { fetchedAt: [recap, comparisonRecap, ...(periodRecaps || [])].map(item => item?.queryFetchedAt).filter(Boolean).sort()[0] || new Date().toISOString(), pendingCount, online: typeof navigator === 'undefined' ? true : navigator.onLine },
  };
}
