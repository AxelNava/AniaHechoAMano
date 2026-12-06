import { test, expect } from "./helpers/realTest";
import { CATEGORIA_PINATAS } from "./helpers/real";
import {
  fotosDePrueba,
  nombreArchivo,
  nombreProductoE2E,
  agregarFotoYAnotar,
  cambiarFotoSinAnotar,
  contarFotos,
  buscarProductoPorNombre,
  obtenerProductoDetalle,
  asegurarProductoEditableConFoto,
} from "./helpers/productos";

// ────────────────────────────────────────────────────────────────────────────
// E2E de INTEGRACIÓN REAL: CREAR y EDITAR productos CON imágenes desde el panel
// admin (front :5173 + backend :3001 + Neon). Igual que `pedidos-integracion-
// real.spec.ts`, ESCRIBEN en la BD real. Todo lo creado se marca con `[E2E]`.
//
// ── Qué validan ─────────────────────────────────────────────────────────────
//   Las FOTOS de prueba se leen de `e2e/fixtures/productos/` (pega ahí las
//   tuyas; ver su README). La regla es:
//     • cada foto que se AGREGA se anota en la descripción como
//       `Foto agregada: <archivo> (<runId>)`  → eso es lo que se valida.
//     • cada foto que se CAMBIA/reemplaza NO se anota (por diseño).
//   Así comprobamos de forma determinista que la foto se incorporó, leyendo la
//   descripción persistida por el backend (sin depender del binario).
//
// ── Cómo levantarlos ────────────────────────────────────────────────────────
//   1. Backend NestJS en :3001 con la BD Neon.
//   2. Frontend e IdentityServer levantados manualmente; Playwright conecta con
//      E2E_BASE_URL (por defecto :5173), con VITE_API_BASE_URL configurada.
//   3. Pega tus fotos en `e2e/fixtures/productos/` (o usa las semilla).
//
//   Overrides: E2E_PRODUCTO_EDIT_ID (producto a editar), E2E_API_URL, E2E_SLUG.
// ────────────────────────────────────────────────────────────────────────────

test.describe("Integración real — productos con imágenes (crear y editar)", () => {
  // Subidas multipart + varias lecturas a la BD real: dan más margen.
  test.slow();

  test("CREAR: agrega varias fotos y cada una queda anotada en la descripción", async ({
    page,
    request,
  }) => {
    const [fotoA, fotoB] = fotosDePrueba(2);
    const runId = Date.now();
    const nombre = nombreProductoE2E(runId);

    // 1) Formulario de alta.
    await page.goto("/admin/products/new");
    await expect(page.getByRole("heading", { name: "Crear nuevo producto" })).toBeVisible();

    await page.getByPlaceholder("Nombre del producto").fill(nombre);
    await page.getByPlaceholder("0.00").fill("199");
    await page.locator("form select").first().selectOption({ label: CATEGORIA_PINATAS });

    const descripcion = page.getByPlaceholder("Descripción del producto");
    await descripcion.fill("Producto E2E de alta con fotos. Ignorar.");

    // 2) Agrega dos fotos; CADA agregado se anota en la descripción.
    const notaA = await agregarFotoYAnotar(page, descripcion, fotoA, runId);
    const notaB = await agregarFotoYAnotar(page, descripcion, fotoB, runId);
    expect(await contarFotos(page)).toBe(2);

    // La descripción, antes de guardar, ya refleja ambas anotaciones.
    const valorDescripcion = await descripcion.inputValue();
    expect(valorDescripcion).toContain(notaA);
    expect(valorDescripcion).toContain(notaB);

    // 3) Guarda y confirma el toast de éxito.
    await page.getByRole("button", { name: "Crear producto" }).click();
    await expect(page.getByText("Producto creado exitosamente")).toBeVisible();

    // 4) Validación por API: el producto real trae las 2 imágenes y su
    //    descripción contiene la anotación de cada foto agregada.
    const detalle = await buscarProductoPorNombre(request, nombre);
    expect(detalle.imagenes?.length ?? 0).toBe(2);
    expect(detalle.descripcion ?? "").toContain(notaA);
    expect(detalle.descripcion ?? "").toContain(notaB);
  });

  test("EDITAR: agregar una foto SÍ se anota; cambiar una existente NO se anota", async ({
    page,
    request,
  }) => {
    const [fotoAgregar, fotoReemplazo] = fotosDePrueba(2);
    const runId = Date.now();

    // 0) Producto editable reutilizable que YA trae al menos una foto.
    const inicial = await asegurarProductoEditableConFoto(request, CATEGORIA_PINATAS);
    const fotosIniciales = inicial.imagenes?.length ?? 0;
    expect(fotosIniciales).toBeGreaterThan(0);
    const descInicial = inicial.descripcion ?? "";

    // 1) Abre el editor; las imágenes existentes ya están cargadas.
    await page.goto(`/admin/products/edit/${inicial.id}`);
    await expect(page.getByRole("heading", { name: "Editar Producto" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Guardar Cambios" })).toBeVisible();
    await expect.poll(() => contarFotos(page)).toBe(fotosIniciales);

    const descripcion = page.locator("form textarea");

    // 2) AGREGA una foto nueva → se anota en la descripción.
    const notaAgregada = await agregarFotoYAnotar(page, descripcion, fotoAgregar, runId);
    expect(await contarFotos(page)).toBe(fotosIniciales + 1);

    // 3) CAMBIA una foto EXISTENTE (la primera) → NO se anota nada.
    await cambiarFotoSinAnotar(page, 0, fotoReemplazo);
    expect(await contarFotos(page)).toBe(fotosIniciales + 1);

    // 4) Guarda y confirma el toast de éxito.
    await page.getByRole("button", { name: "Guardar Cambios" }).click();
    await expect(page.getByText("Producto actualizado exitosamente")).toBeVisible();

    // 5) Validación por API sobre el producto real:
    const detalle = await obtenerProductoDetalle(request, inicial.id);

    //    a) sigue habiendo exactamente 1 foto más que al inicio (cambiar no suma).
    expect(detalle.imagenes?.length ?? 0).toBe(fotosIniciales + 1);

    //    b) la foto AGREGADA quedó anotada por ESTA corrida (no estaba antes).
    expect(descInicial).not.toContain(notaAgregada);
    expect(detalle.descripcion ?? "").toContain(notaAgregada);

    //    c) la foto CAMBIADA no se anotó: su nombre no aparece como "Foto agregada".
    expect(detalle.descripcion ?? "").not.toContain(
      `Foto agregada: ${nombreArchivo(fotoReemplazo)}`,
    );
  });

  test("EDITAR: carga miniaturas existentes desde /binario y verifica que rendericen", async ({
    page,
    request,
  }) => {
    const inicial = await asegurarProductoEditableConFoto(request, CATEGORIA_PINATAS);
    const fotosIniciales = inicial.imagenes?.length ?? 0;
    expect(fotosIniciales).toBeGreaterThan(0);

    const legacyBinaryRequests: string[] = [];
    const binarioRequests: string[] = [];
    const binarioResponses: Array<{ url: string; status: number; contentType: string }> = [];
    const binarioFailed: Array<{ url: string; errorText: string }> = [];

    page.on("request", (req) => {
      if (/\/api\/productos\/imagenes\/\d+\/binary\b/.test(req.url())) {
        legacyBinaryRequests.push(req.url());
      }
      if (/\/api\/productos\/\d+\/imagenes\/\d+\/binario\b/.test(req.url())) {
        binarioRequests.push(req.url());
      }
    });
    page.on("response", (res) => {
      if (/\/api\/productos\/\d+\/imagenes\/\d+\/binario\b/.test(res.url())) {
        binarioResponses.push({
          url: res.url(),
          status: res.status(),
          contentType: res.headers()["content-type"] ?? "",
        });
      }
    });
    page.on("requestfailed", (req) => {
      if (/\/api\/productos\/\d+\/imagenes\/\d+\/binario\b/.test(req.url())) {
        binarioFailed.push({
          url: req.url(),
          errorText: req.failure()?.errorText ?? "unknown",
        });
      }
    });

    await page.goto(`/admin/products/edit/${inicial.id}`);
    await expect(page.getByRole("heading", { name: "Editar Producto" })).toBeVisible();
    await expect.poll(() => contarFotos(page)).toBe(fotosIniciales);

    const previewImages = page.locator("aside article img");
    await expect(previewImages).toHaveCount(fotosIniciales);

    // Wait for all <img> elements to settle (either loaded or errored).
    await expect
      .poll(async () =>
        previewImages.evaluateAll((imgs) =>
          imgs.every((img) => (img as HTMLImageElement).complete),
        ),
      )
      .toBe(true);

    // 1) Never hit the non-existent legacy `/api/productos/imagenes/:id/binary` route.
    expect(legacyBinaryRequests).toEqual([]);

    // 2) Frontend must request `/api/productos/:id/imagenes/:imgId/binario` for every image,
    //    and backend storage must serve all of them as 200 image/* (no 404 / ERR_BLOCKED_BY_ORB).
    expect(binarioRequests.length).toBeGreaterThanOrEqual(fotosIniciales);
    expect(
      binarioFailed,
      `Backend storage failed to serve /binario images (e.g. 404 -> ERR_BLOCKED_BY_ORB)`,
    ).toEqual([]);
    expect(binarioResponses.length).toBeGreaterThanOrEqual(fotosIniciales);
    for (const res of binarioResponses) {
      expect(res.status, `Backend storage returned ${res.status} for ${res.url}`).toBe(200);
      expect(res.contentType, `Expected image/* content-type for ${res.url}`).toMatch(/^image\//);
    }

    // 3) Every preview <img> must remain on `/binario` and decode a real image (`naturalWidth > 0`).
    const imageStates = await previewImages.evaluateAll((imgs) =>
      imgs.map((el) => {
        const img = el as HTMLImageElement;
        return {
          src: img.currentSrc || img.src,
          complete: img.complete,
          naturalWidth: img.naturalWidth,
        };
      }),
    );

    const expectedPattern = new RegExp(`/api/productos/${inicial.id}/imagenes/\\d+/binario$`);
    for (const state of imageStates) {
      expect(state.src).toMatch(expectedPattern);
      expect(state.complete).toBe(true);
      expect(state.naturalWidth, `Image failed to load from backend storage: ${state.src}`).toBeGreaterThan(0);
    }
  });
});
