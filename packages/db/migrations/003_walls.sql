create function current_company() returns uuid language sql stable
  as $$ select nullif(current_setting('app.company_id', true), '')::uuid $$;

alter table company enable row level security;
alter table member enable row level security;
alter table invite enable row level security;
alter table run enable row level security;
alter table review enable row level security;
alter table decision enable row level security;

create policy own_company on company using (id = current_company());
create policy own_company on member using (company_id = current_company());
-- before the company is known, a user may read their own membership and nothing else
create policy own_membership on member for select
  using (user_id = current_setting('app.user_id', true));
create policy own_company on invite using (company_id = current_company());
-- the person opening an invite link has no company yet; they may read that one row
create policy opened_invite on invite for select
  using (id = nullif(current_setting('app.invite_id', true), '')::uuid);
create policy own_company on run using (company_id = current_company());
create policy own_company on review using (company_id = current_company());
create policy own_company on decision using (company_id = current_company());

grant select, insert, update on company, invite, notice, run, review to bid_app;
grant select, insert on member, decision to bid_app;

grant select, insert, update, delete on "user", session, account, verification to bid_auth;
