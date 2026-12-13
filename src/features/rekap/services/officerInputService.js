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

async function fetchSourceRows(source, date) {
  const unsynced = getUnsyncedItemsForTable(source.table);
  const deletedIds = new Set(getOfflineDeletedIds(source.table));
  const hiddenIds = new Set([
    ...unsynced
      .filter(item => item.offlineAction === 'update' && !String(item.id).startsWith('off_'))
      .map(item => String(item.id)),
    ...deletedIds,
  ]);

  const unsyncedForDate = unsynced.filter(item => item.tanggal === date);
  let dbRows = [];

  try {
    if (!navigator.onLine) throw new Error('Perangkat sedang offline.');
    const { data, error } = await supabase
      .from(source.table)
      .select(selectColumns(source))
      .eq('tanggal', date);

    if (error) throw error;
    dbRows = data || [];
  } catch (error) {
    if (navigator.onLine) throw error;
    dbRows = getCachedServerRows(source.table).filter(row => row.tanggal === date);
  }

  const serverRows = dbRows.filter(row => (
    !hiddenIds.has(String(row.id)) && !deletedIds.has(String(row.id))
  ));

  return [...unsyncedForDate, ...serverRows].map(row => normalizeOfficerInput(row, source));
}

/**
 * Mengambil catatan limbah pada satu tanggal dari semua sumber input,
 * termasuk antrean offline dan cache offline.
 */
export async function fetchWasteInputsByDate(date) {
  const results = await Promise.all(
    OFFICER_SOURCES.map(source => fetchSourceRows(source, date))
  );
  return results.flat();
}
