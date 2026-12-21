export const PENGANGKUTAN_MONTH_NAMES = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];

const MONTH_PATTERN = /^20\d{2}-(0[1-9]|1[0-2])$/;
const YEAR_PATTERN = /^20\d{2}$/;

/**
 * Menghasilkan rentang tanggal inklusif untuk laporan pengangkutan.
 * Mode "month" memakai periode "YYYY-MM", mode "year" memakai "YYYY".
 */
export function getPengangkutanPeriodRange(mode, period) {
  if (mode === 'year') {
    if (!YEAR_PATTERN.test(String(period || ''))) return null;
    return { start: `${period}-01-01`, end: `${period}-12-31` };
  }

  if (mode === 'month') {
    if (!MONTH_PATTERN.test(String(period || ''))) return null;
    const [year, month] = period.split('-');
    const lastDay = new Date(Number(year), Number(month), 0).getDate();
    return {
      start: `${year}-${month}-01`,
      end: `${year}-${month}-${String(lastDay).padStart(2, '0')}`,
    };
  }

  return null;
}

export function getPengangkutanPeriodLabel(mode, period) {
  if (!getPengangkutanPeriodRange(mode, period)) return '';
  if (mode === 'year') return `Tahun ${period}`;
  const [year, month] = period.split('-');
  return `${PENGANGKUTAN_MONTH_NAMES[Number(month) - 1]} ${year}`;
}
