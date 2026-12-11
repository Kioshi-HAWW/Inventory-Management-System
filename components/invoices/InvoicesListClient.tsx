'use client';

import { useState, useMemo, useDeferredValue } from 'react';
import { useRouter } from 'next/navigation';
import {
  Search,
  Plus,
  FileText,
  Eye,
  Calendar,
  Building2,
  BriefcaseBusiness,
  IndianRupee,
} from 'lucide-react';
import type { InvoiceRecord, InvoiceStatus } from '@/lib/types/invoices';

interface Props {
  invoices: InvoiceRecord[];
  userRole: string;
}

const money = (n: number) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(n);

const fmtDate = (d: string | null) => {
  if (!d) return '—';
  return new Date(d).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
};

const STATUS_BADGE: Record<InvoiceStatus, { label: string; cls: string }> = {
  draft: { label: 'Draft', cls: 'grey' },
  issued: { label: 'Issued', cls: 'blue' },
  partially_paid: { label: 'Partial', cls: 'amber' },
  paid: { label: 'Paid', cls: 'green' },
  overdue: { label: 'Overdue', cls: 'red' },
  cancelled: { label: 'Cancelled', cls: 'red' },
};

export default function InvoicesListClient({ invoices, userRole }: Props) {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query);
  const [statusFilter, setStatusFilter] = useState<'all' | InvoiceStatus>('all');

  const canCreate = userRole === 'owner' || userRole === 'manager' || userRole === 'accountant';

  const filtered = useMemo(() => {
    const q = deferredQuery.toLowerCase().trim();
    return invoices.filter((inv) => {
      const matchStatus = statusFilter === 'all' || inv.status === statusFilter;
      const matchSearch =
        !q ||
        inv.invoice_number.toLowerCase().includes(q) ||
        (inv.customers?.name ?? '').toLowerCase().includes(q) ||
        (inv.projects?.name ?? '').toLowerCase().includes(q) ||
        (inv.projects?.project_code ?? '').toLowerCase().includes(q);
      return matchStatus && matchSearch;
    });
  }, [invoices, deferredQuery, statusFilter]);

  const activeInvoices = useMemo(
    () => invoices.filter((i) => i.status !== 'cancelled'),
    [invoices]
  );

  const totalBilled = activeInvoices.reduce((s, i) => s + i.total_amount, 0);
  const totalCollected = activeInvoices.reduce((s, i) => s + i.amount_paid, 0);
  const totalOutstanding = Math.max(0, totalBilled - totalCollected);

  return (
    <div>
      <div className="inv-header">
        <div>
          <p className="eyebrow">BILLING &bull; FINAL INVOICES</p>
          <h1>Customer Invoices &amp; Bills</h1>
          <p className="muted">
            Create itemized final bills with custom rates, labour, GST, and track customer payments.
          </p>
        </div>
        {canCreate && (
          <button
            className="primary-button"
            onClick={() => router.push('/dashboard/invoices/new')}
          >
            <Plus size={15} /> Create Final Bill
          </button>
        )}
      </div>

      {/* Summary KPIs */}
      <div className="stats-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))' }}>
        <div className="stat-card" style={{ minHeight: 112 }}>
          <div className="stat-icon blue"><FileText size={17} /></div>
          <span className="stat-title">Total Billed</span>
          <strong className="stat-value">{money(totalBilled)}</strong>
          <span className="stat-detail">{activeInvoices.length} active bills</span>
        </div>
        <div className="stat-card" style={{ minHeight: 112 }}>
          <div className="stat-icon green"><IndianRupee size={17} /></div>
          <span className="stat-title">Collected</span>
          <strong className="stat-value">{money(totalCollected)}</strong>
          <span className="stat-detail">Payments received</span>
        </div>
        <div className="stat-card" style={{ minHeight: 112 }}>
          <div className="stat-icon amber"><IndianRupee size={17} /></div>
          <span className="stat-title">Outstanding</span>
          <strong className="stat-value">{money(totalOutstanding)}</strong>
          <span className="stat-detail">Balance due</span>
        </div>
      </div>

      <div className="inv-toolbar">
        <div className="inv-search">
          <Search size={14} />
          <input
            placeholder="Search by invoice #, customer, or project…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>

        <select
          className="select-input"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | InvoiceStatus)}
        >
          <option value="all">All statuses</option>
          <option value="draft">Draft</option>
          <option value="issued">Issued</option>
          <option value="partially_paid">Partially Paid</option>
          <option value="paid">Paid</option>
          <option value="cancelled">Cancelled</option>
        </select>

        <span className="badge grey">
          {filtered.length} {filtered.length === 1 ? 'bill' : 'bills'}
        </span>
      </div>

      <div className="table-wrap">
        {filtered.length === 0 ? (
          <div className="empty-table">
            <FileText size={32} />
            <p><strong>No customer bills found</strong></p>
            <p className="muted" style={{ fontSize: 12, marginTop: 4 }}>
              {query || statusFilter !== 'all'
                ? 'Try clearing your search or status filter.'
                : 'Create your first final bill to invoice a customer or project.'}
            </p>
            {!query && statusFilter === 'all' && canCreate && (
              <button
                className="primary-button"
                style={{ marginTop: 14 }}
                onClick={() => router.push('/dashboard/invoices/new')}
              >
                <Plus size={14} /> Create First Bill
              </button>
            )}
          </div>
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th>INVOICE #</th>
                <th>DATE</th>
                <th>CUSTOMER</th>
                <th>PROJECT</th>
                <th>STATUS</th>
                <th>TOTAL BILL</th>
                <th>BALANCE DUE</th>
                <th style={{ textAlign: 'right' }}>ACTIONS</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((inv) => {
                const badge = STATUS_BADGE[inv.status] ?? { label: inv.status, cls: 'grey' };
                const due = Math.max(0, inv.total_amount - inv.amount_paid);
                return (
                  <tr key={inv.id}>
                    <td>
                      <strong style={{ fontFamily: 'Manrope, sans-serif' }}>{inv.invoice_number}</strong>
                    </td>
                    <td>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                        <Calendar size={13} className="muted" />
                        {fmtDate(inv.invoice_date)}
                      </span>
                    </td>
                    <td>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                        <Building2 size={13} className="muted" />
                        {inv.customers?.name ?? '—'}
                      </span>
                    </td>
                    <td>
                      {inv.projects ? (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12 }}>
                          <BriefcaseBusiness size={13} className="muted" />
                          {inv.projects.project_code}
                        </span>
                      ) : (
                        <span className="muted">—</span>
                      )}
                    </td>
                    <td>
                      <span className={`badge ${badge.cls}`}>{badge.label}</span>
                    </td>
                    <td>
                      <strong>{money(inv.total_amount)}</strong>
                    </td>
                    <td>
                      <span className={due > 0 && inv.status !== 'cancelled' ? 'stock-low' : 'muted'}>
                        {inv.status === 'cancelled' ? '—' : money(due)}
                      </span>
                    </td>
                    <td className="actions">
                      <button
                        className="subtle-button"
                        style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '6px 10px' }}
                        onClick={() => router.push(`/dashboard/invoices/${inv.id}`)}
                      >
                        <Eye size={13} /> View Bill
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
