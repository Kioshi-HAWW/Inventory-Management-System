export type InvoiceStatus =
  | 'draft'
  | 'issued'
  | 'partially_paid'
  | 'paid'
  | 'overdue'
  | 'cancelled';

export type InvoicePaymentStatus = 'unpaid' | 'partially_paid' | 'paid';

export interface InvoiceRecord {
  id: string;
  business_id: string;
  project_id: string | null;
  customer_id: string;
  invoice_number: string;
  invoice_date: string;
  due_date: string | null;
  status: InvoiceStatus;
  payment_status: InvoicePaymentStatus;
  material_subtotal: number;
  labour_charges: number;
  additional_charges: number;
  discount_type: 'amount' | 'percent' | null;
  discount_value: number;
  tax_rate: number;
  tax_amount: number;
  total_amount: number;
  amount_paid: number;
  notes: string | null;
  terms: string | null;
  issued_at: string | null;
  created_at: string;
  customers?: {
    id?: string;
    name: string;
    phone?: string | null;
    email?: string | null;
    gstin?: string | null;
    billing_address?: string | null;
    shipping_address?: string | null;
  } | null;
  projects?: {
    id?: string;
    project_code: string;
    name: string;
    site_address?: string | null;
  } | null;
}

export interface InvoiceItemRecord {
  id: string;
  invoice_id: string;
  product_id: string | null;
  description: string;
  unit: string;
  quantity: number;
  unit_price: number;
  unit_cost_snapshot: number;
  line_total: number;
}

export interface InvoicePaymentRecord {
  id: string;
  invoice_id: string;
  amount: number;
  payment_date: string;
  method: string | null;
  reference_number: string | null;
  notes: string | null;
  created_at: string;
}
