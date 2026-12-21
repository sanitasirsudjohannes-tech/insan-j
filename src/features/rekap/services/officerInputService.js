import { supabase } from '../../../lib/supabase';
import {
  getCachedServerRows,
  getOfflineDeletedIds,
  getUnsyncedItemsForTable,
} from '../../../lib/offlineStorage';
import {
  OFFICER_SOURCES,
  normalizeOfficerInput,
} from '../domain/officerInputSummary';

const selectColumns = source => [
  'id',
  'tanggal',
  ...(source.roomField ? ['ruangan'] : []),
  'petugas',
  'waktu_input',
  ...source.kgFields,
].join(', ');

async function fetchSourceRows(source, start, end) {
  const unsynced = getUnsyncedItemsForTable(source.table);
  const deletedIds = new Set(getOfflineDeletedIds(source.table));
  const hiddenIds = new Set([
    ...unsynced
      .filter(item => item.offlineAction === 'update' && !String(item.id).startsWith('off_'))
      .map(item => String(item.id)),
    ...deletedIds,
  ]);

  const inRange = date => date >= start && date <= end;
  const unsyncedForRange = unsynced.filter(item => inRange(item.tanggal));
  const online = typeof navigator === 'undefined' || navigator.onLine;
  let dbRows = [];

  try {
    if (!online) throw new Error('Perangkat sedang offline.');
    const { data, error } = await supabase
      .from(source.table)
      .select(selectColumns(source))
      .gte('tanggal', start)
      .lte('tanggal', end)
      .order('tanggal', { ascending: true });

    if (error) throw error;
    dbRows = data || [];
  } catch (error) {
    if (online) throw error;
    dbRows = getCachedServerRows(source.table).filter(row => inRange(row.tanggal));
  }

  const serverRows = dbRows.filter(row => (
    !hiddenIds.has(String(row.id)) && !deletedIds.has(String(row.id))
  ));

  return [...unsyncedForRange, ...serverRows].map(row => normalizeOfficerInput(row, source));
}

/**
 * Mengambil catatan limbah pada rentang tanggal dari semua sumber input,
 * termasuk antrean offline dan cache offline.
 */
export async function fetchWasteInputsByRange(start, end) {
  const results = await Promise.all(
    OFFICER_SOURCES.map(source => fetchSourceRows(source, start, end))
  );
  return results.flat();
}

/**
 * Mengambil catatan limbah pada satu tanggal dari semua sumber input,
 * termasuk antrean offline dan cache offline.
 */
export async function fetchWasteInputsByDate(date) {
  return fetchWasteInputsByRange(date, date);
}
