import AppLayout from '../components/AppLayout';
import { useNavigate } from 'react-router-dom';
import { getCurrentUser } from '../lib/api';
import useRekapData from '../features/rekap/hooks/useRekapData';
import useRekapPrint from '../features/rekap/hooks/useRekapPrint';
import useOfficerInputs from '../features/rekap/hooks/useOfficerInputs';
import RekapSummaryCards from '../components/limbah/rekap/RekapSummaryCards';
import RekapFilter from '../components/limbah/rekap/RekapFilter';
import RekapTable from '../components/limbah/rekap/RekapTable';
import RekapPerRuangan from '../components/limbah/rekap/RekapPerRuangan';
import OfficerInputPanel from '../components/limbah/rekap/OfficerInputPanel';

const tabClass = isActive => `flex flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-xl px-4 py-2.5 text-sm font-bold transition-all md:flex-none ${isActive ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`;

export default function RekapLimbah() {
  const navigate = useNavigate();
  const isAdmin = getCurrentUser()?.role?.toLowerCase() === 'admin';
  const data = useRekapData();
  const { loading, error, loadData, selectedYear, setSelectedYear, selectedMonth, setSelectedMonth, activeTab, setActiveTab, roomMonth, setRoomMonth, roomRows, roomLoading, roomError, loadRoomData, availableYears, tableRows, summary, hasAnomaly } = data;
  const { isPrinting, handlePrint } = useRekapPrint(data);
  const officerInputs = useOfficerInputs({ enabled: isAdmin });
  return (
    <AppLayout title="Rekap Limbah">
      <div className="px-3 pt-4 sm:px-6">
        <button type="button" onClick={() => navigate('/asisten-laporan')} className="flex w-full items-center justify-between rounded-2xl border border-blue-200 bg-linear-to-r from-blue-50 to-cyan-50 p-4 text-left shadow-sm transition hover:shadow-md">
          <span className="flex items-center gap-3"><span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-linear-to-br from-blue-600 to-cyan-500 text-white shadow-md"><i className="fas fa-wand-magic-sparkles" /></span><span><span className="block text-sm font-black text-slate-800">Asisten Laporan</span><span className="block text-xs text-slate-500">Buat laporan terstruktur dari data rekap</span></span></span>
          <i className="fas fa-chevron-right text-blue-500" />
        </button>
      </div>
      <div className="container mx-auto px-4 py-8 max-w-6xl">
        {error && <div role="alert" className="mb-4 rounded-xl bg-amber-50 p-4 text-sm text-amber-800">{error}<button type="button" onClick={loadData} className="ml-3 underline">Coba lagi</button></div>}
        {/* Page Header */}
        <div className="mb-6">
          <h1 className="text-2xl md:text-3xl font-extrabold text-slate-900 tracking-tight">
            Rekap Limbah
          </h1>
          <p className="text-slate-500 text-sm mt-1 font-medium">
            Rekapitulasi timbulan, pengangkutan, dan akumulasi limbah.
          </p>
        </div>

        <div className="mb-6 flex w-full overflow-x-auto rounded-2xl border border-slate-200 bg-slate-100 p-1 md:inline-flex md:w-auto" role="tablist" aria-label="Jenis rekap limbah">
          {[
            { id: 'bulanan', label: 'Rekap Bulanan', icon: 'fas fa-calendar-alt' },
            { id: 'ruangan', label: 'Per Ruangan', icon: 'fas fa-hospital' },
            ...(isAdmin ? [{ id: 'petugas', label: 'Petugas Penginput', icon: 'fas fa-user-check' }] : [])
          ].map(tab => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={tabClass(activeTab === tab.id)}
            >
              <i className={tab.icon} />
              {tab.label}
            </button>
          ))}
        </div>

        {activeTab === 'bulanan' ? (
          <>
            <RekapFilter
              selectedYear={selectedYear}
              setSelectedYear={setSelectedYear}
              selectedMonth={selectedMonth}
              setSelectedMonth={setSelectedMonth}
              availableYears={availableYears}
              onPrint={handlePrint}
              isPrinting={isPrinting}
              printDisabled={loading || Boolean(error)}
            />
            <RekapSummaryCards summary={summary} />
            <RekapTable
              tableRows={tableRows}
              summary={summary}
              hasAnomaly={hasAnomaly}
              loading={loading}
            />
          </>
        ) : activeTab === 'petugas' && isAdmin ? (
          <OfficerInputPanel
            date={officerInputs.date}
            setDate={officerInputs.setDate}
            summary={officerInputs.summary}
            loading={officerInputs.loading}
            error={officerInputs.error}
            onRetry={officerInputs.reload}
          />
        ) : (
          <RekapPerRuangan
            rows={roomRows}
            loading={roomLoading}
            error={roomError}
            selectedYear={selectedYear}
            selectedMonth={roomMonth}
            availableYears={availableYears}
            onYearChange={setSelectedYear}
            onMonthChange={setRoomMonth}
            onRetry={loadRoomData}
          />
        )}
      </div>
    </AppLayout>
  );
}
