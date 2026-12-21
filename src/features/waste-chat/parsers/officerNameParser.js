import { resolveKnownRoom } from './roomNameResolver.js';

const NAME_STOPWORDS = new Set([
  'yang', 'yg', 'apa', 'saja', 'siapa', 'mana', 'berapa', 'jumlah', 'banyak', 'banyaknya',
  'paling', 'terbanyak', 'terakhir', 'ini', 'itu', 'tersebut', 'pada', 'di', 'dari', 'untuk',
  'dengan', 'dan', 'atau', 'input', 'menginput', 'mengisi', 'mencatat', 'catatan', 'ruangan',
  'ruang', 'unit', 'bangsal', 'tanggal', 'tgl', 'hari', 'bulan', 'tahun', 'kemarin', 'semua',
  'seluruh', 'oleh', 'petugas', 'petugasnya', 'sumber', 'jenis', 'kg', 'kilogram', 'total',
  'rincian', 'riwayat', 'data', 'adakah', 'apakah', 'sudah', 'pernah', 'belum', 'tidak',
  'bukan', 'baru', 'lain', 'lainnya', 'tercatat', 'mengisi', 'melakukan', 'pencatatan',
  'januari', 'februari', 'maret', 'april', 'mei', 'juni', 'juli', 'agustus', 'september',
  'oktober', 'november', 'desember',
]);

const NAME_WORD = /^[A-Za-zÀ-ÿ][A-Za-zÀ-ÿ.'’-]*$/;

function cleanWord(value) {
  return String(value || '').replace(/[.,!?;:]+$/g, '');
}

/**
 * Mengambil nama petugas dari frasa "petugas <Nama>" atau "oleh <Nama>".
 * Kata umum dan nama ruangan resmi tidak dianggap nama petugas.
 */
export function extractOfficerName(text, knownRooms = []) {
  const match = String(text || '').match(/\b(?:petugas(?:nya)?|oleh)\s+(.+)$/i);
  if (!match) return null;

  const words = [];
  for (const rawWord of match[1].split(/\s+/)) {
    const word = cleanWord(rawWord);
    if (!word || !NAME_WORD.test(word)) break;
    if (NAME_STOPWORDS.has(word.toLocaleLowerCase('id-ID'))) break;
    words.push(word);
    if (words.length >= 3) break;
  }

  const candidate = words.join(' ').trim();
  if (!candidate) return null;
  if (resolveKnownRoom(candidate, knownRooms)) return null;
  return candidate;
}
