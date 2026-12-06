import "./assets/main.css";

import { createApp } from "vue";
import { createPinia } from "pinia";

import App from "./App.vue";
import router from "./router";
import { bootstrapApplication } from "./bootstrap";
import { recordAutoReauthAttempt } from "./auth/authLoopGuard";
import { shouldNavigateToForbidden } from "./services/http/forbiddenNavigation";
import { subscribeHttpAuthSignal } from "./services/http/httpAuthSignal";
import { useAuthStore } from "./stores/authStore";

const app = createApp(App);
const pinia = createPinia();

const authStore = useAuthStore(pinia);
const unsubscribeHttpAuth = subscribeHttpAuthSignal(async (signal) => {
  if (signal === "forbidden") {
    if (shouldNavigateToForbidden(router.currentRoute.value, authStore)) {
      await router.replace({ name: "forbidden" });
    }
    return;
  }

  const returnUrl = router.currentRoute.value.fullPath;
  const allowAutoReauth = recordAutoReauthAttempt();
  try {
    await authStore.cleanup();
  } finally {
    if (router.currentRoute.value.name !== "login") {
      await router.replace({
        name: "login",
        query: allowAutoReauth ? { returnUrl } : { returnUrl, error: "session-loop" },
      });
    }
  }
});
import.meta.hot?.dispose(unsubscribeHttpAuth);

void bootstrapApplication({ app, pinia, router, authStore });
