import React, { useState, useEffect, useCallback, useRef } from 'react';
import { supabase } from '../utils/supabaseClient';
import { useTranslation } from 'react-i18next';
import AppShell from '../components/AppShell';
import AccountingExport from '../components/AccountingExport';
import { apiRequest } from '../utils/api';
import { prepareFileForAi, AI_TIMEOUT_MS, AI_ACCEPT } from '../utils/aiUpload';

const EXPENSE_CATEGORIES = [
  'repairs',
  'insurance',
  'taxes',
  'mortgage',
  'utilities',
  'management',
  'other',
];

function categoryLabel(value, t) {
  return EXPENSE_CATEGORIES.includes(value) ? t(`reports.categories.${value}`) : t('reports.categories.other');
}

function categoryBadgeClass(value) {
  switch (value) {
    case 'mortgage': return 'pd-cat-red';
    case 'repairs': return 'pd-cat-green';
    case 'taxes': return 'pd-cat-blue';
    case 'utilities': return 'pd-cat-purple';
    case 'insurance': return 'pd-cat-teal';
    case 'management': return 'pd-cat-amber';
    default: return 'pd-cat-gray';
  }
}

function formatMoney(cents) {
  const amount = (cents || 0) / 100;
  const sign = amount < 0 ? '-' : '';
  const abs = Math.abs(amount);
  const parts = abs.toFixed(2).split('.');
  parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return `${sign}${parts[0]},${parts[1]}$`;
}

function toISODate(d) {
  return d.toISOString().slice(0, 10);
}

// This year / last year / this month / last month, in the user's local time.
function presetRange(preset) {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();
  switch (preset) {
    case 'this_month':
      return { start: new Date(y, m, 1), end: new Date(y, m + 1, 0) };
    case 'last_month':
      return { start: new Date(y, m - 1, 1), end: new Date(y, m, 0) };
    case 'last_year':
      return { start: new Date(y - 1, 0, 1), end: new Date(y - 1, 11, 31) };
    case 'this_year':
    default:
      return { start: new Date(y, 0, 1), end: new Date(y, 11, 31) };
  }
}

const EMPTY_EXPENSE = { property_id: '', category: 'other', amount: '', expense_date: '', notes: '' };

// Rows of the tax-season summary, in the order of the T776 (federal) and
// TP-128 (Quebec) rental statements. Line numbers are the T776 ones.
const TAX_LINES = [
  { key: 'insurance', line: '8690', categories: ['insurance'] },
  { key: 'interest', line: '8710', categories: ['mortgage'] },
  { key: 'management', line: '8871', categories: ['management'] },
  { key: 'repairs', line: '8960', categories: ['repairs'] },
  { key: 'taxes', line: '9180', categories: ['taxes'] },
  { key: 'utilities', line: '9220', categories: ['utilities'] },
  { key: 'other', line: '9270', categories: ['other'] },
];

function csvDownload(rows, filename) {
  const csv = '\ufeff' + rows.map((row) => row.map((cell) => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

// Year-by-year rental income and expenses per property, laid out like the
// T776 / TP-128 so a landlord (or their accountant) can copy the numbers.
function TaxSummary({ t }) {
  const now = new Date();
  const years = [now.getFullYear(), now.getFullYear() - 1, now.getFullYear() - 2];
  const [year, setYear] = useState(now.getMonth() < 6 ? now.getFullYear() - 1 : now.getFullYear());
  const [data, setData] = useState(null);
  const [loadingTax, setLoadingTax] = useState(true);
  const [taxError, setTaxError] = useState('');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoadingTax(true);
      setTaxError('');
      try {
        const session = await getSession();
        if (!session) return;
        const result = await apiRequest(
          `${process.env.REACT_APP_BACKEND_URL}/api/reports/${session.user.id}?start=${year}-01-01&end=${year}-12-31`,
          { headers: { Authorization: `Bearer ${session.access_token}` } }
        );
        if (!cancelled) setData(result);
      } catch (err) {
        if (!cancelled) setTaxError(err.message || t('reports.tax.loadError'));
      } finally {
        if (!cancelled) setLoadingTax(false);
      }
    })();
    return () => { cancelled = true; };
  }, [year, t]);

  const props = (data && data.properties) || [];
  const tx = (data && data.transactions) || [];
  const sum = (propertyId, filter) => tx
    .filter((x) => (propertyId === null || x.property_id === propertyId) && filter(x))
    .reduce((acc, x) => acc + (x.amount || 0), 0);
  const columns = [...props.map((p) => ({ id: p.id, label: p.address })), ...(props.length > 1 ? [{ id: null, label: t('reports.tax.total') }] : [])];
  const rentsFor = (id) => sum(id, (x) => x.type === 'income');
  const lineFor = (id, cats) => sum(id, (x) => x.type === 'expense' && cats.includes(x.category));
  const expensesFor = (id) => sum(id, (x) => x.type === 'expense');
  const money = (cents) => formatMoney(cents);

  const downloadCsv = () => {
    const rows = [[t('reports.tax.csvTitle', { year })], []];
    rows.push([t('reports.tax.colLine'), t('reports.tax.colItem'), ...columns.map((c) => c.label)]);
    rows.push(['8141', t('reports.tax.grossRents'), ...columns.map((c) => (rentsFor(c.id) / 100).toFixed(2))]);
    TAX_LINES.forEach((l) => rows.push([l.line, t(`reports.tax.lines.${l.key}`), ...columns.map((c) => (lineFor(c.id, l.categories) / 100).toFixed(2))]));
    rows.push(['', t('reports.tax.totalExpenses'), ...columns.map((c) => (expensesFor(c.id) / 100).toFixed(2))]);
    rows.push(['', t('reports.tax.netIncome'), ...columns.map((c) => ((rentsFor(c.id) - expensesFor(c.id)) / 100).toFixed(2))]);
    rows.push([]);
    rows.push([t('reports.tax.noteShort')]);
    csvDownload(rows, `praedium-tax-summary-${year}.csv`);
  };

  return (
    <div className="pd-card" style={{ marginBottom: 28 }}>
      <div className="pd-page-header-row" style={{ marginBottom: 12 }}>
        <div>
          <h2 className="pd-section-title" style={{ margin: 0 }}>{t('reports.tax.title')}</h2>
          <p className="pd-empty" style={{ margin: '4px 0 0' }}>{t('reports.tax.subtitle')}</p>
        </div>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <select aria-label={t('reports.tax.yearLabel')} className="pd-select" style={{ width: 110 }} value={year} onChange={(e) => setYear(Number(e.target.value))}>
            {years.map((y) => <option key={y} value={y}>{y}</option>)}
          </select>
          <button type="button" className="pd-btn pd-btn-secondary" onClick={downloadCsv} disabled={!data || props.length === 0}>{t('reports.tax.download')}</button>
        </div>
      </div>
      {taxError && <div className="pd-alert-danger">{taxError}</div>}
      {loadingTax ? (
        <p className="pd-empty">{t('reports.tax.loading')}</p>
      ) : props.length === 0 ? (
        <p className="pd-empty">{t('reports.noPropertiesYet')}</p>
      ) : (
        <div className="pd-table-wrap">
          <table className="pd-table pd-tax-table">
            <thead>
              <tr>
                <th>{t('reports.tax.colItem')}</th>
                {columns.map((c) => <th key={c.id || 'total'} className="num">{c.label}</th>)}
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>{t('reports.tax.grossRents')} <span className="pd-tax-line">· 8141</span></td>
                {columns.map((c) => <td key={c.id || 'total'} className="num">{money(rentsFor(c.id))}</td>)}
              </tr>
              {TAX_LINES.map((l) => (
                <tr key={l.key}>
                  <td>{t(`reports.tax.lines.${l.key}`)} <span className="pd-tax-line">· {l.line}</span></td>
                  {columns.map((c) => <td key={c.id || 'total'} className="num">{money(lineFor(c.id, l.categories))}</td>)}
                </tr>
              ))}
              <tr className="pd-tax-total">
                <td>{t('reports.tax.totalExpenses')}</td>
                {columns.map((c) => <td key={c.id || 'total'} className="num">{money(expensesFor(c.id))}</td>)}
              </tr>
              <tr className="pd-tax-total">
                <td>{t('reports.tax.netIncome')}</td>
                {columns.map((c) => <td key={c.id || 'total'} className="num">{money(rentsFor(c.id) - expensesFor(c.id))}</td>)}
              </tr>
            </tbody>
          </table>
        </div>
      )}
      <p className="pd-tax-note">{t('reports.tax.note')}</p>
    </div>
  );
}

async function getSession() {
  const { data: { session } } = await supabase.auth.getSession();
  return session;
}

export default function ReportsPage() {
  const { t } = useTranslation();
  const [properties, setProperties] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [formError, setFormError] = useState('');

  const [preset, setPreset] = useState('this_year');
  const initialRange = presetRange('this_year');
  const [start, setStart] = useState(toISODate(initialRange.start));
  const [end, setEnd] = useState(toISODate(initialRange.end));

  const [expenseFormOpen, setExpenseFormOpen] = useState(false);
  const [expenseForm, setExpenseForm] = useState(EMPTY_EXPENSE);
  const [scanning, setScanning] = useState(false);
  const [scanNote, setScanNote] = useState('');
  const scanInputRef = useRef(null);
  const [filterProperty, setFilterProperty] = useState('');
  const [filterCategory, setFilterCategory] = useState('');
  const [filterDate, setFilterDate] = useState('');

  const loadAll = useCallback(async (rangeStart, rangeEnd) => {
    try {
      const session = await getSession();
      if (!session) {
        setError(t('reports.pleaseLogIn'));
        return;
      }
      const backend = process.env.REACT_APP_BACKEND_URL;
      const authHeaders = { Authorization: `Bearer ${session.access_token}` };

      const [propsData, expensesData, reportData] = await Promise.all([
        apiRequest(`${backend}/api/properties/${session.user.id}`, { headers: authHeaders }),
        apiRequest(`${backend}/api/expenses/landlord/${session.user.id}`, { headers: authHeaders }),
        apiRequest(`${backend}/api/reports/${session.user.id}?start=${rangeStart}&end=${rangeEnd}`, { headers: authHeaders }),
      ]);

      setProperties(propsData.properties || []);
      setExpenses(expensesData.expenses || []);
      setReport(reportData);
    } catch (err) {
      console.error('Error loading reports:', err);
      setError(err.message || t('reports.couldNotLoad'));
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    loadAll(start, end);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Deep link from the dashboard's "Log expense" quick action (?new=1) --
  // openExpenseForm needs `properties` loaded (it defaults to the first
  // one), so this waits for loading to finish and only fires once.
  const handledNewExpenseParam = useRef(false);
  useEffect(() => {
    if (handledNewExpenseParam.current) return;
    if (loading || properties.length === 0) return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('new') === '1') {
      handledNewExpenseParam.current = true;
      openExpenseForm();
      window.history.replaceState({}, '', window.location.pathname);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, properties]);

  const applyPreset = (value) => {
    setPreset(value);
    if (value === 'custom') return;
    const range = presetRange(value);
    const newStart = toISODate(range.start);
    const newEnd = toISODate(range.end);
    setStart(newStart);
    setEnd(newEnd);
    setLoading(true);
    loadAll(newStart, newEnd);
  };

  const applyCustomRange = () => {
    setLoading(true);
    loadAll(start, end);
  };

  const propertyAddress = (id) => properties.find((p) => p.id === id)?.address || t('reports.unknownProperty');

  const filteredExpenses = expenses.filter((e) => {
    if (filterProperty && e.property_id !== filterProperty) return false;
    if (filterCategory && e.category !== filterCategory) return false;
    if (filterDate && e.expense_date !== filterDate) return false;
    return true;
  });

  // ---- expense form ----

  const openExpenseForm = () => {
    setFormError('');
    setExpenseForm({ ...EMPTY_EXPENSE, property_id: properties[0]?.id || '', expense_date: toISODate(new Date()) });
    setScanNote('');
    setExpenseFormOpen(true);
  };

  // Reads a receipt photo or PDF with AI and fills in the form. Nothing is
  // saved until the landlord checks the fields and clicks Save.
  const scanReceipt = async (e) => {
    const picked = e.target.files && e.target.files[0];
    if (scanInputRef.current) scanInputRef.current.value = '';
    if (!picked) return;
    setFormError('');
    setScanNote('');
    setScanning(true);
    try {
      const session = await getSession();
      if (!session) {
        setFormError(t('reports.pleaseLogIn'));
        return;
      }
      const file = await prepareFileForAi(picked);
      const formData = new FormData();
      formData.append('file', file);
      const result = await apiRequest(`${process.env.REACT_APP_BACKEND_URL}/api/expenses/scan-receipt`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${session.access_token}` },
        body: formData,
        timeoutMs: AI_TIMEOUT_MS,
      });
      const notes = [result.vendor, result.description].filter(Boolean).join(' - ');
      setExpenseForm((prev) => ({
        ...prev,
        amount: result.amount_cents ? (result.amount_cents / 100).toFixed(2) : prev.amount,
        expense_date: result.date || prev.expense_date,
        category: result.category || prev.category,
        notes: notes || prev.notes,
      }));
      setScanNote(result.amount_cents ? t('reports.scanFilled') : t('reports.scanNoAmount'));
    } catch (err) {
      setFormError(err.message || t('reports.scanFailed'));
    } finally {
      setScanning(false);
    }
  };

  const closeExpenseForm = () => {
    setExpenseFormOpen(false);
    setFormError('');
  };

  const submitExpense = async (e) => {
    e.preventDefault();
    setFormError('');

    if (!expenseForm.property_id) {
      setFormError(t('reports.chooseProperty'));
      return;
    }
    if (!expenseForm.amount || Number(expenseForm.amount) <= 0) {
      setFormError(t('reports.enterAmount'));
      return;
    }
    if (!expenseForm.expense_date) {
      setFormError(t('reports.chooseDate'));
      return;
    }

    try {
      const session = await getSession();
      if (!session) {
        setFormError(t('reports.pleaseLogIn'));
        return;
      }
      await apiRequest(`${process.env.REACT_APP_BACKEND_URL}/api/expenses`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({
          ...expenseForm,
          amount: Math.round(Number(expenseForm.amount) * 100),
        }),
      });

      closeExpenseForm();
      await loadAll(start, end);
    } catch (err) {
      setFormError(err.message || t('reports.failedToSaveExpense'));
    }
  };

  const deleteExpense = async (expense) => {
    const label = categoryLabel(expense.category, t).toLowerCase();
    if (!window.confirm(t('reports.deleteConfirm', { category: label, amount: formatMoney(expense.amount) }))) return;
    try {
      const session = await getSession();
      if (!session) {
        setError(t('reports.pleaseLogIn'));
        return;
      }
      await apiRequest(`${process.env.REACT_APP_BACKEND_URL}/api/expenses/${expense.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      await loadAll(start, end);
    } catch (err) {
      setError(err.message || t('reports.failedToDeleteExpense'));
    }
  };

  // ---- CSV exports ----

  // Every payment and expense, line by line, for an accountant or QuickBooks.
  const exportTransactionsCSV = () => {
    if (!report || !report.transactions) return;
    const rows = [[
      t('reports.txCsv.date'), t('reports.txCsv.type'), t('reports.txCsv.property'), t('reports.txCsv.unit'),
      t('reports.txCsv.tenant'), t('reports.txCsv.category'), t('reports.txCsv.method'), t('reports.txCsv.notes'),
      t('reports.txCsv.receipt'), t('reports.txCsv.amount'),
    ]];
    report.transactions.forEach((x) => {
      const income = x.type === 'income';
      rows.push([
        x.date,
        income ? t('reports.txCsv.income') : t('reports.txCsv.expense'),
        x.address || '',
        x.unit_label || '',
        x.tenant_name || '',
        income ? t('reports.txCsv.rent') : categoryLabel(x.category, t),
        x.method || '',
        x.notes || '',
        x.receipt_number || '',
        ((income ? 1 : -1) * (x.amount || 0) / 100).toFixed(2),
      ]);
    });
    csvDownload(rows, `praedium-transactions-${start}-to-${end}.csv`);
  };

  const exportCSV = () => {
    if (!report) return;
    const rows = [];
    rows.push([t('reports.csv.title'), `${start} ${t('reports.csv.to')} ${end}`]);
    rows.push([]);
    rows.push([t('reports.csv.summary')]);
    rows.push([t('reports.csv.income'), (report.summary.income / 100).toFixed(2)]);
    rows.push([t('reports.csv.expenses'), (report.summary.expenses / 100).toFixed(2)]);
    rows.push([t('reports.csv.netIncome'), (report.summary.net / 100).toFixed(2)]);
    rows.push([]);
    rows.push([t('reports.csv.byProperty'), t('reports.csv.income'), t('reports.csv.expenses'), t('reports.csv.net')]);
    report.properties.forEach((p) => {
      rows.push([p.address, (p.income / 100).toFixed(2), (p.expenses / 100).toFixed(2), (p.net / 100).toFixed(2)]);
    });
    rows.push([]);
    rows.push([t('reports.csv.byCategory'), t('reports.csv.amount')]);
    report.expenses_by_category.forEach((c) => {
      rows.push([categoryLabel(c.category, t), (c.amount / 100).toFixed(2)]);
    });

    const csv = rows.map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `praedium-report-${start}-to-${end}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  if (loading && !report) {
    return (
      <AppShell active="reports">
        <div className="pd-state"><p>{t('reports.loadingReports')}</p></div>
      </AppShell>
    );
  }

  if (error) {
    return (
      <AppShell active="reports">
        <div className="pd-state"><p>{error}</p></div>
      </AppShell>
    );
  }

  return (
    <AppShell active="reports">
      <div className="pd-page-header pd-page-header-row">
        <div>
          <h1>{t('reports.pageTitle')}</h1>
          <p>{t('reports.pageSubtitle')}</p>
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button className="pd-btn pd-btn-secondary" onClick={exportCSV} disabled={!report}>{t('reports.exportCsv')}</button>
          <button className="pd-btn pd-btn-secondary" onClick={exportTransactionsCSV} disabled={!report || !report.transactions}>{t('reports.exportTransactions')}</button>
        </div>
      </div>

      <div className="pd-card">
        <div className="pd-range-row">
          <div className="pd-range-presets">
            {[
              { value: 'this_month', label: t('reports.presetThisMonth') },
              { value: 'last_month', label: t('reports.presetLastMonth') },
              { value: 'this_year', label: t('reports.presetThisYear') },
              { value: 'last_year', label: t('reports.presetLastYear') },
              { value: 'custom', label: t('reports.presetCustom') },
            ].map((p) => (
              <button
                key={p.value}
                className={`pd-btn ${preset === p.value ? 'pd-btn-primary' : 'pd-btn-secondary'}`}
                onClick={() => applyPreset(p.value)}
              >
                {p.label}
              </button>
            ))}
          </div>
          {preset === 'custom' && (
            <div className="pd-range-custom">
              <input aria-label={t('reports.customStartLabel')} className="pd-input" type="date" value={start} onChange={(e) => setStart(e.target.value)} />
              <span>{t('reports.to')}</span>
              <input aria-label={t('reports.customEndLabel')} className="pd-input" type="date" value={end} onChange={(e) => setEnd(e.target.value)} />
              <button className="pd-btn pd-btn-primary" onClick={applyCustomRange}>{t('reports.apply')}</button>
            </div>
          )}
        </div>
      </div>

      {report && (
        <>
          <div className="pd-chips">
            <div className="pd-chip"><b>{formatMoney(report.summary.income)}</b><span>{t('reports.income')}</span></div>
            <div className="pd-chip"><b>{formatMoney(report.summary.expenses)}</b><span>{t('reports.expenses')}</span></div>
            <div className="pd-chip"><b>{formatMoney(report.summary.net)}</b><span>{t('reports.netIncome')}</span></div>
          </div>

          <h2 className="pd-section-title">{t('reports.byProperty')}</h2>
          {report.properties.length === 0 ? (
            <p className="pd-empty">{t('reports.noPropertiesYet')}</p>
          ) : (
            <div className="pd-table-wrap" style={{ marginBottom: 28 }}>
              <table className="pd-table pd-table-stack">
                <thead>
                  <tr>
                    <th>{t('reports.colProperty')}</th>
                    <th>{t('reports.colIncome')}</th>
                    <th>{t('reports.colExpenses')}</th>
                    <th>{t('reports.colNet')}</th>
                  </tr>
                </thead>
                <tbody>
                  {report.properties.map((p) => (
                    <tr key={p.id}>
                      <td data-label={t('reports.colProperty')}>{p.address}</td>
                      <td data-label={t('reports.colIncome')}>{formatMoney(p.income)}</td>
                      <td data-label={t('reports.colExpenses')}>{formatMoney(p.expenses)}</td>
                      <td data-label={t('reports.colNet')}>{formatMoney(p.net)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {report.expenses_by_category.length > 0 && (
            <>
              <h2 className="pd-section-title">{t('reports.expensesByCategory')}</h2>
              <div className="pd-table-wrap" style={{ marginBottom: 28 }}>
                <table className="pd-table pd-table-stack">
                  <thead>
                    <tr>
                      <th>{t('reports.colCategory')}</th>
                      <th>{t('reports.colAmount')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.expenses_by_category.map((c) => (
                      <tr key={c.category}>
                        <td data-label={t('reports.colCategory')}>{categoryLabel(c.category, t)}</td>
                        <td data-label={t('reports.colAmount')}>{formatMoney(c.amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </>
      )}

      <TaxSummary t={t} />
      <AccountingExport />

      <div className="pd-page-header-row">
        <h2 className="pd-section-title" style={{ margin: 0 }}>{t('reports.expensesHeading')}</h2>
        <button className="pd-btn pd-btn-primary" onClick={openExpenseForm} disabled={properties.length === 0}>
          {t('reports.addExpense')}
        </button>
      </div>
      <div className="pd-filter-row" style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 16 }}>
        <select aria-label={t('reports.filterByPropertyLabel')} className="pd-select" style={{ maxWidth: 220 }} value={filterProperty} onChange={(e) => setFilterProperty(e.target.value)}>
          <option value="">{t('reports.allProperties')}</option>
          {properties.map((p) => (
            <option key={p.id} value={p.id}>{p.address}</option>
          ))}
        </select>
        <select aria-label={t('reports.filterByCategoryLabel')} className="pd-select" style={{ maxWidth: 200 }} value={filterCategory} onChange={(e) => setFilterCategory(e.target.value)}>
          <option value="">{t('reports.allCategories')}</option>
          {EXPENSE_CATEGORIES.map((c) => (
            <option key={c} value={c}>{categoryLabel(c, t)}</option>
          ))}
        </select>
        <input aria-label={t('reports.filterByDateLabel')} type="date" className="pd-input" style={{ maxWidth: 170 }} value={filterDate} onChange={(e) => setFilterDate(e.target.value)} />
        {(filterProperty || filterCategory || filterDate) && (
          <button type="button" className="pd-btn pd-btn-secondary" onClick={() => { setFilterProperty(''); setFilterCategory(''); setFilterDate(''); }}>{t('reports.clearFilters')}</button>
        )}
      </div>
      {properties.length === 0 && <p className="pd-empty">{t('reports.addPropertyFirst')}</p>}

      {expenseFormOpen && (
        <div className="pd-card">
          <div className="pd-ai-head">
            <h2 className="pd-section-title">{t('reports.newExpense')}</h2>
            <label className={`pd-btn pd-btn-secondary pd-ai-btn${scanning ? ' is-busy' : ''}`} htmlFor="expense-scan-file">
              <span className="pd-ai-spark" aria-hidden="true">✦</span>
              {scanning ? t('reports.scanning') : t('reports.scanReceipt')}
            </label>
            <input
              id="expense-scan-file"
              ref={scanInputRef}
              type="file"
              accept={AI_ACCEPT}
              className="pd-visually-hidden"
              onChange={scanReceipt}
              disabled={scanning}
            />
          </div>
          <p className="pd-ai-hint">{t('reports.scanHint')}</p>
          {formError && <div className="pd-alert">{formError}</div>}
          {scanNote && <div className="pd-ai-note">{scanNote}</div>}
          <form onSubmit={submitExpense}>
            <div className="pd-form-row">
              <div className="pd-field">
                <label htmlFor="expense-property">{t('reports.fieldProperty')}</label>
                <select
                  id="expense-property"
                  className="pd-select"
                  value={expenseForm.property_id}
                  onChange={(e) => setExpenseForm({ ...expenseForm, property_id: e.target.value })}
                >
                  {properties.map((p) => (
                    <option key={p.id} value={p.id}>{p.address}</option>
                  ))}
                </select>
              </div>
              <div className="pd-field">
                <label htmlFor="expense-category">{t('reports.fieldCategory')}</label>
                <select
                  id="expense-category"
                  className="pd-select"
                  value={expenseForm.category}
                  onChange={(e) => setExpenseForm({ ...expenseForm, category: e.target.value })}
                >
                  {EXPENSE_CATEGORIES.map((c) => (
                    <option key={c} value={c}>{categoryLabel(c, t)}</option>
                  ))}
                </select>
              </div>
            </div>
            <div className="pd-form-row">
              <div className="pd-field">
                <label htmlFor="expense-amount">{t('reports.fieldAmount')}</label>
                <input
                  id="expense-amount"
                  className="pd-input"
                  type="number"
                  step="0.01"
                  min="0"
                  value={expenseForm.amount}
                  onChange={(e) => setExpenseForm({ ...expenseForm, amount: e.target.value })}
                  placeholder="250.00"
                />
              </div>
              <div className="pd-field">
                <label htmlFor="expense-date">{t('reports.fieldDate')}</label>
                <input
                  id="expense-date"
                  className="pd-input"
                  type="date"
                  value={expenseForm.expense_date}
                  onChange={(e) => setExpenseForm({ ...expenseForm, expense_date: e.target.value })}
                />
              </div>
            </div>
            <div className="pd-field">
              <label htmlFor="expense-notes">{t('reports.fieldNotes')}</label>
              <input
                id="expense-notes"
                className="pd-input"
                value={expenseForm.notes}
                onChange={(e) => setExpenseForm({ ...expenseForm, notes: e.target.value })}
                placeholder={t('reports.notesPlaceholder')}
              />
            </div>
            <div className="pd-form-actions">
              <button type="submit" className="pd-btn pd-btn-primary">{t('reports.saveExpense')}</button>
              <button type="button" className="pd-btn pd-btn-secondary" onClick={closeExpenseForm}>{t('reports.cancel')}</button>
            </div>
          </form>
        </div>
      )}

      {filteredExpenses.length === 0 ? (
        <p className="pd-empty">{expenses.length === 0 ? t('reports.noExpensesLogged') : t('reports.noExpensesMatchFilters')}</p>
      ) : (
        <div className="pd-table-wrap">
          <table className="pd-table pd-table-stack">
            <thead>
              <tr>
                <th>{t('reports.colDate')}</th>
                <th>{t('reports.colProperty')}</th>
                <th>{t('reports.colCategory')}</th>
                <th>{t('reports.colNotes')}</th>
                <th>{t('reports.colAmount')}</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {filteredExpenses.map((e) => (
                <tr key={e.id}>
                  <td data-label={t('reports.colDate')}>{e.expense_date}</td>
                  <td data-label={t('reports.colProperty')}>{propertyAddress(e.property_id)}</td>
                  <td data-label={t('reports.colCategory')}><span className={`pd-badge ${categoryBadgeClass(e.category)}`}>{categoryLabel(e.category, t)}</span></td>
                  <td data-label={t('reports.colNotes')}>{e.notes || '—'}</td>
                  <td data-label={t('reports.colAmount')}>{formatMoney(e.amount)}</td>
                  <td>
                    <button className="pd-btn pd-btn-danger" onClick={() => deleteExpense(e)}>{t('reports.delete')}</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </AppShell>
  );
}
