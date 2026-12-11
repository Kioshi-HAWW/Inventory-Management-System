'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';
import {
  ArrowLeft,
  Printer,
  IndianRupee,
  CheckCircle2,
  XCircle,
  Loader2,
  X,
} from 'lucide-react';
import type {
  InvoiceRecord,
  InvoiceItemRecord,
  InvoicePaymentRecord,
  InvoiceStatus,
} from '@/lib/types/invoices';

interface BusinessInfo {
  id: string;
  name: string;
  legal_name: string | null;
  gstin: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  pincode: string | null;
}

interface Props {
  business: BusinessInfo;
  invoice: InvoiceRecord;
  items: InvoiceItemRecord[];
  payments: InvoicePaymentRecord[];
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
  partially_paid: { label: 'Partially Paid', cls: 'amber' },
  paid: { label: 'Paid', cls: 'green' },
  overdue: { label: 'Overdue', cls: 'red' },
  cancelled: { label: 'Cancelled', cls: 'red' },
};

export default function InvoiceDetailClient({
  business,
  invoice: initialInvoice,
  items,
  payments: initialPayments,
  userRole,
}: Props) {
  const router = useRouter();
  const supabase = createClient();

  const [invoice, setInvoice] = useState(initialInvoice);
  const [payments, setPayments] = useState(initialPayments);

  useEffect(() => {
    setInvoice(initialInvoice);
  }, [initialInvoice]);

  useEffect(() => {
    setPayments(initialPayments);
  }, [initialPayments]);

  const [payOpen, setPayOpen] = useState(false);
  const [payAmount, setPayAmount] = useState('');
  const [payDate, setPayDate] = useState(new Date().toISOString().split('T')[0]);
  const [payMethod, setPayMethod] = useState('UPI / Bank Transfer');
  const [payRef, setPayRef] = useState('');
  const [payNotes, setPayNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const canManage = userRole === 'owner' || userRole === 'manager' || userRole === 'accountant';
  const balanceDue = Math.max(0, invoice.total_amount - invoice.amount_paid);
  const badge = STATUS_BADGE[invoice.status] ?? { label: invoice.status, cls: 'grey' };

  const gross = invoice.material_subtotal + invoice.labour_charges + invoice.additional_charges;
  const discountAmount =
    invoice.discount_type === 'percent'
      ? Math.round(((gross * Math.min(100, invoice.discount_value)) / 100) * 100) / 100
      : Math.min(gross, invoice.discount_value);

  function openPaymentModal() {
    setPayAmount(balanceDue.toFixed(2));
    setPayRef('');
    setPayNotes('');
    setError('');
    setPayOpen(true);
  }

  async function handleRecordPayment(e: React.FormEvent) {
    e.preventDefault();
    const amt = parseFloat(payAmount);
    if (!amt || amt <= 0) {
      setError('Enter a valid payment amount.');
      return;
    }

    setBusy(true);
    setError('');
    const { error: rpcErr } = await supabase.rpc('record_invoice_payment', {
      p_invoice_id: invoice.id,
      p_amount: amt,
      p_payment_date: payDate,
      p_method: payMethod,
      p_reference_number: payRef.trim() || null,
      p_notes: payNotes.trim() || null,
    });
    setBusy(false);

    if (rpcErr) {
      setError(rpcErr.message);
      return;
    }

    setPayOpen(false);
    router.refresh();
  }

  async function handleIssueDraft() {
    setBusy(true);
    setError('');
    const { error: rpcErr } = await supabase.rpc('issue_draft_invoice', {
      p_invoice_id: invoice.id,
    });
    setBusy(false);
    if (rpcErr) {
      setError(rpcErr.message);
      return;
    }
    router.refresh();
  }

  async function handleCancel() {
    setBusy(true);
    setError('');
    const { error: rpcErr } = await supabase.rpc('cancel_invoice', {
      p_invoice_id: invoice.id,
    });
    setBusy(false);
    if (rpcErr) {
      setError(rpcErr.message);
      return;
    }
    router.refresh();
  }

  const businessAddress = [business.address, business.city, business.state, business.pincode]
    .filter(Boolean)
    .join(', ');

  return (
    <div>
      {/* Top Action Bar (hidden when printing) */}
      <div
        className="no-print"
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 12,
          flexWrap: 'wrap',
          marginBottom: 18,
        }}
      >
        <Link
          href="/dashboard/invoices"
          className="subtle-button"
          style={{ display: 'inline-flex', alignItems: 'center', gap: 6, textDecoration: 'none' }}
        >
          <ArrowLeft size={14} /> Back to Invoices
        </Link>

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="subtle-button"
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '10px 14px', fontSize: 12, fontWeight: 700 }}
            onClick={() => window.print()}
          >
            <Printer size={14} /> Print / Save PDF
          </button>

          {canManage && invoice.status === 'draft' && (
            <button
              type="button"
              className="primary-button compact"
              disabled={busy}
              onClick={handleIssueDraft}
            >
              <CheckCircle2 size={14} /> Issue Bill
            </button>
          )}

          {canManage && invoice.status !== 'cancelled' && balanceDue > 0 && (
            <button
              type="button"
              className="primary-button compact"
              disabled={busy}
              onClick={openPaymentModal}
            >
              <IndianRupee size={14} /> Record Payment
            </button>
          )}

          {canManage && invoice.status !== 'cancelled' && invoice.amount_paid === 0 && (
            <button
              type="button"
              className="danger-button"
              style={{ padding: '9px 13px', fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 5 }}
              disabled={busy}
              onClick={handleCancel}
            >
              <XCircle size={14} /> Cancel
            </button>
          )}
        </div>
      </div>

      {error && <div className="notice error no-print" style={{ marginBottom: 16 }}>{error}</div>}

      {/* Printable Final Bill Sheet */}
      <section className="panel invoice-sheet" style={{ padding: 32 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 20, flexWrap: 'wrap', borderBottom: '1px solid var(--line)', paddingBottom: 20 }}>
          <div>
            <p className="eyebrow" style={{ marginBottom: 4 }}>FINAL BILL / TAX INVOICE</p>
            <h1 style={{ font: '800 24px Manrope, sans-serif', margin: 0 }}>
              {business.legal_name || business.name}
            </h1>
            {business.gstin && (
              <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>
                GSTIN: <strong>{business.gstin}</strong>
              </div>
            )}
            {businessAddress && (
              <div className="muted" style={{ fontSize: 12, marginTop: 2 }}>{businessAddress}</div>
            )}
            {(business.phone || business.email) && (
              <div className="muted" style={{ fontSize: 12, marginTop: 2 }}>
                {[business.phone, business.email].filter(Boolean).join(' • ')}
              </div>
            )}
          </div>

          <div style={{ textAlign: 'right' }}>
            <span className={`badge ${badge.cls}`}>{badge.label}</span>
            <h2 style={{ font: '800 20px Manrope, sans-serif', margin: '10px 0 4px' }}>
              {invoice.invoice_number}
            </h2>
            <div className="muted" style={{ fontSize: 12 }}>
              Bill Date: <strong>{fmtDate(invoice.invoice_date)}</strong>
            </div>
            {invoice.due_date && (
              <div className="muted" style={{ fontSize: 12 }}>
                Due Date: <strong>{fmtDate(invoice.due_date)}</strong>
              </div>
            )}
          </div>
        </div>

        {/* Customer & Project Block */}
        <div className="detail-grid" style={{ marginTop: 20 }}>
          <div className="detail-box">
            <label>BILL TO</label>
            <strong>{invoice.customers?.name ?? 'Customer'}</strong>
            {invoice.customers?.gstin && (
              <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>
                GSTIN: {invoice.customers.gstin}
              </div>
            )}
            {invoice.customers?.phone && (
              <div className="muted" style={{ fontSize: 12, marginTop: 2 }}>
                {invoice.customers.phone}
              </div>
            )}
            {invoice.customers?.billing_address && (
              <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>
                {invoice.customers.billing_address}
              </div>
            )}
          </div>

          <div className="detail-box">
            <label>PROJECT / SITE REFERENCE</label>
            <strong>
              {invoice.projects
                ? `${invoice.projects.project_code} — ${invoice.projects.name}`
                : 'Direct Material & Service Bill'}
            </strong>
            {invoice.projects?.site_address && (
              <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>
                Site: {invoice.projects.site_address}
              </div>
            )}
          </div>
        </div>

        {/* Itemized Table */}
        <div className="table-wrap" style={{ marginTop: 18 }}>
          <table className="data-table">
            <thead>
              <tr>
                <th style={{ width: 46 }}>#</th>
                <th>ITEM / DESCRIPTION</th>
                <th>UNIT</th>
                <th style={{ textAlign: 'right' }}>QTY</th>
                <th style={{ textAlign: 'right' }}>RATE (₹)</th>
                <th style={{ textAlign: 'right' }}>AMOUNT (₹)</th>
              </tr>
            </thead>
            <tbody>
              {items.map((it, idx) => (
                <tr key={it.id}>
                  <td className="muted">{idx + 1}</td>
                  <td>
                    <strong>{it.description}</strong>
                  </td>
                  <td className="muted">{it.unit}</td>
                  <td style={{ textAlign: 'right' }}>{it.quantity}</td>
                  <td style={{ textAlign: 'right' }}>{money(it.unit_price)}</td>
                  <td style={{ textAlign: 'right' }}>
                    <strong>{money(it.line_total)}</strong>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Totals & Notes */}
        <div className="middle-grid" style={{ marginTop: 22, marginBottom: 0 }}>
          <div>
            {invoice.notes && (
              <div style={{ marginBottom: 12 }}>
                <div className="eyebrow" style={{ marginBottom: 4 }}>NOTES</div>
                <p style={{ margin: 0, fontSize: 12 }} className="muted">{invoice.notes}</p>
              </div>
            )}
            {invoice.terms && (
              <div>
                <div className="eyebrow" style={{ marginBottom: 4 }}>TERMS &amp; CONDITIONS</div>
                <p style={{ margin: 0, fontSize: 12 }} className="muted">{invoice.terms}</p>
              </div>
            )}
          </div>

          <div className="detail-box" style={{ display: 'grid', gap: 8, fontSize: 13 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span className="muted">Items Subtotal</span>
              <span>{money(invoice.material_subtotal)}</span>
            </div>
            {invoice.labour_charges > 0 && (
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span className="muted">Labour Charges</span>
                <span>{money(invoice.labour_charges)}</span>
              </div>
            )}
            {invoice.additional_charges > 0 && (
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span className="muted">Additional Charges</span>
                <span>{money(invoice.additional_charges)}</span>
              </div>
            )}
            {discountAmount > 0 && (
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span className="muted">
                  Discount {invoice.discount_type === 'percent' ? `(${invoice.discount_value}%)` : ''}
                </span>
                <span style={{ color: '#c0392b' }}>-{money(discountAmount)}</span>
              </div>
            )}
            {invoice.tax_rate > 0 && (
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span className="muted">GST / Tax ({invoice.tax_rate}%)</span>
                <span>+{money(invoice.tax_amount)}</span>
              </div>
            )}
            <div
              style={{
                borderTop: '1px solid var(--line)',
                paddingTop: 10,
                marginTop: 2,
                display: 'flex',
                justifyContent: 'space-between',
                fontSize: 17,
              }}
            >
              <strong>Final Bill Total</strong>
              <strong>{money(invoice.total_amount)}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
              <span className="muted">Amount Paid</span>
              <span className="stock-ok">{money(invoice.amount_paid)}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14 }}>
              <strong>Balance Due</strong>
              <strong className={balanceDue > 0 ? 'stock-low' : 'stock-ok'}>
                {money(balanceDue)}
              </strong>
            </div>
          </div>
        </div>
      </section>

      {/* Payment History (not printed) */}
      <section className="panel no-print" style={{ marginTop: 20 }}>
        <div className="panel-heading">
          <div>
            <h2>Payment History</h2>
            <p>Payments received against {invoice.invoice_number}</p>
          </div>
        </div>
        {payments.length === 0 ? (
          <p className="muted" style={{ fontSize: 12, marginTop: 14, marginBottom: 0 }}>
            No payments recorded yet.
          </p>
        ) : (
          <div className="table-wrap" style={{ marginTop: 14 }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>DATE</th>
                  <th>METHOD</th>
                  <th>REFERENCE</th>
                  <th>NOTES</th>
                  <th style={{ textAlign: 'right' }}>AMOUNT</th>
                </tr>
              </thead>
              <tbody>
                {payments.map((p) => (
                  <tr key={p.id}>
                    <td>{fmtDate(p.payment_date)}</td>
                    <td>{p.method || '—'}</td>
                    <td className="muted">{p.reference_number || '—'}</td>
                    <td className="muted">{p.notes || '—'}</td>
                    <td style={{ textAlign: 'right' }}>
                      <strong className="stock-ok">{money(p.amount)}</strong>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Record Payment Modal */}
      {payOpen && (
        <div className="modal-overlay no-print" onClick={() => setPayOpen(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <h2 style={{ margin: 0 }}>Record Payment</h2>
              <button type="button" className="icon-btn" onClick={() => setPayOpen(false)}>
                <X size={16} />
              </button>
            </div>
            <p style={{ marginBottom: 16 }}>
              Remaining balance on <strong>{invoice.invoice_number}</strong>: {money(balanceDue)}
            </p>
            <form className="form-stack" onSubmit={handleRecordPayment}>
              <label>
                Amount (₹) *
                <div className="input-wrap">
                  <input
                    type="number"
                    min="0.01"
                    max={balanceDue}
                    step="0.01"
                    value={payAmount}
                    onChange={(e) => setPayAmount(e.target.value)}
                    required
                  />
                </div>
              </label>
              <div className="form-row">
                <label>
                  Payment Date
                  <div className="input-wrap">
                    <input
                      type="date"
                      value={payDate}
                      onChange={(e) => setPayDate(e.target.value)}
                    />
                  </div>
                </label>
                <label>
                  Method
                  <select
                    className="select-input"
                    style={{ width: '100%', marginTop: 7 }}
                    value={payMethod}
                    onChange={(e) => setPayMethod(e.target.value)}
                  >
                    <option value="UPI / Bank Transfer">UPI / Bank Transfer</option>
                    <option value="Cash">Cash</option>
                    <option value="Cheque">Cheque</option>
                    <option value="Card">Card</option>
                  </select>
                </label>
              </div>
              <label>
                Reference / UTR #
                <div className="input-wrap">
                  <input
                    value={payRef}
                    onChange={(e) => setPayRef(e.target.value)}
                    placeholder="Optional transaction ID…"
                  />
                </div>
              </label>
              <label>
                Notes
                <div className="input-wrap">
                  <input
                    value={payNotes}
                    onChange={(e) => setPayNotes(e.target.value)}
                    placeholder="Optional notes…"
                  />
                </div>
              </label>
              {error && <div className="notice error">{error}</div>}
              <div className="modal-actions" style={{ marginTop: 8 }}>
                <button type="button" className="subtle-button" onClick={() => setPayOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className="primary-button compact" disabled={busy}>
                  {busy ? <Loader2 size={14} className="spin" /> : null}
                  Save Payment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
