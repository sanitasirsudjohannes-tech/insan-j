import { useCallback, useEffect, useRef, useState } from 'react';
import { getLocalDateString } from '../../../lib/localDate';
import { fetchWasteInputsByDate } from '../services/officerInputService';
import { summarizeOfficerInputs } from '../domain/officerInputSummary';

const EMPTY_SUMMARY = summarizeOfficerInputs([]);

export default function useOfficerInputs({ enabled = true } = {}) {
  const [date, setDate] = useState(getLocalDateString);
  const [summary, setSummary] = useState(EMPTY_SUMMARY);
  const [loading, setLoading] = useState(enabled);
  const [error, setError] = useState('');
  const loadIdRef = useRef(0);

  const loadData = useCallback(async () => {
    if (!enabled) {
      setSummary(EMPTY_SUMMARY);
      setLoading(false);
      setError('');
      return;
    }

    const currentLoadId = ++loadIdRef.current;
    setLoading(true);
    setError('');

    try {
      const records = await fetchWasteInputsByDate(date);
      if (currentLoadId !== loadIdRef.current) return;
      setSummary(summarizeOfficerInputs(records));
    } catch (err) {
      if (currentLoadId !== loadIdRef.current) return;
      setSummary(EMPTY_SUMMARY);
      setError(err?.message || 'Data petugas tidak dapat dimuat.');
    } finally {
      if (currentLoadId === loadIdRef.current) setLoading(false);
    }
  }, [date, enabled]);

  useEffect(() => {
    if (!enabled) return undefined;
    loadData();

    let refreshTimer;
    const handleChange = event => {
      if (event.syncInProgress) return;
      const changedTables = event.changedTables || event.detail?.changedTables;
      const relevantTables = new Set(['limbah_ruangan', 'limbah_padat', 'limbah_anorganik']);
      if (changedTables?.length && !changedTables.some(table => relevantTables.has(table))) {
        return;
      }
      window.clearTimeout(refreshTimer);
      refreshTimer = window.setTimeout(loadData, 180);
    };

    window.addEventListener('offline-queue-changed', handleChange);
    window.addEventListener('offline-sync-finished', handleChange);
    window.addEventListener('insan-j-data-changed', handleChange);
    window.addEventListener('online', handleChange);

    return () => {
      loadIdRef.current += 1;
      window.clearTimeout(refreshTimer);
      window.removeEventListener('offline-queue-changed', handleChange);
      window.removeEventListener('offline-sync-finished', handleChange);
      window.removeEventListener('insan-j-data-changed', handleChange);
      window.removeEventListener('online', handleChange);
    };
  }, [enabled, loadData]);

  return { date, setDate, summary, loading, error, reload: loadData };
}
