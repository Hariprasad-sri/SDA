import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FileUp,
  UploadCloud,
  FileText,
  Image as ImageIcon,
  Eye,
  Download,
  Pencil,
  Trash2,
  FileSpreadsheet,
  Search,
  X,
  ExternalLink,
  RefreshCw,
  CheckCircle2,
} from 'lucide-react';
import {
  LOAD_INVOICE_FUEL_TYPES,
  type BunkSettings,
  type LoadInvoiceEntry,
  type LoadInvoiceFuelType,
  type LoadInvoiceSummary,
} from '@shared/types';
import { api } from '@/lib/api';
import { formatINR, formatLitres, formatNum } from '@/lib/format';
import { exportLoadInvoicesExcel, exportLoadInvoicesPDF } from '@/lib/exports';

interface InvoiceUploadViewProps {
  date: string;
  settings: BunkSettings;
  onToast: (msg: string, tone?: 'success' | 'error') => void;
}

const SUPPLIER_SUGGESTIONS = [
  'Bharat Petroleum (BPCL)',
  'Indian Oil Corporation (IOCL)',
  'Hindustan Petroleum (HPCL)',
  'Nayara Energy',
  'Reliance BP Mobility (Jio-bp)',
];

function formatFileSize(bytes: number): string {
  if (!bytes) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read selected file'));
    reader.readAsDataURL(file);
  });
}

export const InvoiceUploadView: React.FC<InvoiceUploadViewProps> = ({
  date,
  settings,
  onToast,
}) => {
  const [entries, setEntries] = useState<LoadInvoiceEntry[]>([]);
  const [summary, setSummary] = useState<LoadInvoiceSummary>({
    totalInvoices: 0,
    totalMsQuantity: 0,
    totalHsdQuantity: 0,
    totalInvoiceAmount: 0,
    currentMonthAmount: 0,
  });
  const [loading, setLoading] = useState(false);

  // Filters
  const [scope, setScope] = useState<'all' | 'month' | 'range'>('all');
  const [filterMonth, setFilterMonth] = useState(date.slice(0, 7));
  const [fromDate, setFromDate] = useState(`${date.slice(0, 7)}-01`);
  const [toDate, setToDate] = useState(date);
  const [fuelFilter, setFuelFilter] = useState<'All' | LoadInvoiceFuelType>('All');
  const [search, setSearch] = useState('');

  // Form state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [existingFileName, setExistingFileName] = useState('');
  const [invoiceDate, setInvoiceDate] = useState(date);
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [supplierName, setSupplierName] = useState('');
  const [fuelType, setFuelType] = useState<LoadInvoiceFuelType>('MS');
  const [quantityLitres, setQuantityLitres] = useState('');
  const [invoiceAmount, setInvoiceAmount] = useState('');
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [remarks, setRemarks] = useState('');

  // Selected upload file state
  const [selectedFile, setSelectedFile] = useState<{
    name: string;
    mime: string;
    size: number;
    dataUrl: string;
  } | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Preview Modal
  const [previewInvoice, setPreviewInvoice] = useState<LoadInvoiceEntry | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const replaceFileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!editingId) setInvoiceDate(date);
    setFilterMonth(date.slice(0, 7));
    setToDate(date);
  }, [date, editingId]);

  const load = useCallback(() => {
    setLoading(true);
    const params: { from?: string; to?: string; currentMonth: string } = {
      currentMonth: date.slice(0, 7),
    };
    if (scope === 'month') {
      const [y, m] = filterMonth.split('-').map(Number);
      const last = new Date(y, m, 0).getDate();
      params.from = `${filterMonth}-01`;
      params.to = `${filterMonth}-${String(last).padStart(2, '0')}`;
    } else if (scope === 'range') {
      params.from = fromDate;
      params.to = toDate;
    }

    api
      .listLoadInvoices(params)
      .then((res) => {
        setEntries(res.entries);
        setSummary(res.summary);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [scope, filterMonth, fromDate, toDate, date]);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => {
    return entries.filter((e) => {
      if (fuelFilter !== 'All' && e.fuelType !== fuelFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          e.invoiceNumber.toLowerCase().includes(q) ||
          e.supplierName.toLowerCase().includes(q) ||
          e.vehicleNumber.toLowerCase().includes(q) ||
          e.invoiceDate.includes(q)
        );
      }
      return true;
    });
  }, [entries, fuelFilter, search]);

  const periodLabel =
    scope === 'all'
      ? 'All-Time'
      : scope === 'month'
      ? filterMonth
      : `${fromDate} to ${toDate}`;

  const processFile = async (file: File) => {
    const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
    const allowedExt = ['pdf', 'jpg', 'jpeg', 'png'];
    if (!allowedExt.includes(ext)) {
      onToast('Only PDF, JPG, JPEG, and PNG files are supported', 'error');
      return;
    }
    if (file.size > 20 * 1024 * 1024) {
      onToast('File size must be under 20 MB', 'error');
      return;
    }
    try {
      const dataUrl = await readFileAsDataUrl(file);
      const mime =
        file.type ||
        (ext === 'pdf' ? 'application/pdf' : ext === 'png' ? 'image/png' : 'image/jpeg');
      setSelectedFile({
        name: file.name,
        mime,
        size: file.size,
        dataUrl,
      });
    } catch {
      onToast('Could not read file', 'error');
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0];
    if (file) processFile(file);
  };

  const resetForm = () => {
    setEditingId(null);
    setExistingFileName('');
    setInvoiceDate(date);
    setInvoiceNumber('');
    setSupplierName('');
    setFuelType('MS');
    setQuantityLitres('');
    setInvoiceAmount('');
    setVehicleNumber('');
    setRemarks('');
    setSelectedFile(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!invoiceNumber.trim() || !supplierName.trim()) {
      onToast('Invoice Number and Supplier Name are required', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        invoiceDate,
        invoiceNumber: invoiceNumber.trim(),
        supplierName: supplierName.trim(),
        fuelType,
        quantityLitres: parseFloat(quantityLitres) || 0,
        invoiceAmount: parseFloat(invoiceAmount) || 0,
        vehicleNumber: vehicleNumber.trim().toUpperCase(),
        remarks: remarks.trim(),
        ...(selectedFile
          ? {
              fileName: selectedFile.name,
              fileMime: selectedFile.mime,
              fileDataBase64: selectedFile.dataUrl,
            }
          : {}),
      };

      if (editingId) {
        await api.updateLoadInvoice(editingId, payload);
        onToast('Invoice updated successfully');
      } else {
        await api.uploadLoadInvoice(payload);
        onToast('Fuel load invoice uploaded and saved permanently');
      }
      resetForm();
      load();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to save invoice', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleEdit = (inv: LoadInvoiceEntry) => {
    setEditingId(inv.id);
    setExistingFileName(inv.fileName);
    setInvoiceDate(inv.invoiceDate);
    setInvoiceNumber(inv.invoiceNumber);
    setSupplierName(inv.supplierName);
    setFuelType(inv.fuelType);
    setQuantityLitres(String(inv.quantityLitres));
    setInvoiceAmount(String(inv.invoiceAmount));
    setVehicleNumber(inv.vehicleNumber);
    setRemarks(inv.remarks);
    setSelectedFile(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDelete = async (inv: LoadInvoiceEntry) => {
    if (!window.confirm(`Permanently delete invoice ${inv.invoiceNumber} (${inv.supplierName}) and its uploaded file?`))
      return;
    try {
      await api.deleteLoadInvoice(inv.id);
      if (editingId === inv.id) resetForm();
      if (previewInvoice?.id === inv.id) setPreviewInvoice(null);
      onToast(`Invoice ${inv.invoiceNumber} deleted`);
      load();
    } catch {
      onToast('Failed to delete invoice', 'error');
    }
  };

  const handleReplaceFileFromPreview = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !previewInvoice) return;
    const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
    if (!['pdf', 'jpg', 'jpeg', 'png'].includes(ext)) {
      onToast('Only PDF, JPG, JPEG, and PNG files are allowed', 'error');
      return;
    }
    try {
      const dataUrl = await readFileAsDataUrl(file);
      const mime =
        file.type ||
        (ext === 'pdf' ? 'application/pdf' : ext === 'png' ? 'image/png' : 'image/jpeg');
      const res = await api.updateLoadInvoice(previewInvoice.id, {
        fileName: file.name,
        fileMime: mime,
        fileDataBase64: dataUrl,
      });
      setPreviewInvoice(res.entry);
      onToast('Invoice file replaced successfully');
      load();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to replace file', 'error');
    } finally {
      if (replaceFileInputRef.current) replaceFileInputRef.current.value = '';
    }
  };

  return (
    <div className="space-y-6">
      {/* 5 Dashboard Summary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-[#0B192C] text-white rounded-2xl p-4">
          <div className="text-xs font-bold uppercase text-emerald-400">Total Invoices</div>
          <div className="text-2xl font-extrabold font-mono-num mt-1">{summary.totalInvoices}</div>
          <div className="text-[11px] text-slate-300 mt-1">Stored permanently</div>
        </div>

        <div className="bg-emerald-50/60 rounded-2xl border border-emerald-200 p-4">
          <div className="text-xs font-bold uppercase text-emerald-800">Total MS Quantity</div>
          <div className="text-xl font-extrabold font-mono-num text-emerald-950 mt-1">
            {formatLitres(summary.totalMsQuantity)}
          </div>
          <div className="text-[11px] text-emerald-700 mt-1">Petrol loads received</div>
        </div>

        <div className="bg-sky-50/60 rounded-2xl border border-sky-200 p-4">
          <div className="text-xs font-bold uppercase text-sky-900">Total HSD Quantity</div>
          <div className="text-xl font-extrabold font-mono-num text-slate-900 mt-1">
            {formatLitres(summary.totalHsdQuantity)}
          </div>
          <div className="text-[11px] text-sky-800 mt-1">Diesel loads received</div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <div className="text-xs font-bold uppercase text-slate-500">Total Invoice Amount</div>
          <div className="text-xl font-extrabold font-mono-num text-slate-900 mt-1">
            {formatINR(summary.totalInvoiceAmount)}
          </div>
          <div className="text-[11px] text-slate-400 mt-1">All recorded loads</div>
        </div>

        <div className="bg-white rounded-2xl border border-emerald-200 p-4">
          <div className="text-xs font-bold uppercase text-emerald-700">
            Current Month ({date.slice(0, 7)})
          </div>
          <div className="text-xl font-extrabold font-mono-num text-emerald-900 mt-1">
            {formatINR(summary.currentMonthAmount)}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">This month&apos;s load invoices</div>
        </div>
      </div>

      {/* Upload / Edit Invoice Form Card */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="px-5 sm:px-6 py-4 bg-gradient-to-r from-[#0B192C] to-[#12304D] text-white flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/20 text-emerald-300 flex items-center justify-center shrink-0">
              <FileUp className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-extrabold">
                {editingId ? `Edit Load Invoice (${invoiceNumber})` : 'Upload Company Fuel Load Invoice'}
              </h2>
              <p className="text-xs text-slate-300">
                Supports PDF, JPG, JPEG &amp; PNG · Files are stored permanently on disk and linked
                to SQLite records
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => exportLoadInvoicesPDF(filtered, periodLabel, settings)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" /> PDF Report
            </button>
            <button
              type="button"
              onClick={() => exportLoadInvoicesExcel(filtered, periodLabel, settings)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" /> Excel
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Invoice Date *
              </label>
              <input
                type="date"
                required
                value={invoiceDate}
                onChange={(e) => setInvoiceDate(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold focus:border-emerald-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Invoice Number *
              </label>
              <input
                type="text"
                required
                value={invoiceNumber}
                onChange={(e) => setInvoiceNumber(e.target.value)}
                placeholder="e.g. BPCL-2026-8841"
                className="w-full font-mono-num font-bold px-3 py-2.5 rounded-xl border border-slate-200 text-sm focus:border-emerald-600 focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Supplier / Company Name *
              </label>
              <input
                type="text"
                list="supplier-company-suggestions"
                required
                value={supplierName}
                onChange={(e) => setSupplierName(e.target.value)}
                placeholder="e.g. Bharat Petroleum (BPCL)"
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold focus:border-emerald-600 focus:outline-none"
              />
              <datalist id="supplier-company-suggestions">
                {SUPPLIER_SUGGESTIONS.map((s) => (
                  <option key={s} value={s} />
                ))}
              </datalist>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Fuel Type</label>
              <select
                value={fuelType}
                onChange={(e) => setFuelType(e.target.value as LoadInvoiceFuelType)}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white font-semibold focus:border-emerald-600 focus:outline-none"
              >
                {LOAD_INVOICE_FUEL_TYPES.map((ft) => (
                  <option key={ft} value={ft}>
                    {ft === 'MS' ? 'MS (Petrol)' : ft === 'HSD' ? 'HSD (Diesel)' : 'Other'}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Quantity (Litres) *
              </label>
              <input
                type="number"
                step="0.01"
                required
                value={quantityLitres}
                onChange={(e) => setQuantityLitres(e.target.value)}
                placeholder="e.g. 12000"
                className="w-full font-mono-num font-bold px-3 py-2.5 rounded-xl border border-slate-200 text-sm focus:border-emerald-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Invoice Amount (₹) *
              </label>
              <input
                type="number"
                step="0.01"
                required
                value={invoiceAmount}
                onChange={(e) => setInvoiceAmount(e.target.value)}
                placeholder="0.00"
                className="w-full font-mono-num font-bold px-3 py-2.5 rounded-xl border border-slate-200 text-sm focus:border-emerald-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Vehicle / Tanker Number
              </label>
              <input
                type="text"
                value={vehicleNumber}
                onChange={(e) => setVehicleNumber(e.target.value)}
                placeholder="e.g. KA-01-TT-4521"
                className="w-full uppercase font-mono-num px-3 py-2.5 rounded-xl border border-slate-200 text-sm focus:border-emerald-600 focus:outline-none"
              />
            </div>
          </div>

          {/* Drag-and-Drop Upload Area + Local Preview */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-stretch">
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              className={`lg:col-span-2 rounded-2xl border-2 border-dashed p-5 flex flex-col sm:flex-row items-center justify-between gap-4 transition cursor-pointer ${
                dragActive
                  ? 'border-emerald-500 bg-emerald-50/70'
                  : selectedFile
                  ? 'border-emerald-400 bg-emerald-50/30'
                  : 'border-slate-300 bg-slate-50/70 hover:border-emerald-500 hover:bg-slate-50'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) processFile(file);
                }}
                className="hidden"
              />

              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-2xl bg-[#0B192C] text-emerald-400 flex items-center justify-center shrink-0">
                  <UploadCloud className="w-6 h-6" />
                </div>
                <div>
                  <div className="text-sm font-bold text-slate-900">
                    {selectedFile
                      ? selectedFile.name
                      : editingId && existingFileName
                      ? `Current File: ${existingFileName} (Drop or click to replace)`
                      : 'Drag & drop company invoice here, or click to browse'}
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    {selectedFile
                      ? `${selectedFile.mime} · ${formatFileSize(selectedFile.size)} · Ready to upload`
                      : 'Allowed formats: PDF, JPG, JPEG, PNG (Max 20 MB)'}
                  </div>
                </div>
              </div>

              {selectedFile ? (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedFile(null);
                    if (fileInputRef.current) fileInputRef.current.value = '';
                  }}
                  className="px-3 py-1.5 rounded-xl bg-rose-50 text-rose-600 text-xs font-bold hover:bg-rose-100 cursor-pointer shrink-0"
                >
                  Remove File
                </button>
              ) : (
                <span className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-xs font-bold text-slate-700 shadow-2xs shrink-0">
                  Browse File
                </span>
              )}
            </div>

            {/* Instant Selected File Thumbnail / Remarks */}
            <div className="flex flex-col justify-between gap-3">
              {selectedFile && selectedFile.mime.startsWith('image/') && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-2 flex items-center gap-3">
                  <img
                    src={selectedFile.dataUrl}
                    alt="Invoice preview"
                    className="w-14 h-14 object-cover rounded-lg border border-slate-200"
                  />
                  <div className="text-xs min-w-0">
                    <div className="font-bold text-emerald-700 flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Image Preview Ready
                    </div>
                    <div className="text-slate-500 truncate">{selectedFile.name}</div>
                  </div>
                </div>
              )}

              <input
                type="text"
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                placeholder="Optional remarks (e.g. Depot seal OK, compartment dip verified)..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:border-emerald-600 focus:outline-none"
              />

              <div className="flex gap-2">
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold shadow-sm transition cursor-pointer disabled:opacity-60"
                >
                  <FileUp className="w-4 h-4" />
                  {submitting
                    ? 'Saving...'
                    : editingId
                    ? 'Update Invoice'
                    : 'Upload & Save Invoice'}
                </button>
                {editingId && (
                  <button
                    type="button"
                    onClick={resetForm}
                    className="px-3.5 py-2.5 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          </div>
        </form>
      </div>

      {/* Load / Invoice History Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
        {/* Filters Bar */}
        <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {(['all', 'month', 'range'] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setScope(s)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                  scope === s
                    ? 'bg-[#0B192C] text-white'
                    : 'bg-white border border-slate-200 text-slate-600'
                }`}
              >
                {s === 'all' ? 'All Dates' : s === 'month' ? 'Month' : 'Date Range'}
              </button>
            ))}

            {scope === 'month' && (
              <input
                type="month"
                value={filterMonth}
                onChange={(e) => setFilterMonth(e.target.value)}
                className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-xs font-semibold"
              />
            )}

            {scope === 'range' && (
              <div className="flex items-center gap-1.5 text-xs">
                <input
                  type="date"
                  value={fromDate}
                  onChange={(e) => setFromDate(e.target.value)}
                  className="px-2 py-1 rounded-lg border border-slate-200 bg-white"
                />
                <span>to</span>
                <input
                  type="date"
                  value={toDate}
                  onChange={(e) => setToDate(e.target.value)}
                  className="px-2 py-1 rounded-lg border border-slate-200 bg-white"
                />
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(['All', 'MS', 'HSD', 'Other'] as const).map((ft) => (
              <button
                key={ft}
                type="button"
                onClick={() => setFuelFilter(ft)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                  fuelFilter === ft
                    ? 'bg-emerald-600 text-white'
                    : 'bg-white border border-slate-200 text-slate-600'
                }`}
              >
                {ft}
              </button>
            ))}

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search invoice no. or supplier..."
                className="pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs w-56 focus:border-emerald-600 focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* History Table: DATE | INVOICE NO. | SUPPLIER | FUEL TYPE | QUANTITY | AMOUNT | VEHICLE NO. | FILE | ACTIONS */}
        <div className="overflow-x-auto">
          <table className="w-full text-xs sm:text-sm">
            <thead>
              <tr className="bg-slate-50 text-slate-500 text-xs uppercase tracking-wider border-b border-slate-200">
                <th className="py-3 px-4 text-left">Date</th>
                <th className="py-3 px-3 text-left">Invoice No.</th>
                <th className="py-3 px-3 text-left">Supplier</th>
                <th className="py-3 px-3 text-center">Fuel Type</th>
                <th className="py-3 px-3 text-right">Quantity</th>
                <th className="py-3 px-3 text-right">Amount</th>
                <th className="py-3 px-3 text-left">Vehicle No.</th>
                <th className="py-3 px-3 text-center">File</th>
                <th className="py-3 px-3 text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-slate-400">
                    Loading fuel load invoices...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-10 text-center text-slate-400">
                    No load invoices found. Upload your first company PDF or image invoice above.
                  </td>
                </tr>
              ) : (
                filtered.map((inv) => {
                  const isPdf = inv.fileMime === 'application/pdf' || inv.fileName.toLowerCase().endsWith('.pdf');
                  const hasFile = Boolean(inv.storedFileName);
                  return (
                    <tr
                      key={inv.id}
                      className={`hover:bg-slate-50/80 ${
                        editingId === inv.id ? 'bg-emerald-50/50' : ''
                      }`}
                    >
                      <td className="py-3 px-4 font-mono-num font-semibold text-slate-700 whitespace-nowrap">
                        {inv.invoiceDate}
                      </td>
                      <td className="py-3 px-3 font-mono-num font-bold text-slate-900">
                        {inv.invoiceNumber}
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-semibold text-slate-900">{inv.supplierName}</div>
                        {inv.remarks && (
                          <div className="text-[11px] text-slate-400 truncate max-w-[200px]">
                            {inv.remarks}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3 text-center">
                        <span
                          className={`inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                            inv.fuelType === 'MS'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : inv.fuelType === 'HSD'
                              ? 'bg-sky-50 text-sky-800 border border-sky-200'
                              : 'bg-slate-100 text-slate-700 border border-slate-200'
                          }`}
                        >
                          {inv.fuelType}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right font-mono-num font-semibold text-slate-800">
                        {formatNum(inv.quantityLitres)} L
                      </td>
                      <td className="py-3 px-3 text-right font-mono-num font-bold text-slate-900">
                        {formatINR(inv.invoiceAmount)}
                      </td>
                      <td className="py-3 px-3 font-mono-num text-xs text-slate-600">
                        {inv.vehicleNumber || '—'}
                      </td>
                      <td className="py-3 px-3 text-center">
                        {hasFile ? (
                          <button
                            type="button"
                            onClick={() => setPreviewInvoice(inv)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#0B192C] hover:bg-[#132948] text-white text-[11px] font-semibold cursor-pointer"
                            title={inv.fileName}
                          >
                            {isPdf ? (
                              <FileText className="w-3.5 h-3.5 text-rose-300" />
                            ) : (
                              <ImageIcon className="w-3.5 h-3.5 text-emerald-300" />
                            )}
                            <span>{isPdf ? 'PDF' : 'Image'}</span>
                          </button>
                        ) : (
                          <span className="text-xs text-slate-400">No file</span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-center">
                        <div className="inline-flex items-center gap-1">
                          {hasFile && (
                            <>
                              <button
                                type="button"
                                onClick={() => setPreviewInvoice(inv)}
                                title="Preview Invoice"
                                className="p-1.5 text-sky-700 hover:bg-sky-50 rounded-lg cursor-pointer"
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </button>
                              <a
                                href={api.getLoadInvoiceFileUrl(inv.id, true)}
                                download={inv.fileName || undefined}
                                title="Download Original Invoice"
                                className="p-1.5 text-emerald-700 hover:bg-emerald-50 rounded-lg"
                              >
                                <Download className="w-3.5 h-3.5" />
                              </a>
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => handleEdit(inv)}
                            title="Edit Details / Replace File"
                            className="p-1.5 text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(inv)}
                            title="Delete Invoice"
                            className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Invoice Document Preview Modal */}
      {previewInvoice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/75 backdrop-blur-xs p-3 sm:p-6">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-5xl h-[88vh] flex flex-col overflow-hidden">
            {/* Modal Header */}
            <div className="px-5 py-3.5 bg-[#0B192C] text-white flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-400">
                  Invoice Preview · {previewInvoice.invoiceDate} · {previewInvoice.fuelType}
                </div>
                <h3 className="text-base font-extrabold truncate">
                  {previewInvoice.invoiceNumber} — {previewInvoice.supplierName}
                </h3>
                <div className="text-xs text-slate-300 font-mono-num">
                  Qty: {formatLitres(previewInvoice.quantityLitres)} · Amount:{' '}
                  {formatINR(previewInvoice.invoiceAmount)}
                  {previewInvoice.vehicleNumber ? ` · Vehicle: ${previewInvoice.vehicleNumber}` : ''}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={replaceFileInputRef}
                  type="file"
                  accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                  onChange={handleReplaceFileFromPreview}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => replaceFileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold border border-white/15 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" /> Replace File
                </button>
                <a
                  href={api.getLoadInvoiceFileUrl(previewInvoice.id, false)}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold border border-white/15"
                >
                  <ExternalLink className="w-3.5 h-3.5" /> New Tab
                </a>
                <a
                  href={api.getLoadInvoiceFileUrl(previewInvoice.id, true)}
                  download={previewInvoice.fileName || undefined}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-bold"
                >
                  <Download className="w-3.5 h-3.5" /> Download
                </a>
                <button
                  type="button"
                  onClick={() => handleDelete(previewInvoice)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-rose-600/90 hover:bg-rose-600 text-white text-xs font-semibold cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewInvoice(null)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Modal Viewer Body */}
            <div className="flex-1 bg-slate-100 overflow-auto flex items-center justify-center p-4">
              {previewInvoice.fileMime === 'application/pdf' ||
              previewInvoice.fileName.toLowerCase().endsWith('.pdf') ? (
                <iframe
                  title={previewInvoice.fileName}
                  src={api.getLoadInvoiceFileUrl(previewInvoice.id, false)}
                  className="w-full h-full rounded-xl border border-slate-300 bg-white"
                />
              ) : (
                <img
                  src={api.getLoadInvoiceFileUrl(previewInvoice.id, false)}
                  alt={previewInvoice.fileName}
                  className="max-w-full max-h-full object-contain rounded-xl shadow-md bg-white"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
