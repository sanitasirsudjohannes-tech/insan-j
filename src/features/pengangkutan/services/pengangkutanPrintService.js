import { getSetting } from '../../../lib/api';
import { printViaHiddenIframe } from '../../../lib/printHelpers';
import { buildPengangkutanPrintHTML } from '../../../components/limbah/pengangkutan/pengangkutanPrintTemplate';
import { fetchPengangkutanForReport } from './pengangkutanService';

export async function printPengangkutanReport({ mode, period, frameRef }) {
  const rows = await fetchPengangkutanForReport({ mode, period });
  if (!rows.length) return { empty: true, printed: false };

  const kepalaUnit = await getSetting('kepala_unit_sanitasi', null);
  const html = buildPengangkutanPrintHTML(rows, { mode, period, kepalaUnit });
  const printed = await printViaHiddenIframe(html, frameRef);
  return { empty: false, printed };
}
