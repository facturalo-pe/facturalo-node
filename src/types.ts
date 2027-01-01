// Comunes

export type Entorno = "demo" | "prod";
export type Moneda = "PEN" | "USD";
export type FormaPago = "CONTADO" | "CREDITO";
export type UnidadMedida = "NIU" | "ZZ" | "BX" | "PK" | "KT" | "GLI";
/** 01 factura · 03 boleta · 07 nota de crédito · 08 nota de débito */
export type TipoComprobante = "01" | "03" | "07" | "08";
export type TipoDocumentoTexto = "FACTURA" | "BOLETA" | "NOTA_CREDITO" | "NOTA_DEBITO" | "LIQUIDACION_COMPRA" | "DOCUMENTO";

/** Estado del comprobante en Facturalo / SUNAT. */
export type EstadoDocumento =
  | "ACEPTADA"
  | "OBSERVADA"
  | "RECHAZADA"
  | "EN_PROCESO"
  | "PROCESANDO"
  | "ENVIADA"
  | "NO_ENVIADA"
  | "ANULADA"
  | "XML_GENERADO"
  | (string & {});

export interface Paginacion {
  total: number;
  limite: number;
  pagina: number;
  paginas: number;
}

export interface CampoLibre {
  label: string;
  value: string;
}

export interface RespuestaSunat {
  estado?: string;
  codigo: string | null;
  mensaje: string | null;
  notas: string[];
}

export interface EnlacesDocumento {
  pdf?: string;
  /** PDF ticket para impresora térmica de 80 mm. */
  pdfTicket?: string;
  /** PDF ticket para impresora térmica de 58 mm. */
  pdfTicket58?: string;
  xml?: string;
  /** Solo cuando SUNAT aceptó el comprobante. */
  cdr?: string;
  /** En la respuesta 202 (EN_PROCESO): URL para consultar el estado. */
  consulta?: string;
}

// Documentos: lo que envías

export interface ClienteInput {
  /** Catálogo 06: 6 RUC · 1 DNI · 4 carné de extranjería · 7 pasaporte · 0 sin documento. */
  tipoDocumento: string;
  numeroDocumento?: string;
  denominacion: string;
  /** Opcional, también con RUC. */
  direccion?: string;
  correo?: string;
  celular?: string;
}

/**
 * Datos del huésped (catálogo 55, 4000–4009) por ítem en la exportación de hospedaje (0202) y de
 * paquete turístico (0205). En 0202 van todos; en 0205 solo `nombre`, `tipoDocumento`,
 * `numeroDocumento` y `paisDocumento`. Países en ISO 3166-1 alfa-2 (p. ej. "US"); fechas YYYY-MM-DD.
 */
export interface HuespedInput {
  /** Apellidos y nombres del huésped. */
  nombre: string;
  /** Catálogo 06 (p. ej. "7" pasaporte). */
  tipoDocumento: string;
  numeroDocumento: string;
  /** País que emitió el documento. */
  paisDocumento: string;
  /** País de residencia; en 0202 no puede ser "PE" (no domiciliado). */
  paisResidencia?: string;
  /** Fecha de ingreso al país. */
  fechaIngresoPais?: string;
  /** Fecha de ingreso al establecimiento. */
  fechaIngreso?: string;
  /** Fecha de salida del establecimiento (no anterior a `fechaIngreso`). */
  fechaSalida?: string;
  /** Días de permanencia. */
  dias?: number;
  fechaConsumo?: string;
}

export interface ItemInput {
  unidadMedida: UnidadMedida;
  /** Hasta 500 caracteres. */
  descripcion: string;
  /** Mayor a 0, hasta 10 decimales. */
  cantidad: number;
  /** Precio unitario CON IGV (hasta 10 decimales). Facturalo calcula valor unitario, IGV y totales. */
  precioUnitario: number;
  /**
   * Catálogo 07: 10 gravado · 17 IVAP (arroz pilado, 4%) · 20 exonerado · 30 inafecto · 40 exportación ·
   * 11-16/21/31-37 gratuitas. Un comprobante con IVAP solo lleva ítems 17.
   */
  tipoIgv: string;
  codigo?: string;
  /**
   * Código de producto SUNAT (8 dígitos del Catálogo N.° 25). Opcional, pero si se envía debe existir en
   * el catálogo. Obligatorio en exportación de bienes (sunatTransaccion 0200).
   */
  codigoProductoSunat?: string;
  descuento?: number;
  /**
   * Aplica el impuesto a las bolsas plásticas (ICBPER, S/ 0.50 por bolsa). En dólares exige
   * `tipoCambio` en el documento.
   */
  icbper?: boolean;
  /** Obligatorio en exportación de hospedaje (0202) y paquete turístico (0205). */
  huesped?: HuespedInput;
}

export interface CuotaInput {
  /** YYYY-MM-DD, posterior a `fechaEmision` (si no, 422; SUNAT 3267). */
  fechaPago: string;
  /** Mayor a 0 (si no, 422; SUNAT 3253). */
  monto: number;
}

export interface GuiaRelacionadaInput {
  /** 09 remitente · 31 transportista */
  tipoDocumento: "09" | "31";
  /** Serie-correlativo, p. ej. "T001-00000001". */
  numeroDocumento: string;
}

export interface AnticipoInput {
  tipoDocumento: "02" | "03";
  serie: string;
  correlativo: string;
  monto: number;
}

export interface NotaInput {
  documentoQueSeModifica: "FACTURA" | "BOLETA";
  documentoQueSeModificaSerie: string;
  documentoQueSeModificaCorrelativo: string;
  /**
   * Catálogo 09, solo en notas de crédito (07). Salvo en 03 y 13 (no cambian montos), el total de la
   * nota no puede superar lo que queda por acreditar del comprobante: total + notas de débito − notas
   * de crédito previas (si no, 422).
   */
  tipoDeNotaDeCredito?: string;
  /**
   * Catálogo 10, solo en notas de débito (08): 01 intereses por mora, 02 aumento en el valor, 03 otros
   * conceptos, 11 exportación, 12 IVAP y, desde el 01/01/2027, 13 penalidades (solo ítems inafectos,
   * `tipoIgv` 30: SUNAT 3507).
   */
  tipoDeNotaDeDebito?: string;
  sustento?: string;
  /**
   * Solo si el comprobante que se modifica (de tu mismo RUC) se emitió en otro sistema y no está en
   * Facturalo. En Live la API lo verifica en SUNAT con serie, número, fecha y total antes de emitir la
   * nota (si SUNAT no lo registra, 422); en demo no se consulta. El total es también el tope de las notas
   * de crédito. Sin este campo, el comprobante debe estar en Facturalo.
   */
  comprobanteExterno?: {
    /** AAAA-MM-DD, la del comprobante. */
    fechaEmision: string;
    /** Total con IGV, tal como figura en el comprobante. */
    total: number;
  };
}

export interface DetraccionInput {
  /** Catálogo 54 (bien o servicio sujeto). */
  tipo?: string;
  /** Catálogo 59 (medio de pago). */
  medioPago?: string;
  ctaBanco?: string;
  porcentaje?: number;
  monto?: number;
}

/**
 * Retención del IGV (catálogo 53, código 62, 3%). Solo en facturas (01) a un cliente con RUC y nunca
 * junto a detracción o percepción. Base = importe total a pagar; el monto se resta de lo que
 * deben sumar las cuotas al crédito (importe total − anticipos − detracción − retención −
 * `pagoInicial`).
 */
export interface RetencionInput {
  /** Siempre "62" (es el valor por defecto). */
  tipo?: "62";
  /** Siempre 3 (es el valor por defecto); otro valor responde 422. */
  porcentaje?: number;
}

/** Catálogo 53: 51 venta interna (2%) · 52 combustible (1%) · 53 agente de percepción con tasa especial (0.5%). */
export type TipoPercepcion = "51" | "52" | "53";

/**
 * Percepción del IGV. Solo facturas y boletas al CONTADO, sin detracción ni retención. Facturalo
 * fija la operación 2001 (si enviaste 0101) y calcula base, monto y total a cobrar, siempre en
 * soles: en dólares exige `tipoCambio`.
 */
export interface PercepcionInput {
  tipo: TipoPercepcion;
}

export interface DocumentoInput {
  /**
   * Catálogo 51: 0101 venta interna · 1001 detracción... Obligatorio en factura y boleta.
   * Exportación (todos los ítems con tipoIgv "40"): 0200 bienes · 0201 servicios prestados en el Perú
   * · 0202 hospedaje a no domiciliados · 0205 paquete turístico · 0208 servicios prestados en parte
   * en el extranjero. 0202 y 0205 solo con factura y con `huesped` en cada ítem; 0201 y 0208 con `paisUso`.
   */
  sunatTransaccion?: string;
  /**
   * País donde se usa o aprovecha el servicio exportado (ISO 3166-1 alfa-2, p. ej. "US"; no "PE").
   * Obligatorio con sunatTransaccion 0201 y 0208; con otra operación responde 422.
   */
  paisUso?: string;
  tipoComprobante: TipoComprobante;
  /**
   * Opcional con Numeración API (consola → Desarrolladores → Numeración API): si la omites se usa la
   * serie configurada para el local y el tipo de comprobante.
   */
  serie?: string;
  /**
   * Hasta 8 dígitos; las respuestas lo devuelven con ceros a la izquierda. Omítelo para que Facturalo
   * asigne el siguiente número de una serie de Numeración API; en ese caso `idempotencyKey` es obligatoria.
   */
  correlativo?: string;
  /** YYYY-MM-DD */
  fechaEmision: string;
  fechaVencimiento?: string;
  formaPago: FormaPago;
  moneda: Moneda;
  cliente: ClienteInput;
  items: ItemInput[];
  /**
   * Obligatorio con formaPago CREDITO. Cada cuota con `monto` > 0 y `fechaPago` posterior a la
   * emisión. Con cliente RUC (o con `pagoInicial`) deben sumar el monto neto pendiente: importe total
   * (con ICBPER y otros cargos) − anticipos − detracción − retención − `pagoInicial` (si no, 422).
   */
  cuotas?: CuotaInput[];
  /**
   * Lo que el cliente pagó al emitir, sin un comprobante de anticipo previo. Solo en facturas (01) y
   * boletas (03) con formaPago CREDITO; mayor a 0. Se resta de lo que deben sumar las `cuotas`.
   * Responde 422 con CONTADO, en notas o si no deja saldo pendiente (si se pagó todo, usa CONTADO).
   * Ej.: total 1000, `pagoInicial: 200`, `cuotas: [{ monto: 800, fechaPago: "2026-12-31" }]`.
   */
  pagoInicial?: number;
  guias?: GuiaRelacionadaInput[];
  /**
   * `true`: el comprobante cobra un anticipo. En venta interna equivale a `sunatTransaccion` "0104"; en
   * exportación (0200, 0201, 0202, 0205, 0208) mantiene su código y el anticipo queda disponible para
   * descontarlo luego en otra factura de exportación. Un anticipo no lleva `anticipos`.
   */
  esAnticipo?: boolean;
  /**
   * Anticipos que se descuentan. Deben tener el mismo tratamiento de IGV que este comprobante: un
   * anticipo con IGV no se descuenta en una exportación (SUNAT 3020).
   */
  anticipos?: AnticipoInput[];
  /** Obligatorio en notas de crédito y débito. */
  nota?: NotaInput;
  detraccion?: DetraccionInput;
  retencion?: RetencionInput;
  percepcion?: PercepcionInput;
  /**
   * Tipo de cambio del comprobante en moneda extranjera. Obligatorio en dólares si hay ítems con
   * `icbper` o `percepcion`.
   */
  tipoCambio?: number;
  /** UUID del establecimiento que emite. */
  establecimiento?: string;
  notificarCorreo?: boolean;
  observaciones?: string;
  placaVehiculo?: string;
  /**
   * Exoneración del IGV en la Amazonía (Ley 27037): agrega la leyenda SUNAT 2001/2002/2003.
   * Solo factura/boleta y con al menos un ítem tipoIgv "20".
   */
  amazonia?: "bienes" | "servicios" | "construccion";
  ordenCompra?: string;
  /** Campos libres que salen en el PDF y la consulta. No van a SUNAT. */
  otrosCampos?: CampoLibre[];
  descuentoGlobal?: number;
  totalAnticipo?: number;
  /**
   * Otros cargos globales (catálogo 53, código 50 o el de `otrosCargosTipo`): no afectan la base del
   * IGV y se suman al total.
   * Solo facturas y boletas.
   */
  totalOtrosCargos?: number;
  /** Nombre del cargo en el PDF en vez de «OTROS CARGOS» (p. ej. "Recargo al consumo 10%"). Máx. 60. */
  otrosCargosDescripcion?: string;
  /**
   * Código del cargo (catálogo 53): "50" otros cargos (por defecto) · "46" recargo al consumo y/o
   * propinas (sin `otrosCargosDescripcion`, el PDF dice «Recargo al consumo»).
   */
  otrosCargosTipo?: "46" | "50";
  /** El ISC aún no se emite por la API: envía 0 u omítelo (un valor mayor a 0 responde 422). */
  totalIsc?: number;
  /**
   * 18, o la tasa especial de MYPE de restaurantes y hoteles: 10.5 en 2026 y 15 en 2027. Si se omite: la tasa de la empresa o, en
   * una nota, la del comprobante que modifica. 10 solo para notas de comprobantes emitidos con esa tasa.
   */
  porcentajeIgv?: 10 | 10.5 | 15 | 18;
}

export interface EnviarDocumentoOptions {
  /**
   * `false` (por defecto): espera la respuesta de SUNAT. `true`: responde al instante con
   * `EN_PROCESO` y el resultado llega a tu webhook (`documento.sunat.respuesta`).
   */
  webhook?: boolean;
  /** UUID del establecimiento que emite. */
  establecimiento?: string;
  /**
   * Clave de idempotencia (header `Idempotency-Key`). Misma clave + mismo cuerpo = misma respuesta
   * durante 24 h. Recomendada si tu cliente puede reintentar el POST.
   */
  idempotencyKey?: string;
}

export interface EnviarGuiaOptions {
  webhook?: boolean;
  /** Clave de idempotencia (header `Idempotency-Key`). */
  idempotencyKey?: string;
}

// Documentos: lo que vuelve

/** Identificación del comprobante (respuesta de envío y webhooks). */
export interface DocumentoResumen {
  id: string;
  estado?: EstadoDocumento;
  serie: string;
  correlativo: string;
  tipo: TipoDocumentoTexto;
}

/** Respuesta de `documentos.enviar`. Si `estado` es RECHAZADA, el motivo está en `sunat`. */
export interface EnvioDocumento {
  estado: EstadoDocumento;
  entorno: Entorno;
  documento: DocumentoResumen;
  /** No viene en la respuesta EN_PROCESO (webhook: true). */
  sunat?: RespuestaSunat;
  enlaces: EnlacesDocumento;
  hash?: string | null;
  /** Texto para el QR del comprobante (formato SUNAT). */
  cadenaQr?: string;
}

export interface DocumentoDetalle extends DocumentoResumen {
  tipoCodigo: string;
  fechaEmision: string;
  fechaVencimiento: string | null;
  moneda: Moneda;
  formaPago: FormaPago;
  cliente: {
    tipoDocumento: string | null;
    numeroDocumento: string | null;
    denominacion: string | null;
    direccion: string | null;
  };
  totales: {
    gravada: number;
    exonerada: number;
    inafecta: number;
    exportacion: number;
    gratuita: number;
    descuento: number;
    anticipo: number;
    isc: number;
    igv: number;
    impuestoBolsa: number;
    otrosCargos: number;
    total: number;
  };
  items: {
    codigo: string | null;
    descripcion: string;
    unidad: string;
    cantidad: number;
    valorUnitario: number;
    precioUnitario: number;
    descuento: number;
    subtotal: number;
    tipoIgv: string | null;
    tipoIgvDescripcion: string | null;
    igv: number;
    total: number;
  }[];
  guias: { tipoDocumento: string | null; numeroDocumento: string }[];
  cuotas: { fechaPago: string; monto: number }[];
  anticipos: { tipoDocumento: string | null; serie: string; correlativo: string; monto: number }[];
  nota?: Record<string, string | null>;
  otrosCampos?: CampoLibre[];
}

/** Respuesta de `documentos.consultar` y `documentos.buscar`: el documento completo. */
export interface ConsultaDocumento {
  estado: EstadoDocumento;
  entorno: Entorno;
  documento: DocumentoDetalle;
  sunat: RespuestaSunat & { anulacion?: Record<string, unknown> };
  enlaces: EnlacesDocumento;
  hash: string | null;
  cadenaQr: string | null;
}

export interface ListarDocumentosParams {
  pagina?: number;
  /** Máximo 100. Default 20. */
  limite?: number;
  /** YYYY-MM-DD */
  fechaInicio?: string;
  fechaFin?: string;
  /** Un código o varios separados por coma: "01,03". */
  tipo?: string;
  estado?: "ACEPTADA" | "RECHAZADA" | "NO_ENVIADA" | "ANULADA";
  /** Serie-correlativo (F001-123), número de documento o nombre del cliente. */
  buscar?: string;
  establecimiento?: string;
}

export interface ListaDocumentos {
  entorno: Entorno;
  paginacion: Paginacion;
  documentos: Record<string, unknown>[];
}

export interface BuscarDocumentoParams {
  tipoComprobante: TipoComprobante;
  serie: string;
  correlativo: string;
}

export interface AnularDocumentoParams {
  tipoComprobante: TipoComprobante;
  serie: string;
  correlativo: string;
  motivo: string;
}

/** Respuesta de `documentos.anular`. */
export interface Anulacion {
  /** ANULADA · EN_PROCESO (ticket pendiente en SUNAT) · RECHAZADA · NO_ENVIADA */
  estado: "ANULADA" | "EN_PROCESO" | "RECHAZADA" | "NO_ENVIADA";
  documento: { id: string; tipo: string; serie: string; correlativo: string };
  sunat: {
    codigo: string | null;
    mensaje: string | null;
    notas: string[];
    ticket: string | null;
    hash: string | null;
    nombreArchivo: string | null;
    procesada: boolean;
  };
}

/** `ticket`: rollo de 80 mm; `ticket58`: rollo de 58 mm. */
export type FormatoArchivo = "pdf" | "ticket" | "ticket58" | "xml" | "cdr";

// Guías de remisión

export interface PartyInput {
  tipoDocumento: string;
  numeroDocumento: string;
  denominacion: string;
  correo?: string;
  celular?: string;
}

export interface PuntoInput {
  /** Ubigeo INEI de 6 dígitos. */
  ubigeo: string;
  direccion: string;
}

export interface GuiaItemInput {
  codigo: string;
  descripcion: string;
  unidadMedida: UnidadMedida;
  /** Mayor que 0. */
  cantidad: number;
}

/** Proveedor o comprador de la guía remitente. RUC de 11 dígitos, DNI de 8. */
export interface GuiaTerceroInput {
  /** 0 sin documento · 1 DNI · 4 carné de extranjería · 6 RUC · 7 pasaporte · A cédula diplomática. */
  tipoDocumento: "0" | "1" | "4" | "6" | "7" | "A";
  numeroDocumento: string;
  denominacion: string;
}

/**
 * Cuerpo de la guía. La serie decide el tipo: T... remitente (09), V... transportista (31).
 * Los campos de transporte dependen del tipo y de `tipoTransporte`; ver docs.facturalo.pe.
 */
export interface GuiaInput {
  serie: string;
  correlativo: string;
  fechaEmision: string;
  /**
   * Catálogo 20: 01 venta · 02 compra · 03 venta con entrega a terceros · 04 entre establecimientos ·
   * 07 recojo de bienes transformados · 13 otros · 18 emisor itinerante… Con 02, 04, 07 y 18 el
   * destinatario (`cliente`) es la propia empresa. 08 (importación) y 09 (exportación) aún no se
   * emiten por la API: responden 422.
   */
  motivoTraslado: string;
  /**
   * Descripción del motivo (máx. 100). Obligatoria con motivo 13 (Otros) si no hay `observaciones`;
   * si no viene, se usan las observaciones (SUNAT 3457).
   */
  descripcionMotivo?: string;
  /** Catálogo 18: 01 público · 02 privado (solo remitente). */
  tipoTransporte?: string;
  /** Máx. 250 caracteres. */
  observaciones?: string;
  enviarCorreo?: boolean;
  /** Destinatario en la guía remitente. */
  cliente?: PartyInput;
  /** Guía transportista. */
  destinatario?: PartyInput;
  remitente?: Omit<PartyInput, "correo" | "celular">;
  /**
   * Guía remitente: el proveedor. Obligatorio con motivo 02 (Compra) y 07 (Recojo de bienes
   * transformados); solo se acepta en esos motivos. `tipoDocumento`: 0, 1, 4, 6, 7 o A.
   */
  proveedor?: GuiaTerceroInput;
  /**
   * Guía remitente: el comprador. Obligatorio con motivo 03 (Venta con entrega a terceros), donde
   * `cliente` es quien recibe; solo se acepta en ese motivo. `tipoDocumento`: 0, 1, 4, 6, 7 o A.
   */
  comprador?: GuiaTerceroInput;
  datosTraslado: {
    /** Igual o posterior a `fechaEmision` (SUNAT 3343). */
    fecha: string;
    /** Mayor que 0. */
    pesoBrutoTotal: number;
    pesoUnidadMedida: "KGM" | "TNE";
    /** Entero ≥ 0. */
    numeroBultos: number;
    /**
     * Indicadores del traslado (SUNAT). Completos ("SUNAT_Envio_IndicadorTrasladoTotal"), cortos
     * ("TrasladoTotal", "PagadorFlete_Remitente") o simples ("traslado_total", "remitente",
     * "subcontratador"). Un valor que no existe responde 422. Un solo pagador del flete.
     */
    indicadores?: GuiaIndicador[];
    /** Un solo indicador (campo anterior; usa `indicadores`). */
    indicadorDeEnvio?: string;
    /** Obligatoria con transporte público. */
    fechaEntregaBienes?: string;
  };
  /**
   * Remitente con transporte público: la empresa de transporte (no puede tener el RUC de la propia
   * empresa, SUNAT 2560). Transportista (31): su registro MTC.
   */
  datosTransportista?: {
    tipoDocumento?: "6";
    numeroDocumento?: string;
    denominacion?: string;
    /** Registro MTC: hasta 20 letras y números, sin guiones (SUNAT 4392). */
    numeroMTC?: string;
    /**
     * Remitente con transporte privado: placa del vehículo. Con el indicador `TrasladoVehiculoM1L`
     * no se exigen la placa ni `datosChofer`.
     */
    numeroPlaca?: string;
  };
  /** Guía transportista (31). */
  datosVehiculo?: {
    numeroPlaca: string;
    /**
     * Obligatorio: TUC, constancia de inscripción vehicular o certificado de habilitación
     * vehicular. 10 a 15 letras y números.
     */
    numeroTUC: string;
  };
  datosChofer?: Record<string, unknown> | Record<string, unknown>[];
  puntoPartida: PuntoInput;
  puntoLlegada: PuntoInput;
  /**
   * Bienes trasladados. En la transportista (31) puede ir vacío (`[]`) si el detalle ya está en un
   * documento relacionado: una guía 09 electrónica, o factura/boleta/DAM con traslado total
   * (SUNAT 4434). En ese caso el XML va sin cantidades.
   */
  items: GuiaItemInput[];
  documentosRelacionados?: {
    /** 01 factura · 03 boleta · 04 liquidación · 09/31 guías · 50 DAM · 52 DS. */
    tipoDocumento: "01" | "03" | "04" | "09" | "31" | "50" | "52";
    numeroDocumento: string;
    /** Quien emitió el documento. En una 09 relacionada es el remitente (si se omite, se usa ese). */
    rucEmisor?: string;
  }[];
}

/** Indicadores del traslado; ver `GuiaInput.datosTraslado.indicadores`. */
export type GuiaIndicador =
  | "remitente"
  | "subcontratador"
  | "traslado_total"
  | "PagadorFlete_Remitente"
  | "PagadorFlete_Subcontratador"
  | "TrasladoTotal"
  | "TrasladoTotalDAMoDS"
  | "TrasladoVehiculoM1L"
  | "RetornoVehiculoEnvaseVacio"
  | "RetornoVehiculoVacio"
  | "TransbordoProgramado"
  | "VehiculoConductoresTransp"
  | "TrasporteSubcontratado"
  | "TrasladoContenedor"
  | "TrasladoContenedorManifiestoCarga"
  | (string & {});

export interface GuiaResumen {
  id: string | null;
  estado: string;
  serie: string;
  correlativo: string;
  tipo: "GUIA_REMISION" | "GUIA_TRANSPORTISTA";
}

/** Respuesta de `guias.enviar`. */
export interface EnvioGuia {
  estado: string;
  entorno: string;
  guia: GuiaResumen;
  sunat?: RespuestaSunat & { ticket: string | null; nombreArchivo: string | null };
  enlaces: { pdf?: string; xml?: string; cdr?: string; consulta?: string } | null;
  hash?: string | null;
  cadenaQr?: string | null;
}

/** Un hallazgo de las reglas de validación de SUNAT. */
export interface ReglaSunatHallazgo {
  /** Código SUNAT (p. ej. "3343"); `null` si la regla no tiene código. */
  codigo: string | null;
  mensaje: string;
  detalle: string;
}

/**
 * Respuesta de `guias.validar`: la predicción de SUNAT sin usar el correlativo, guardar ni enviar.
 * Con `errores` SUNAT la rechazaría; las `observaciones` no impiden que la acepte.
 */
export interface ValidacionGuia {
  valido: boolean;
  prediccion: "ACEPTADA" | "RECHAZADA";
  guia: { tipo: "09" | "31"; serie: string | null; correlativo: string | null };
  errores: ReglaSunatHallazgo[];
  observaciones: ReglaSunatHallazgo[];
}

/** Respuesta de `guias.consultar` y `guias.consultarTicket`: la guía completa. */
export interface ConsultaGuia {
  estado: string;
  entorno: string;
  guia: GuiaResumen & {
    fechaEmision: string;
    tipoTransporte: string | null;
    motivoTraslado: string | null;
    cliente: Record<string, string | null>;
    datosTraslado: Record<string, unknown> | null;
    datosTransportista: Record<string, unknown> | null;
    puntoPartida: { ubigeo: string | null; direccion: string | null };
    puntoLlegada: { ubigeo: string | null; direccion: string | null };
    items: { codigo: string; descripcion: string; unidadMedida: string; cantidad: number }[];
    documentosRelacionados: { tipoDocumento: string | null; numeroDocumento: string }[];
  };
  sunat: RespuestaSunat & { ticket: string | null; nombreArchivo: string | null };
  enlaces: { pdf?: string; xml?: string; cdr?: string };
  hash: string | null;
  cadenaQr: string | null;
}

export interface ListarGuiasParams {
  pagina?: number;
  limite?: number;
  fechaInicio?: string;
  fechaFin?: string;
  estado?: string;
  buscar?: string;
}

// Liquidaciones de compra (tipo 04)

/** Catálogo 51: 0501 compra interna · 0502 anticipo · 0503 compra de oro. */
export type TipoOperacionLiquidacion = "0501" | "0502" | "0503";

/**
 * Catálogo 60, condición del domicilio o del lugar de la operación: 01 punto de venta · 02 producción ·
 * 03 extracción · 04 explotación · 05 ninguno.
 */
export type CondicionLugarLiquidacion = "01" | "02" | "03" | "04" | "05";

/** La persona natural sin RUC que vende (productor, acopiador…). */
export interface VendedorLiquidacionInput {
  /** 1 DNI · 4 carné de extranjería · 7 pasaporte. Si tiene RUC, debe darte factura o boleta. */
  tipoDocumento: "1" | "4" | "7";
  /** Con DNI, 8 dígitos. */
  numeroDocumento: string;
  nombre: string;
  direccion: string;
  /** Ubigeo INEI de 6 dígitos. */
  ubigeo: string;
  /** Default "02" (producción). */
  condicion?: CondicionLugarLiquidacion;
}

/** Dónde se hizo la operación. Si falta, el domicilio del vendedor. */
export interface LugarOperacionLiquidacionInput {
  direccion: string;
  /** Ubigeo INEI de 6 dígitos. */
  ubigeo: string;
  condicion?: CondicionLugarLiquidacion;
}

/** Datos del mineral, obligatorios en cada ítem de una compra de oro (0503). */
export interface OroLiquidacionInput {
  /** Código único de concesión minera. */
  codigoConcesion: string;
  /** % de concentración de oro: hasta 3 enteros y 2 decimales (p. ej. 85.5). */
  leyMineral: number;
  /** Naturaleza del mineral, 1 dígito. */
  naturaleza: string;
  /** Nombre del derecho minero. */
  nombreDerecho: string;
}

export interface ItemLiquidacionInput {
  descripcion: string;
  /** Catálogo 03 (UN/ECE rec. 20), p. ej. "KGM" o "NIU". */
  unidadMedida: string;
  /** Mayor a 0. */
  cantidad: number;
  /** Lo que se paga por unidad, CON IGV si el ítem es gravado. */
  precioUnitario: number;
  /** 10 gravado (default) · 20 exonerado · 30 inafecto. */
  tipoIgv?: "10" | "20" | "30";
  codigo?: string;
  /** Código de producto SUNAT (8 dígitos del Catálogo N.° 25). */
  codigoProductoSunat?: string;
  /** Obligatorio en cada ítem si `tipoOperacion` es "0503"; no va en las demás. */
  oro?: OroLiquidacionInput;
}

/** Liquidación de anticipo (0502) aceptada, del mismo vendedor y moneda, que se descuenta completa. */
export interface AnticipoLiquidacionInput {
  /** L + 3 letras o números, p. ej. "L001". */
  serie: string;
  correlativo: string;
}

/** Cuerpo de `liquidaciones.emitir` (va en `documento`). */
export interface LiquidacionInput {
  /** Default "0501" (compra interna). */
  tipoOperacion?: TipoOperacionLiquidacion;
  /** L + 3 letras o números. Si falta, la serie predeterminada del establecimiento o L001. */
  serie?: string;
  /** Si falta, Facturalo asigna el siguiente de la serie. */
  correlativo?: string;
  /** YYYY-MM-DD. Default hoy; no puede ser futura. */
  fechaEmision?: string;
  moneda?: Moneda;
  /** % de retención del impuesto a la renta: 1.5 (default) o 5. */
  retencionRenta?: 1.5 | 5;
  observaciones?: string;
  vendedor: VendedorLiquidacionInput;
  lugarOperacion?: LugarOperacionLiquidacionInput;
  /** Hasta 10. No van en una liquidación de anticipo (0502). */
  anticipos?: AnticipoLiquidacionInput[];
  items: ItemLiquidacionInput[];
}

export interface EmitirLiquidacionOptions {
  /** UUID del establecimiento que emite. Default: el principal. */
  establecimiento?: string;
  /**
   * Clave de idempotencia (header `Idempotency-Key`). Misma clave + mismo cuerpo = misma respuesta
   * durante 24 h. Recomendada, sobre todo si no envías `correlativo`.
   */
  idempotencyKey?: string;
}

/** Importes de la liquidación: lo retenido y lo que se paga al vendedor. */
export interface TotalesLiquidacion {
  tipoOperacion: TipoOperacionLiquidacion;
  valorVenta: number;
  igv: number;
  importeTotal: number;
  /** IGV que retiene el comprador. */
  retencionIgv: number;
  /** Renta que retiene el comprador: valor de venta × tasa / 100. */
  retencionRenta: number;
  tasaRetencionRenta: 1.5 | 5;
  /** Neto de las liquidaciones de anticipo descontadas. */
  anticipos: number;
  /** importeTotal − IGV − renta − anticipos. */
  netoAPagar: number;
}

/** Respuesta de `liquidaciones.emitir`: la de `documentos.enviar` más `liquidacion`. */
export interface EnvioLiquidacion extends EnvioDocumento {
  /** Solo si la liquidación quedó registrada. */
  liquidacion?: TotalesLiquidacion;
}

/** Una liquidación de anticipo (0502) con saldo por descontar. */
export interface AnticipoLiquidacionDisponible {
  id: string;
  serie: string;
  correlativo: string;
  fechaEmision: string;
  total: number;
  /** Lo que ya se le pagó al vendedor con ese anticipo: es lo que se descuenta. */
  neto: number;
  usado: number;
  saldo: number;
}

export interface AnticiposLiquidacionParams {
  /** Número de documento del vendedor. */
  vendedor: string;
  /** Default "PEN". */
  moneda?: Moneda;
}

// Eventos y webhooks

export interface Evento {
  tipo: string;
  estado: string;
  [key: string]: unknown;
}

export interface ListarWebhooksParams {
  pagina?: number;
  limite?: number;
  estado?: "ok" | "error";
  evento?: WebhookEventoNombre;
}

export interface ListaWebhooks {
  total: number;
  pagina: number;
  porPagina: number;
  webhooks: Record<string, unknown>[];
}

export type WebhookEventoNombre =
  | "documento.sunat.respuesta"
  | "documento.anulado"
  | "documento.correo.enviado"
  | "documento.correo.fallido"
  | "guia.sunat.respuesta"
  | "documento.error";

/** Cuerpo que Facturalo envía a tu webhook. Los campos extra dependen del evento. */
export interface WebhookEvento {
  id: string;
  evento: WebhookEventoNombre;
  timestamp: string;
  entorno: Entorno;
  documento?: DocumentoResumen;
  guia?: GuiaResumen | { serie: string | null; correlativo: string | null };
  sunat?: RespuestaSunat;
  enlaces?: EnlacesDocumento;
  hash?: string | null;
  cadenaQr?: string | null;
  anulacion?: {
    estado: "ANULADA" | "EN_PROCESO";
    tipo: "RA" | "RC";
    resumen: string | null;
    ticket: string | null;
    motivo: string | null;
    fecha: string;
  };
  correo?: { email: string; estado: "enviado" | "fallido"; error: string | null };
  error?: { mensaje: string };
}

// Cuenta (token de usuario)

export interface EmpresaInput {
  ruc: string;
  nombre: string;
  direccion: string;
  departamento: string;
  provincia: string;
  distrito: string;
  /** Ubigeo del domicilio fiscal (6 dígitos). */
  codigoPostal: string;
  sunat: {
    solUsuario: string;
    solClave: string;
    /** API SUNAT: solo para guías de remisión y SIRE. */
    clientId?: string;
    clientSecret?: string;
  };
  logo?: string;
  logoTicket?: string;
  produccion?: boolean;
  /** `negocio` (nace con el plan Gratis) o `api` (sin plan). */
  uso?: "negocio" | "api";
  /** Saldo compartido: id de otra empresa de tu cuenta que paga los comprobantes de esta. */
  saldoDe?: string;
  /** Con `saldoDe`: máximo de comprobantes al mes que paga esa empresa por esta. */
  topeComprobantesMes?: number;
}

/** Saldo compartido de una empresa: quién paga, tope y uso del mes. */
export interface SaldoCompartidoDe {
  empresa: { id: string; ruc: string; nombre: string } | null;
  topeComprobantesMes: number | null;
  usadosMes: number;
  /** El dueño la suspendió: no emite en producción con el saldo compartido. */
  suspendida: boolean;
}

/** Respuesta de `GET/PUT /empresas/{id}/saldo-compartido`. */
export interface SaldoCompartidoInfo {
  empresa: { id: string; ruc: string; nombre: string };
  /** Saldo con el que emite la empresa (el de la pagadora si está vinculada), sin IGV. */
  saldo: number;
  /** Empresa cuyo saldo usa esta; `null` si usa el suyo. */
  saldoDe: SaldoCompartidoDe | null;
  /** Empresas que usan el saldo de esta, con su consumo del mes (hora de Lima). */
  empresas: Array<{
    id: string;
    ruc: string;
    nombre: string;
    produccion: boolean;
    topeComprobantesMes: number | null;
    suspendida: boolean;
    usadosMes: number;
    /** Soles sin IGV. */
    consumoMes: number;
  }>;
}

export interface EstablecimientoInput {
  nombre: string;
  direccion: string;
  departamento: string;
  provincia: string;
  distrito: string;
  codigoPostal: string;
  celular?: string;
  correo?: string;
  logo?: string;
}

export interface WebhookEventoConfig {
  evento: WebhookEventoNombre;
  activo: boolean;
}

/** Objetos de cuenta: se devuelven tal como los entrega la API. */
export type Empresa = Record<string, unknown> & { id: string; ruc: string; nombre: string };
export type Establecimiento = Record<string, unknown> & { id: string; nombre: string };

/** Plan de la empresa dentro de {@link Saldo}. */
export interface SaldoPlan {
  codigo: string;
  nombre: string;
  /** `active`, `trial`, `past_due`, `pending`, `canceled`… */
  estado: string;
  /** Comprobantes del mes; `null` en planes sin cupo (API por consumo). */
  cupoMes: number | null;
  usadosMes: number;
  restantesMes: number | null;
  /** `false` en el plan Gratis: al acabar el cupo no sigue con el saldo. */
  usaSaldo: boolean;
  /** Ciclo del cupo en curso (YYYY-MM-DD, ambos incluidos). */
  cicloDesde: string;
  cicloHasta: string;
}

/** Respuesta de `GET /saldo`. */
export interface Saldo {
  entorno: Entorno;
  moneda: "PEN";
  /** En soles, sin IGV. */
  saldo: number;
  /** Lo que descuenta cada comprobante pagado con saldo, sin IGV. */
  tarifaComprobante: number;
  tarifaComprobanteConIgv: number;
  comprobantesConSaldo: number;
  plan: SaldoPlan | null;
  /** La empresa usa el saldo de otra de la cuenta (entonces `plan` es `null`). */
  saldoCompartido?: {
    empresa: { id: string; ruc: string; razonSocial: string } | null;
    topeComprobantesMes: number | null;
    usadosMes: number;
    suspendida: boolean;
  } | null;
  /** Cuántos puede emitir ahora en producción (cupo + saldo). `null` = sin límite. */
  disponibles: number | null;
  puedeEmitir: boolean;
  /** Por qué no puede emitir: mismo `codigo` que respondería la emisión (402). */
  motivo: { codigo: string; mensaje: string } | null;
  /** Página de la consola donde se recarga el saldo. */
  recargarUrl: string;
}
