import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import InvoicesListClient from '@/components/invoices/InvoicesListClient';
import type { InvoiceRecord } from '@/lib/types/invoices';

export const metadata = { title: 'Invoices & Billing — Icon Builders' };

export default async function InvoicesPage() {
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

  const { data: invoices } = await supabase
    .from('invoices')
    .select(
      'id,business_id,project_id,customer_id,invoice_number,invoice_date,due_date,status,payment_status,material_subtotal,labour_charges,additional_charges,discount_type,discount_value,tax_rate,tax_amount,total_amount,amount_paid,notes,terms,issued_at,created_at,customers(id,name,phone,gstin),projects(id,project_code,name)'
    )
    .eq('business_id', profile.business_id)
    .order('invoice_date', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(200);

  const formatted: InvoiceRecord[] = (invoices ?? []).map((inv: Record<string, unknown>) => ({
    ...(inv as unknown as InvoiceRecord),
    material_subtotal: Number(inv.material_subtotal || 0),
    labour_charges: Number(inv.labour_charges || 0),
    additional_charges: Number(inv.additional_charges || 0),
    discount_value: Number(inv.discount_value || 0),
    tax_rate: Number(inv.tax_rate || 0),
    tax_amount: Number(inv.tax_amount || 0),
    total_amount: Number(inv.total_amount || 0),
    amount_paid: Number(inv.amount_paid || 0),
    customers: Array.isArray(inv.customers) ? (inv.customers[0] ?? null) : (inv.customers as InvoiceRecord['customers']) ?? null,
    projects: Array.isArray(inv.projects) ? (inv.projects[0] ?? null) : (inv.projects as InvoiceRecord['projects']) ?? null,
  }));

  return (
    <InvoicesListClient
      invoices={formatted}
      userRole={profile.role ?? 'employee'}
    />
  );
}
