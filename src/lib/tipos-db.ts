
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "actividades": {
                  Row: {
                    "activa": boolean,"color": string,"id": string,"nombre": string
                  }
                  ComputedFields: never
                  Insert: {
                    "activa"?: boolean,"color": string,"id"?: string,"nombre": string
                  }
                  Update: {
                    "activa"?: boolean,"color"?: string,"id"?: string,"nombre"?: string
                  }
                  Relationships: [
                    
                  ]
                },"auditoria": {
                  Row: {
                    "accion": string,"autor": string | null,"detalle": NonNullable<Json>,"fecha": string,"id": number
                  }
                  ComputedFields: never
                  Insert: {
                    "accion": string,"autor"?: string | null,"detalle"?: NonNullable<Json>,"fecha"?: string,"id"?: never
                  }
                  Update: {
                    "accion"?: string,"autor"?: string | null,"detalle"?: NonNullable<Json>,"fecha"?: string,"id"?: never
                  }
                  Relationships: [
                    {
      foreignKeyName: "auditoria_autor_fkey"
      columns: ["autor"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    }
                  ]
                },"avisos": {
                  Row: {
                    "autor": string,"creado_en": string,"id": string,"texto": string,"titulo": string,"visible_hasta": string
                  }
                  ComputedFields: never
                  Insert: {
                    "autor"?: string,"creado_en"?: string,"id"?: string,"texto": string,"titulo": string,"visible_hasta": string
                  }
                  Update: {
                    "autor"?: string,"creado_en"?: string,"id"?: string,"texto"?: string,"titulo"?: string,"visible_hasta"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "avisos_autor_fkey"
      columns: ["autor"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    }
                  ]
                },"clases": {
                  Row: {
                    "actividad": string,"cancelada": boolean,"cupo": number,"editada_a_mano": boolean,"fecha_origen": string | null,"fin": string,"horario": string | null,"id": string,"inicio": string,"modificada_en": string | null,"profe": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "actividad": string,"cancelada"?: boolean,"cupo": number,"editada_a_mano"?: boolean,"fecha_origen"?: string | null,"fin": string,"horario"?: string | null,"id"?: string,"inicio": string,"modificada_en"?: string | null,"profe"?: string | null
                  }
                  Update: {
                    "actividad"?: string,"cancelada"?: boolean,"cupo"?: number,"editada_a_mano"?: boolean,"fecha_origen"?: string | null,"fin"?: string,"horario"?: string | null,"id"?: string,"inicio"?: string,"modificada_en"?: string | null,"profe"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "clases_actividad_fkey"
      columns: ["actividad"]
isOneToOne: false
      referencedRelation: "actividades"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "clases_horario_fkey"
      columns: ["horario"]
isOneToOne: false
      referencedRelation: "horarios"
      referencedColumns: ["id"]
    }
                  ]
                },"configuracion": {
                  Row: {
                    "creditos_plan_1": number,"creditos_plan_2": number,"creditos_plan_3": number,"dias_aviso_apto": number,"dias_baja_fijos": number,"dias_gracia": number,"horas_costo_1": number,"horas_espera_auto": number,"horas_gratis": number,"horas_minimas": number,"id": boolean,"semanas_generadas": number
                  }
                  ComputedFields: never
                  Insert: {
                    "creditos_plan_1"?: number,"creditos_plan_2"?: number,"creditos_plan_3"?: number,"dias_aviso_apto"?: number,"dias_baja_fijos"?: number,"dias_gracia"?: number,"horas_costo_1"?: number,"horas_espera_auto"?: number,"horas_gratis"?: number,"horas_minimas"?: number,"id"?: boolean,"semanas_generadas"?: number
                  }
                  Update: {
                    "creditos_plan_1"?: number,"creditos_plan_2"?: number,"creditos_plan_3"?: number,"dias_aviso_apto"?: number,"dias_baja_fijos"?: number,"dias_gracia"?: number,"horas_costo_1"?: number,"horas_espera_auto"?: number,"horas_gratis"?: number,"horas_minimas"?: number,"id"?: boolean,"semanas_generadas"?: number
                  }
                  Relationships: [
                    
                  ]
                },"dias_cerrados": {
                  Row: {
                    "fecha": string,"motivo": string
                  }
                  ComputedFields: never
                  Insert: {
                    "fecha": string,"motivo": string
                  }
                  Update: {
                    "fecha"?: string,"motivo"?: string
                  }
                  Relationships: [
                    
                  ]
                },"horarios": {
                  Row: {
                    "actividad": string,"activo": boolean,"cupo": number,"dia_semana": number,"duracion_min": number,"hora": string,"id": string,"profe": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "actividad": string,"activo"?: boolean,"cupo": number,"dia_semana": number,"duracion_min": number,"hora": string,"id"?: string,"profe"?: string | null
                  }
                  Update: {
                    "actividad"?: string,"activo"?: boolean,"cupo"?: number,"dia_semana"?: number,"duracion_min"?: number,"hora"?: string,"id"?: string,"profe"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "horarios_actividad_fkey"
      columns: ["actividad"]
isOneToOne: false
      referencedRelation: "actividades"
      referencedColumns: ["id"]
    }
                  ]
                },"lista_espera": {
                  Row: {
                    "alumno": string,"clase": string,"creada_en": string,"id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "alumno": string,"clase": string,"creada_en"?: string,"id"?: string
                  }
                  Update: {
                    "alumno"?: string,"clase"?: string,"creada_en"?: string,"id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "lista_espera_alumno_fkey"
      columns: ["alumno"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "lista_espera_clase_fkey"
      columns: ["clase"]
isOneToOne: false
      referencedRelation: "clases"
      referencedColumns: ["id"]
    }
                  ]
                },"movimientos_credito": {
                  Row: {
                    "alumno": string,"autor": string | null,"creado_en": string,"delta": number,"id": string,"mes": string,"motivo": string,"reserva": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "alumno": string,"autor"?: string | null,"creado_en"?: string,"delta": number,"id"?: string,"mes": string,"motivo": string,"reserva"?: string | null
                  }
                  Update: {
                    "alumno"?: string,"autor"?: string | null,"creado_en"?: string,"delta"?: number,"id"?: string,"mes"?: string,"motivo"?: string,"reserva"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "movimientos_credito_alumno_fkey"
      columns: ["alumno"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "movimientos_credito_autor_fkey"
      columns: ["autor"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "movimientos_credito_reserva_fkey"
      columns: ["reserva"]
isOneToOne: false
      referencedRelation: "reservas"
      referencedColumns: ["id"]
    }
                  ]
                },"notificaciones": {
                  Row: {
                    "creada_en": string,"datos": NonNullable<Json>,"destinatario": string,"enviada_en": string | null,"error": string | null,"id": string,"intentos": number,"proximo_intento": string,"tipo": string
                  }
                  ComputedFields: never
                  Insert: {
                    "creada_en"?: string,"datos"?: NonNullable<Json>,"destinatario": string,"enviada_en"?: string | null,"error"?: string | null,"id"?: string,"intentos"?: number,"proximo_intento"?: string,"tipo": string
                  }
                  Update: {
                    "creada_en"?: string,"datos"?: NonNullable<Json>,"destinatario"?: string,"enviada_en"?: string | null,"error"?: string | null,"id"?: string,"intentos"?: number,"proximo_intento"?: string,"tipo"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notificaciones_destinatario_fkey"
      columns: ["destinatario"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    }
                  ]
                },"perfiles": {
                  Row: {
                    "activo": boolean,"apellido": string,"apto_vence": string | null,"creado_en": string,"habilitado_hasta": string | null,"id": string,"nombre": string,"plan": number | null,"rol": string,"telefono": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "activo"?: boolean,"apellido"?: string,"apto_vence"?: string | null,"creado_en"?: string,"habilitado_hasta"?: string | null,"id": string,"nombre"?: string,"plan"?: number | null,"rol"?: string,"telefono"?: string | null
                  }
                  Update: {
                    "activo"?: boolean,"apellido"?: string,"apto_vence"?: string | null,"creado_en"?: string,"habilitado_hasta"?: string | null,"id"?: string,"nombre"?: string,"plan"?: number | null,"rol"?: string,"telefono"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"reservas": {
                  Row: {
                    "alumno": string,"asistencia": string | null,"cancelada_en": string | null,"clase": string,"creada_en": string,"estado": string,"id": string,"ocupa_semana": boolean,"origen": string
                  }
                  ComputedFields: never
                  Insert: {
                    "alumno": string,"asistencia"?: string | null,"cancelada_en"?: string | null,"clase": string,"creada_en"?: string,"estado"?: string,"id"?: string,"ocupa_semana"?: boolean,"origen": string
                  }
                  Update: {
                    "alumno"?: string,"asistencia"?: string | null,"cancelada_en"?: string | null,"clase"?: string,"creada_en"?: string,"estado"?: string,"id"?: string,"ocupa_semana"?: boolean,"origen"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "reservas_alumno_fkey"
      columns: ["alumno"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reservas_clase_fkey"
      columns: ["clase"]
isOneToOne: false
      referencedRelation: "clases"
      referencedColumns: ["id"]
    }
                  ]
                },"turnos_fijos": {
                  Row: {
                    "alumno": string,"desde": string,"hasta": string | null,"horario": string,"id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "alumno": string,"desde": string,"hasta"?: string | null,"horario": string,"id"?: string
                  }
                  Update: {
                    "alumno"?: string,"desde"?: string,"hasta"?: string | null,"horario"?: string,"id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "turnos_fijos_alumno_fkey"
      columns: ["alumno"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "turnos_fijos_horario_fkey"
      columns: ["horario"]
isOneToOne: false
      referencedRelation: "horarios"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "admin_alumnos":
{ Args: Record<PropertyKey, never>; Returns: {
              "activo": boolean,"apellido": string,"apto_por_vencer": boolean,"apto_vence": string,"cuota_por_vencer": boolean,"email": string,"estado_cuota": string,"habilitado_hasta": string,"id": string,"nombre": string,"plan": number,"rol": string,"saldo": number,"telefono": string
            }[]
                           },
"admin_mover":
{ Args: { "p_destino": string,"p_forzar"?: boolean,"p_reserva": string }; Returns: string
                           },
"admin_quitar":
{ Args: { "p_reserva": string }; Returns: undefined
                           },
"admin_reservar":
{ Args: { "p_alumno": string,"p_clase": string,"p_forzar"?: boolean }; Returns: string
                           },
"agenda":
{ Args: { "p_cambiando"?: string,"p_desde": string,"p_hasta"?: string }; Returns: {
              "actividad": string,"actividad_nombre": string,"cancelada": boolean,"clase": string,"color": string,"cupo": number,"fin": string,"inicio": string,"libres": number,"perdida": boolean,"posicion_espera": number,"profe": string,"puede_esperar": boolean,"rechazo": string,"reserva": string,"usadas_semana": number
            }[]
                           },
"ajustar_creditos":
{ Args: { "p_alumno": string,"p_delta": number,"p_motivo": string }; Returns: number
                           },
"baja_alumno":
{ Args: { "p_alumno": string }; Returns: undefined
                           },
"cambiar":
{ Args: { "p_costo_visto": number,"p_destino": string,"p_reserva": string }; Returns: string
                           },
"cancelar":
{ Args: { "p_costo_visto": number,"p_pierde_visto": boolean,"p_reserva": string }; Returns: undefined
                           },
"cancelar_clase":
{ Args: { "p_clase": string,"p_motivo": string,"p_simular"?: boolean }; Returns: number
                           },
"cargar_apto":
{ Args: { "p_alumno": string,"p_vence": string }; Returns: undefined
                           },
"cerrar_dias":
{ Args: { "p_desde": string,"p_hasta": string,"p_motivo": string,"p_simular"?: boolean }; Returns: Record<string, unknown>
                           },
"cotizar_cambio":
{ Args: { "p_reserva": string }; Returns: Record<string, unknown>
                           },
"crear_clase":
{ Args: { "p_actividad": string,"p_cupo": number,"p_duracion": number,"p_fecha": string,"p_hora": string,"p_profe": string }; Returns: string
                           },
"editar_clase":
{ Args: { "p_clase": string,"p_cupo": number,"p_duracion": number,"p_hora": string,"p_profe": string }; Returns: undefined
                           },
"guardar_horario":
{ Args: { "p_actividad": string,"p_activo": boolean,"p_cupo": number,"p_dia_semana": number,"p_duracion": number,"p_hora": string,"p_id": string,"p_profe": string }; Returns: string
                           },
"guardar_turnos_fijos":
{ Args: { "p_horarios": (string)[] }; Returns: {
              "actividad": string,"clase": string,"inicio": string,"motivo": string
            }[]
                           },
"horarios_para_fijar":
{ Args: Record<PropertyKey, never>; Returns: {
              "actividad": string,"color": string,"dia_semana": number,"duracion_min": number,"hora": string,"horario": string,"lugares": number,"mio": boolean,"profe": string
            }[]
                           },
"marcar_asistencia":
{ Args: { "p_estado": string,"p_reserva": string }; Returns: undefined
                           },
"mi_resumen":
{ Args: Record<PropertyKey, never>; Returns: Record<string, unknown>
                           },
"ocupacion":
{ Args: Record<PropertyKey, never>; Returns: {
              "actividad": string,"clases": number,"dia_semana": number,"hora": string,"horario": string,"porcentaje": number
            }[]
                           },
"reactivar_alumno":
{ Args: { "p_alumno": string }; Returns: undefined
                           },
"registrar_pago":
{ Args: { "p_alumno": string,"p_fijos_a_quitar"?: (string)[],"p_hasta": string,"p_plan": number }; Returns: {
              "actividad": string,"clase": string,"inicio": string,"motivo": string
            }[]
                           },
"reservar":
{ Args: { "p_clase": string }; Returns: string
                           },
"salir_espera":
{ Args: { "p_clase": string }; Returns: undefined
                           },
"unirse_espera":
{ Args: { "p_clase": string }; Returns: number
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "public": {
          Enums: {
            
          }
        }
} as const
