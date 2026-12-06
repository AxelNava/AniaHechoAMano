import { beforeEach, describe, expect, it } from "vitest";
import {
  AUTH_LOOP_STORAGE_KEY,
  AUTH_LOOP_WINDOW_MS,
  recordAutoReauthAttempt,
  resetAutoReauthGuard,
} from "./authLoopGuard";

describe("authLoopGuard", () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  it("permite el primer intento automático y bloquea el segundo dentro de la ventana", () => {
    expect(recordAutoReauthAttempt(10_000)).toBe(true);
    expect(recordAutoReauthAttempt(15_000)).toBe(false);
    expect(sessionStorage.getItem(AUTH_LOOP_STORAGE_KEY)).toBeTruthy();
  });

  it("vuelve a permitir un intento automático una vez expirada la ventana", () => {
    expect(recordAutoReauthAttempt(10_000)).toBe(true);
    expect(recordAutoReauthAttempt(10_000 + AUTH_LOOP_WINDOW_MS + 1)).toBe(true);
  });

  it("limpia el estado al llamar resetAutoReauthGuard", () => {
    expect(recordAutoReauthAttempt(10_000)).toBe(true);
    expect(recordAutoReauthAttempt(11_000)).toBe(false);

    resetAutoReauthGuard();

    expect(recordAutoReauthAttempt(12_000)).toBe(true);
  });

  it("ignora datos corruptos en sessionStorage y permite el intento", () => {
    sessionStorage.setItem(AUTH_LOOP_STORAGE_KEY, "corrupto");

    expect(recordAutoReauthAttempt(10_000)).toBe(true);
  });

  it("no lanza error si el getter de window.sessionStorage arroja SecurityError", () => {
    const descriptor = Object.getOwnPropertyDescriptor(window, "sessionStorage");
    Object.defineProperty(window, "sessionStorage", {
      configurable: true,
      get() {
        throw new DOMException("Storage disabled", "SecurityError");
      },
    });

    try {
      expect(() => recordAutoReauthAttempt(10_000)).not.toThrow();
      expect(recordAutoReauthAttempt(10_000)).toBe(true);
      expect(() => resetAutoReauthGuard()).not.toThrow();
    } finally {
      if (descriptor) {
        Object.defineProperty(window, "sessionStorage", descriptor);
      }
    }
  });
});
