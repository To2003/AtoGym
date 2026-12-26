# Ato

Sistema de turnos para un gimnasio. Fuente de verdad: `docs/SPEC.md` y `docs/CASOS_DE_USO.md`. Plan, decisiones y hitos: `docs/PLAN.md`. Al terminar un hito, frenar hasta el OK.

## Comandos
- `npm run db:start`: levanta Supabase local (necesita Docker) y escribe `.env.local`
- `npm run dev`: app en http://127.0.0.1:5173. Emails de prueba en http://127.0.0.1:54324
- `npm run db:reset`: recrea la base desde las migraciones
- `npm run demo`: carga una alumna, clases y gente de ejemplo en la base local
- `npm run db:tipos`: regenera `src/lib/tipos-db.ts`; correrlo después de cada migración
- `npm test`: todo, con la base limpia (`db:reset`): los datos de `demo` chocan con los tests. Por suite: `test:unit`, `test:db`, `test:api`, `test:e2e`
- `npm run build`: tipos y build

## Reglas
- Nada que no esté en el spec. Nada de v2.
- Las reglas de negocio viven en funciones SQL. El front no calcula costos, cupos ni saldos.
- Todo cambio de base es una migración: `npx supabase migration new <nombre>`.
- RLS en todas las tablas y `grant` explícito. La clave secreta nunca va al front ni al repo.
- RPC en `public`: `security definer`, `set search_path = ''`, chequeo de `auth.uid()` y rol, y `execute` solo para `authenticated`. Auxiliares en el esquema `privado`.
- Orden de bloqueo: horario, clases por id, perfil.
- La hora se lee con `privado.ahora()`. Día, semana y mes, en `America/Argentina/Buenos_Aires`.
- Textos en español rioplatense informal. Mobile-first.
