import React, { useCallback, useEffect, useState } from 'react';
import { BookOpenCheck, Save, Printer, CheckCircle2, History } from 'lucide-react';
import type { BunkSettings, DailyAccountSummary, DsrRecord } from '@shared/types';
import { api } from '@/lib/api';
import { formatDateDisplay, formatLitres, formatNum } from '@/lib/format';

interface DsrViewProps {
  date: string;
  dailySummary: DailyAccountSummary;
  settings: BunkSettings;
  onSelectDate: (date: string) => void;
  onToast: (msg: string, tone?: 'success' | 'error') => void;
}

export const DsrView: React.FC<DsrViewProps> = ({
  date,
  dailySummary,
  settings,
  onSelectDate,
  onToast,
}) => {
  const [record, setRecord] = useState<DsrRecord>({
    date,
    msOpeningStock: 0,
    msLoadReceived: 0,
    msInvoiceNo: '',
    msTtNumber: '',
    msTestingLitres: 0,
    msActualDipStock: 0,
    hsdOpeningStock: 0,
    hsdLoadReceived: 0,
    hsdInvoiceNo: '',
    hsdTtNumber: '',
    hsdTestingLitres: 0,
    hsdActualDipStock: 0,
    remarks: '',
  });
  const [exists, setExists] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(false);
  const [history, setHistory] = useState<
    Array<DsrRecord & { msMeterSales: number; hsdMeterSales: number }>
  >([]);

  const load = useCallback(() => {
    setLoading(true);
    Promise.all([api.getDsr(date), api.listDsrHistory(30)])
      .then(([res, hist]) => {
        setRecord(res.record);
        setExists(res.exists);
        setDirty(false);
        setHistory(hist.rows);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [date]);

  useEffect(() => {
    load();
  }, [load]);

  const setField = <K extends keyof DsrRecord>(field: K, value: DsrRecord[K]) => {
    setRecord((prev) => ({ ...prev, date, [field]: value }));
    setDirty(true);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await api.saveDsr(date, { ...record, date });
      setRecord(res.record);
      setExists(true);
      setDirty(false);
      onToast(`DSR saved for ${date}`);
      api.listDsrHistory(30).then((h) => setHistory(h.rows)).catch(() => {});
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to save DSR', 'error');
    } finally {
      setSaving(false);
    }
  };

  // Auto calculations (synced live with today's MS & HSD nozzle sales!)
  const msTotalStock = Number((record.msOpeningStock + record.msLoadReceived).toFixed(2));
  const msNetSales = Number(
    Math.max(0, dailySummary.totalMsLitres - record.msTestingLitres).toFixed(2)
  );
  const msBookClosing = Number((msTotalStock - msNetSales).toFixed(2));
  const msVariation = Number((record.msActualDipStock - msBookClosing).toFixed(2));

  const hsdTotalStock = Number((record.hsdOpeningStock + record.hsdLoadReceived).toFixed(2));
  const hsdNetSales = Number(
    Math.max(0, dailySummary.totalHsdLitres - record.hsdTestingLitres).toFixed(2)
  );
  const hsdBookClosing = Number((hsdTotalStock - hsdNetSales).toFixed(2));
  const hsdVariation = Number((record.hsdActualDipStock - hsdBookClosing).toFixed(2));

  return (
    <div className="space-y-6">
      <div className="print-container bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        {/* Header */}
        <div className="px-5 sm:px-6 py-4 bg-gradient-to-r from-[#0B192C] to-[#12304D] text-white flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/20 text-emerald-300 flex items-center justify-center">
              <BookOpenCheck className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base sm:text-lg font-extrabold">
                  DSR – Daily Stock Register
                </h2>
                {exists && !dirty && (
                  <span className="no-print inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[11px] font-bold">
                    <CheckCircle2 className="w-3 h-3" /> Saved
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-300">
                {settings.bunkName} · {formatDateDisplay(date)} · Auto-synced with MS 1–4 &amp; HSD 1–4 meter sales
              </p>
            </div>
          </div>

          <div className="no-print flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold border border-white/15 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" /> Print DSR
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs sm:text-sm font-bold cursor-pointer disabled:opacity-60"
            >
              <Save className="w-4 h-4" />
              {saving ? 'Saving...' : dirty ? 'Save DSR' : 'Save'}
            </button>
          </div>
        </div>

        {loading ? (
          <div className="p-10 text-center text-sm text-slate-400">Loading DSR...</div>
        ) : (
          <div className="p-5 sm:p-6 space-y-6">
            {/* Two-Column MS & HSD Stock Register */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* MS (Petrol) DSR Column */}
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/20 p-5 space-y-4">
                <div className="flex items-center justify-between border-b border-emerald-200 pb-2.5">
                  <h3 className="text-sm font-extrabold uppercase tracking-wider text-emerald-900">
                    MS (Petrol) Stock Register
                  </h3>
                  <span className="text-xs font-mono-num font-bold text-emerald-700">
                    Meter Sales: {formatLitres(dailySummary.totalMsLitres)}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <DsrNumField
                    label="Opening Stock (L)"
                    value={record.msOpeningStock}
                    onChange={(v) => setField('msOpeningStock', v)}
                  />
                  <DsrNumField
                    label="Load Received (L)"
                    value={record.msLoadReceived}
                    onChange={(v) => setField('msLoadReceived', v)}
                  />
                  <DsrTextField
                    label="Invoice Number"
                    value={record.msInvoiceNo}
                    placeholder="INV-MS-001"
                    onChange={(v) => setField('msInvoiceNo', v)}
                  />
                  <DsrTextField
                    label="TT / Tanker No."
                    value={record.msTtNumber}
                    placeholder="KA-01-TT-4421"
                    onChange={(v) => setField('msTtNumber', v)}
                  />
                  <DsrNumField
                    label="Pump Testing (L)"
                    value={record.msTestingLitres}
                    onChange={(v) => setField('msTestingLitres', v)}
                  />
                  <DsrNumField
                    label="Actual Dip Stock (L)"
                    value={record.msActualDipStock}
                    highlight
                    onChange={(v) => setField('msActualDipStock', v)}
                  />
                </div>

                <div className="rounded-xl bg-white border border-emerald-200 divide-y divide-slate-100 text-xs sm:text-sm">
                  <StatLine label="Total Stock (Opening + Load)" value={formatLitres(msTotalStock)} />
                  <StatLine label="Net Sales (Meter − Testing)" value={formatLitres(msNetSales)} />
                  <StatLine label="Book Closing Stock" value={formatLitres(msBookClosing)} bold />
                  <StatLine
                    label="Daily Variation (Dip − Book)"
                    value={`${msVariation >= 0 ? '+' : ''}${formatLitres(msVariation)}`}
                    bold
                    tone={msVariation < -5 ? 'danger' : msVariation > 5 ? 'warn' : 'ok'}
                  />
                </div>
              </div>

              {/* HSD (Diesel) DSR Column */}
              <div className="rounded-2xl border border-slate-200 bg-slate-50/50 p-5 space-y-4">
                <div className="flex items-center justify-between border-b border-slate-200 pb-2.5">
                  <h3 className="text-sm font-extrabold uppercase tracking-wider text-slate-900">
                    HSD (Diesel) Stock Register
                  </h3>
                  <span className="text-xs font-mono-num font-bold text-sky-800">
                    Meter Sales: {formatLitres(dailySummary.totalHsdLitres)}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <DsrNumField
                    label="Opening Stock (L)"
                    value={record.hsdOpeningStock}
                    onChange={(v) => setField('hsdOpeningStock', v)}
                  />
                  <DsrNumField
                    label="Load Received (L)"
                    value={record.hsdLoadReceived}
                    onChange={(v) => setField('hsdLoadReceived', v)}
                  />
                  <DsrTextField
                    label="Invoice Number"
                    value={record.hsdInvoiceNo}
                    placeholder="INV-HSD-001"
                    onChange={(v) => setField('hsdInvoiceNo', v)}
                  />
                  <DsrTextField
                    label="TT / Tanker No."
                    value={record.hsdTtNumber}
                    placeholder="KA-01-TT-8812"
                    onChange={(v) => setField('hsdTtNumber', v)}
                  />
                  <DsrNumField
                    label="Pump Testing (L)"
                    value={record.hsdTestingLitres}
                    onChange={(v) => setField('hsdTestingLitres', v)}
                  />
                  <DsrNumField
                    label="Actual Dip Stock (L)"
                    value={record.hsdActualDipStock}
                    highlight
                    onChange={(v) => setField('hsdActualDipStock', v)}
                  />
                </div>

                <div className="rounded-xl bg-white border border-slate-200 divide-y divide-slate-100 text-xs sm:text-sm">
                  <StatLine label="Total Stock (Opening + Load)" value={formatLitres(hsdTotalStock)} />
                  <StatLine label="Net Sales (Meter − Testing)" value={formatLitres(hsdNetSales)} />
                  <StatLine label="Book Closing Stock" value={formatLitres(hsdBookClosing)} bold />
                  <StatLine
                    label="Daily Variation (Dip − Book)"
                    value={`${hsdVariation >= 0 ? '+' : ''}${formatLitres(hsdVariation)}`}
                    bold
                    tone={hsdVariation < -5 ? 'danger' : hsdVariation > 5 ? 'warn' : 'ok'}
                  />
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">DSR Remarks</label>
              <input
                type="text"
                value={record.remarks}
                onChange={(e) => setField('remarks', e.target.value)}
                placeholder="Tanker decanting notes, evaporation / dip remarks..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:border-emerald-600 focus:outline-none"
              />
            </div>
          </div>
        )}
      </div>

      {/* Date-wise DSR Register History */}
      <div className="no-print bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center gap-2">
          <History className="w-4 h-4 text-emerald-600" />
          <h3 className="text-sm font-bold text-slate-900">DSR Date-wise Register</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs sm:text-sm">
            <thead>
              <tr className="bg-slate-50 text-slate-500 text-xs uppercase border-b border-slate-200">
                <th className="py-3 px-4 text-left">Date</th>
                <th className="py-3 px-3 text-right">MS Load</th>
                <th className="py-3 px-3 text-right">MS Sales</th>
                <th className="py-3 px-3 text-right">MS Dip</th>
                <th className="py-3 px-3 text-right">MS Var.</th>
                <th className="py-3 px-3 text-right">HSD Load</th>
                <th className="py-3 px-3 text-right">HSD Sales</th>
                <th className="py-3 px-3 text-right">HSD Dip</th>
                <th className="py-3 px-4 text-right">HSD Var.</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-mono-num">
              {history.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-8 text-center font-sans text-slate-400">
                    No saved DSR entries yet.
                  </td>
                </tr>
              ) : (
                history.map((r) => {
                  const msNet = Math.max(0, r.msMeterSales - r.msTestingLitres);
                  const msVar = Number((r.msActualDipStock - (r.msOpeningStock + r.msLoadReceived - msNet)).toFixed(2));
                  const hsdNet = Math.max(0, r.hsdMeterSales - r.hsdTestingLitres);
                  const hsdVar = Number((r.hsdActualDipStock - (r.hsdOpeningStock + r.hsdLoadReceived - hsdNet)).toFixed(2));
                  return (
                    <tr
                      key={r.date}
                      onClick={() => onSelectDate(r.date)}
                      className={`cursor-pointer ${
                        r.date === date ? 'bg-emerald-50/70 font-semibold' : 'hover:bg-slate-50'
                      }`}
                    >
                      <td className="py-2.5 px-4 font-sans font-bold text-slate-800">{r.date}</td>
                      <td className="py-2.5 px-3 text-right">
                        {r.msLoadReceived > 0 ? `+${formatNum(r.msLoadReceived)}` : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right">{formatNum(msNet)} L</td>
                      <td className="py-2.5 px-3 text-right font-semibold">{formatNum(r.msActualDipStock)} L</td>
                      <td className={`py-2.5 px-3 text-right font-bold ${msVar < -5 ? 'text-rose-600' : 'text-emerald-700'}`}>
                        {msVar >= 0 ? '+' : ''}{formatNum(msVar)}
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        {r.hsdLoadReceived > 0 ? `+${formatNum(r.hsdLoadReceived)}` : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right">{formatNum(hsdNet)} L</td>
                      <td className="py-2.5 px-3 text-right font-semibold">{formatNum(r.hsdActualDipStock)} L</td>
                      <td className={`py-2.5 px-4 text-right font-bold ${hsdVar < -5 ? 'text-rose-600' : 'text-emerald-700'}`}>
                        {hsdVar >= 0 ? '+' : ''}{formatNum(hsdVar)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

const DsrNumField: React.FC<{
  label: string;
  value: number;
  highlight?: boolean;
  onChange: (v: number) => void;
}> = ({ label, value, highlight, onChange }) => (
  <div>
    <label className="block text-[11px] font-semibold text-slate-600 mb-1">{label}</label>
    <input
      type="number"
      step="0.01"
      value={value === 0 ? '' : value}
      placeholder="0.00"
      onChange={(e) => onChange(parseFloat(e.target.value) || 0)}
      className={`w-full font-mono-num px-3 py-2 rounded-xl border text-sm focus:outline-none ${
        highlight
          ? 'border-emerald-300 bg-emerald-50/50 font-bold text-emerald-950'
          : 'border-slate-200 bg-white'
      }`}
    />
  </div>
);

const DsrTextField: React.FC<{
  label: string;
  value: string;
  placeholder: string;
  onChange: (v: string) => void;
}> = ({ label, value, placeholder, onChange }) => (
  <div>
    <label className="block text-[11px] font-semibold text-slate-600 mb-1">{label}</label>
    <input
      type="text"
      value={value}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value)}
      className="w-full font-mono-num uppercase px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm focus:outline-none focus:border-emerald-600"
    />
  </div>
);

const StatLine: React.FC<{
  label: string;
  value: string;
  bold?: boolean;
  tone?: 'ok' | 'warn' | 'danger';
}> = ({ label, value, bold, tone }) => (
  <div className="px-4 py-2.5 flex items-center justify-between">
    <span className={bold ? 'font-bold text-slate-900' : 'text-slate-600'}>{label}</span>
    <span
      className={`font-mono-num ${bold ? 'font-extrabold' : 'font-semibold'} ${
        tone === 'danger'
          ? 'text-rose-600'
          : tone === 'warn'
          ? 'text-amber-700'
          : tone === 'ok'
          ? 'text-emerald-700'
          : 'text-slate-900'
      }`}
    >
      {value}
    </span>
  </div>
);
