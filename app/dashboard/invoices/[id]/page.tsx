import { redirect, notFound } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import InvoiceDetailClient from '@/components/invoices/InvoiceDetailClient';
import type { InvoiceRecord, InvoiceItemRecord, InvoicePaymentRecord } from '@/lib/types/invoices';

export const metadata = { title: 'Final Bill Details — Icon Builders' };

interface Props {
  params: Promise<{ id: string }>;
}

export default async function InvoiceDetailPage({ params }: Props) {
  const { id } = await params;
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const { data: profile } = await supabase
    .from('profiles')
    .select('business_id, role')
    .eq('id', user.id)
    .maybeSingle();
  if (!profile?.business_id) redirect('/dashboard');

  const businessId = profile.business_id;

  const [{ data: business }, { data: invoice }, { data: items }, { data: payments }] =
    await Promise.all([
      supabase
        .from('businesses')
        .select('id,name,legal_name,gstin,email,phone,address,city,state,pincode')
        .eq('id', businessId)
        .maybeSingle(),
      supabase
        .from('invoices')
        .select(
          'id,business_id,project_id,customer_id,invoice_number,invoice_date,due_date,status,payment_status,material_subtotal,labour_charges,additional_charges,discount_type,discount_value,tax_rate,tax_amount,total_amount,amount_paid,notes,terms,issued_at,created_at,customers(id,name,phone,email,gstin,billing_address,shipping_address),projects(id,project_code,name,site_address)'
        )
        .eq('id', id)
        .eq('business_id', businessId)
        .maybeSingle(),
      supabase
        .from('invoice_items')
        .select('id,invoice_id,product_id,description,unit,quantity,unit_price,unit_cost_snapshot,line_total')
        .eq('invoice_id', id)
        .eq('business_id', businessId),
      supabase
        .from('payments')
        .select('id,invoice_id,amount,payment_date,method,reference_number,notes,created_at')
        .eq('invoice_id', id)
        .eq('business_id', businessId)
        .order('payment_date', { ascending: false })
        .order('created_at', { ascending: false }),
    ]);

  if (!invoice) notFound();

  const invRaw = invoice as Record<string, unknown>;
  const formattedInvoice: InvoiceRecord = {
    ...(invRaw as unknown as InvoiceRecord),
    material_subtotal: Number(invRaw.material_subtotal || 0),
    labour_charges: Number(invRaw.labour_charges || 0),
    additional_charges: Number(invRaw.additional_charges || 0),
    discount_value: Number(invRaw.discount_value || 0),
    tax_rate: Number(invRaw.tax_rate || 0),
    tax_amount: Number(invRaw.tax_amount || 0),
    total_amount: Number(invRaw.total_amount || 0),
    amount_paid: Number(invRaw.amount_paid || 0),
    customers: Array.isArray(invRaw.customers) ? (invRaw.customers[0] ?? null) : (invRaw.customers as InvoiceRecord['customers']) ?? null,
    projects: Array.isArray(invRaw.projects) ? (invRaw.projects[0] ?? null) : (invRaw.projects as InvoiceRecord['projects']) ?? null,
  };

  return (
    <InvoiceDetailClient
      business={business ?? { id: businessId, name: 'Icon Builders', legal_name: null, gstin: null, email: null, phone: null, address: null, city: null, state: null, pincode: null }}
      invoice={formattedInvoice}
      items={(items ?? []).map((it: Record<string, unknown>) => ({
        ...(it as unknown as InvoiceItemRecord),
        quantity: Number(it.quantity || 0),
        unit_price: Number(it.unit_price || 0),
        unit_cost_snapshot: Number(it.unit_cost_snapshot || 0),
        line_total: Number(it.line_total || 0),
      }))}
      payments={(payments ?? []).map((p: Record<string, unknown>) => ({
        ...(p as unknown as InvoicePaymentRecord),
        amount: Number(p.amount || 0),
      }))}
      userRole={profile.role ?? 'employee'}
    />
  );
}
