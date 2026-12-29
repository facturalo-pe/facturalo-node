import { afterEach, describe, expect, it, vi } from "vitest";

import { FacturaloClient, FacturaloCuentaClient } from "../src/client.js";
import {
  FacturaloApiError,
  FacturaloAuthenticationError,
  FacturaloConnectionError,
  FacturaloNotFoundError,
  FacturaloPermissionError,
  FacturaloValidationError,
} from "../src/errors.js";
import type { DocumentoInput, GuiaInput, LiquidacionInput } from "../src/types.js";

const TOKEN = "sk_test_abc123";
const BASE = "https://example.test/api/v3";

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

const factura: DocumentoInput = {
  sunatTransaccion: "0101",
  tipoComprobante: "01",
  serie: "F001",
  correlativo: "1",
  fechaEmision: "2026-10-30",
  moneda: "PEN",
  formaPago: "CONTADO",
  cliente: { tipoDocumento: "6", numeroDocumento: "20000000001", denominacion: "EMPRESA S.A.C.", direccion: "AV. LIMA 123" },
  items: [{ unidadMedida: "NIU", descripcion: "SERVICIO", cantidad: 1, precioUnitario: 118, tipoIgv: "10" }],
};

const guiaRemitente: GuiaInput = {
  serie: "T001",
  correlativo: "1",
  fechaEmision: "2026-11-28",
  tipoTransporte: "02",
  motivoTraslado: "02",
  cliente: { tipoDocumento: "6", numeroDocumento: "20000000001", denominacion: "EMPRESA S.A.C." },
  proveedor: { tipoDocumento: "6", numeroDocumento: "20512345678", denominacion: "PROVEEDOR S.A.C." },
  datosTraslado: { fecha: "2026-11-28", pesoBrutoTotal: 130, pesoUnidadMedida: "KGM", numeroBultos: 7 },
  datosTransportista: { numeroPlaca: "ABC123" },
  puntoPartida: { ubigeo: "150101", direccion: "AV. ARGENTINA 1234 - LIMA" },
  puntoLlegada: { ubigeo: "040101", direccion: "CALLE MERCADERES 456 - AREQUIPA" },
  items: [{ codigo: "P001", descripcion: "CAJA", unidadMedida: "NIU", cantidad: 5 }],
};

const liquidacion: LiquidacionInput = {
  serie: "L001",
  correlativo: "15",
  fechaEmision: "2026-12-29",
  moneda: "PEN",
  retencionRenta: 1.5,
  vendedor: {
    tipoDocumento: "1",
    numeroDocumento: "45678912",
    nombre: "JUAN PEREZ QUISPE",
    direccion: "CASERIO EL PORVENIR S/N",
    ubigeo: "130101",
    condicion: "02",
  },
  items: [{ descripcion: "MAIZ AMARILLO DURO", unidadMedida: "KGM", cantidad: 500, precioUnitario: 1.416, tipoIgv: "10" }],
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("FacturaloClient", () => {
  it("rechaza un token que no es de empresa", () => {
    expect(() => new FacturaloClient({ token: "user_sk_abc" })).toThrow(/sk_test_/);
    expect(() => new FacturaloClient({ token: "kuti_test_abc" })).toThrow();
  });

  it("deduce el entorno del token", () => {
    expect(new FacturaloClient({ token: "sk_test_x" }).entorno).toBe("demo");
    expect(new FacturaloClient({ token: "sk_live_x" }).entorno).toBe("prod");
  });

  it("envía el token sin Bearer y el documento envuelto con webhook false", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse(200, {
        success: true,
        message: "La Factura numero F001-00000001 ha sido aceptada",
        data: {
          estado: "ACEPTADA",
          entorno: "demo",
          documento: { id: "uuid-1", estado: "ACEPTADA", serie: "F001", correlativo: "00000001", tipo: "FACTURA" },
          sunat: { estado: "ACEPTADA", codigo: "0", mensaje: "ok", notas: [] },
          enlaces: { pdf: "https://x/uuid-1.pdf" },
          hash: "abc=",
          cadenaQr: "20601476551 | 01 | F001 | 00000001 | ... |",
        },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const client = new FacturaloClient({ token: TOKEN, baseUrl: BASE });
    const envio = await client.documentos.enviar(factura);

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(`${BASE}/documentos/enviar`);
    expect(init.method).toBe("POST");
    expect((init.headers as Record<string, string>).Authorization).toBe(TOKEN);
    expect(JSON.parse(init.body as string)).toEqual({ webhook: false, documento: factura });
    expect(envio.estado).toBe("ACEPTADA");
    expect(envio.documento.correlativo).toBe("00000001");
  });

  it("saldo consulta GET /saldo y devuelve data", async () => {
    const data = {
      entorno: "prod",
      moneda: "PEN",
      saldo: 12.4,
      tarifaComprobante: 0.1,
      tarifaComprobanteConIgv: 0.118,
      comprobantesConSaldo: 124,
      plan: null,
      disponibles: 0,
      puedeEmitir: false,
      motivo: { codigo: "SALDO_INSUFICIENTE", mensaje: "No tienes saldo para emitir." },
      recargarUrl: "https://console.facturalo.pe/plan",
    };
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(200, { success: true, message: "Saldo y uso del plan.", data }));
    vi.stubGlobal("fetch", fetchMock);

    const saldo = await new FacturaloClient({ token: TOKEN, baseUrl: BASE }).saldo();

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(`${BASE}/saldo`);
    expect(init.method).toBe("GET");
    expect(saldo).toEqual(data);
  });

  it("reportes.ventas consulta GET /reportes/ventas con el periodo", async () => {
    const data = { periodo: { desde: "2026-12-01", hasta: "2026-12-31", moneda: "PEN" }, porDia: [] };
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(200, { success: true, data }));
    vi.stubGlobal("fetch", fetchMock);

    const r = await new FacturaloClient({ token: TOKEN, baseUrl: BASE }).reportes.ventas({ desde: "2026-12-01", hasta: "2026-12-31" });

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(`${BASE}/reportes/ventas?desde=2026-12-01&hasta=2026-12-31`);
    expect(init.method).toBe("GET");
    expect(r).toEqual(data);
  });

  it("valida un código de producto SUNAT contra el Catálogo N.° 25", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse(200, { success: true, data: { codigo: "43211503", valido: true, descripcion: "Computadores notebook" } }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const r = await new FacturaloClient({ token: TOKEN, baseUrl: BASE }).consultas.validarCodigoProductoSunat("43211503");

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(`${BASE}/catalogos/productos-sunat/43211503`);
    expect(init.method).toBe("GET");
    expect(r).toMatchObject({ valido: true, descripcion: "Computadores notebook" });
  });

  it("envía Idempotency-Key al emitir un documento", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse(200, {
        success: true,
        message: "ok",
        data: {
          estado: "ACEPTADA",
          entorno: "demo",
          documento: { id: "uuid-1", estado: "ACEPTADA", serie: "F001", correlativo: "00000001", tipo: "FACTURA" },
          sunat: { estado: "ACEPTADA", codigo: "0", mensaje: "ok", notas: [] },
          enlaces: { pdf: "https://x/uuid-1.pdf" },
        },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const client = new FacturaloClient({ token: TOKEN, baseUrl: BASE });
    await client.documentos.enviar(factura, { idempotencyKey: "orden-1042" });

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect((init.headers as Record<string, string>)["Idempotency-Key"]).toBe("orden-1042");
  });

  it("un rechazo de SUNAT no lanza: vuelve con estado RECHAZADA", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        jsonResponse(200, {
          success: false,
          message: "El numero de RUC del receptor no existe",
          data: { estado: "RECHAZADA", sunat: { estado: "RECHAZADA", codigo: "2017", mensaje: "x", notas: [] } },
        }),
      ),
    );
    const envio = await new FacturaloClient({ token: TOKEN }).documentos.enviar(factura);
    expect(envio.estado).toBe("RECHAZADA");
    expect(envio.sunat?.codigo).toBe("2017");
  });

  it("mapea 422 a FacturaloValidationError con los errores por campo", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        jsonResponse(422, {
          success: false,
          message: "Los datos enviados no son válidos.",
          errors: { "documento.items": ["El campo items es requerido."] },
        }),
      ),
    );
    const promise = new FacturaloClient({ token: TOKEN }).documentos.enviar(factura);
    await expect(promise).rejects.toBeInstanceOf(FacturaloValidationError);
    await promise.catch((err: FacturaloValidationError) => {
      expect(err.status).toBe(422);
      expect(err.errors["documento.items"]).toEqual(["El campo items es requerido."]);
    });
  });

  it("mapea 401 y 404", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse(401, { success: false, message: "Token de autorización inválido." })));
    await expect(new FacturaloClient({ token: TOKEN }).documentos.consultar("x")).rejects.toBeInstanceOf(
      FacturaloAuthenticationError,
    );

    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse(404, { success: false, message: "No se encontró", data: [] })));
    await expect(new FacturaloClient({ token: TOKEN }).documentos.consultar("x")).rejects.toBeInstanceOf(
      FacturaloNotFoundError,
    );
  });

  it("expone el code de la API en errores de plan (PLAN_SIN_API)", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        jsonResponse(403, {
          success: false,
          code: "PLAN_SIN_API",
          message: "El plan Gratis no incluye la API. Está incluida en los planes Básico, Pro y Negocio.",
        }),
      ),
    );
    const promise = new FacturaloClient({ token: "sk_live_x" }).documentos.enviar(factura);
    await expect(promise).rejects.toBeInstanceOf(FacturaloPermissionError);
    await promise.catch((err: FacturaloPermissionError) => {
      expect(err.status).toBe(403);
      expect(err.code).toBe("PLAN_SIN_API");
    });
  });

  it("envía percepción, tipo de cambio y otros cargos tal cual", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse(200, { success: true, message: "ok", data: { estado: "ACEPTADA", documento: { id: "u" } } }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const documento: DocumentoInput = {
      ...factura,
      moneda: "USD",
      tipoCambio: 3.75,
      percepcion: { tipo: "51" },
      totalOtrosCargos: 10,
    };
    await new FacturaloClient({ token: TOKEN, baseUrl: BASE }).documentos.enviar(documento);
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    const body = JSON.parse(init.body as string);
    expect(body.documento.tipoCambio).toBe(3.75);
    expect(body.documento.percepcion).toEqual({ tipo: "51" });
    expect(body.documento.totalOtrosCargos).toBe(10);
  });

  it("envía la exportación de hospedaje (0202) con los datos del huésped tal cual", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse(200, { success: true, message: "ok", data: { estado: "ACEPTADA", documento: { id: "u" } } }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const huesped = {
      nombre: "JOHN SMITH",
      tipoDocumento: "7",
      numeroDocumento: "X0000000",
      paisDocumento: "US",
      paisResidencia: "US",
      fechaIngresoPais: "2026-12-01",
      fechaIngreso: "2026-12-01",
      fechaSalida: "2026-12-03",
      dias: 2,
      fechaConsumo: "2026-12-03",
    };
    const documento: DocumentoInput = {
      ...factura,
      sunatTransaccion: "0202",
      moneda: "USD",
      items: [{ unidadMedida: "ZZ", descripcion: "HOSPEDAJE 2 NOCHES", cantidad: 1, precioUnitario: 150, tipoIgv: "40", huesped }],
      totalOtrosCargos: 15,
      otrosCargosTipo: "46",
      porcentajeIgv: 15,
    };
    await new FacturaloClient({ token: TOKEN, baseUrl: BASE }).documentos.enviar(documento);
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    const body = JSON.parse(init.body as string);
    expect(body.documento.sunatTransaccion).toBe("0202");
    expect(body.documento.items[0].huesped).toEqual(huesped);
    expect(body.documento.otrosCargosTipo).toBe("46");
    expect(body.documento.porcentajeIgv).toBe(15);
  });

  it("envía paisUso en la exportación de servicios (0201) tal cual", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse(200, { success: true, message: "ok", data: { estado: "ACEPTADA", documento: { id: "u" } } }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const documento: DocumentoInput = {
      ...factura,
      sunatTransaccion: "0201",
      paisUso: "US",
      cliente: { tipoDocumento: "0", denominacion: "CLIENTE DEL EXTERIOR INC." },
      items: [{ unidadMedida: "ZZ", descripcion: "CONSULTORÍA", cantidad: 1, precioUnitario: 500, tipoIgv: "40" }],
    };
    await new FacturaloClient({ token: TOKEN, baseUrl: BASE }).documentos.enviar(documento);
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    const body = JSON.parse(init.body as string);
    expect(body.documento.sunatTransaccion).toBe("0201");
    expect(body.documento.paisUso).toBe("US");
  });

  it("envía pagoInicial y las cuotas del saldo al crédito tal cual", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse(200, { success: true, message: "ok", data: { estado: "ACEPTADA", documento: { id: "u" } } }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const documento: DocumentoInput = {
      ...factura,
      fechaEmision: "2026-12-02",
      formaPago: "CREDITO",
      cliente: { tipoDocumento: "6", numeroDocumento: "20000000001", denominacion: "EMPRESA S.A.C." },
      items: [{ unidadMedida: "NIU", descripcion: "LAPTOP", cantidad: 1, precioUnitario: 1000, tipoIgv: "10" }],
      pagoInicial: 200,
      cuotas: [{ monto: 800, fechaPago: "2026-12-31" }],
    };
    await new FacturaloClient({ token: TOKEN, baseUrl: BASE }).documentos.enviar(documento);
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    const body = JSON.parse(init.body as string);
    expect(body.documento.pagoInicial).toBe(200);
    expect(body.documento.cuotas).toEqual([{ monto: 800, fechaPago: "2026-12-31" }]);
    expect(body.documento.cliente.direccion).toBeUndefined();
  });

  it("reintenta las consultas ante 503 pero nunca un envío", async () => {
    const consulta = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(503, { success: false, message: "busy" }))
      .mockResolvedValueOnce(jsonResponse(200, { success: true, data: { estado: "ACEPTADA" } }));
    vi.stubGlobal("fetch", consulta);
    await new FacturaloClient({ token: TOKEN }).documentos.consultar("uuid-1");
    expect(consulta).toHaveBeenCalledTimes(2);

    const envio = vi.fn().mockResolvedValue(jsonResponse(503, { success: false, message: "busy" }));
    vi.stubGlobal("fetch", envio);
    await expect(new FacturaloClient({ token: TOKEN }).documentos.enviar(factura)).rejects.toThrow();
    expect(envio).toHaveBeenCalledTimes(1);
  });

  it("no reintenta un envío cuando falla la red", async () => {
    const fetchMock = vi.fn().mockRejectedValue(new TypeError("fetch failed"));
    vi.stubGlobal("fetch", fetchMock);
    await expect(new FacturaloClient({ token: TOKEN }).documentos.enviar(factura)).rejects.toBeInstanceOf(
      FacturaloConnectionError,
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("buscar y listar traducen los parámetros a los nombres de la API", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(200, { success: true, data: {} }));
    vi.stubGlobal("fetch", fetchMock);
    const client = new FacturaloClient({ token: TOKEN, baseUrl: BASE });

    await client.documentos.buscar({ tipoComprobante: "03", serie: "B001", correlativo: "12" });
    expect(fetchMock.mock.calls[0]![0]).toBe(`${BASE}/documentos/buscar?tipo_documento=03&serie=B001&correlativo=12`);

    await client.documentos.listar({ pagina: 2, fechaInicio: "2026-10-01", estado: "ACEPTADA" });
    expect(fetchMock.mock.calls[1]![0]).toBe(`${BASE}/empresas/documentos?page=2&fecha_inicio=2026-10-01&estado=ACEPTADA`);
  });

  it("anular envuelve el cuerpo en documento", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(200, { success: true, data: { estado: "ANULADA" } }));
    vi.stubGlobal("fetch", fetchMock);
    const params = { tipoComprobante: "01" as const, serie: "F001", correlativo: "1", motivo: "Error en el monto" };
    const anulacion = await new FacturaloClient({ token: TOKEN }).documentos.anular(params);
    expect(JSON.parse((fetchMock.mock.calls[0]![1] as RequestInit).body as string)).toEqual({ documento: params });
    expect(anulacion.estado).toBe("ANULADA");
  });

  it("guias.validar envía la guía envuelta y devuelve la predicción", async () => {
    const data = {
      valido: false,
      prediccion: "RECHAZADA",
      guia: { tipo: "09", serie: "T001", correlativo: "1" },
      errores: [{ codigo: "3343", mensaje: "La fecha de traslado es anterior a la emisión", detalle: "x" }],
      observaciones: [],
    };
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(200, { success: true, message: "x", data }));
    vi.stubGlobal("fetch", fetchMock);
    const validacion = await new FacturaloClient({ token: TOKEN, baseUrl: BASE }).guias.validar(guiaRemitente);
    expect(fetchMock.mock.calls[0]![0]).toBe(`${BASE}/guias/validar`);
    const init = fetchMock.mock.calls[0]![1] as RequestInit;
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body as string)).toEqual({ guia: guiaRemitente });
    expect(validacion.prediccion).toBe("RECHAZADA");
    expect(validacion.errores[0]!.codigo).toBe("3343");
  });

  it("guias.validar: 422 lanza FacturaloValidationError y 503 FacturaloApiError sin reintentar", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        jsonResponse(422, { success: false, message: "x", errors: { "guia.proveedor": ["El proveedor es obligatorio."] } }),
      ),
    );
    await expect(new FacturaloClient({ token: TOKEN }).guias.validar(guiaRemitente)).rejects.toBeInstanceOf(
      FacturaloValidationError,
    );

    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(503, { success: false, message: "x", data: { valido: null } }));
    vi.stubGlobal("fetch", fetchMock);
    const promise = new FacturaloClient({ token: TOKEN }).guias.validar(guiaRemitente);
    await expect(promise).rejects.toBeInstanceOf(FacturaloApiError);
    await promise.catch((err: FacturaloApiError) => expect(err.status).toBe(503));
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("liquidaciones.emitir envía la liquidación envuelta con establecimiento e Idempotency-Key", async () => {
    const data = {
      estado: "ACEPTADA",
      entorno: "demo",
      documento: { id: "uuid-l", estado: "ACEPTADA", serie: "L001", correlativo: "00000015", tipo: "LIQUIDACION_COMPRA" },
      sunat: { estado: "ACEPTADA", codigo: "0", mensaje: "ok", notas: [] },
      enlaces: { pdf: "https://x/uuid-l.pdf" },
      liquidacion: {
        tipoOperacion: "0501",
        valorVenta: 600,
        igv: 108,
        importeTotal: 708,
        retencionIgv: 108,
        retencionRenta: 9,
        tasaRetencionRenta: 1.5,
        anticipos: 0,
        netoAPagar: 591,
      },
    };
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(200, { success: true, message: "ok", data }));
    vi.stubGlobal("fetch", fetchMock);

    const client = new FacturaloClient({ token: TOKEN, baseUrl: BASE });
    const envio = await client.liquidaciones.emitir(liquidacion, { establecimiento: "est-1", idempotencyKey: "compra-77" });

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(`${BASE}/documentos/liquidaciones`);
    expect(init.method).toBe("POST");
    expect((init.headers as Record<string, string>)["Idempotency-Key"]).toBe("compra-77");
    expect(JSON.parse(init.body as string)).toEqual({ establecimiento: "est-1", documento: liquidacion });
    expect(envio.documento.tipo).toBe("LIQUIDACION_COMPRA");
    expect(envio.liquidacion?.netoAPagar).toBe(591);
  });

  it("liquidaciones.emitir sin opciones no manda establecimiento ni webhook, y un 409 lanza sin reintentar", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse(409, { success: false, message: "Ya emitiste la liquidación L001-00000015.", data: { documento: { id: "uuid-l" } } }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const promise = new FacturaloClient({ token: TOKEN, baseUrl: BASE }).liquidaciones.emitir(liquidacion);
    await expect(promise).rejects.toBeInstanceOf(FacturaloApiError);
    await promise.catch((err: FacturaloApiError) => expect(err.status).toBe(409));
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(JSON.parse(init.body as string)).toEqual({ documento: liquidacion });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("liquidaciones.anticipos consulta GET /documentos/anticipos con tipo 04 y devuelve la lista", async () => {
    const anticipos = [
      { id: "a1", serie: "L001", correlativo: "10", fechaEmision: "2026-12-20", total: 200, neto: 197, usado: 0, saldo: 200 },
    ];
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(200, { success: true, message: "ok", data: { anticipos } }));
    vi.stubGlobal("fetch", fetchMock);

    const r = await new FacturaloClient({ token: TOKEN, baseUrl: BASE }).liquidaciones.anticipos({ vendedor: "45678912" });

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(`${BASE}/documentos/anticipos?tipo=04&cliente=45678912&moneda=PEN`);
    expect(init.method).toBe("GET");
    expect(r).toEqual(anticipos);
  });

  it("arma las URLs públicas de archivos", () => {
    const client = new FacturaloClient({ token: TOKEN, baseUrl: BASE });
    expect(client.documentos.urlArchivo("u1", "ticket")).toBe(`${BASE}/documentos/u1.ticket.pdf`);
    expect(client.guias.urlArchivo("g1", "cdr")).toBe(`${BASE}/guias/g1.cdr`);
  });
});

describe("FacturaloCuentaClient", () => {
  it("exige el token de usuario", () => {
    expect(() => new FacturaloCuentaClient({ token: "sk_test_abc" })).toThrow(/user_sk_/);
  });

  it("crear empresa devuelve el objeto empresa", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse(201, { success: true, data: { empresa: { id: "e1", ruc: "20601476551", nombre: "MI EMPRESA" } } }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const cuenta = new FacturaloCuentaClient({ token: "user_sk_abc", baseUrl: BASE });
    const empresa = await cuenta.empresas.crear({
      ruc: "20601476551",
      nombre: "MI EMPRESA",
      direccion: "AV. 1",
      departamento: "LIMA",
      provincia: "LIMA",
      distrito: "LIMA",
      codigoPostal: "150101",
      sunat: { solUsuario: "MODDATOS", solClave: "moddatos" },
    });
    expect(fetchMock.mock.calls[0]![0]).toBe(`${BASE}/empresas`);
    expect(JSON.parse((fetchMock.mock.calls[0]![1] as RequestInit).body as string).empresa.ruc).toBe("20601476551");
    expect(empresa.id).toBe("e1");
  });
});
