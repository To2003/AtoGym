// Datos de ejemplo para probar a mano, SOLO en la base local. Se borran con `npm run db:reset`.
import { execFileSync } from 'node:child_process'
import pg from 'pg'

const estado = JSON.parse(execFileSync('npx', ['supabase', 'status', '-o', 'json'], { encoding: 'utf8' }))
if (!['127.0.0.1', 'localhost'].includes(new URL(estado.API_URL).hostname)) throw new Error('Esto es solo para la base local.')
const CLAVE = 'demo-1234'

async function cuenta(nombre, apellido) {
  const email = `${nombre.toLowerCase()}@demo.local`
  const r = await fetch(`${estado.API_URL}/auth/v1/admin/users`, {
    method: 'POST',
    headers: { apikey: estado.SECRET_KEY, 'content-type': 'application/json' },
    body: JSON.stringify({ email, password: CLAVE, email_confirm: true, user_metadata: { nombre, apellido } }),
  })
  if (!r.ok) throw new Error('Los datos de ejemplo ya están cargados. Para empezar de cero: npm run db:reset')
  return (await r.json()).id
}

const ana = await cuenta('Ana', 'Paz')
await cuenta('Pendiente', 'Ruiz')
const db = new pg.Client(estado.DB_URL)
await db.connect()
await db.query(`
  update public.perfiles set plan = 3, habilitado_hasta = privado.hoy() + 40 where id = '${ana}';
  insert into public.actividades (nombre, color) values
    ('Funcional', '#d7263d'), ('Musculación', '#2456e6'), ('Yoga', '#0b8f6a'), ('Spinning', '#8a3ffc');
  insert into public.horarios (actividad, dia_semana, hora, duracion_min, cupo, profe)
    select a.id, d, h.hora::time, 60, h.cupo, h.profe
    from (values ('Musculación', '08:00', 8, 'Leo', 0), ('Funcional', '18:00', 12, 'Leo', 0),
      ('Spinning', '19:00', 10, 'Mara', 1), ('Yoga', '20:30', 10, 'Caro', 1)) h (act, hora, cupo, profe, resto)
    join public.actividades a on a.nombre = h.act cross join generate_series(1, 6) d
    where h.act in ('Musculación', 'Funcional') or d % 2 = h.resto;
  select privado.generar_clases();
  -- Otra gente anotada: Spinning siempre lleno, el resto a medias.
  create temp table gente as select gen_random_uuid() as id, n from generate_series(1, 12) n;
  insert into auth.users (id, email) select id, 'gente' || n || '@demo.local' from gente;
  insert into public.reservas (clase, alumno, origen)
    select c.id, g.id, 'suelta' from public.clases c join public.actividades a on a.id = c.actividad
    join gente g on g.n <= case when a.nombre = 'Spinning' then c.cupo else 2 + extract(day from c.inicio)::int % 6 end;
  -- Ana: una clase en menos de 24 h, otra a 24-48 h y otra más adelante.
  insert into public.reservas (clase, alumno, origen)
    select distinct on (tramo) id, '${ana}'::uuid, 'suelta' from (
      select c.id, c.inicio, case when c.inicio < now() + interval '3 hours' then null when c.inicio < now() + interval '24 hours' then 1
        when c.inicio < now() + interval '48 hours' then 2 when c.inicio > now() + interval '5 days' then 3 end as tramo
      from public.clases c join public.actividades a on a.id = c.actividad where a.nombre <> 'Spinning') x
    where tramo is not null order by tramo, inicio;
  insert into public.avisos (titulo, texto, visible_hasta, autor) values
    ('Traé tu toalla', 'Desde esta semana es obligatoria en todas las clases.', privado.hoy() + 20, '${ana}');
`)
await db.end()
console.log(`Listo. Entrá con ana@demo.local o pendiente@demo.local, clave ${CLAVE}`)
