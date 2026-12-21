import { escapeHTML } from '../../../lib/html.js';
import { buildKepalaUnitSignatureHTML } from '../../../lib/printHelpers.js';
import {
  getPengangkutanPeriodLabel,
  getPengangkutanPeriodRange,
  PENGANGKUTAN_MONTH_NAMES,
} from '../../../lib/limbah/pengangkutanPeriod.js';

const formatDate = (value) => {
  const parts = String(value || '').slice(0, 10).split('-');
  if (parts.length !== 3 || parts.some(part => !part)) return '-';
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
};

const toKg = (value) => {
  const parsed = parseFloat(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

const formatKg = (value) => value.toFixed(2);

const renderRow = (item, index) => {
  const amount = toKg(item.jumlah_kg);
  return `<tr>
    <td class="center">${index + 1}</td>
    <td class="center nowrap">${formatDate(item.tanggal)}</td>
    <td class="number">${formatKg(amount)}</td>
    <td class="text">${escapeHTML(item.keterangan || '-')}</td>
    <td class="text">${escapeHTML(item.petugas || '-')}</td>
  </tr>`;
};

const getMonthHeading = (monthKey) => {
  const [year, month] = String(monthKey || '').split('-');
  const monthName = PENGANGKUTAN_MONTH_NAMES[parseInt(month, 10) - 1];
  return monthName ? `${monthName} ${year}` : 'Periode Tidak Dikenal';
};

/**
 * Membuat HTML siap cetak untuk laporan pengangkutan.
 * Mode tahunan menampilkan rincian per bulan beserta subtotal dan total setahun.
 */
export function buildPengangkutanPrintHTML(printData, { mode = 'month', period, kepalaUnit = null, printedDate = new Date() } = {}) {
  const range = getPengangkutanPeriodRange(mode, period);
  if (!range) throw new Error('Periode laporan pengangkutan tidak valid.');

  const rows = Array.isArray(printData) ? printData : [];
  const periodLabel = getPengangkutanPeriodLabel(mode, period);
  const printedDateText = printedDate instanceof Date
    ? printedDate.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })
    : String(printedDate || '');

  let bodyRows = '';
  let grandTotal = 0;

  if (mode === 'year') {
    const groups = new Map();
    rows.forEach((item, index) => {
      const key = String(item.tanggal || '').slice(0, 7);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push({ item, index });
    });

    groups.forEach((entries, key) => {
      const monthLabel = getMonthHeading(key);
      const subtotal = entries.reduce((sum, entry) => sum + toKg(entry.item.jumlah_kg), 0);
      grandTotal += subtotal;
      bodyRows += `<tr class="month-heading"><td colspan="5">${escapeHTML(monthLabel)}</td></tr>`;
      bodyRows += entries.map(entry => renderRow(entry.item, entry.index)).join('');
      bodyRows += `<tr class="subtotal">
        <td colspan="2" class="center">Subtotal ${escapeHTML(monthLabel)}</td>
        <td class="number">${formatKg(subtotal)}</td>
        <td colspan="2"></td>
      </tr>`;
    });
  } else {
    grandTotal = rows.reduce((sum, item) => sum + toKg(item.jumlah_kg), 0);
    bodyRows = rows.map(renderRow).join('');
  }

  const totalLabel = mode === 'year'
    ? `TOTAL TAHUN ${period}`
    : `TOTAL BULAN ${periodLabel.toUpperCase()}`;

  return `<!DOCTYPE html><html lang="id"><head><meta charset="UTF-8"><title>Laporan Pengangkutan Limbah - ${escapeHTML(periodLabel)}</title>
<style>
*{box-sizing:border-box}html,body{margin:0;padding:0;background:#fff;color:#000;font-family:Arial,Helvetica,sans-serif}
body{padding:20px}.header{text-align:center;margin-bottom:20px}.header h2{margin:0;font-size:20px;line-height:1.4}
.header h3{margin:4px 0 0;font-size:14px}.header p{margin:5px 0 0;font-size:13px}
table{width:100%;border-collapse:collapse;margin-top:20px}th,td{border:1px solid #000;padding:7px;font-size:12px;vertical-align:top}
th{background:#f2f2f2;text-align:center;font-weight:bold}.center{text-align:center}.number{text-align:right;white-space:nowrap}
.nowrap{white-space:nowrap}.text{word-break:break-word}.bold{font-weight:bold}
.month-heading td{background:#e5e7eb;font-weight:bold}.subtotal td{background:#f3f4f6;font-weight:bold}
.totals{font-weight:bold;background:#d9d9d9}.signature{margin-top:50px;display:flex;justify-content:flex-end;page-break-inside:avoid}
.signature-box{width:240px;text-align:center;font-size:13px}.signature-space{height:70px}
@media print{@page{size:A4 portrait;margin:10mm}body{-webkit-print-color-adjust:exact;print-color-adjust:exact;padding:0}
table{page-break-inside:auto}tr{page-break-inside:avoid}thead{display:table-header-group}tfoot{display:table-row-group}}
</style></head><body>
<div class="header">
  <h2>LAPORAN PENGANGKUTAN LIMBAH MEDIS PADAT</h2>
  <h3>RSUD Prof. Dr. W.Z. Johannes Kupang</h3>
  <p>Periode: ${escapeHTML(periodLabel)}</p>
</div>
<table>
  <thead>
    <tr>
      <th style="width:40px">No.</th>
      <th style="width:95px">Tanggal</th>
      <th style="width:120px">Jumlah Diangkut (Kg)</th>
      <th>Keterangan</th>
      <th style="width:130px">Petugas</th>
    </tr>
  </thead>
  <tbody>${bodyRows || '<tr><td colspan="5" class="center">Tidak ada data pada periode ini.</td></tr>'}</tbody>
  <tfoot>
    <tr class="totals">
      <td colspan="2" class="center">${escapeHTML(totalLabel)}</td>
      <td class="number">${formatKg(grandTotal)}</td>
      <td colspan="2"></td>
    </tr>
  </tfoot>
</table>
<div class="signature"><div class="signature-box">
  <p>Kupang, ${escapeHTML(printedDateText)}</p>
  ${buildKepalaUnitSignatureHTML(kepalaUnit)}
</div></div>
</body></html>`;
}
