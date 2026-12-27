create unlogged table beta_private.recovery_stage(
 id uuid primary key,created timestamptz not null default now(),payload bytea not null
);
alter table beta_private.recovery_stage enable row level security;
revoke all on beta_private.recovery_stage from public,anon,authenticated,service_role;
