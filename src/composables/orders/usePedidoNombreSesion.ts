import { computed, watch } from "vue";
import { usePedidoCliente } from "@/composables/pedido/usePedidoCliente";
import { useAuthStore } from "@/stores/authStore";

const claimTexto = (valor: unknown): string | null =>
  typeof valor === "string" && valor.trim().length > 0 ? valor.trim() : null;

/**
 * Nombre del cliente en el wizard cuando hay sesión OIDC.
 *
 * El backend resuelve la solicitud autenticada con el cliente vinculado a la
 * identidad, así que un nombre escrito a mano se descartaría. Por eso el nombre
 * se toma de la identidad (`name` → `preferred_username` → `email` → `sub`) y se
 * refleja en el contacto del carrito, que es lo que viaja en `cliente_nuevo`.
 *
 * Sin sesión no hace nada: el paso Contacto sigue pidiendo el nombre.
 */
export function usePedidoNombreSesion() {
  const authStore = useAuthStore();
  const { contacto } = usePedidoCliente();

  const autenticado = computed(() => authStore.authenticated);

  const nombreSesion = computed(() => {
    const perfil = authStore.profile;
    return (
      claimTexto(perfil?.name) ??
      claimTexto(perfil?.preferred_username) ??
      claimTexto(perfil?.email) ??
      claimTexto(perfil?.sub) ??
      ""
    );
  });

  watch(
    nombreSesion,
    (nombre) => {
      if (nombre) contacto.value.nombre = nombre;
    },
    { immediate: true },
  );

  return { autenticado, nombreSesion };
}
