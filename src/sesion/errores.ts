const MENSAJES: Record<string, string> = {
  invalid_credentials: 'El email o la clave no coinciden. Probá de nuevo o recuperá tu clave.',
  email_not_confirmed: 'Todavía no confirmaste tu email. Buscá el mensaje que te mandamos o pedí otro.',
  user_already_exists: 'Ya hay una cuenta con ese email. Entrá o recuperá tu clave.',
  weak_password: 'Esa clave es muy fácil. Usá al menos 8 caracteres.',
  same_password: 'Esa ya es tu clave. Elegí una distinta.',
  email_address_invalid: 'Ese email no parece válido. Revisalo.',
  validation_failed: 'Hay algún dato mal escrito. Revisalo y probá de nuevo.',
  over_email_send_rate_limit: 'Ya te mandamos un email hace poco. Esperá unos minutos y probá otra vez.',
  over_request_rate_limit: 'Fueron muchos intentos seguidos. Esperá unos minutos y probá otra vez.',
}

/** El campo al que se refiere el error, si es de uno solo: ahí se muestra. */
const CAMPO_DEL_ERROR: Record<string, string> = {
  invalid_credentials: 'clave',
  user_already_exists: 'email',
  email_address_invalid: 'email',
  weak_password: 'clave',
  same_password: 'clave',
}
export const campoDelError = (error: { code?: string | undefined } | null) => CAMPO_DEL_ERROR[error?.code ?? '']

export function mensajeDeAuth(error: { code?: string | undefined; name?: string }): string {
  if (error.name === 'AuthRetryableFetchError') return 'No hay conexión. Revisá internet y probá de nuevo.'
  return MENSAJES[error.code ?? ''] ?? 'Algo falló de nuestro lado. Probá de nuevo en un rato.'
}
