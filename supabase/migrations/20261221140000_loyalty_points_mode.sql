-- ============================================================================
-- Mode Points pour la fidélité.
--
-- Un programme fonctionne désormais soit en « passages » (stamps, le mode
-- actuel, défaut), soit en « points » : le client gagne des points au montant
-- dépensé (ratio points/euro), et les échange contre des récompenses à paliers.
-- Le choix est exclusif par établissement. Tout est additif : les programmes
-- existants restent en mode « stamps » et ne changent pas.
-- ============================================================================

-- 1. Configuration du programme ---------------------------------------------
alter table loyalty_programs
  add column if not exists mode text not null default 'stamps',
  add column if not exists points_per_euro numeric(6, 2) not null default 1;

do $$ begin
  alter table loyalty_programs
    add constraint loyalty_programs_mode_check check (mode in ('stamps', 'points'));
exception when duplicate_object then null; end $$;

do $$ begin
  alter table loyalty_programs
    add constraint loyalty_programs_points_per_euro_check check (points_per_euro > 0);
exception when duplicate_object then null; end $$;

-- 2. Paliers de récompense (mode points) ------------------------------------
create table if not exists reward_tiers (
  id uuid primary key default gen_random_uuid(),
  loyalty_program_id uuid not null references loyalty_programs (id) on delete cascade,
  points_cost integer not null check (points_cost > 0),
  reward_description text not null,
  position integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists reward_tiers_program_idx
  on reward_tiers (loyalty_program_id, position);

alter table reward_tiers enable row level security;

-- Un commerçant ne gère que les paliers de son propre programme.
do $$ begin
  create policy "reward_tiers_all_own" on reward_tiers
    for all
    using (
      is_merchant_owner(
        (select lp.merchant_id from loyalty_programs lp where lp.id = loyalty_program_id)
      )
    )
    with check (
      is_merchant_owner(
        (select lp.merchant_id from loyalty_programs lp where lp.id = loyalty_program_id)
      )
    );
exception when duplicate_object then null; end $$;

-- 3. Solde de points sur la carte -------------------------------------------
alter table loyalty_cards
  add column if not exists points integer not null default 0;

do $$ begin
  alter table loyalty_cards
    add constraint loyalty_cards_points_check check (points >= 0);
exception when duplicate_object then null; end $$;

-- 4. Récompenses dépensées (historique, mode points) ------------------------
create table if not exists reward_claims (
  id uuid primary key default gen_random_uuid(),
  card_id uuid not null references loyalty_cards (id) on delete cascade,
  tier_id uuid references reward_tiers (id) on delete set null,
  points_spent integer not null,
  reward_description text not null,
  claimed_at timestamptz not null default now()
);

create index if not exists reward_claims_card_idx
  on reward_claims (card_id, claimed_at desc);

alter table reward_claims enable row level security;

do $$ begin
  create policy "reward_claims_all_own" on reward_claims
    for all
    using (is_card_owner(card_id))
    with check (is_card_owner(card_id));
exception when duplicate_object then null; end $$;

-- 5. Créditer des points (gain au comptoir) ---------------------------------
-- SECURITY INVOKER : les règles RLS s'appliquent ; un commerçant ne peut
-- créditer que les cartes de son établissement. La carte est verrouillée le
-- temps de l'opération (FOR UPDATE), comme pour les passages.
create or replace function add_points(
  p_card_id uuid,
  p_amount_cents integer
)
returns table (status text, points_added integer, new_points integer)
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_card loyalty_cards%rowtype;
  v_program loyalty_programs%rowtype;
  v_added integer;
  v_new integer;
begin
  if p_amount_cents is null or p_amount_cents <= 0 then
    return query select 'bad_amount'::text, 0, 0;
    return;
  end if;

  select * into v_card from loyalty_cards where id = p_card_id for update;
  if not found then
    return query select 'not_found'::text, 0, 0;
    return;
  end if;

  select * into v_program from loyalty_programs where id = v_card.loyalty_program_id;

  if v_program.is_active is not true then
    return query select 'inactive'::text, 0, v_card.points;
    return;
  end if;
  if v_program.mode <> 'points' then
    return query select 'wrong_mode'::text, 0, v_card.points;
    return;
  end if;

  v_added := floor((p_amount_cents::numeric / 100) * v_program.points_per_euro)::integer;
  if v_added < 0 then
    v_added := 0;
  end if;

  update loyalty_cards
  set points = points + v_added
  where id = p_card_id
  returning points into v_new;

  return query select 'ok'::text, v_added, v_new;
end;
$$;

-- 6. Échanger des points contre une récompense ------------------------------
create or replace function redeem_tier(
  p_card_id uuid,
  p_tier_id uuid
)
returns table (status text, new_points integer)
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_card loyalty_cards%rowtype;
  v_program loyalty_programs%rowtype;
  v_tier reward_tiers%rowtype;
  v_new integer;
begin
  select * into v_card from loyalty_cards where id = p_card_id for update;
  if not found then
    return query select 'not_found'::text, 0;
    return;
  end if;

  select * into v_program from loyalty_programs where id = v_card.loyalty_program_id;
  if v_program.mode <> 'points' then
    return query select 'wrong_mode'::text, v_card.points;
    return;
  end if;

  select * into v_tier from reward_tiers
  where id = p_tier_id and loyalty_program_id = v_card.loyalty_program_id;
  if not found then
    return query select 'tier_not_found'::text, v_card.points;
    return;
  end if;

  if v_card.points < v_tier.points_cost then
    return query select 'not_enough'::text, v_card.points;
    return;
  end if;

  update loyalty_cards
  set points = points - v_tier.points_cost
  where id = p_card_id
  returning points into v_new;

  insert into reward_claims (card_id, tier_id, points_spent, reward_description)
  values (p_card_id, v_tier.id, v_tier.points_cost, v_tier.reward_description);

  return query select 'ok'::text, v_new;
end;
$$;

grant execute on function add_points(uuid, integer) to authenticated;
grant execute on function redeem_tier(uuid, uuid) to authenticated;
