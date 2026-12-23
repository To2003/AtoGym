# Operación

## Asignar el primer admin
1. Esa persona se registra en la app y confirma su email.
2. En el panel de Supabase, SQL Editor, corré esto con su email:

```sql
update public.perfiles set rol = 'admin'
where id = (select id from auth.users where email = 'duenia@ejemplo.com');
```

Tiene que decir que cambió 1 fila. Al recargar la app aparece "Ir al panel".

Para sacarle el permiso a alguien, lo mismo con `rol = 'alumno'`.
