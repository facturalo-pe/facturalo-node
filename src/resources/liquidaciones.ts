import type { HttpClient } from "../http.js";
import type {
  AnticipoLiquidacionDisponible,
  AnticiposLiquidacionParams,
  EmitirLiquidacionOptions,
  EnvioLiquidacion,
  LiquidacionInput,
} from "../types.js";

/**
 * Liquidaciones de compra (tipo 04): la empresa las emite cuando le compra a una persona sin RUC
 * (productores, acopiadores). Retiene el IGV y la renta y le paga el neto al vendedor.
 * Se consultan, listan (`tipo: "04"`) y descargan con `documentos`. No se anulan ni se reenvían.
 */
export class LiquidacionesResource {
  constructor(private readonly http: HttpClient) {}

  /**
   * POST /documentos/liquidaciones: firma el XML, lo envía a SUNAT y devuelve el resultado con los
   * importes en `liquidacion` (retenciones y `netoAPagar`). Un rechazo de SUNAT no lanza error: llega
   * con `estado: "RECHAZADA"`; esa liquidación no se corrige ni se reenvía, se emite otra con otro número.
   * Si la serie-número ya existe lanza `FacturaloApiError` con `status` 409.
   */
  async emitir(liquidacion: LiquidacionInput, options: EmitirLiquidacionOptions = {}): Promise<EnvioLiquidacion> {
    const headers = options.idempotencyKey
      ? { "Idempotency-Key": options.idempotencyKey }
      : undefined;
    return this.http.request<EnvioLiquidacion>(
      "POST",
      "/documentos/liquidaciones",
      {
        ...(options.establecimiento ? { establecimiento: options.establecimiento } : {}),
        documento: liquidacion,
      },
      undefined,
      headers,
    );
  }

  /**
   * GET /documentos/anticipos?tipo=04: liquidaciones de anticipo (0502) aceptadas del vendedor, en la
   * moneda dada, que aún tienen saldo para descontar en `anticipos`.
   */
  async anticipos(params: AnticiposLiquidacionParams): Promise<AnticipoLiquidacionDisponible[]> {
    const data = await this.http.request<{ anticipos: AnticipoLiquidacionDisponible[] }>(
      "GET",
      "/documentos/anticipos",
      undefined,
      { tipo: "04", cliente: params.vendedor, moneda: params.moneda ?? "PEN" },
    );
    return data?.anticipos ?? [];
  }
}
