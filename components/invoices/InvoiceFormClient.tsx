'use client';

import { useState, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';
import {
  ArrowLeft,
  Plus,
  Trash2,
  Loader2,
  FileText,
  Calculator,
  BriefcaseBusiness,
  CheckCircle2,
} from 'lucide-react';

interface CustomerOption {
  id: string;
  name: string;
  phone: string | null;
  gstin: string | null;
  billing_address: string | null;
  shipping_address: string | null;
}

interface ProjectOption {
  id: string;
  project_code: string;
  name: string;
  customer_id: string | null;
}

interface ProductOption {
  id: string;
  name: string;
  sku: string | null;
  unit: string;
  selling_price: number;
  cost_price: number;
  current_stock: number;
}

interface ProjectMaterialOption {
  project_id: string;
  product_id: string;
  net_quantity: number;
  product_name: string;
  unit: string;
  selling_price: number;
}

interface BillLine {
  id: string;
  product_id: string;
  description: string;
  unit: string;
  quantity: string;
  unit_price: string;
}

interface Props {
  customers: CustomerOption[];
  projects: ProjectOption[];
  products: ProductOption[];
  projectMaterials: ProjectMaterialOption[];
}

const money = (n: number) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(n);

export default function InvoiceFormClient({
  customers,
  projects,
  products,
  projectMaterials,
}: Props) {
  const router = useRouter();
  const supabase = createClient();

  const todayStr = new Date().toISOString().split('T')[0];
  const autoInv = (() => {
    const d = new Date();
    const ymd = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(
      d.getDate()
    ).padStart(2, '0')}`;
    const rand = Math.floor(100 + Math.random() * 900);
    return `INV-${ymd}-${rand}`;
  })();

  const [customerId, setCustomerId] = useState('');
  const [projectId, setProjectId] = useState('');
  const [invoiceNumber, setInvoiceNumber] = useState(autoInv);
  const [invoiceDate, setInvoiceDate] = useState(todayStr);
  const [dueDate, setDueDate] = useState('');
  const [deductStock, setDeductStock] = useState(false);

  const [lines, setLines] = useState<BillLine[]>([
    { id: '1', product_id: '', description: '', unit: 'pcs', quantity: '1', unit_price: '0' },
  ]);

  // Adjustable charges, discount & tax
  const [labourCharges, setLabourCharges] = useState('0');
  const [additionalCharges, setAdditionalCharges] = useState('0');
  const [discountType, setDiscountType] = useState<'amount' | 'percent'>('amount');
  const [discountValue, setDiscountValue] = useState('0');
  const [taxRate, setTaxRate] = useState('18');
  const [notes, setNotes] = useState('');
  const [terms, setTerms] = useState('Payment due within 15 days of invoice date.');

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const selectedCustomer = customers.find((c) => c.id === customerId) ?? null;

  const projectItemsForSelected = useMemo(
    () => projectMaterials.filter((pm) => pm.project_id === projectId && pm.net_quantity > 0),
    [projectMaterials, projectId]
  );

  function handleProjectChange(nextProjectId: string) {
    setProjectId(nextProjectId);
    const proj = projects.find((p) => p.id === nextProjectId);
    if (proj?.customer_id && !customerId) {
      setCustomerId(proj.customer_id);
    }
  }

  function loadProjectMaterials() {
    if (projectItemsForSelected.length === 0) return;
    setLines(
      projectItemsForSelected.map((pm, idx) => ({
        id: `pm-${Date.now()}-${idx}`,
        product_id: pm.product_id,
        description: pm.product_name,
        unit: pm.unit || 'pcs',
        quantity: String(pm.net_quantity),
        unit_price: String(pm.selling_price || 0),
      }))
    );
    // Project materials were already issued from warehouse stock
    setDeductStock(false);
  }

  function handleProductSelect(lineId: string, productId: string) {
    const prod = products.find((p) => p.id === productId);
    setLines((prev) =>
      prev.map((l) => {
        if (l.id !== lineId) return l;
        if (!prod) return { ...l, product_id: '' };
        return {
          ...l,
          product_id: productId,
          description: prod.name,
          unit: prod.unit || 'pcs',
          unit_price: String(prod.selling_price ?? 0),
        };
      })
    );
  }

  function updateLine(lineId: string, patch: Partial<BillLine>) {
    setLines((prev) => prev.map((l) => (l.id === lineId ? { ...l, ...patch } : l)));
  }

  function addLine() {
    setLines((prev) => [
      ...prev,
      {
        id: String(Date.now() + Math.random()),
        product_id: '',
        description: '',
        unit: 'pcs',
        quantity: '1',
        unit_price: '0',
      },
    ]);
  }

  function removeLine(lineId: string) {
    if (lines.length <= 1) return;
    setLines((prev) => prev.filter((l) => l.id !== lineId));
  }

  // Live bill math
  const materialSubtotal = lines.reduce((sum, l) => {
    const q = Math.max(0, parseFloat(l.quantity) || 0);
    const p = Math.max(0, parseFloat(l.unit_price) || 0);
    return sum + Math.round(q * p * 100) / 100;
  }, 0);

  const numLabour = Math.max(0, parseFloat(labourCharges) || 0);
  const numAdditional = Math.max(0, parseFloat(additionalCharges) || 0);
  const gross = materialSubtotal + numLabour + numAdditional;

  const numDiscVal = Math.max(0, parseFloat(discountValue) || 0);
  const discountAmount =
    discountType === 'percent'
      ? Math.round((gross * Math.min(100, numDiscVal)) / 100 * 100) / 100
      : Math.min(gross, numDiscVal);

  const taxable = Math.max(0, gross - discountAmount);
  const numTaxRate = Math.max(0, parseFloat(taxRate) || 0);
  const taxAmount = Math.round(((taxable * numTaxRate) / 100) * 100) / 100;
  const grandTotal = Math.round((taxable + taxAmount) * 100) / 100;

  async function submitInvoice(targetStatus: 'draft' | 'issued') {
    setError('');
    if (!customerId) {
      setError('Please select a customer.');
      return;
    }
    if (!invoiceNumber.trim()) {
      setError('Invoice number is required.');
      return;
    }

    const validLines = lines.filter(
      (l) => l.description.trim() && (parseFloat(l.quantity) || 0) > 0
    );
    if (validLines.length === 0) {
      setError('Add at least one item with a description and quantity greater than zero.');
      return;
    }

    for (const l of validLines) {
      if ((parseFloat(l.unit_price) || 0) < 0) {
        setError(`Unit price for "${l.description}" cannot be negative.`);
        return;
      }
    }

    setSaving(true);
    const { data: newId, error: rpcErr } = await supabase.rpc('create_invoice', {
      p_customer_id: customerId,
      p_project_id: projectId || null,
      p_invoice_number: invoiceNumber.trim(),
      p_invoice_date: invoiceDate || todayStr,
      p_due_date: dueDate || null,
      p_status: targetStatus,
      p_items: validLines.map((l) => ({
        product_id: l.product_id || null,
        description: l.description.trim(),
        unit: l.unit.trim() || 'pcs',
        quantity: parseFloat(l.quantity),
        unit_price: parseFloat(l.unit_price) || 0,
      })),
      p_labour_charges: numLabour,
      p_additional_charges: numAdditional,
      p_discount_type: discountType,
      p_discount_value: numDiscVal,
      p_tax_rate: numTaxRate,
      p_notes: notes.trim() || null,
      p_terms: terms.trim() || null,
      p_deduct_stock: deductStock && targetStatus === 'issued',
    });

    setSaving(false);
    if (rpcErr) {
      setError(rpcErr.message);
      return;
    }

    router.push(`/dashboard/invoices/${newId}`);
    router.refresh();
  }

  return (
    <div>
      <div style={{ marginBottom: 18 }}>
        <Link
          href="/dashboard/invoices"
          className="subtle-button"
          style={{ display: 'inline-flex', alignItems: 'center', gap: 6, textDecoration: 'none' }}
        >
          <ArrowLeft size={14} /> Back to Invoices
        </Link>
      </div>

      <div className="inv-header">
        <div>
          <p className="eyebrow">BILLING &bull; NEW FINAL BILL</p>
          <h1>Create Customer Final Bill</h1>
          <p className="muted">
            Select items or load project materials, adjust unit prices, labour, discount, and GST to generate the final bill.
          </p>
        </div>
      </div>

      {error && <div className="notice error" style={{ marginBottom: 18 }}>{error}</div>}

      {/* Header Details */}
      <div className="panel" style={{ marginBottom: 20 }}>
        <div className="panel-heading">
          <div>
            <h2>Customer &amp; Bill Information</h2>
            <p>Select the client, optional job site project, and billing dates</p>
          </div>
          <FileText size={18} className="muted" />
        </div>

        <div className="form-row three" style={{ marginTop: 18 }}>
          <label>
            Customer / Client <span style={{ color: '#c0392b' }}>*</span>
            <select
              className="select-input"
              style={{ width: '100%', marginTop: 7 }}
              value={customerId}
              onChange={(e) => setCustomerId(e.target.value)}
            >
              <option value="">Select customer…</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} {c.gstin ? `(${c.gstin})` : ''}
                </option>
              ))}
            </select>
            {customers.length === 0 && (
              <span className="muted" style={{ fontSize: 11, display: 'block', marginTop: 4 }}>
                No customers yet — <Link href="/dashboard/customers">add a customer first</Link>.
              </span>
            )}
          </label>

          <label>
            Project / Work Order <span className="muted" style={{ fontWeight: 400 }}>(optional)</span>
            <select
              className="select-input"
              style={{ width: '100%', marginTop: 7 }}
              value={projectId}
              onChange={(e) => handleProjectChange(e.target.value)}
            >
              <option value="">Direct Counter / No Project</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.project_code} — {p.name}
                </option>
              ))}
            </select>
          </label>

          <label>
            Invoice / Bill # <span style={{ color: '#c0392b' }}>*</span>
            <div className="input-wrap" style={{ marginTop: 7 }}>
              <input
                value={invoiceNumber}
                onChange={(e) => setInvoiceNumber(e.target.value)}
                required
              />
            </div>
          </label>
        </div>

        <div className="form-row three" style={{ marginTop: 14 }}>
          <label>
            Bill Date
            <div className="input-wrap" style={{ marginTop: 7 }}>
              <input
                type="date"
                value={invoiceDate}
                onChange={(e) => setInvoiceDate(e.target.value)}
              />
            </div>
          </label>

          <label>
            Due Date <span className="muted" style={{ fontWeight: 400 }}>(optional)</span>
            <div className="input-wrap" style={{ marginTop: 7 }}>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
              />
            </div>
          </label>

          <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', gap: 8 }}>
            {projectItemsForSelected.length > 0 && (
              <button
                type="button"
                className="subtle-button"
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6, height: 43, justifyContent: 'center', fontWeight: 700, color: '#246bfd' }}
                onClick={loadProjectMaterials}
              >
                <BriefcaseBusiness size={14} /> Load {projectItemsForSelected.length} Project Materials
              </button>
            )}
          </div>
        </div>

        {selectedCustomer && (
          <div className="detail-box" style={{ marginTop: 14, padding: 12, fontSize: 12 }}>
            <strong>{selectedCustomer.name}</strong>
            {selectedCustomer.gstin && <span className="badge blue" style={{ marginLeft: 8 }}>{selectedCustomer.gstin}</span>}
            {selectedCustomer.billing_address && (
              <div className="muted" style={{ marginTop: 4 }}>{selectedCustomer.billing_address}</div>
            )}
          </div>
        )}
      </div>

      {/* Adjustable Bill Line Items */}
      <div className="panel" style={{ marginBottom: 20 }}>
        <div className="panel-heading">
          <div>
            <h2>Bill Items &amp; Adjustable Pricing ({lines.length})</h2>
            <p>Pick from inventory or enter custom items, then adjust quantity and unit rate as needed</p>
          </div>
          <button
            type="button"
            className="subtle-button"
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
            onClick={addLine}
          >
            <Plus size={14} /> Add Item Row
          </button>
        </div>

        <div className="table-wrap" style={{ marginTop: 16 }}>
          <table className="data-table">
            <thead>
              <tr>
                <th style={{ minWidth: 180 }}>CATALOGUE PRODUCT</th>
                <th style={{ minWidth: 200 }}>BILL DESCRIPTION *</th>
                <th style={{ width: 90 }}>UNIT</th>
                <th style={{ width: 100 }}>QTY *</th>
                <th style={{ width: 130 }}>UNIT RATE (₹) *</th>
                <th style={{ width: 120 }}>LINE TOTAL</th>
                <th style={{ width: 48 }}></th>
              </tr>
            </thead>
            <tbody>
              {lines.map((l) => {
                const lineTotal =
                  Math.max(0, parseFloat(l.quantity) || 0) *
                  Math.max(0, parseFloat(l.unit_price) || 0);
                return (
                  <tr key={l.id}>
                    <td>
                      <select
                        className="select-input"
                        style={{ width: '100%', minWidth: 160 }}
                        value={l.product_id}
                        onChange={(e) => handleProductSelect(l.id, e.target.value)}
                      >
                        <option value="">Custom / Manual Item</option>
                        {products.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} ({p.current_stock} {p.unit})
                          </option>
                        ))}
                      </select>
                    </td>
                    <td>
                      <div className="input-wrap" style={{ marginTop: 0, height: 38 }}>
                        <input
                          value={l.description}
                          onChange={(e) => updateLine(l.id, { description: e.target.value })}
                          placeholder="Item or service description…"
                        />
                      </div>
                    </td>
                    <td>
                      <div className="input-wrap" style={{ marginTop: 0, height: 38 }}>
                        <input
                          value={l.unit}
                          onChange={(e) => updateLine(l.id, { unit: e.target.value })}
                          placeholder="pcs"
                        />
                      </div>
                    </td>
                    <td>
                      <div className="input-wrap" style={{ marginTop: 0, height: 38 }}>
                        <input
                          type="number"
                          min="0.001"
                          step="any"
                          value={l.quantity}
                          onChange={(e) => updateLine(l.id, { quantity: e.target.value })}
                        />
                      </div>
                    </td>
                    <td>
                      <div className="input-wrap" style={{ marginTop: 0, height: 38 }}>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={l.unit_price}
                          onChange={(e) => updateLine(l.id, { unit_price: e.target.value })}
                        />
                      </div>
                    </td>
                    <td>
                      <strong>{money(lineTotal)}</strong>
                    </td>
                    <td>
                      <button
                        type="button"
                        className="icon-btn red"
                        onClick={() => removeLine(l.id)}
                        disabled={lines.length <= 1}
                        title="Remove row"
                      >
                        <Trash2 size={14} />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <label
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 8,
            marginTop: 14,
            fontSize: 12,
            cursor: 'pointer',
          }}
        >
          <input
            type="checkbox"
            checked={deductStock}
            onChange={(e) => setDeductStock(e.target.checked)}
          />
          <span>
            Deduct warehouse stock on issue (leave unchecked if billing materials already issued to a project)
          </span>
        </label>
      </div>

      {/* Adjustable Charges, Discounts & Summary */}
      <div className="middle-grid">
        <div className="panel">
          <div className="panel-heading">
            <div>
              <h2>Labour, Discount &amp; Tax Adjustments</h2>
              <p>Customize final bill charges before issuing</p>
            </div>
            <Calculator size={18} className="muted" />
          </div>

          <div className="form-row" style={{ marginTop: 16 }}>
            <label>
              Labour / Installation Charges (₹)
              <div className="input-wrap" style={{ marginTop: 7 }}>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={labourCharges}
                  onChange={(e) => setLabourCharges(e.target.value)}
                />
              </div>
            </label>

            <label>
              Additional / Transport Charges (₹)
              <div className="input-wrap" style={{ marginTop: 7 }}>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={additionalCharges}
                  onChange={(e) => setAdditionalCharges(e.target.value)}
                />
              </div>
            </label>
          </div>

          <div className="form-row three" style={{ marginTop: 14 }}>
            <label>
              Discount Type
              <select
                className="select-input"
                style={{ width: '100%', marginTop: 7 }}
                value={discountType}
                onChange={(e) => setDiscountType(e.target.value as 'amount' | 'percent')}
              >
                <option value="amount">Flat (₹)</option>
                <option value="percent">Percent (%)</option>
              </select>
            </label>

            <label>
              Discount Value
              <div className="input-wrap" style={{ marginTop: 7 }}>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={discountValue}
                  onChange={(e) => setDiscountValue(e.target.value)}
                />
              </div>
            </label>

            <label>
              GST / Tax Rate (%)
              <div className="input-wrap" style={{ marginTop: 7 }}>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={taxRate}
                  onChange={(e) => setTaxRate(e.target.value)}
                />
              </div>
            </label>
          </div>

          <div className="form-row" style={{ marginTop: 14 }}>
            <label>
              Notes
              <div className="input-wrap" style={{ marginTop: 7 }}>
                <input
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Work summary or site remarks…"
                />
              </div>
            </label>

            <label>
              Payment Terms
              <div className="input-wrap" style={{ marginTop: 7 }}>
                <input
                  value={terms}
                  onChange={(e) => setTerms(e.target.value)}
                />
              </div>
            </label>
          </div>
        </div>

        <div className="panel" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
          <div>
            <div className="panel-heading">
              <div>
                <h2>Final Bill Summary</h2>
                <p>Live total preview</p>
              </div>
            </div>

            <div style={{ display: 'grid', gap: 10, marginTop: 18, fontSize: 13 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span className="muted">Items Subtotal</span>
                <strong>{money(materialSubtotal)}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span className="muted">Labour Charges</span>
                <span>{money(numLabour)}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span className="muted">Additional Charges</span>
                <span>{money(numAdditional)}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span className="muted">
                  Discount {discountType === 'percent' ? `(${numDiscVal}%)` : ''}
                </span>
                <span style={{ color: '#c0392b' }}>-{money(discountAmount)}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span className="muted">GST / Tax ({numTaxRate}%)</span>
                <span>+{money(taxAmount)}</span>
              </div>
              <div
                style={{
                  borderTop: '1px solid var(--line)',
                  paddingTop: 12,
                  marginTop: 4,
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  fontSize: 18,
                }}
              >
                <strong>Grand Total</strong>
                <strong style={{ color: 'var(--blue)', fontFamily: 'Manrope, sans-serif' }}>
                  {money(grandTotal)}
                </strong>
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 10, marginTop: 22 }}>
            <button
              type="button"
              className="subtle-button"
              style={{ flex: 1, padding: '12px 14px', fontSize: 13, fontWeight: 700 }}
              disabled={saving}
              onClick={() => submitInvoice('draft')}
            >
              Save as Draft
            </button>
            <button
              type="button"
              className="primary-button"
              style={{ flex: 1.5 }}
              disabled={saving}
              onClick={() => submitInvoice('issued')}
            >
              {saving ? <Loader2 size={16} className="spin" /> : <CheckCircle2 size={16} />}
              Generate Final Bill
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
