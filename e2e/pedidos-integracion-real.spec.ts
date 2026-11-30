import type { APIRequestContext, Page } from "@playwright/test";
import { test, expect } from "./helpers/realTest";
import { llenarDireccion, clickContinuar } from "./helpers/pedidoForm";
import { realBearerHeaders } from "./helpers/oidc";
import {
  API_BASE,
  MARCA_E2E,
  SLUG_PINATAS,
  IMAGEN_FIXTURE,
  descubrirProductoTalCual,
  asegurarProductoModificable,
  elegirDiaDisponibleProximoMes,
  type ProductoApi,
} from "./helpers/real";

// ────────────────────────────────────────────────────────────────────────────
// E2E de INTEGRACIÓN REAL del proceso de pedidos (front + backend :3001 + Neon).
//
// Estos tests golpean el backend real y ESCRIBEN en la BD Neon compartida.
//
// ── Cómo levantarlos ────────────────────────────────────────────────────────
//   1. Backend NestJS en :3001 con la BD Neon (ya arriba).
//   2. Frontend e IdentityServer levantados manualmente; Playwright conecta con
//      E2E_BASE_URL (por defecto :5173), con VITE_API_BASE_URL configurada.
//
// ── Estrategia de datos: ACUMULACIÓN `[E2E]` ────────────────────────────────
//   Cada corrida CREA pedidos reales (y, la 1ª vez, un producto modificable).
//   TODO lo creado se marca con el prefijo `[E2E]` (cliente, descripción,
//   producto). NO se borra nada (el backend no tiene endpoint de borrado). El
//   producto modificable se REUTILIZA entre corridas (no se recrea) para no
//   acumular productos en el catálogo. Correr con pocas iteraciones.
//
//   Los datos reales se DESCUBREN por API (no se asume id=1):
//   ver `helpers/real.ts`. Overrides: E2E_PRODUCTO_ID, E2E_PRODUCTO_MOD_ID,
//   E2E_SLUG, E2E_API_URL.
// ────────────────────────────────────────────────────────────────────────────

// ────────────────────────────────────────────────────────────────────────────
// Helpers del wizard con SESIÓN OIDC (estos proyectos instalan una sesión real).
// ────────────────────────────────────────────────────────────────────────────

/**
 * El paso Contacto muestra el nombre de la identidad de solo lectura: el
 * backend resuelve el cliente vinculado al usuario, así que un nombre escrito a
 * mano se descartaría. Devuelve el nombre mostrado (el que viaja al backend).
 */
const nombreDeLaIdentidad = async (page: Page): Promise<string> => {
  await expect(page.getByRole("heading", { name: "¿Cómo te contactamos?" })).toBeVisible();
  const nombre = page.getByTestId("pedido-nombre-sesion");
  await expect(nombre).toBeVisible();
  await expect(page.getByLabel("Nombre *")).toHaveCount(0);
  return (await nombre.innerText()).trim();
};

/** Contacto con sesión: nombre de la identidad (solo lectura) + teléfono. */
const llenarContactoDeSesion = async (page: Page): Promise<string> => {
  const nombre = await nombreDeLaIdentidad(page);
  await page.getByLabel("Teléfono").fill("5500000000");
  return nombre;
};

/** Nombre del cliente que el backend persistió para el pedido (vista admin). */
const nombreClientePersistido = async (
  request: APIRequestContext,
  pedidoId: number,
): Promise<string> => {
  const res = await request.get(`${API_BASE}/api/pedidos/${pedidoId}`, {
    headers: realBearerHeaders(),
  });
  expect(res.ok(), `GET /api/pedidos/${pedidoId} falló (${res.status()})`).toBeTruthy();
  const body = (await res.json()) as { cliente_nombre?: string };
  const nombre = body.cliente_nombre?.trim() ?? "";
  expect(nombre.length).toBeGreaterThan(0);
  return nombre;
};

/** Minutos estimados públicos del producto (0 = aún no hay tiempo definido). */
const minutosEstimadosProducto = async (
  request: APIRequestContext,
  productoId: number,
): Promise<number> => {
  const res = await request.get(`${API_BASE}/api/productos/${productoId}/opciones-pedido`);
  expect(
    res.ok(),
    `GET /api/productos/${productoId}/opciones-pedido falló (${res.status()})`,
  ).toBeTruthy();
  const body = (await res.json()) as { tiempo_total_estimado_minutos?: number };
  return body.tiempo_total_estimado_minutos ?? 0;
};

/** Extrae el id del pedido del enlace "Ver detalle" de la bandeja admin. */
const pedidoIdDelEnlace = (href: string | null): number => {
  const id = Number((href ?? "").split("/").filter(Boolean).pop());
  expect(Number.isSafeInteger(id) && id > 0, `Enlace de detalle inesperado: ${href}`).toBeTruthy();
  return id;
};

test.describe("Integración real — registro de pedidos y visibilidad admin", () => {
  // Los flujos reales tocan red + Neon en varios pasos: necesitan más margen.
  test.slow();

  test("registra un pedido TAL CUAL y queda visible en la bandeja admin con acción de confirmar", async ({
    page,
    request,
  }) => {
    const producto: ProductoApi = await descubrirProductoTalCual(request);
    // Minutos estimados públicos del producto, leídos antes de navegar: es el
    // dato estático que el cálculo del wizard va a consumir, no un estado del
    // cliente que pueda cambiar después del render.
    const minutosEstimados = await minutosEstimadosProducto(request, producto.id);

    // 1) Catálogo real → card del producto → detalle (navegación end-to-end).
    await page.goto(`/categoria/${SLUG_PINATAS}`);
    await page.getByRole("link", { name: producto.nombre }).click();
    await expect(page).toHaveURL(new RegExp(`/producto/${producto.id}$`));
    await expect(page.getByRole("heading", { name: producto.nombre })).toBeVisible();

    // 2) "Tal cual": no hay modificación → agrega al carrito y va al wizard.
    await page.getByRole("button", { name: "Agregar a mi pedido" }).click();
    await expect(page).toHaveURL(/\/pedido$/);

    // 3) Contacto (nombre de la identidad, sin campo editable) → Dirección →
    //    Fecha real → Resumen → Confirmar.
    const nombreSesion = await llenarContactoDeSesion(page);
    await clickContinuar(page);
    await llenarDireccion(page);
    await clickContinuar(page);

    // El paso Fecha debe ser alcanzable aunque el producto no tenga tiempo
    // estimado (0 min): el aviso es informativo y nunca un bloqueo con alerta.
    await expect(page.getByRole("heading", { name: "¿Para cuándo la quieres?" })).toBeVisible();
    // El cálculo del cliente puede asentarse después del primer render: espera
    // a que el indicador de cálculo desaparezca antes de asertar el aviso.
    await expect(
      page.getByText("Calculando el tiempo necesario", { exact: false }),
    ).toHaveCount(0, { timeout: 10_000 });
    await expect(page.getByRole("alert")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Continuar" })).toBeEnabled();
    await expect(page.getByTestId("pedido-fecha-sin-tiempo")).toHaveCount(
      minutosEstimados === 0 ? 1 : 0,
    );

    await elegirDiaDisponibleProximoMes(page, request);
    await clickContinuar(page);

    await expect(page.getByRole("heading", { name: "Resumen del pedido" })).toBeVisible();
    await expect(page.getByText("Total estimado")).toBeVisible();
    await clickContinuar(page);

    await expect(page.getByRole("heading", { name: "Confirma tu solicitud" })).toBeVisible();
    // La solicitud autenticada envía el nombre de la identidad, no uno escrito.
    const envio = page.waitForRequest(
      (peticion) =>
        peticion.method() === "POST" &&
        peticion.url().endsWith("/api/pedidos/solicitud-autenticada"),
    );
    await page.getByRole("button", { name: "Enviar solicitud" }).click();
    const cuerpoEnviado = (await envio).postDataJSON() as {
      cliente_nuevo?: { nombre?: string };
    };
    expect(cuerpoEnviado.cliente_nuevo?.nombre).toBe(nombreSesion);

    // 4) Confirmación con la referencia_publica REAL generada por el backend.
    await expect(page).toHaveURL(/\/pedido\/confirmacion\/AHM-\d{4}-\d+$/);
    await expect(page.getByRole("heading", { name: "¡Solicitud recibida!" })).toBeVisible();
    const referencia = decodeURIComponent(page.url().split("/pedido/confirmacion/")[1] ?? "");
    expect(referencia).toMatch(/^AHM-\d{4}-\d+/);
    await expect(page.getByText(referencia, { exact: true })).toBeVisible();

    // Rama de pedido FIJO: mensaje de "confirmaremos la fecha", SIN Facebook.
    await expect(
      page.getByText("Revisaremos tu solicitud y te confirmaremos la fecha", { exact: false }),
    ).toBeVisible();
    await expect(page.getByRole("link", { name: "Contactar por Facebook" })).toHaveCount(0);

    // 5) El admin lo ve en la bandeja (PENDIENTE_CONFIRMACION) por su referencia.
    await page.goto("/admin/solicitudes");
    await expect(page.getByRole("heading", { name: "Solicitudes" })).toBeVisible();

    const tarjeta = page.locator("article").filter({ hasText: referencia });
    await expect(tarjeta).toBeVisible();
    await expect(tarjeta.getByText("Pendiente de confirmación")).toBeVisible();
    const enlaceDetalle = tarjeta.getByRole("link", { name: "Ver detalle" });
    const pedidoId = pedidoIdDelEnlace(await enlaceDetalle.getAttribute("href"));
    const nombrePersistido = await nombreClientePersistido(request, pedidoId);
    await expect(tarjeta.getByText(nombrePersistido)).toBeVisible();

    // 6) Detalle admin: contacto, dirección, referencia y la acción del estado.
    await enlaceDetalle.click();
    await expect(page).toHaveURL(new RegExp(`/admin/orders/${pedidoId}$`));

    await expect(page.getByText(referencia).first()).toBeVisible();
    // El cliente del pedido es el vinculado a la identidad, no el del formulario.
    await expect(page.getByText(nombrePersistido)).toBeVisible();
    await expect(page.getByText("Av. Siempre Viva, 742", { exact: false })).toBeVisible();
    // Acción correcta para PENDIENTE_CONFIRMACION: Confirmar (no Cotizar).
    await expect(page.getByRole("button", { name: "Confirmar pedido" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Cotizar pedido" })).toHaveCount(0);
  });

  test("registra un pedido con MODIFICACIÓN y foto real; queda COTIZANDO, enlaza a Facebook y la foto llega al detalle admin", async ({
    page,
    request,
  }) => {
    const producto = await asegurarProductoModificable(request);
    const runId = Date.now();
    const descripcionMod = `${MARCA_E2E} Modificación de prueba ${runId}: tonos verdes, ignorar.`;

    // 1) Catálogo real → card → detalle del producto modificable.
    await page.goto(`/categoria/${SLUG_PINATAS}`);
    await page.getByRole("link", { name: producto.nombre }).click();
    await expect(page).toHaveURL(new RegExp(`/producto/${producto.id}$`));

    // 2) Modo modificación: describe + adjunta una imagen fixture REAL.
    await expect(page.getByRole("heading", { name: "¿Cómo lo quieres?" })).toBeVisible();
    await page.getByText("Con una modificación", { exact: true }).click();
    await page.getByLabel("Describe tu modificación *").fill(descripcionMod);
    await page.locator('input[type="file"]').first().setInputFiles(IMAGEN_FIXTURE);
    // La foto quedó adjunta en el gestor (preview con el nombre del archivo).
    await expect(page.getByText("e2e-sample.png")).toBeVisible();

    await page.getByRole("button", { name: "Agregar a mi pedido" }).click();
    await expect(page).toHaveURL(/\/pedido$/);

    // 3) Contacto (nombre de la identidad, sin campo editable) → Dirección →
    //    (SIN Fecha/Resumen) → Confirmar.
    const nombreSesion = await llenarContactoDeSesion(page);
    await clickContinuar(page);
    await llenarDireccion(page);
    await clickContinuar(page);

    await expect(page.getByRole("heading", { name: "Confirma tu solicitud" })).toBeVisible();
    await expect(page.getByText("¿Para cuándo la quieres?")).toHaveCount(0);
    await expect(page.getByText("Resumen del pedido")).toHaveCount(0);

    const envio = page.waitForRequest(
      (peticion) =>
        peticion.method() === "POST" &&
        peticion.url().endsWith("/api/pedidos/solicitud-autenticada"),
    );
    await page.getByRole("button", { name: "Enviar solicitud" }).click();
    const cuerpoEnviado = (await envio).postDataJSON() as {
      cliente_nuevo?: { nombre?: string };
    };
    expect(cuerpoEnviado.cliente_nuevo?.nombre).toBe(nombreSesion);

    // 4) Confirmación: referencia real + rama COTIZANDO con enlace a Facebook.
    await expect(page).toHaveURL(/\/pedido\/confirmacion\/AHM-\d{4}-\d+$/);
    const referencia = decodeURIComponent(page.url().split("/pedido/confirmacion/")[1] ?? "");
    expect(referencia).toMatch(/^AHM-\d{4}-\d+/);
    await expect(page.getByText(referencia, { exact: true })).toBeVisible();
    await expect(
      page.getByText("Como tu pedido incluye una modificación", { exact: false }),
    ).toBeVisible();
    const fb = page.getByRole("link", { name: "Contactar por Facebook" });
    await expect(fb).toBeVisible();
    await expect(fb).toHaveAttribute("href", /facebook\.com\/AniaHechoAMano/);

    // La subida de fotos (fase 2) completó: NO aparece el aviso de re-subida.
    await expect(page.getByText("Algunas fotos no se subieron.")).toHaveCount(0);

    // 5) El admin lo ve en la bandeja (COTIZANDO), con la descripción y la foto.
    await page.goto("/admin/solicitudes");
    await expect(page.getByRole("heading", { name: "Solicitudes" })).toBeVisible();

    const tarjeta = page.locator("article").filter({ hasText: referencia });
    await expect(tarjeta).toBeVisible();
    await expect(tarjeta.getByText("Cotizando")).toBeVisible();
    await expect(tarjeta.getByText(descripcionMod)).toBeVisible();

    // 6) Detalle admin: modificación (badge + descripción), foto real subida,
    //    contacto/dirección/referencia y la acción del estado (Cotizar).
    const enlaceDetalle = tarjeta.getByRole("link", { name: "Ver detalle" });
    const pedidoId = pedidoIdDelEnlace(await enlaceDetalle.getAttribute("href"));
    const nombrePersistido = await nombreClientePersistido(request, pedidoId);
    await enlaceDetalle.click();
    await expect(page).toHaveURL(new RegExp(`/admin/orders/${pedidoId}$`));

    await expect(page.getByText(referencia).first()).toBeVisible();
    // El cliente del pedido es el vinculado a la identidad, no el del formulario.
    await expect(page.getByText(nombrePersistido)).toBeVisible();
    await expect(page.getByText("Modificación", { exact: true })).toBeVisible();
    await expect(page.getByText(descripcionMod)).toBeVisible();
    // La foto de referencia subida en fase 2 aparece como miniatura.
    await expect(
      page.getByRole("img", { name: "Referencia de la modificación" }).first(),
    ).toBeVisible();
    // Acción correcta para COTIZANDO: Cotizar (no Confirmar).
    await expect(page.getByRole("button", { name: "Cotizar pedido" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Confirmar pedido" })).toHaveCount(0);
  });
});
