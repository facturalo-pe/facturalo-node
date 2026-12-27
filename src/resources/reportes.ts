import type { HttpClient } from "../http.js";

type Datos = Record<string, unknown>;

export interface ReporteVentasQuery {
  /** Fecha inicial (YYYY-MM-DD). */
  desde: string;
  /** Fecha final (YYYY-MM-DD). El periodo puede ser de hasta un año. */
  hasta: string;
  /** UUID del local (establecimiento). Sin él, todos los locales. */
  establecimiento?: string;
  /** Moneda de los comprobantes. Default PEN. */
  moneda?: "PEN" | "USD";
}

/** Reportes de ventas de la empresa del token. Incluidos también en los planes de Facturalo API. */
export class ReportesResource {
  constructor(private readonly http: HttpClient) {}

  /**
   * GET /reportes/ventas: ventas del periodo con su `resumen` y agrupadas por día (`porDia`), producto
   * (`porProducto`), cajero (`porCajero`) y medio de pago (`porMedio`), más el detalle en `documentos`.
   */
  async ventas(query: ReporteVentasQuery): Promise<Datos> {
    return this.http.request("GET", "/reportes/ventas", undefined, { ...query });
  }
}
