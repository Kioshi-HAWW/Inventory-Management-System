-- VoltDesk / Icon Builders ERP | Customer Billing & Final Invoice RPCs
-- Run after 0007_cleanup_overloaded_rpcs.sql

-- ─────────────────────────────────────────────
-- RPC: create_invoice
-- Atomically creates a customer invoice (final bill) with customizable item prices,
-- labour charges, additional charges, discount (amount or percent), and GST/tax.
-- Optionally deducts stock if p_deduct_stock = true and p_status = 'issued'.
-- ─────────────────────────────────────────────
create or replace function public.create_invoice(
  p_customer_id        uuid,
  p_project_id         uuid    default null,
  p_invoice_number     text    default null,
  p_invoice_date       date    default current_date,
  p_due_date           date    default null,
  p_status             public.invoice_status default 'issued',
  p_items              jsonb   default '[]'::jsonb, -- [{product_id?, description, unit, quantity, unit_price}]
  p_labour_charges     numeric default 0,
  p_additional_charges numeric default 0,
  p_discount_type      text    default 'amount',    -- 'amount' | 'percent'
  p_discount_value     numeric default 0,
  p_tax_rate           numeric default 0,
  p_notes              text    default null,
  p_terms              text    default null,
  p_deduct_stock       boolean default false
) returns uuid language plpgsql security definer set search_path = public as $$
declare
  b                   uuid;
  v_invoice_id        uuid;
  v_status            public.invoice_status;
  v_inv_number        text;
  item                jsonb;
  v_product_id        uuid;
  v_desc              text;
  v_unit              text;
  v_qty               numeric;
  v_unit_price        numeric;
  v_unit_cost         numeric;
  v_material_subtotal numeric := 0;
  v_labour            numeric := greatest(0, coalesce(p_labour_charges, 0));
  v_additional        numeric := greatest(0, coalesce(p_additional_charges, 0));
  v_disc_type         text;
  v_disc_val          numeric := greatest(0, coalesce(p_discount_value, 0));
  v_gross             numeric;
  v_discount_amt      numeric := 0;
  v_taxable           numeric;
  v_tax_rate          numeric := greatest(0, coalesce(p_tax_rate, 0));
  v_tax_amount        numeric := 0;
  v_total_amount      numeric := 0;
begin
  b := public.current_business_id();
  if b is null then raise exception 'Business setup required'; end if;
  if coalesce(public.current_user_role() in ('owner', 'manager', 'accountant'), false) = false then
    raise exception 'Only owners, managers, and accountants can create invoices';
  end if;

  if p_customer_id is null or not exists(
    select 1 from public.customers where id = p_customer_id and business_id = b
  ) then
    raise exception 'Valid customer is required';
  end if;

  if p_project_id is not null and not exists(
    select 1 from public.projects where id = p_project_id and business_id = b
  ) then
    raise exception 'Project not found';
  end if;

  if p_items is null or jsonb_array_length(p_items) = 0 then
    raise exception 'At least one bill item is required';
  end if;

  v_inv_number := nullif(trim(coalesce(p_invoice_number, '')), '');
  if v_inv_number is null then
    raise exception 'Invoice number is required';
  end if;

  if exists(
    select 1 from public.invoices where business_id = b and invoice_number = v_inv_number
  ) then
    raise exception 'Invoice "%" already exists', v_inv_number;
  end if;

  v_status := case when p_status = 'draft' then 'draft'::public.invoice_status else 'issued'::public.invoice_status end;
  v_disc_type := case when p_discount_type = 'percent' then 'percent' else 'amount' end;

  -- Insert initial invoice header (totals updated after line items)
  insert into public.invoices(
    business_id, project_id, customer_id, invoice_number, invoice_date, due_date,
    status, payment_status, labour_charges, additional_charges,
    discount_type, discount_value, tax_rate, notes, terms, created_by,
    issued_at
  ) values (
    b, p_project_id, p_customer_id, v_inv_number, coalesce(p_invoice_date, current_date), p_due_date,
    v_status, 'unpaid', v_labour, v_additional,
    v_disc_type, v_disc_val, v_tax_rate, p_notes, p_terms, auth.uid(),
    case when v_status = 'issued' then now() else null end
  ) returning id into v_invoice_id;

  -- Process line items
  for item in select * from jsonb_array_elements(p_items) loop
    v_product_id := nullif(trim(coalesce(item->>'product_id', '')), '')::uuid;
    v_desc       := nullif(trim(coalesce(item->>'description', '')), '');
    v_unit       := coalesce(nullif(trim(coalesce(item->>'unit', '')), ''), 'pcs');
    v_qty        := coalesce((item->>'quantity')::numeric, 0);
    v_unit_price := coalesce((item->>'unit_price')::numeric, 0);
    v_unit_cost  := 0;

    if v_desc is null then raise exception 'Every bill item must have a description'; end if;
    if v_qty <= 0 then raise exception 'Quantity for "%" must be greater than zero', v_desc; end if;
    if v_unit_price < 0 then raise exception 'Unit price for "%" cannot be negative', v_desc; end if;

    if v_product_id is not null then
      select cost_price into v_unit_cost
      from public.products
      where id = v_product_id and business_id = b
      for update;

      if not found then
        raise exception 'Selected product % not found', v_product_id;
      end if;

      if coalesce(p_deduct_stock, false) = true and v_status = 'issued' then
        update public.products
        set current_stock = current_stock - v_qty, updated_at = now()
        where id = v_product_id and business_id = b and current_stock >= v_qty;

        if not found then
          raise exception 'Insufficient warehouse stock for "%"', v_desc;
        end if;

        insert into public.stock_transactions(
          business_id, product_id, project_id, transaction_type,
          quantity, unit_cost, reference_table, reference_id, notes, created_by
        ) values (
          b, v_product_id, p_project_id, 'sale',
          v_qty, v_unit_cost, 'invoices', v_invoice_id,
          'Billed on invoice ' || v_inv_number, auth.uid()
        );
      end if;
    end if;

    v_material_subtotal := v_material_subtotal + round(v_qty * v_unit_price, 2);

    insert into public.invoice_items(
      business_id, invoice_id, product_id, description, unit, quantity, unit_price, unit_cost_snapshot
    ) values (
      b, v_invoice_id, v_product_id, v_desc, v_unit, v_qty, v_unit_price, coalesce(v_unit_cost, 0)
    );
  end loop;

  v_gross := v_material_subtotal + v_labour + v_additional;
  if v_disc_type = 'percent' then
    v_discount_amt := round(v_gross * least(100, v_disc_val) / 100.0, 2);
  else
    v_discount_amt := least(v_gross, v_disc_val);
  end if;

  v_taxable      := greatest(0, v_gross - v_discount_amt);
  v_tax_amount   := round(v_taxable * v_tax_rate / 100.0, 2);
  v_total_amount := round(v_taxable + v_tax_amount, 2);

  update public.invoices
  set
    material_subtotal = v_material_subtotal,
    tax_amount        = v_tax_amount,
    total_amount      = v_total_amount,
    updated_at        = now()
  where id = v_invoice_id and business_id = b;

  insert into public.audit_logs(business_id, actor_id, action, entity_type, entity_id, details)
  values (
    b, auth.uid(), 'create_invoice', 'invoices', v_invoice_id,
    jsonb_build_object(
      'invoice_number', v_inv_number,
      'customer_id', p_customer_id,
      'status', v_status,
      'total_amount', v_total_amount
    )
  );

  return v_invoice_id;
end; $$;

revoke all on function public.create_invoice(uuid,uuid,text,date,date,public.invoice_status,jsonb,numeric,numeric,text,numeric,numeric,text,text,boolean) from public;
grant execute on function public.create_invoice(uuid,uuid,text,date,date,public.invoice_status,jsonb,numeric,numeric,text,numeric,numeric,text,text,boolean) to authenticated;


-- ─────────────────────────────────────────────
-- RPC: record_invoice_payment
-- Records a customer payment against an invoice and updates payment_status & status.
-- ─────────────────────────────────────────────
create or replace function public.record_invoice_payment(
  p_invoice_id       uuid,
  p_amount           numeric,
  p_payment_date     date default current_date,
  p_method           text default 'Bank Transfer',
  p_reference_number text default null,
  p_notes            text default null
) returns uuid language plpgsql security definer set search_path = public as $$
declare
  b            uuid;
  v_payment_id uuid;
  v_total      numeric;
  v_paid       numeric;
  v_status     public.invoice_status;
  v_new_paid   numeric;
  v_new_pay_st text;
  v_new_status public.invoice_status;
begin
  b := public.current_business_id();
  if b is null then raise exception 'Business setup required'; end if;
  if coalesce(public.current_user_role() in ('owner', 'manager', 'accountant'), false) = false then
    raise exception 'Only owners, managers, and accountants can record payments';
  end if;
  if coalesce(p_amount, 0) <= 0 then raise exception 'Payment amount must be greater than zero'; end if;

  select total_amount, amount_paid, status
  into v_total, v_paid, v_status
  from public.invoices
  where id = p_invoice_id and business_id = b
  for update;

  if not found then raise exception 'Invoice not found'; end if;
  if v_status = 'cancelled' then raise exception 'Cannot record payment on a cancelled invoice'; end if;

  v_new_paid := round(v_paid + p_amount, 2);
  if v_new_paid > v_total + 0.01 then
    raise exception 'Payment exceeds remaining balance (%)', greatest(0, v_total - v_paid);
  end if;

  if v_new_paid >= v_total then
    v_new_paid   := v_total;
    v_new_pay_st := 'paid';
    v_new_status := 'paid'::public.invoice_status;
  else
    v_new_pay_st := 'partially_paid';
    v_new_status := 'partially_paid'::public.invoice_status;
  end if;

  insert into public.payments(
    business_id, invoice_id, amount, payment_date, method, reference_number, notes, received_by
  ) values (
    b, p_invoice_id, p_amount, coalesce(p_payment_date, current_date),
    nullif(trim(coalesce(p_method, '')), ''),
    nullif(trim(coalesce(p_reference_number, '')), ''),
    p_notes, auth.uid()
  ) returning id into v_payment_id;

  update public.invoices
  set
    amount_paid    = v_new_paid,
    payment_status = v_new_pay_st,
    status         = v_new_status,
    issued_at      = coalesce(issued_at, now()),
    updated_at     = now()
  where id = p_invoice_id and business_id = b;

  insert into public.audit_logs(business_id, actor_id, action, entity_type, entity_id, details)
  values (
    b, auth.uid(), 'record_payment', 'payments', v_payment_id,
    jsonb_build_object('invoice_id', p_invoice_id, 'amount', p_amount, 'payment_status', v_new_pay_st)
  );

  return v_payment_id;
end; $$;

revoke all on function public.record_invoice_payment(uuid,numeric,date,text,text,text) from public;
grant execute on function public.record_invoice_payment(uuid,numeric,date,text,text,text) to authenticated;


-- ─────────────────────────────────────────────
-- RPC: issue_draft_invoice & cancel_invoice
-- ─────────────────────────────────────────────
create or replace function public.issue_draft_invoice(p_invoice_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  b uuid;
begin
  b := public.current_business_id();
  if b is null then raise exception 'Business setup required'; end if;
  if coalesce(public.current_user_role() in ('owner', 'manager', 'accountant'), false) = false then
    raise exception 'Permission denied';
  end if;

  update public.invoices
  set status = 'issued'::public.invoice_status, issued_at = coalesce(issued_at, now()), updated_at = now()
  where id = p_invoice_id and business_id = b and status = 'draft';

  if not found then raise exception 'Draft invoice not found'; end if;
end; $$;

revoke all on function public.issue_draft_invoice(uuid) from public;
grant execute on function public.issue_draft_invoice(uuid) to authenticated;


create or replace function public.cancel_invoice(p_invoice_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  b      uuid;
  v_paid numeric;
begin
  b := public.current_business_id();
  if b is null then raise exception 'Business setup required'; end if;
  if not public.is_business_admin() then raise exception 'Only managers and owners can cancel invoices'; end if;

  select amount_paid into v_paid
  from public.invoices
  where id = p_invoice_id and business_id = b
  for update;

  if not found then raise exception 'Invoice not found'; end if;
  if coalesce(v_paid, 0) > 0 then
    raise exception 'Cannot cancel an invoice with recorded payments';
  end if;

  update public.invoices
  set status = 'cancelled'::public.invoice_status, updated_at = now()
  where id = p_invoice_id and business_id = b;
end; $$;

revoke all on function public.cancel_invoice(uuid) from public;
grant execute on function public.cancel_invoice(uuid) to authenticated;
