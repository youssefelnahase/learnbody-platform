-- LearnBody Platform — Migration 003: manual (local) payments
-- Applied to project: learnbody-platform (eu-central-1)
--
-- HOW TO APPLY (one-time, manual step):
--   1. Open the Supabase Dashboard for the learnbody-platform project.
--   2. Go to SQL Editor -> New query.
--   3. Paste this whole file and press Run.
-- The checkout page and the admin Payments section will not work until
-- this table exists (the checkout submit returns a clear error otherwise).
--
-- A manual payment is one order (one receipt) that may cover one or
-- several courses. The buyer pays with Vodafone Cash or InstaPay, uploads
-- a photo of the receipt, and the owner approves or rejects it in
-- /admin/payments. Approving creates one `purchases` row per course with
-- status 'paid' (which is what unlocks the course in My Library); rejecting
-- creates nothing.

create table if not exists public.manual_payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  course_ids uuid[] not null default '{}',
  total_egp integer not null check (total_egp >= 0),
  discount_code text null,
  discount_egp integer not null default 0 check (discount_egp >= 0),
  payment_method text not null check (payment_method in ('vodafone_cash', 'instapay')),
  sender_name text null,
  sender_phone text null,
  receipt_r2_key text not null,
  receipt_mime text null,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  admin_note text null,
  reviewed_by uuid null references public.profiles(id) on delete set null,
  reviewed_at timestamptz null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Row Level Security stays enforced (the service role used by the admin
-- API routes bypasses RLS; signed-in users may only see/insert their own
-- payment requests).
alter table public.manual_payments enable row level security;

drop policy if exists "Users can insert their own manual payments" on public.manual_payments;
create policy "Users can insert their own manual payments"
  on public.manual_payments for insert to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Users can view their own manual payments" on public.manual_payments;
create policy "Users can view their own manual payments"
  on public.manual_payments for select to authenticated
  using (auth.uid() = user_id);

create index if not exists manual_payments_user_id_idx on public.manual_payments (user_id);
create index if not exists manual_payments_status_idx on public.manual_payments (status);
create index if not exists manual_payments_created_at_idx on public.manual_payments (created_at desc);
