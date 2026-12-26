begin;
create extension if not exists pgtap with schema extensions;
select plan(2);

select ok(current_setting('server_version_num')::int >= 170000, 'Postgres 17 o superior');
select ok(
  exists (select 1 from pg_timezone_names where name = 'America/Argentina/Buenos_Aires'),
  'existe la zona horaria de Buenos Aires'
);

select * from finish();
rollback;
