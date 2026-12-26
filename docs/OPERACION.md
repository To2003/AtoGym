# Operación

Las cuentas van a nombre de la clienta. Ninguna clave secreta se guarda en el repo.

## Salir a producción

### 1. Supabase
1. Creá el proyecto (región San Pablo) y guardá la contraseña de la base en un gestor de claves.
2. Conectá el repo y subí la base:

```bash
npx supabase login
```
```bash
npx supabase link --project-ref REFERENCIA
```
```bash
npx supabase db push
```

3. En Authentication, URL Configuration: poné la dirección de la web en Site URL y `https://DIRECCION/**` en Redirect URLs.
4. En Authentication, Email: confirmación de email activada y clave de 8 caracteres como mínimo.
5. En Advisors, revisá que no haya avisos de seguridad.

### 2. Brevo
1. Creá la cuenta y verificá el remitente. Con dominio propio, verificá el dominio (SPF, DKIM y DMARC): sin eso, muchos emails van a spam.
2. Sacá una clave SMTP y una clave de API. Son dos claves distintas.

### 3. Emails de cuenta (confirmar y recuperar)
1. En Supabase, Authentication, SMTP: servidor `smtp-relay.brevo.com`, puerto `587`, el usuario y la clave SMTP de Brevo, y el remitente verificado. Va antes que el paso 2: en el plan gratis las plantillas no se pueden editar sin SMTP propio.
2. En Email Templates, pegá:
   - Confirm signup: asunto "Confirmá tu email" y `supabase/templates/confirmacion.html`.
   - Reset password: asunto "Cambiá tu clave" y `supabase/templates/recuperacion.html`.
3. En Rate Limits, mirá cuántos emails por hora permite. Suele arrancar en 30: subilo el día que se registren todos juntos.

### 4. Avisos (reservas, cancelaciones, lista de espera)
1. Inventá un secreto largo, por ejemplo con `openssl rand -hex 32`.
2. Copiá esto en `supabase/functions/.env.produccion`, completalo y no lo subas (git ya lo ignora):

```
ENVIOS_SECRETO=el secreto del paso 1
BREVO_API_KEY=la clave de API de Brevo
EMAIL_REMITENTE=el remitente verificado
SITIO_URL=https://DIRECCION
```
```bash
npx supabase secrets set --env-file supabase/functions/.env.produccion
```
```bash
npx supabase functions deploy enviar-notificaciones --no-verify-jwt
```

3. En el SQL Editor, con el mismo secreto:

```sql
select vault.create_secret('https://REFERENCIA.supabase.co/functions/v1/enviar-notificaciones', 'envios_url'),
       vault.create_secret('el secreto del paso 1', 'envios_secreto');
```

Desde ahí, cada 5 minutos sale lo pendiente. Sin este paso los avisos se juntan pero no salen.

### 5. Cloudflare
`wrangler.jsonc` ya manda todas las rutas a `index.html`, y el build genera las cabeceras de seguridad para ese proyecto de Supabase. La clave es la pública (`sb_publishable_…`): con una secreta, el build falla.

```bash
VITE_SUPABASE_URL=https://REFERENCIA.supabase.co VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_XXXX npm run build
```
```bash
npx wrangler@4 deploy
```

### 6. Primer admin
Ver abajo. Después: registrate con un email real, confirmalo, reservá y fijate que llegue el aviso.

## Publicar un cambio
1. `npm test` con la base local limpia.
2. Si hay migraciones, `npx supabase db push`. Siempre antes que la web.
3. Si cambió `supabase/functions`, volvé a correr el `functions deploy`.
4. El build y el deploy del punto 5. La gente ve la versión nueva al abrir la app, sin reinstalar.

## Asignar el primer admin
1. Esa persona se registra en la app y confirma su email.
2. En el panel de Supabase, SQL Editor, corré esto con su email:

```sql
update public.perfiles set rol = 'admin'
where id = (select id from auth.users where email = 'duenia@ejemplo.com');
```

Tiene que decir que cambió 1 fila. Al recargar la app aparece "Ir al panel".

Para sacarle el permiso a alguien, lo mismo con `rol = 'alumno'`.

## Si no llegan los avisos
El plan gratis de Brevo manda 300 emails por día, contando los de cuenta. Al llegar al tope, los avisos esperan y se prueba cada hora. Cerrar un feriado con mucha gente puede alcanzarlo.

```sql
select tipo, creada_en, intentos, error from public.notificaciones where enviada_en is null order by creada_en desc limit 20;
select status_code, content, error_msg, created from net._http_response order by created desc limit 5;
```

- `401` en la segunda: el secreto de Vault y el de la función no coinciden.
- Segunda vacía: falta el paso 4.3.
- `Brevo 401`: clave de API mal cargada. `Brevo 400`: casi siempre, remitente sin verificar.
- Después de 3 intentos no insiste. Para mandar otra vez los que fallaron: `update public.notificaciones set intentos = 0, proximo_intento = now() where enviada_en is null and error like 'Brevo%';` Los de clases que ya pasaron no salen.

## Copia de seguridad
Los lunes, GitHub Actions guarda por 90 días un archivo cifrado con los datos y las cuentas. **El repo tiene que ser privado**: en uno público cualquiera puede bajar el archivo, así que el respaldo se niega a correr.

Para activarla, en GitHub, Settings, Secrets and variables, Actions:
- `DB_URL`: en Supabase, Connect, la del **Session pooler** (la directa no funciona desde GitHub).
- `CLAVE_RESPALDO`: una frase larga. Guardala también fuera de GitHub: sin ella el respaldo no se puede abrir.

Después corré "Respaldo semanal" a mano desde Actions y fijate que termine bien. Si un lunes falla, GitHub manda un email. GitHub apaga las tareas programadas cuando el repo pasa 60 días sin cambios; se vuelven a prender desde Actions.

### Restaurar
En un proyecto nuevo, con las migraciones aplicadas y sin cuentas. Bajá el archivo desde Actions y descomprimí el zip. Hacen falta `psql` 17 y `gpg`:

```bash
DB_URL='postgresql://…' CLAVE_RESPALDO='…' scripts/restaurar.sh respaldo.sql.gz.gpg
```

Vuelven las personas con sus claves, reservas, créditos y configuración. No vuelven las sesiones (hay que entrar de nuevo) ni Vault: repetí los pasos 3 y 4 y publicá la web apuntando al proyecto nuevo.

## Cambiar nombre, color o ícono
- Nombre: `src/lib/marca.ts`, `index.html`, `public/manifest.webmanifest`, `supabase/functions/enviar-notificaciones/plantillas.ts` y `supabase/templates/`.
- Color: `--color-pared` en `src/estilos.css`, más los mismos archivos de arriba y `public/icono.svg`.
- Ícono: `public/icono.svg` y los tres PNG (192, 512 y 180 píxeles).
