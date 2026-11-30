-- Run in the Supabase SQL editor.
create table if not exists public.invoices (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  contract text not null,
  chain_id bigint not null,
  tx_hash text,
  created_at timestamptz not null default now(),
  unique (contract, chain_id)
);
alter table public.invoices enable row level security;
create policy "anyone can read" on public.invoices for select using (true);
create policy "owners insert" on public.invoices for insert to authenticated with check (auth.uid() = user_id);
create policy "owners delete" on public.invoices for delete to authenticated using (auth.uid() = user_id);
