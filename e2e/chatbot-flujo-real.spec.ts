import { expect, test } from "./helpers/realTest";

// ────────────────────────────────────────────────────────────────────────────
// E2E de INTEGRACIÓN REAL del chatbot (T5):
//   1. Inicia un "Nuevo pedido" con contexto limpio desde el panel del chat.
//   2. Envía una consulta real de texto y verifica respuesta del asistente sin
//      errores HTTP (sin 401/404/500).
//   3. Abre el historial por pedido, verifica que la conversación aparezca
//      listada y permite iniciar un segundo "Nuevo pedido" limpio.
// ────────────────────────────────────────────────────────────────────────────

test.describe("Integración real — chatbot, historial por pedido y nuevo pedido", () => {
  test.slow();

  test("permite iniciar nuevo pedido, conversar con el bot y consultar el historial", async ({
    page,
  }) => {
    await page.goto("/");
    const bubbleBtn = page.locator('[data-test="chat-burbuja-boton"]');
    await expect(bubbleBtn).toBeVisible();
    await bubbleBtn.click();

    const panel = page.locator('[data-test="chat-panel"]');
    await expect(panel).toBeVisible();
    await expect(page.locator('[data-test="chat-requiere-sesion"]')).toHaveCount(0);

    // 1) Inicia un nuevo pedido con contexto limpio.
    const nuevoBtn = page.locator('[data-test="chat-nuevo-pedido"]');
    await expect(nuevoBtn).toBeVisible();
    const nuevaRespPromise = page.waitForResponse(
      (res) =>
        res.request().method() === "POST" &&
        res.url().includes("/api/bot/conversaciones/nueva"),
    );
    await nuevoBtn.click();
    const nuevaResp = await nuevaRespPromise;
    expect(nuevaResp.status()).toBe(201);

    // 2) Envía un mensaje real y espera respuesta del bot.
    const consulta = "Hola, ¿qué tipos de piñatas y desayunos sorpresa hacen?";
    const msgRespPromise = page.waitForResponse(
      (res) =>
        res.request().method() === "POST" && res.url().includes("/api/bot/mensajes"),
      { timeout: 65_000 },
    );

    await page.locator('[data-test="chat-input"]').fill(consulta);
    await page.locator('[data-test="chat-enviar"]').click();

    const msgResp = await msgRespPromise;
    expect(msgResp.status()).toBe(201);
    await expect(page.locator('[data-test="chat-error"]')).toHaveCount(0);

    // Debe haber al menos 2 mensajes en el hilo (cliente + respuesta del bot).
    await expect(panel.locator("article")).toHaveCount(2, { timeout: 15_000 });

    // 3) Abre el historial por pedido y verifica que aparezca la conversación.
    await page.locator('[data-test="chat-historial-toggle"]').click();
    const listaHistorial = page.locator('[data-test="chat-historial-lista"]');
    await expect(listaHistorial).toBeVisible();
    const items = page.locator('[data-test="chat-historial-item"]');
    await expect(items.first()).toBeVisible({ timeout: 10_000 });
    expect(await items.count()).toBeGreaterThanOrEqual(1);
    await expect(listaHistorial).toContainText("Hola, ¿qué tipos de piñatas");

    // 4) Crea otro "Nuevo pedido" y confirma que el hilo se limpia.
    const nuevaResp2Promise = page.waitForResponse(
      (res) =>
        res.request().method() === "POST" &&
        res.url().includes("/api/bot/conversaciones/nueva"),
    );
    await nuevoBtn.click();
    const nuevaResp2 = await nuevaResp2Promise;
    expect(nuevaResp2.status()).toBe(201);
    await expect(panel.locator("article")).toHaveCount(0);
  });
});
