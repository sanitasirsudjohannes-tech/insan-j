import { Fragment, useState } from 'react';
import {
  EmptyState,
  ErrorState,
  MobileListSkeleton,
  TableRowsSkeleton,
} from '../../ui/DataStates';

const numberFormatter = new Intl.NumberFormat('id-ID', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const formatKg = value => `${numberFormatter.format(Number(value) || 0)} kg`;

const formatDateLabel = value => {
  if (!value) return 'Tanggal belum dipilih';
  return new Date(`${value}T00:00:00+08:00`).toLocaleDateString('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'Asia/Makassar',
  });
};

const formatTime = value => {
  if (!value) return '—';
  return new Date(value).toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Makassar',
  }) + ' WITA';
};

const roomLabel = record => (
  record.ruangan || (record.jenis === 'Limbah Padat' ? 'Input manual harian' : 'Ruangan tidak tercantum')
);

function SummaryCard({ label, value, tone = 'text-slate-900', icon }) {
  return (
    <div className="rounded-2xl border border-slate-100 bg-white p-3 shadow-sm">
      <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
        {icon && <i className={`${icon} text-slate-300`} aria-hidden="true" />}
        {label}
      </p>
      <p className={`mt-1 text-base font-black ${tone}`}>{value}</p>
    </div>
  );
}

function OfficerDetails({ officer }) {
  return (
    <div className="rounded-2xl border border-blue-100 bg-blue-50/60 p-3">
      <p className="mb-2 flex items-center gap-2 text-xs font-bold text-blue-800">
        <i className="fas fa-list" aria-hidden="true" />
        Rincian catatan
      </p>
      <ul className="space-y-1.5">
        {officer.records.map((record, index) => (
          <li
            key={`${record.table}-${index}`}
            className="flex flex-col gap-1 rounded-xl bg-white px-3 py-2 text-xs shadow-xs sm:flex-row sm:items-center sm:justify-between"
          >
            <span className="flex min-w-0 flex-wrap items-center gap-1.5">
              <span className="font-bold text-slate-800">{roomLabel(record)}</span>
              <span className="rounded-full bg-slate-100 px-1.5 py-px text-[10px] font-semibold text-slate-600">
                {record.jenis}
              </span>
              {record.isOffline && (
                <span className="rounded-full bg-amber-200 px-1.5 py-px text-[10px] font-bold text-amber-900">
                  Draft offline
                </span>
              )}
            </span>
            <span className="flex shrink-0 items-center gap-3 text-slate-600">
              <span className="font-bold text-slate-800">{formatKg(record.totalKg)}</span>
              <span className="text-[11px] text-slate-500">{formatTime(record.waktuInput)}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function OfficerInputPanel({
  date,
  setDate,
  summary,
  loading,
  error,
  onRetry,
}) {
  const [expandedKey, setExpandedKey] = useState(null);
  const officers = summary?.officers || [];
  const toggleOfficer = key => setExpandedKey(current => (current === key ? null : key));

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm md:p-5">
        <div className="grid gap-3 md:grid-cols-[1fr_auto] md:items-end">
          <label className="text-xs font-bold uppercase tracking-wider text-slate-600">
            Tanggal input
            <input
              type="date"
              value={date}
              max="2100-12-31"
              onChange={event => {
                setExpandedKey(null);
                setDate(event.target.value);
              }}
              className="mt-1 block w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-semibold text-slate-800 outline-none focus:ring-2 focus:ring-blue-500"
            />
          </label>
          <button
            type="button"
            onClick={onRetry}
            disabled={loading}
            className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <i className={`fas ${loading ? 'fa-spinner fa-spin' : 'fa-sync-alt'}`} aria-hidden="true" />
            Muat ulang
          </button>
        </div>
        <p className="mt-3 text-xs font-medium text-slate-500">{formatDateLabel(date)}</p>
      </div>

      <div className="grid grid-cols-3 gap-3">
        <SummaryCard label="Petugas" value={summary?.officerCount ?? 0} icon="fas fa-users" />
        <SummaryCard label="Catatan" value={summary?.totalRecords ?? 0} icon="fas fa-clipboard-list" />
        <SummaryCard label="Total" value={formatKg(summary?.totalKg)} tone="text-blue-700" icon="fas fa-weight-hanging" />
      </div>

      {(summary?.missingOfficerCount || 0) > 0 && (
        <div className="flex items-start gap-3 rounded-xl border-l-4 border-amber-500 bg-amber-50 p-4 text-amber-800 shadow-sm">
          <i className="fas fa-exclamation-triangle mt-0.5 shrink-0 text-lg text-amber-500" aria-hidden="true" />
          <p className="text-xs font-semibold">
            {summary.missingOfficerCount} catatan pada tanggal ini tidak memiliki nama petugas.
            Lengkapi data agar penginput dapat ditelusuri.
          </p>
        </div>
      )}

      {error ? (
        <ErrorState title="Data petugas gagal dimuat" description={error} onRetry={onRetry} />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm">
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-xs">
              <thead className="border-b bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-3 py-3 text-left">No.</th>
                  <th className="px-3 py-3 text-left">Petugas</th>
                  <th className="px-3 py-3 text-left">Sumber</th>
                  <th className="px-3 py-3 text-right">Catatan</th>
                  <th className="px-3 py-3 text-right">Ruangan</th>
                  <th className="px-3 py-3 text-right">Total</th>
                  <th className="px-3 py-3 text-right">Input terakhir</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <TableRowsSkeleton columns={7} rows={5} />
                ) : officers.map((officer, index) => (
                  <Fragment key={officer.key}>
                    <tr className={officer.missing ? 'bg-amber-50/50 hover:bg-amber-50' : 'hover:bg-blue-50/40'}>
                      <td className="px-3 py-3 text-slate-400">{index + 1}</td>
                      <td className="px-3 py-3">
                        <button
                          type="button"
                          onClick={() => toggleOfficer(officer.key)}
                          className="flex w-full items-center justify-between gap-2 text-left"
                          aria-expanded={expandedKey === officer.key}
                        >
                          <span className="flex items-center gap-2 font-bold text-slate-800">
                            <i
                              className={`fas ${officer.missing ? 'fa-user-slash text-amber-500' : 'fa-user-check text-emerald-600'}`}
                              aria-hidden="true"
                            />
                            {officer.name}
                          </span>
                          <i className={`fas fa-chevron-down text-[10px] text-blue-500 transition-transform ${expandedKey === officer.key ? 'rotate-180' : ''}`} />
                        </button>
                      </td>
                      <td className="px-3 py-3 text-slate-600">{officer.sources.join(', ') || '—'}</td>
                      <td className="px-3 py-3 text-right font-semibold text-slate-700">{officer.recordCount}</td>
                      <td className="px-3 py-3 text-right font-semibold text-slate-700">{officer.roomCount}</td>
                      <td className="px-3 py-3 text-right font-black text-slate-900">{formatKg(officer.totalKg)}</td>
                      <td className="px-3 py-3 text-right text-slate-600">{formatTime(officer.lastInputAt)}</td>
                    </tr>
                    {expandedKey === officer.key && (
                      <tr>
                        <td colSpan="7" className="bg-slate-50 px-4 py-3">
                          <OfficerDetails officer={officer} />
                        </td>
                      </tr>
                    )}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>

          <div className="divide-y divide-slate-100 md:hidden">
            {loading ? (
              <MobileListSkeleton rows={5} />
            ) : officers.map(officer => (
              <article key={officer.key} className={`p-4 ${officer.missing ? 'bg-amber-50/50' : ''}`}>
                <button
                  type="button"
                  onClick={() => toggleOfficer(officer.key)}
                  className="mb-2 flex w-full items-center justify-between gap-3 text-left"
                  aria-expanded={expandedKey === officer.key}
                >
                  <span className="flex min-w-0 items-center gap-2 font-black text-slate-800">
                    <i
                      className={`fas ${officer.missing ? 'fa-user-slash text-amber-500' : 'fa-user-check text-emerald-600'}`}
                      aria-hidden="true"
                    />
                    <span className="truncate">{officer.name}</span>
                  </span>
                  <span className="flex shrink-0 items-center gap-2 rounded-full bg-blue-100 px-2.5 py-1 text-xs font-black text-blue-700">
                    {formatKg(officer.totalKg)}
                    <i className={`fas fa-chevron-down text-[9px] transition-transform ${expandedKey === officer.key ? 'rotate-180' : ''}`} />
                  </span>
                </button>
                <div className="grid grid-cols-3 gap-2 text-[10px]">
                  <div>
                    <span className="block text-slate-400">Catatan</span>
                    <strong className="text-slate-700">{officer.recordCount}</strong>
                  </div>
                  <div>
                    <span className="block text-slate-400">Ruangan</span>
                    <strong className="text-slate-700">{officer.roomCount}</strong>
                  </div>
                  <div>
                    <span className="block text-slate-400">Input terakhir</span>
                    <strong className="text-slate-700">{formatTime(officer.lastInputAt)}</strong>
                  </div>
                </div>
                <p className="mt-2 text-[10px] font-semibold text-slate-500">{officer.sources.join(', ') || '—'}</p>
                {expandedKey === officer.key && (
                  <div className="mt-3">
                    <OfficerDetails officer={officer} />
                  </div>
                )}
              </article>
            ))}
          </div>

          {!loading && officers.length === 0 && (
            <EmptyState
              title="Belum ada catatan limbah"
              description={`Tidak ada data limbah ruangan, padat, atau anorganik pada ${formatDateLabel(date)}.`}
              icon="fas fa-user-clock"
            />
          )}
        </div>
      )}
    </div>
  );
}
