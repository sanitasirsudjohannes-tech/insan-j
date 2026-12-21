import { useRef, useState } from 'react';
import { getLocalDateString, getLocalMonthString } from '../../../lib/localDate';
import { getPengangkutanPeriodRange } from '../../../lib/limbah/pengangkutanPeriod';

const CONFIRM_COLOR = '#ea580c';

export default function usePengangkutanPrint({ alert, filterMonth = '' }) {
  const [isPrinting, setIsPrinting] = useState(false);
  const frameRef = useRef(null);

  const handlePrint = async () => {
    const defaultMonth = filterMonth || getLocalMonthString();
    const defaultYear = defaultMonth.slice(0, 4) || getLocalDateString().slice(0, 4);

    const { value: selection } = await alert.fire({
      title: 'Cetak Laporan Pengangkutan',
      html: `
        <div class="text-left mt-3">
          <div class="flex gap-2 mb-4">
            <label class="flex-1 flex items-center justify-center gap-2 border border-gray-300 rounded-xl px-3 py-2 cursor-pointer text-sm font-semibold text-gray-700">
              <input id="pengangkutan-print-mode-month" type="radio" name="pengangkutan-print-mode" value="month" checked />
              Bulanan
            </label>
            <label class="flex-1 flex items-center justify-center gap-2 border border-gray-300 rounded-xl px-3 py-2 cursor-pointer text-sm font-semibold text-gray-700">
              <input id="pengangkutan-print-mode-year" type="radio" name="pengangkutan-print-mode" value="year" />
              Tahunan
            </label>
          </div>
          <div id="pengangkutan-print-month-wrap">
            <label class="block text-sm font-bold text-gray-700 mb-1.5">Bulan & Tahun</label>
            <input id="pengangkutan-print-month" type="month" class="w-full border border-gray-300 rounded-xl px-4 py-3 focus:ring-2 focus:ring-orange-500 outline-none text-sm bg-gray-50" value="${defaultMonth}" />
          </div>
          <div id="pengangkutan-print-year-wrap" style="display:none">
            <label class="block text-sm font-bold text-gray-700 mb-1.5">Tahun</label>
            <input id="pengangkutan-print-year" type="number" min="2000" max="2099" step="1" class="w-full border border-gray-300 rounded-xl px-4 py-3 focus:ring-2 focus:ring-orange-500 outline-none text-sm bg-gray-50" value="${defaultYear}" />
          </div>
        </div>
      `,
      focusConfirm: false,
      showCancelButton: true,
      confirmButtonText: '<i class="fas fa-print mr-2"></i>Cetak',
      cancelButtonText: 'Batal',
      confirmButtonColor: CONFIRM_COLOR,
      didOpen: () => {
        const monthInput = document.getElementById('pengangkutan-print-mode-month');
        const yearInput = document.getElementById('pengangkutan-print-mode-year');
        const monthWrap = document.getElementById('pengangkutan-print-month-wrap');
        const yearWrap = document.getElementById('pengangkutan-print-year-wrap');
        const syncMode = () => {
          const isYear = yearInput.checked;
          monthWrap.style.display = isYear ? 'none' : '';
          yearWrap.style.display = isYear ? '' : 'none';
        };
        monthInput.addEventListener('change', syncMode);
        yearInput.addEventListener('change', syncMode);
      },
      preConfirm: () => {
        const mode = document.querySelector('input[name="pengangkutan-print-mode"]:checked')?.value || 'month';
        const period = mode === 'year'
          ? (document.getElementById('pengangkutan-print-year')?.value || '').trim()
          : (document.getElementById('pengangkutan-print-month')?.value || '');
        if (!getPengangkutanPeriodRange(mode, period)) {
          alert.showValidationMessage('Pilih periode yang valid.');
          return false;
        }
        return { mode, period };
      },
    });

    if (!selection) return;

    setIsPrinting(true);
    alert.fire({
      title: 'Menyiapkan Laporan...',
      text: 'Mohon tunggu sebentar',
      allowOutsideClick: false,
      allowEscapeKey: false,
      didOpen: () => alert.showLoading(),
    });

    try {
      const { printPengangkutanReport } = await import('../services/pengangkutanPrintService');
      const result = await printPengangkutanReport({ ...selection, frameRef });
      if (result.empty) {
        alert.fire({
          icon: 'info',
          title: 'Tidak Ada Data',
          text: 'Tidak ada data pengangkutan untuk periode yang dipilih.',
          confirmButtonColor: CONFIRM_COLOR,
        });
        return;
      }
      if (!result.printed) throw new Error('Dialog cetak gagal dibuka.');
      alert.close();
    } catch (err) {
      console.error('Gagal mencetak laporan pengangkutan:', err);
      alert.fire({
        icon: 'error',
        title: 'Gagal Cetak',
        text: err.message || 'Terjadi kesalahan saat memproses cetak laporan.',
        confirmButtonColor: '#dc2626',
      });
    } finally {
      setIsPrinting(false);
    }
  };

  return { isPrinting, handlePrint };
}
