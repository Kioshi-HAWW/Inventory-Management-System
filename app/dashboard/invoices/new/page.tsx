import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import InvoiceFormClient from '@/components/invoices/InvoiceFormClient';

export const metadata = { title: 'Create Final Bill — Icon Builders' };

export default async function NewInvoicePage() {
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

  const [{ data: customers }, { data: projects }, { data: products }, { data: projectMaterials }] =
    await Promise.all([
      supabase
        .from('customers')
        .select('id,name,phone,gstin,billing_address,shipping_address')
        .eq('business_id', businessId)
        .order('name'),
      supabase
        .from('projects')
        .select('id,project_code,name,customer_id')
        .eq('business_id', businessId)
        .order('created_at', { ascending: false }),
      supabase
        .from('products')
        .select('id,name,sku,unit,selling_price,cost_price,current_stock')
        .eq('business_id', businessId)
        .eq('is_active', true)
        .order('name'),
      supabase
        .from('project_materials')
        .select('project_id,product_id,quantity_issued,quantity_returned,products(name,unit,selling_price)')
        .eq('business_id', businessId),
    ]);

  const formattedProjectMaterials = (projectMaterials ?? []).map((pm: Record<string, unknown>) => {
    const prod = Array.isArray(pm.products) ? pm.products[0] : pm.products;
    return {
      project_id: String(pm.project_id),
      product_id: String(pm.product_id),
      net_quantity: Math.max(0, Number(pm.quantity_issued || 0) - Number(pm.quantity_returned || 0)),
      product_name: (prod as { name?: string } | null)?.name ?? 'Material',
      unit: (prod as { unit?: string } | null)?.unit ?? 'pcs',
      selling_price: Number((prod as { selling_price?: number } | null)?.selling_price || 0),
    };
  });

  return (
    <InvoiceFormClient
      customers={customers ?? []}
      projects={projects ?? []}
      products={products ?? []}
      projectMaterials={formattedProjectMaterials}
    />
  );
}
