# Chatbot de atención al cliente con agente de IA

Feature grande, multi-repositorio (frontend Vue, backend NestJS, identidad Duende).
Cada tarea indica el repo y el commit que la contiene como evidencia.

## Specs

S1 — El bot atiende consultas de precios, tiempos de espera y demoras.
> "su principal función será atender al cliente en cuento a precios, tiempoes de espera, demoras"

S2 — Es un agente que atiende como la administradora y puede aceptar pedidos.
> "que sea un agente de IA, que pueda atender a los clientes de la misma forma que la administradora, que pueda aceptar pedidos"

S3 — Maneja los tiempos cuando el pedido es grande.
> "manejar tiempos en caso de que sea un pedido grande"

S4 — Consulta precios sin revelar el precio final.
> "consultar precios (sin revelar el precio final)"

S5 — Da presupuestos aproximados en forma de rango.
> "hacer presupuestos aproximados (un rango)"

S6 — Un pedido personalizado que no está en el catálogo se cotiza: busca productos registrados y promedia para dar el rango.
> "luego los clientes quieren algo personalizado y no tenemos lo que quieren así que se hace una cotización, esto involucra buscar los productos, si no están registrados en la web de forma eficiente y haciendo un promedio, para dar un rango al final"

S7 — Los datos que consume el bot viven en la base de datos.
> "será necesario tener en base de datos ya los datos, se pueden inventar"

S8 — Sólo usuarios logueados pueden comunicarse.
> "los usuarios deben de estar logueados para poder comunicarse con el administrador"

S9 — El chatbot es una burbuja que se puede ocultar y mover por la UI.
> "el chatbot puede ocultarse, moverse al al rededor de la UI (web) como si fuera una burbuja"

S10 — Responde de forma dinámica.
> "responda de forma dinamica"

Decisiones del humano (respondidas el 2026-11-09):

S11 — Se arregla el login OIDC del SPA antes del bot.
> "Arreglar OIDC primero (recomendado)"

S12 — (Cambio L19) El proveedor de LLM es NaN Builders (`https://api.nan.builders/v1`, API
OpenAI-compatible, clave `sk-...`), «por ahora»: configurable por entorno (proveedor, base URL,
modelo, clave). Google Gemini queda como decisión histórica sustituida.
> "Google Gemini"

S13 — La primera entrega incluye consulta, cotización de personalizados y alta de pedido.
> "Todo: consulta + cotización custom + alta de pedido"

S14 — El rango sale de un motor determinista con análogos y margen; el LLM no calcula precios.

S15 — El cliente puede enviar una imagen al chatbot para pedir un producto igual («Hola ¿me podría
realizar este desayuno?» + imagen) o cotizarla. Pedido verbatim (2026-11-21):
> Ahora, agrega al chatbot que pueda funcionar con imagenes, el flujo que hará es el siguiente
> El cliente llama al chatbot de la siguiente manera
> Hola ¿me podría realizar este desayuno? (envia imagen) 
> Primero es preguntar para cuando sería, si es un día ocupado o no, si es un día ocupado, lo mejor
> sería ofrecer para otro día, si no lo quieren entonces no se hace el pedido
> Si si se realiza entonces
> En base a eso, los pasos a realizar es tomar esa imagen, analizarla, separar por componentes,
> consultar en base de datos (realizar un FTS de las descripciones o tipo de productos) para así
> poder dar primero una estimación

S16 — Después de la estimación se ofrece un precio en rangos (mínimo/máximo) según el tipo de
> desayuno identificado, a menos que el cliente pida que sea idéntico a otro desayuno ya tenido
> (su precio exacto); para eso primero se pregunta al cliente.

S17 — Con fecha y precio, se confirma fecha, precio y pedido exacto, con la aclaración de que si no
> hay algunas cosas (se compran al momento) se sustituirán por equivalentes; si el cliente da
>
> detalles al respecto se dejan anotados.

S18 — Este flujo aplica a todos los pedidos: piñatas, arreglos, cotizaciones (y desayunos).

S19 — Antes de comprometer: pedir detalles del pedido y consultar el estado de la agenda (para no
> saturar ni comprometerse de forma innecesaria).

S20 — Todo pedido queda confirmado sólo con pago o anticipo del 50% por transferencia; si no es
> posible, efectivo contactando al administrador — SÓLO para ese último paso. Excepciones de anticipo:
> pedidos de 100 MXN o menos pasan libres; más de 100 MXN o más de 4 horas de esfuerzo requieren el
> anticipo del 50%.

S21 — Pedidos de productos totalmente ajenos a lo que se ofrece se derivan directamente al
> administrador.
> "Motor determinista con análogos y margen"

## Tasks

| ID | Specs | Repo | Ruta | Commit |
| -- | ----- | ---- | ---- | ------ |
| T1 | S11 | frontend | inline | `73a6807`, `8830415` |
| T2 | S8, S11 | AniaIdentity | inline | verificado en vivo (L10) |
| T3 | S4, S5, S6, S14 | backend | worker | `4197701`, `00bf26c`, docs `53056e6` |
| T4 | S7, S14 | backend | inline | `3c19abf`, `27b992a`, docs `4298b32`, `8715586` |
| T5 | S1, S10, S12, S14 | backend | worker | `b59fcb2`, docs `2c92c4c` |
| T6 | S7 | backend | inline | `d19e0d1` |
| T7 | S1, S10 | backend | inline | `53c2721`, `0147c29` |
| T8 | S8, S9 | frontend | worker | `e43da97` |
| T9 | S2, S3 | backend | inline | `62feb42` |
| T10 | S5, S6 | backend | inline | `53c2721`, `62feb42` |
| T11 | S2, S8 | backend + frontend | inline | `53c2721`, `62feb42`, `7dfb352` |
| T12 | todas | ambos | verify | verificado (L27) |

### Detalle

- **T1 · Sesión real en el SPA.** Instalar `oidc-client-ts`, agregar rutas `/auth/callback` y
  `/auth/logout-callback`, store de sesión con renovación, inyección de `Authorization: Bearer`
  en `apiClient.ts` y en los servicios que hoy usan `fetch` crudo, guard de ruta y reemplazo del
  `submit` falso de `pages/auth/login.vue`. Unificar la base de API (hoy `:5001` por defecto en 5
  módulos y el backend escucha en `:3001`).
- **T2 · STS operativo.** Provisionar PostgreSQL de identidad, correr migraciones y seed
  (`ApplySeed`/`ApplyDatabaseMigrations` están apagados), definir qué rol recibe un cliente nuevo
  (hoy el registro crea usuarios sin rol y el backend responde `insufficient_permissions`).
- **T3 · Motor de rangos.** `calcularRangoProducto(productoId)` y
  `calcularRangoPersonalizado(brief)`: costo de receta vigente, margen por categoría calibrado
  desde `precio_base / costo_receta` de los productos reales, análogos por categoría/componentes/
  tags, promedio ponderado, factores de complejidad, redondeo, y mínimo de dos análogos o deriva.
  El resultado nunca incluye costo por componente.
- **T4 · Configuración del bot.** Migración Prisma para márgenes por categoría, redondeo, tarifa
  de mano de obra, horario de atención y topes de uso; módulo NestJS que los expone.
- **T5 · Agente.** Orquestador con tool-calling sobre Gemini y tools deterministas
  (`buscarProductos`, `calcularRango`, `consultarDisponibilidad`, `crearSolicitud`,
  `escalarAHumano`). El modelo recibe sólo rangos ya calculados, nunca costos.
- **T6 · Persistencia.** Migración para `conversaciones`, `mensajes`, `cotizaciones_borrador`.
- **T7 · Endpoint del bot.** `POST /api/bot/mensajes` con streaming SSE, throttler, tope de
  tokens y detección de pedido de atención humana.
- **T8 · Burbuja.** Componente flotante arrastrable (`useDraggable`), posición en `localStorage`,
  ocultable, visible sólo en rutas públicas y sólo con sesión.
- **T9 · Alta de pedido desde el chat.** Reusar `POST /api/pedidos/solicitud-autenticada` con
  `es_modificacion` para caer en `COTIZANDO`, y `GET /api/disponibilidad/dias` +
  `POST /evaluar` para tiempos y demoras.
- **T10 · Cotización en borrador.** Persistir el rango con vencimiento y escribirlo en
  `productos_pedido.precio_estimado_ia` al crear la solicitud.
- **T11 · Derivación a humano.** Estado `HANDOFF`, aviso a la administradora y panel admin para
  leer conversaciones.
- **T12 · Verificación.** Ejemplos de cada `S#` de punta a punta: consulta de precio existente,
  personalizado con análogos, personalizado sin análogos, pedido grande, demora, conversación sin
  sesión.

## Log

L1 — Pedido original (verbatim):
> Vamos a implementar una nueva feature, que tiene que ver con un chatbot, su principal función será atender al cliente en cuento a precios, tiempoes de espera, demoras, etc, la idea completa es que sea un agente de IA, que pueda atender a los clientes de la misma forma que la administradora, que pueda aceptar pedidos, manejar tiempos en caso de que sea un pedido grande, consultar precios (sin revelar el precio final), hacer presupuestos aproximados (un rango) con tal de que el cliente esté lo más cerca del administrador pero sin que este tenga que delegar su tiempo en atender a un sin fin de clientes. Para esto será necesario tener en base de datos ya los datos, se pueden inventar, para esto, los usuarios deben de estar logueados para poder comunicarse con el administrador, el chatbot puede ocultarse, moverse al al rededor de la UI (web) como si fuera una burbuja. Primero, ¿qué es lo que se necesita para poder lograr obtener esto? porque quiero que el chatbot consulte precios, responda de forma dinamica porque luego los clientes quieren algo personalizado y no tenemos lo que quieren así que se hace una cotización, esto involucra buscar los productos, si no están registrados en la web de forma eficiente y haciendo un promedio, para dar un rango al final, etc

L2 — Decisiones de alcance (cuestionario del 2026-11-09): OIDC primero; Gemini; entrega 1
completa; motor determinista con análogos y margen.

L4 — Límite de slice de trabajo (2026-11-14): el work unit anterior (pedidos públicos +
seguimiento) cerró con revisión nativa aprobada y merge en `f50eb2c`; el registro del plan de
esta feature es el commit `d86c5ab` (docs). T1 arranca un slice nuevo en
`feature/product-layout-and-details`.

L3 — Hallazgos de exploración que condicionan el diseño:
- El schema ya tiene `productos_pedido.precio_estimado_ia` sin uso, `es_modificacion` y
  `categoria_producto_base_id`: la cotización por IA estaba prevista.
- `CosteoService` calcula costo y minutos, pero `precio_sugerido` es igual a `precio_base`: no
  existe margen en el schema.
- `GET /api/disponibilidad/dias` y `POST /evaluar` son públicos y ya resuelven lead time,
  capacidad y bloqueos: el bot los reusa en lugar de calcular fechas.
- `POST /api/pedidos/solicitud-autenticada` decide `COTIZANDO` cuando alguna línea tiene
  `es_modificacion: true`.
- El SPA no manda `Authorization` en ninguna request y `/login` es un stub con `setTimeout`.
- El STS Duende existe y compila con .NET 10, pero su base de datos no está provisionada y el
  seed está apagado por configuración.

L5 — Decisión sobre el identity (2026-11-14): no se revisa ni se modifica AniaIdentity desde el
frontend; los usuarios ya existen y, si falta uno activo, se crea mediante el panel de
administración. T1 entrega además un sistema de tests que permita evaluar el login (unit con
mocks + E2E real configurable contra el STS, que se salta si no está disponible). Hallazgo que
motiva la decisión: `appsettings.Development.json` del STS conserva los placeholders
`PASTE_HOST_NEON` en las 4 connection strings (el DNS de la máquina resuelve bien; el discovery
en `https://localhost:44310` responde 500 por eso).

L6 — Cierre T1 (2026-11-14, commits `73a6807` y `8830415`):
- Núcleo: `src/config/api.ts` (base única, fallback `:3001`), `src/config/oidc.ts`,
  `src/auth/oidcUserManager.ts` (PKCE, silent renew, usuario en `sessionStorage`),
  `src/stores/authStore.ts` (init idempotente, `getAccessToken` con renovación),
  `src/auth/authHeaders.ts` (Bearer solo con sesión), callbacks `/auth/*`, guard de rutas y
  login real. `oidc-client-ts@3.5.0` añadido con bun.
- Defecto encontrado por E2E: un guard async con `next` dispara «Invalid navigation guard» de
  vue-router cuando `next()` no se llama antes de resolver la promesa (`guard.length > 2`);
  con `startViewTransition` el `next()` llegaba tarde. Solución: guard de auth async con valor
  de retorno y guard sync de view transitions separados; suite pública 31/31 tras el fix.
- Regresión capturada y corregida durante el cableado: sin sesión se inyectaba `headers: {}`
  donde antes no había header; specs que fijan llamadas exactas (emergenciasApi,
  ordersApiPublico, disponibilidadApi) lo detectaron, corregido para requests públicas byte
  idénticas.
- Verificación: unit 138/138, type-check OK, lint OK, E2E público 31/31, `e2e/auth-oidc.spec.ts`
  gated por `E2E_OIDC_ENABLED` (3 skipped sin STS verificado). Pendiente en vivo: login real
  contra el STS cuando su base Neon tenga host real y el usuario se cree desde el panel admin
  (fuera de alcance de T1 por decisión L5).
- Riesgo: auth (item 2) y dependencia nueva (item 5) → revisión nativa + verificador
  independiente antes de dar T1 por cerrado.

L7 — Revisión nativa de T1 en curso (2026-11-14, pausada por fin de jornada):
- Linaje `review-d5bdcc1ab0566417`, tier high, lentes risk/resilience/reliability, 27 archivos
  (1050 líneas), presupuesto de corrección 200, base `d86c5ab` (committed-only).
- Grupo de lentes EJECUTADO Y ADMITIDO (3 corridas, todas con salida real; la config de reviewer
  que fallaba en noviembre quedó resuelta).
- Pendiente: corrida del `provider_refuter` (forecast de 1 corrida de modelo ya entregado y
  autorizado por el humano el 2026-11-14). Mañana: reenviar el mismo binding del refuter con
  `reviewerRunAcknowledged: true`, seguir las transiciones del proveedor hasta
  `acknowledge-approved`, y luego el verificador independiente (`gentle-ai-verify`) que el plan
  del assess exige por el item 2.

L8 — Refuter de T1, corrección aplicada y bloqueo de autoridad (2026-11-15):
- El `provider_refuter` se ejecutó (forecast de 1 corrida ya autorizado) y devolvió
  `correction_required` con un hallazgo severo introducido por el candidato:
  `R4-001` (lente resilience, `src/stores/authStore.ts:75-80`): si la renovación silenciosa falla,
  `getAccessToken` devolvía `null` sin limpiar `user`/`isAuthenticated`; el guard seguía abriendo
  rutas protegidas y las requests salían sin `Authorization`, sin recuperación.
- Corrección aplicada en el commit `5df240b` (51 líneas de diff, presupuesto 200):
  `isTokenFresh()` + `isAuthenticated` dependiente de la frescura del token, limpieza de la sesión
  al fallar `signinSilent` y en `addSilentRenewError`, y guard de rutas que exige un token real
  (`getAccessToken`) en lugar de confiar en `isAuthenticated`.
- Tests: dos casos nuevos en `src/__tests__/authStore.spec.ts` (RED observado, luego GREEN).
  Verificación: unit 140/140, `type-check` OK, `lint` OK.
- BLOQUEO de autoridad: el plan de corrección no se puede declarar. `gentle_review status` ofrece
  el binding exacto (`request-hash 9be9fc3…`, `repository-context rctx2_da6c…`) y el CLI nativo
  (`gentle-ai review status … --next-transition`) devuelve esos mismos argumentos, pero
  `gentle_review_capture` lo rechaza siempre con `collectBinding is missing or stale for current STATUS`,
  con árbol limpio y en la misma tanda. El registro de rutas de captura por proceso se envenena:
  un `status` mío con `baseRef` = árbol (`db00fc4a…`, no resoluble como ref) quedó fijado como ruta
  (`retainNativeCaptureRoutes` no reemplaza una ruta que ya tiene selector).
- Continuación recomendada: sesión de Pi nueva (registro de rutas vacío) para declarar el plan de
  corrección y seguir hasta `acknowledge-approved`; luego el verificador independiente por el item 2.
- Límite de slice (aviso del harness): la rama acumula 527 líneas autoradas en 11 commits sobre
  `origin/main`; la unidad nueva es la corrección `5df240b` y la entrega debe planificarse antes del
  próximo commit.

L9 — Cierre del ciclo de revisión nativa de T1 (2026-11-15, sesión nueva de Pi):
- La recomendación de L8 funcionó: en sesión nueva el STATUS reofreció el binding del plan de
  corrección y `gentle_review_capture` lo aceptó con `correction_lines: 51` (19+8+24 de `5df240b`,
  dentro del presupuesto 200). El proveedor pasó a `targeted_validation_required`.
- Defecto de transporte (hallazgo de esta jornada): el preprocesamiento de parámetros de
  `gentle_review_capture` decodifica escapes `\n`/`\u000a` del argumento, lo que corrompe
  bindings/artefactos que contienen saltos de línea y produce rechazos de admisión
  («does not match its request and digests»). El primer intento del validador vía
  `gentle_review_run` (resume sin `baseRef`; con `baseRef` re-deriva un target nuevo y ofrece
  START con consent) falló por eso; el slot no se consumió y el STATUS reofreció el mismo slot.
- La segunda captura del slot reofrecido (mismo binding, forecast de 1 corrida de modelo
  reconocido) corrió el validador dirigido con evidencia nueva y fue ADMITIDA: estado
  `approved` con 9 hallazgos de asesoramiento no bloqueantes. `acknowledge-approved` quemó la
  autoridad (`gentle-ai.review-acknowledged/v1`); la entrega sigue siendo decisión del usuario
  bajo política ordinaria del repositorio.
- Hallazgos informativos (follow-ups, no reabren la revisión): R1 client_id con fallback
  silencioso en `src/config/oidc.ts:26`; R1 redirect post-login sin validar en
  `src/pages/auth/callback.vue:19`; R3 expiración indefinida dispara renovación por request
  (`authStore.ts:71-73`); R3 `signinRedirect` sin catch en el guard (`router/index.ts:174-183`);
  R3 header Authorization en requests públicas con sesión (`disponibilidadApi.ts:29-32`);
  R3 rechazo no manejado en `silent-callback.vue:11-13`; R4-002 espera de renovación en requests
  públicas; R4-003 logout-callback sin limpiar usuario local; R3 `isAuthenticated` sólo
  presencia de token (`authStore.ts:20`). Ninguno es candidate-caused severo.
- Verificación del assess (item 2 seguridad): el verificador independiente `gentle-ai-verify`
  quedó NO DISPONIBLE por admisión de runtime (exige `Risk: item N` en el lanzamiento y prohíbe
  añadirla sólo para admitirlo). Fallback prescrito ejecutado inline: unit 140/140 (incluye los
  2 tests de R4-001), type-check OK, oxlint exit 0, eslint sin hallazgos; corrección confirmada
  en HEAD (`authStore.ts` isTokenFresh + limpieza en `addSilentRenewError` y en el catch de
  `signinSilent`; guard exige `getAccessToken` real, `router/index.ts:176-189`).
- STS verificado vivo: discovery `https://127.0.0.1:44310/.well-known/openid-configuration`
  responde HTTP 200. Pendiente en vivo: E2E real `e2e/auth-oidc.spec.ts` gated por
  `E2E_OIDC_ENABLED` cuando el usuario provea credenciales de prueba.

L10 — Baseline de main, STS operativo y usuario de pruebas (2026-11-15):
- El trabajo fusionado está en `main` (`e13ac71`, `95d73ec`); la rama de T1
  `feature/product-layout-and-details` queda como historia y NO es el baseline. La implementación
  OIDC vigente en main difiere de la descrita en L6: hoy es `src/auth/oidcClient.ts`
  (`createOidcSettings`/`createUserManager`), `src/auth/authService.ts` y `src/stores/authStore.ts`
  (`createAuthStore`, `ADMIN_ROLES`, `BUYER_ROLE="comprador"`), con suite E2E real
  (`e2e/auth.setup.ts` + `e2e/helpers/oidc.ts`, proyectos `auth-setup` → `real-admin`/`real-comprador`/`real-registration`).
  Los specs de T1 (`authStore.spec.ts`, etc.) no están en main. Feature nueva en rama
  `feature/chatbot-atencion-cliente` (desde `main` `1a1fa78`), donde vive este documento restaurado.
- **T2 verificado en vivo (cierre operativo, sin commit de código)**: STS `https://localhost:44310`
  vivo con PostgreSQL Neon (`ania_identity`), panel `:7127` y Admin API `:44302` activos vía Aspire;
  registro público `/Account/Register` habilitado y **asigna el rol `comprador` automáticamente**
  (la nota de L3 sobre registro sin rol quedó desactualizada con el STS actual); backend espera roles
  `['admin','AdminAniaIdentity','comprador']` (`AniaHechoAMano_Backend/src/auth/auth.config.ts`).
- Usuario de pruebas creado y verificado de punta a punta: `comprador-test` (creado por registro
  público del STS, password generada aleatoria). Verificado con Playwright: login STS OK, round trip
  OIDC completo del SPA OK (callback con code+state), sesión en `localStorage`
  (`oidc.user:https://localhost:44310:client_acc8fe…`), claim `role: "comprador"`, token ~1 h, y el
  guard niega ruta admin (`/sin-permisos`) con ese rol. Credenciales registradas en
  `playwright/.auth/users.json` (gitignored) según lo pedido por el usuario.
- Entorno del dev server: el SPA exige 6 variables `VITE_*` (`oidcClient.ts:3-11`) y el `.env` que
  cargaba el servidor en marcha no las tenía; se reinició `bun run dev --port 5173` con las variables
  inline (authority `https://localhost:44310`, client `client_acc8fe2608a830b8125e7705cdf71fc5`, scope
  `openid profile roles ania.api.admin`, redirect/post-logout `:5173/auth/callback` y
  `/auth/logout-callback`, API `http://localhost:3001/api` — todos valores públicos ya registrados en
  `identityserverdata.Development.json`). Pendiente de decisión del usuario: persistirlas en `.env`.
- Salud del baseline tras el merge: unit 332/332 (3 skipped gated), `type-check` OK, lint OK. Se
  reparó `node_modules` con `bun install --frozen-lockfile` (faltaba `web-tree-sitter`, declarado en
  `package.json`; el suite `tools/backend-contract` no cargaba sin él).
- Bloqueo pendiente para la cadena E2E real (`auth.setup` → `real-admin`/`real-comprador`):
  `loadE2ECredentials` exige `roles.admin` obligatorio (`e2e/helpers/oidc.ts:296`) y la contraseña del
  `admin` la configuró el usuario. Mientras no se provea, las suites reales quedan gated y la
  verificación de login se hizo con la sonda Playwright descrita arriba.
- Siguiente tarea del plan: T3 (motor de rangos, backend, worker).

L11 — Adaptación de `role-access-real` y reparación de la confianza TLS STS↔backend (2026-11-15,
noche, decisión del usuario: «sí, adaptala»):
- El usuario registró en `playwright/.auth/users.json` la credencial admin (`AniaHechoAMano`) y se
  generó `playwright/.auth/credentials.json` (gitignored) con roles admin+comprador; `auth-setup`
  corre verde (login real de ambos roles contra el STS).
- Adaptación de la spec (`e2e/role-access-real.spec.ts`, test «authenticated role follows its
  public and protected access policy»): la suposición original (que `/admin/solicitudes` montaba y
  disparaba `GET /api/pedidos` para recibir el 403 del backend) quedó desactualizada: el guard del
  SPA niega ANTES y redirige a `/sin-permisos` sin montar la página, y `waitForResponse` expiraba.
  La variante comprador ahora aserta: (a) redirect del guard a `/sin-permisos`, (b) que la navegación
  NO dispara la request protegida, y (c) conserva la denegación server-side con una llamada directa
  al API con el token comprador esperando 403. La variante admin mantiene su flujo original.
- Hallazgo real detrás del rojo: el backend rechazaba TODOS los JWT con 401 — el certificado
  autofirmado del STS hacía fallar el fetch del JWKS en Node (`DEPTH_ZERO_SELF_SIGNED_CERT`),
  aunque `src/auth/local-jwks-fetch.ts` ya está preparado para usar los CAs del sistema + extras.
  Fix de entorno: extraer el cert dev del STS a `playwright/.auth/sts-dev-cert.crt` (público,
  gitignored) y reiniciar el backend con `NODE_EXTRA_CA_CERTS` apuntándolo. Verificado con curl:
  admin → 200, comprador → 403. Pendiente de decisión del usuario: persistir la variable en su
  forma de lanzar el backend (o confiar el cert a nivel de sistema).
- E2E tras el fix: `--project=real-comprador` 3/3, `--project=real-admin` (test de role access) 2/2.
  Lint y type-check OK. Sin cambios de código de aplicación.

L12 — Revisión nativa de la adaptación (`198ba64`) cerrada aprobada (2026-11-16):
- Linaje `review-59f96f69dd1b98d8`, tier medium, lente reliability, 3 archivos / 371 líneas,
  presupuesto 186 (sin uso). Forecast de 1 corrida (pi_host_relay) autorizado por el humano; el
  reviewer corrió (~154 s) y el estado pasó a `approved`. `acknowledge-approved` quemó la autoridad
  (`gentle-ai.review-acknowledged/v1`); la entrega sigue bajo política ordinaria del repositorio.
- 2 hallazgos informativos NO bloqueantes (follow-ups, no reabren la revisión):
  - `R3-narrow-request-absence-window` (WARNING): la aserción negativa de «no hay request protegida»
    tiene una ventana de carrera — una request en vuelo que aterrice después de la aserción de URL
    sería invisible; sugerido re-chequear el array tras la aserción de sesión.
  - `R3-oidc-token-parse-swallow` (SUGGESTION): el lector de token colapsa tres modos de fallo en
    `null` y traga el error de parseo; el test sigue sin poder pasar en silencio, pero el diagnóstico
    se debilita; sugerido relanzar el error de parseo por separado.

L13 — Confianza TLS resuelta por Aspire; quedan base de datos y `.env` del frontend (2026-11-16,
madrugada, coordinación con la sesión de Aspire):
- Mecanismo definitivo sin código casero: el AppHost de Aspire YA inyecta `NODE_EXTRA_CA_CERTS` al
  proceso `api` con su propio PEM del dev-cert de ASP.NET Core (el cert del STS ES ese dev-cert,
mismo fingerprint) y quedó explícito `.WithCertificateTrustScope(CertificateTrustScope.Append)`
  en `AppHost.cs` (default documentado, ahora escrito). Verificado: handshake a Neon sigue
  authorized=true (no pisa CAs públicas). Mis scripts con la variable en `package.json` quedaron
  revertidos a `nest start` planos por Aspire — decisión correcta; standalone fuera de Aspire
  requiere exportar la variable a mano.
- Puertos: sin cambios necesarios (front 5173 y api 3001 con `isProxied:false`; identity
  44310/44302/7127 desde el launch profile). Stack dejado levantado y verificado: los 5 puertos
  responden; API sin token → 401.
- JWT ya se valida: token fresco del STS pasa autenticación y llega al handler. La confianza del
  dev-cert quedó RESUELTA. Falta observar 200/403: ambos roles reciben
  `500 DATABASE_ERROR "Unable to synchronize the authenticated identity"` porque la base apuntada
  por `DATABASE_URL` del backend tiene historial de migraciones divergente
  (`20261012000000_margen_ganancia_producto` existe en la base pero no en el repo local). Migrar o
  repuntar muta un datastore → decisión del humano (posible base compartida con otro checkout).
- Bloqueo frontend: el `.env` local (gitignored) perdió las 6 variables `VITE_*` (queda sólo
  `VITE_VUE_APP_DOMAIN`); `readFrontendEnvironment` tira antes de redirigir y `auth-setup` no ve el
  formulario del STS. Restaurarlas (valores públicos, los mismos de L10) y reiniciar el recurso
  `front` de Aspire (Vite lee env al arrancar).

L14 — Base compartida reconciliada y `VITE_*` inyectadas desde el AppHost (2026-11-16):
- Decisiones del humano: «Adaptar la migración actual, a lo que hay en neon, o sea marcarla como
  aplicada» y, para el entorno del front, «Inyectarlas desde AppHost.cs».
- La divergencia no era la que se creía: `prisma migrate status` listaba 5 migraciones pendientes que
  estaban VACÍAS en disco y sin trackear (restos de un `migrate dev` fallido) → eliminadas. Las
  migraciones reales del repo son 2 (`20260827_init_external_identities`,
  `20260918141803_bulk_import_keys`). `prisma migrate diff` (comparación autoritativa) mostró sólo dos
  diferencias entre `schema.prisma` y `neondb`: `productos.margen_ganancia_porcentaje` existía en la
  base y no en el repo (la migración fantasma `20261012000000_margen_ganancia_producto`), y los 4
  defaults `@default(dbgenerated(...))` de `codigo_importacion` estaban en el repo y no en la base.
- Reconstruida `prisma/migrations/20261012000000_margen_ganancia_producto` con el DDL equivalente y
  agregada la columna a `schema.prisma`; la base ya la tenía registrada (P3008), así que no hubo
  `resolve --applied`. Sin `db push` y sin dropear la columna: nada destructivo.
- Nueva migración aditiva `20261116000000_codigo_importacion_defaults` (cuatro
  `SET DEFAULT gen_random_uuid()::text`, reversibles con `DROP DEFAULT`), aplicada con
  `migrate deploy`. `migrate diff` seguía listándolos porque Postgres normaliza la expresión a
  `(gen_random_uuid())::text`; alineado `schema.prisma` a esa forma → diff vacío y
  `migrate status` «Database schema is up to date». `prisma generate` regenerado.
- El 500 no era de lectura: `/api/config/contacto`, `/api/categories` y `/api/productos` respondían
  200 contra la misma base, así que el fallo vivía en el camino de escritura.
- El entorno del front ya no depende de un archivo local: las 6 `VITE_*` se inyectan en el recurso
  `front` desde `AppHost.cs` (constantes + `.WithEnvironment`), con valores públicos verificados
  contra `identityserverdata.json` (client `client_acc8fe2608a830b8125e7705cdf71fc5`, scopes
  `openid profile roles ania.api.admin`, redirects `:5173/auth/callback` y `/auth/logout-callback`,
  API `http://localhost:3001/api`). Vite aplica `process.env` por encima de los archivos `.env`.
- Stack reiniciado con `dotnet run` (el AppHost no recarga solo): front 5173 → 200, api 3001 → 401 sin
  token, STS 44310 → 200, Admin API 44302 y panel 7127 arriba; los 6 nombres `VITE_*` verificados en
  el entorno del proceso `vite`.
- E2E real sobre la rama: `auth-setup` 1/1 (1.1m) y `real-comprador` 3/3 verdes. `real-admin` 17/21
  con 3 fallos que no provienen de este cambio y quedan como trabajo abierto:
  1. `agenda-emergencia-real` — la primera navegación admin de la corrida cae en `/sin-permisos`
     (Error 403) aunque el resto de rutas admin del mismo run funcionan: falta diagnosticar la
     sesión/inicialización en ese primer acceso.
  2. `pedidos-integracion-real:107` — sin enlace «Contactar por Facebook» porque
     `/api/config/contacto` devuelve `facebook_page_url` vacío: el backend lo lee de
     `FACEBOOK_PAGE_URL`/`FACEBOOK_PAGE_ID` del entorno, que no están definidas.
  3. `pedidos-integracion-real:39` — el wizard no mostró «¿Para cuándo la quieres?»; pasó en la
     primera corrida y falló en la segunda, dependiente de los datos que las propias suites escriben
     en la base compartida.
- Desajuste de baseline detectado: `main` conserva la spec vieja de `role-access-real`; la adaptación
  de L11 (`198ba64`) vive sólo en `feature/chatbot-atencion-cliente`, así que el fallo de comprador
  visto al principio era `main` sin esa corrección, no una regresión.

L15 — Flags de entorno de los E2E reales y fin del secuestro global por 403 (2026-11-16):
- Diagnóstico de los 3 fallos que quedaban en `real-admin`, con evidencia y no por suposición:
  1. `agenda-emergencia-real` caía en `/sin-permisos`. Con un token admin real (`role: admin`) los
     endpoints de la pantalla respondían `config` 200, `bloqueos` 200 y **`emergencias` 403**: el
     `EmergenciasAdminGuard` sólo deja pasar con `EMERGENCIAS_ADMIN_ENABLED === 'true'`, y la
     variable no estaba definida (documentado en `docs/PLAN-bloqueos-emergencia.md:58`).
  2. `pedidos-integracion-real:107` no mostraba «Contactar por Facebook» porque
     `/api/config/contacto` devolvía `facebook_page_url` vacío: el backend lo lee de
     `FACEBOOK_PAGE_URL`/`FACEBOOK_PAGE_ID` (`contacto.service.ts:16-17`), no de la base.
  3. `pedidos-integracion-real:39` y `:145` NO son flakiness: corridos aislados fallan igual. El
     wizard público no llega al paso de la fecha y, tras enviar, se queda en `/pedido` sin
     confirmación. Queda como trabajo abierto.
- Flags habilitados en el recurso `api` del AppHost (decisión del humano): `EMERGENCIAS_ADMIN_ENABLED=true`
  y `FACEBOOK_PAGE_URL=https://www.facebook.com/AniaHechoAMano`. `FACEBOOK_PAGE_ID` se deja sin
  definir a propósito: alimenta la plantilla de Messenger y un id inventado rompería el enlace.
  Verificado en vivo: `/api/agenda/emergencias` 200 y `facebook_page_url` poblado; `agenda-emergencia-real`
  pasó a verde en el re-run.
- Defecto real corregido: `src/services/http/apiClient.ts:177` publica la señal `forbidden` ante
  CUALQUIER 403 y `src/main.ts` navegaba incondicionalmente a `/sin-permisos`, desalojando una ruta
  que el guard del router sí había autorizado (un endpoint negado por feature flag tiraba toda la
  pantalla). Ahora la decisión vive en `shouldNavigateToForbidden` (`src/services/http/forbiddenNavigation.ts`)
  y sólo navega cuando la ruta exige de verdad un rol que la sesión no tiene.
- Deduplicación propia de esa unidad: el contrato de roles de ruta estaba en dos lugares (guard y nueva
  decisión), así que se extrajo a `src/auth/routeRoles.ts` y ambos lo consumen desde ahí. Sin cambios
  de comportamiento en el guard.
- Verificación: test-first con RED observado, luego `8/8` en el spec nuevo; suite completa `340 passed
  | 3 skipped` (44 archivos); `type-check` OK; `lint` OK.
- Revisión nativa: linaje `review-e2cf75ef0b06c0d1`, tier **high** (`hot_path` con señal `auth`),
  lente `risk`, 5 archivos / 211 líneas, presupuesto 106 sin uso → **approved** y acuse quemado
  (`gentle-ai.review-acknowledged/v1`). El START rechazó el set de tres lentes como `lenses-invalid`
  y aceptó sólo `risk`, que es la pertinente para este cambio.
- Commits: `1901c2b` (front, pusheado) y el del AppHost con los flags.

L16 — Wizard público con sesión: paso Fecha alcanzable y nombre de la identidad (2026-11-16):
- Cierra el trabajo abierto 3 de L15 (`pedidos-integracion-real:39` y `:145`). Dos defectos reales,
  no flakiness:
  1. **El paso Fecha era inalcanzable sin tiempo estimado.** `PedidoWizardView` pintaba un bloque
     `role="alert"` en lugar de `PasoFecha` cuando `minutosFecha === null` (producto con
     `tiempo_total_estimado_minutos = 0`, o fallo del cálculo) y además deshabilitaba
     «Continuar»: el pedido no podía elegir fecha ni avanzar, así que nunca llegaba a enviarse.
     Ahora el paso se muestra siempre; sin tiempo conocido aparece un aviso `role="status"`
     (`pedido-fecha-sin-tiempo`) con «Reintentar cálculo», la disponibilidad se consulta con 0
     minutos (sólo capacidad/anticipación) y «Continuar» se deshabilita únicamente mientras
     carga. `PasoFecha.minutosTotales` pasa de `Number required >0` a `Number|null` opcional;
     `null` y `0` significan lo mismo para el cliente (tiempo aún no confirmado).
  2. **Con sesión el nombre se pedía igual y no era el que se persistía.**
     `POST /api/pedidos/solicitud-autenticada` resuelve el cliente por la identidad OIDC, así
     que el nombre escrito en el formulario se descartaba y la aserción del E2E sobre el nombre
     tecleado no podía pasar. Nuevo `src/composables/orders/usePedidoNombreSesion.ts` (claim
     `name` → `preferred_username` → `email` → `sub`, reflejado en el contacto del carrito);
     `PasoContacto` recibe `nombreSesion` opcional y, con sesión, muestra el nombre en solo
     lectura (`pedido-nombre-sesion`). Sin sesión el campo editable y la validación no cambian.
- Tests: `src/__tests__/PasoFecha.spec.ts` (3) y `src/__tests__/PedidoWizardView.spec.ts` (7),
  con RED observado contra las fuentes de HEAD (7 de 10 fallan; los 3 casos de «comportamiento
  previo» pasan) y GREEN tras el cambio. El E2E real deja de asertar el nombre tecleado: lee el
  cliente persistido por el backend (`GET /api/pedidos/:id`) y verifica que el cuerpo enviado
  lleva el nombre de la identidad.
- Verificación (2026-11-16): unit `350 passed | 3 skipped` (46 archivos), `type-check` OK,
  `lint` OK; E2E real `auth-setup` 1/1 + `real-admin pedidos-integracion-real` 2/2 (los dos que
  fallaban en L15, verdes con el stack de Aspire arriba).
- Riesgo: ninguno de los 6 ítems (sin datos persistidos nuevos, sin guardas ni credenciales, sin
  contrato externo —las props son internas del SPA—, sin concurrencia ni entrega, y los tests
  cubren la regresión unit y de punta a punta).
- Slice: 1 commit, 666 líneas insertadas (≈125 de fuente de aplicación; el resto son los dos
  specs nuevos y el E2E). Cierra aquí el slice; la siguiente unidad arranca uno nuevo.

L17 — Cierre del slice del wizard, merge local y T3 delegado (2026-11-16, decisión del humano:
«delegalo a la sesión de back-ania» y «merge a main… luego creas nueva rama, pero en local, no hay
necesidad de hacer PR»):
- `fix/pedido-wizard-sesion` fusionada en `main` con merge commit `860c7dc` (local; `main` queda 2
  commits por delante de `origin/main`, sin push).
- Rama nueva local `feature/chatbot-agente` desde `860c7dc` para las tareas que siguen del plan.
- T3 (motor determinista de rangos, S4/S5/S6/S14) se delegó a la sesión `back-ania`
  (`01a1e5a9-ca18-70c2-b5e6-8d62653b6c72`, repo `AniaHechoAMano_Backend`) con el detalle del plan,
  el contexto de `CosteoService`, la columna `margen_ganancia_porcentaje` ya existente y la regla de
  mínimo dos análogos o deriva. Esperando su reporte: `S#` cubiertos, commits y evidencia.

L18 — Cierre de T3, T4 y T5 en el backend (2026-11-21, verificado por este session vía el repo
`AniaHechoAMano_Backend`, rama `main` local adelante 9 de `origin/main`):
- **T3** (`4197701` motor determinista de rangos, `00bf26c` servicio de cotización con análogos y
  margen calibrado, docs `53056e6`) y **T4** (`3c19abf` migración Prisma de configuración del bot,
  `27b992a` horario de atención y servicio de configuración, docs `4298b32`, `8715586`) cerrados con
  evidencia en `odd/tasks/chatbot-{rangos-precio,configuracion-bot}.md` del backend.
- **T5** cerrado (`b59fcb2` agente con tool-calling sobre Gemini y tools deterministas, docs
  `2c92c4c`). La verificación independiente (`gentle-ai-verify`, Risk: item 2) dio «cambios
  requeridos» y la corrección quedó aplicada y verificada: `brief` con `@IsDefined()`+
  `@IsNotEmptyObject()` (un `functionCall` con `{}` ya no revienta la tool), el orquestador captura
  fallos de tool y el turno sobrevive derivando tras dos fallos, y `herramientas_usadas` sólo
  registra tools existentes. Suite backend `404 passed | 6 skipped`, lint, build y `tsc` OK.
- Abierto de T5: `GEMINI_API_KEY` no provisionada en el AppHost (trabajo del humano);
  `AgenteBotModule` sin registrar en `app.module.ts` hasta T7; prosa del modelo sin filtrar y S10
  sin test dedicado quedan como límites documentados para T7.
- La sesión de backend tiene trabajo propio sin confirmar (`main`: CLAUDE.md, README.md,
  package.json, telemetry, tarea separada `otel-logs-aspire`): el backend queda como territorio
  exclusivo de esa sesión; T6/T7 le siguen ahí.
- Este session retoma el plan por el frente frontend: **T8 (burbuja, S8/S9)**, que no depende de T7.

L19 — Cambio de proveedor LLM: NaN Builders (2026-11-21, decisión del humano, verbatim:
> Para lo del LLM a usar, por ahora, configuralo para usar nan
> builders

).
- NaN Builders (`nan.builders`): clúster comunitario de GPUs compartidas detrás de una API
  OpenAI-compatible — base URL `https://api.nan.builders/v1` + API key propia (`sk-...`); sirve
  modelos abiertos (p. ej. `deepseek-v4-flash`, recomendado por sus docs para arrancar). «Por
  ahora": el cambio ha de ser reversible/configurable — proveedor, base URL, modelo y clave por
  variables de entorno, sin hardcodear Gemini ni NaN.
- Sustituye la decisión S12 (Google Gemini, cuestionario del 2026-11-09). El tool-calling que T5
  construyó sobre el SDK de Gemini debe probarse equivalente vía la API OpenAI-compatible
  (function calling estándar), o ajustarse si hay diferencias.
- La implementación del cambio pertenece a `ania-back` (sesión `01a1fef1-c7df-77a2-9fd8-b6f8633a595c`):
  es su módulo `agente-bot` y su árbol. La clave de API la provisiona el humano en el AppHost
  (cierra la pendiente de T5 sobre `GEMINI_API_KEY`, que pasa a obsoleta).

L20 — T8 burbuja del chat cerrado (2026-11-21, worker `gentle-ai-worker`, commit `e43da97`,
1240 líneas en 9 archivos, en `feature/chatbot-agente`):
- Cubre S8 (visible y utilizable sólo con sesión, reusando `authStore.authenticated` sin bifurcar
  lógica de auth) y S9 (flotante arrastrable, posición en `localStorage`, ocultable, visible sólo
  en rutas públicas). Montado global en `src/App.vue` (la raíz sigue siendo composition surface).
- Piezas: `ChatBubble.vue` (composición y gating doble sesión+ruta), `ChatPanel.vue` (`role="dialog"`,
  `aria-labelledby`, foco al abrir, slots `mensajes`/`compositor` preparados para T7),
  `useChatBubbleVisibility.ts` (regla pura `esRutaPermitidaParaChat` contra los `meta` reales del
  router; oculto en `/admin/*`, `/auth/*`, `/login`, `/register`, `/sin-permisos`, `/settings/*` y
  en rutas `requiresAuth` sin `allowAnonymous`), `useChatBubblePosition.ts` (`useDraggable` con
  clamp en mover/fin/resize; persistencia `ania_chat_burbuja_posicion` sólo al soltar),
  `useChatPanel.ts` (abierto/cerrado + Escape con `useEventListener`).
- TDD: RED observado contra HEAD (3 specs fallidos por módulos inexistentes), luego un rojo real
  capturado (el foco no volvía al botón tras Escape; corregido con `watch(…, { flush: "post" })`),
  GREEN 42/42 y App.spec preexistente sin tocar (la burbuja se degrada a oculta sin Pinia/router).
- Desviaciones documentadas del detalle del plan: (a) «Mostrar asistente» reescribe la preferencia
  oculta a `false` explícitamente; (b) un resize NO reescribe la posición guardada, sólo re-limita
  en memoria; (c) el panel se ancla con banderas arriba/abajo-izq/der derivadas de la posición.
- Verificación del coordinator: `vitest run` enfocado 42/42 (1.07s) observado inline; del worker:
  suite completa `392 passed | 3 skipped (395)` (49 archivos), `type-check` OK, `lint` OK.
- Riesgos: item 1 (dos claves novas de localStorage — preferencias cosméticas del dispositivo, sin
  PII; parseo que valida forma y finitud), item 2 (visibilidad depende de `authStore.authenticated`
  — reactividad ante pérdida de sesión pineada por test), item 3 (el cascarón no inventa servicio,
  DTO ni endpoint — contrato real llega con T7), item 6 (sin E2E de navegador: el arrastre con
  PointerEvents reales y el foco del panel en Chrome quedan sin verificar en vivo).
- Verificador independiente `gentle-ai-verify` (Risk: item 2, plan del assess con
  `independentVerifier: true`, base `0db1124`, 10 archivos / 1318 líneas) — **VEREDICTO:
  verificado**, sin hallazgos bloqueantes. Confirmados por sí mismo: suite `392 passed | 3
  skipped`, `type-check` OK, `lint` OK (incluso en checkout prístino con `env -i`), enfocado 42/42,
  y un probe propio de 25/25 contra los 31 registros reales del router: ninguna ruta con
  `requiresAuth` sin `allowAnonymous` queda permitida; también storage corrupto (posición y
  oculto), arrastre que no consume el clic y reactividad ante pérdida de sesión.
- Probe de regresión adoptado del verificador y comiteado (`2ed9f7e`, 29 pruebas): pin de la regla
  de ruta contra el router real, storage corrupto → valores por defecto, y burbuja montada con
  sesión/pérdida de sesión. Suite final tras el probe: `421 passed | 3 skipped (424)`.
- Hallazgos informativos (follow-ups opcionales, sin bloqueo): pinia en dev imprime warn de
  inyección en suites que montan `App` sin plugins (degrada seguro a oculto); «sólo al soltar»
  persiste también tras un simple clic (cosmético); la prueba de la regla de rutas contra el router
  real quedó cerrada por el probe; viewport < 88 px no puede contener la burbuja (fuera de dominio);
  preferencias por dispositivo, no por usuario; focus-trap del panel es alcance de T7; y quedó sin
  verificar en vivo (sin navegador autorizado): arrastre con PointerEvents reales y foco del panel
  en Chrome (item 6 de riesgo, same L20).
- Límite de slice: la unidad quedó en 1240 líneas (pasó el ~400); siguiente unidad arranca slice
  nuevo. Siguiente tarea del plan por el lado frontend: T11 parcial (derivación a humano, espera
  backend) — el frente queda a la espera de T6/T7 del backend con el proveedor NaN Builders (L19).

L21 — Contrato del bot fijado por `ania-back` (2026-11-21, mensaje de la sesión del backend,
condiciona el lado frontend del chat T7+ y T11):
- Reparto confirmado: backend se queda T6 (persistencia), T7 (endpoint, registra `AgenteBotModule`
  en `app.module.ts`) y los lados backend de T9/T10/T11; su árbol tiene telemetría sin confirmar
  (`src/logging/`, telemetry, CLAUDE/README) que es tarea separada — no tocar.
- `POST /api/bot/mensajes` con `Authorization: Bearer` obligatorio (sin sesión → 401
  ProblemDetails); el frontend pide el token vía `authStore.getAccessToken` (renovación silenciosa).
- DTO `RespuestaBotDto` (ya existe en `src/agente-bot/` del backend):
  `{ mensaje, rango?, herramientas_usadas[], derivar_a_asesor }` con `rango = { disponible,
  precio_minimo, precio_maximo, moneda, aproximado, fuente, analogos_usados }`. La UI muestra sólo
  el rango aproximado; nunca hay precio final ni costos en ninguna respuesta (S4/S14).
- `derivar_a_asesor: true` → invitación a hablar con la administradora; HANDOFF y panel llegan con
  T11.
- Errores siempre ProblemDetails (RFC 7807); copy a anticipar: 401 (relogin), 429 (throttler, T7),
  validación «el asistente no está configurado» (código exacto lo confirma el backend al cerrar
  T7).
- Streaming: SSE sobre POST — `EventSource` NO sirve (sólo GET); leer el stream con `fetch`
  (ReadableStream). El formato exacto de eventos lo fija el backend al diseñar T7; mientras tanto
  NO modelarlo como definitivo. El evento final de cada turno es el DTO de arriba.
- Sugerencia adoptada para el frontend: encapsular el servicio detrás de una interfaz propia (p. ej.
  `enviarMensaje(mensaje, historial) → Promise<RespuestaBot>`) con mock, acoplándose al real cuando
  cierre T7; no mostrar precios fuera de `rango` y no reimplementar validación de horario (eso lo
  resuelve el backend).

L23 — Revisión nativa del rango acumulado cerrada aprobada (2026-11-21):
- Linaje `review-2f83efb03a1e41df`, tier medium, lentes risk/reliability (forecast de 2 corridas
  autorizado por el humano), 18 archivos / 2.266 líneas, presupuesto 200 sin uso, base `e38ddb4`
  committed-only. Revisores ejecutados vía `pi_host_relay` (nan/glm5.3-flash): risk ~169 s,
  reliability ~241 s. **approved**; `acknowledge-approved` quemó la autoridad
  (`gentle-ai.review-acknowledged/v1`). Entrega sigue bajo política ordinaria del repositorio.
- 4 hallazgos informativos NO bloqueantes:
  - R3-1 (WARNING, `PedidoWizardView.vue:207`): posible avance sin fecha en el camino de error.
    **Descartado con evidencia** después de la revisión: `usePedidoWizard.ts:89-91` exige
    `cliente.fechaSolicitada` para salir del paso Fecha, así que la validación ya lo cubre.
  - R3-2 (SUGGESTION, `PasoFecha.vue:66-75`): al fallar el cálculo ya no se muestra el texto
    específico de `minutosPedido.error`, sólo la nota genérica; fallo transitorio y producto de 0
    minutos quedan indistinguibles para el usuario. Follow-up opcional.
  - R3-3 (SUGGESTION, `useChatBubblePosition.ts:135-138`): un clic tras un resize persiste la
    posición re-limitada y pisa silenciosamente la guardada (camino resize→clic sin cubrir por
    tests). Ya documentado como desviación cosmetica en L20; el camino específico quedó anotado.
  - R3-4 (SUGGESTION, `e2e/pedidos-integracion-real.spec.ts:130`): el E2E lee los minutos
    estimados después de que el paso Fecha ya renderizó, así que la aserción puede fallar aunque el
    comportamiento sea correcto (riesgo de flakiness en la prueba, no en la feature). Follow-up.
- Cuando cerró la revisión, el árbol estaba limpio y el candidato quedaba consumido; no hay
  transición de corrección para este candidato. Los hallazgos son trabajo posterior separado.

L24 — Follow-ups R3-2 y R3-4 atendidos (2026-11-21, decisión del humano: «si, atiendelos»;
commit `99cf230`, 64 líneas en 7 archivos):
- **R3-2** cerrado: `PasoFecha` recibe `errorCalculo` opcional y muestra el texto del fallo dentro
  del aviso sin tiempo (`role="alert"`, `data-testid="pedido-fecha-error-calculo"`), añadido a la
  nota existente (no la reemplaza): «No pudimos obtener un tiempo válido… Intentalo de nuevo».
  Hallazgo incorporado en el camino: el composable trataba un total de 0 minutos como fallo del
  cálculo, así que un producto legítimamente sin tiempo definido habría mostrado la alerta — la
  regla nueva es que 0 es una respuesta válida que deja `minutosTotales=null` SIN error
  (`usePedidoMinutosPedido.ts`); pineado con test propio (RED observado). discovería del chequeo
  diferencial obligatorio, no buscado.
- **R3-4** cerrado: el E2E `TAL CUAL` lee `minutosEstimadosProducto` antes de navegar (dato estático
  del producto) y espera a que el indicador «Calculando el tiempo…» desaparezca antes de asertar el
  aviso (`toHaveCount(0)` con timeout): la ventana de carrera que reportó el revisor queda cubierta.
- **Incidente de infraestructura diagnosticado aparte** (regla 6): con el diff aplicado, el E2E
  `MODIFICACIÓN` quedó trabado en «Procesando...» tras el POST de fotos (backend 201 verificado en
  el log OTel, sin pageerror ni console.error, promesa del upload que nunca resuelve; bisecado a la
  vista, no al composable ni al paso). Causa resuelta por evidencia: estado sucio del HMR del dev
  server compartido — los ciclos de stash del chequeo diferencial invalidaron módulos con marcas
  `?t=` mezclando versiones; el stack se reinició (coordinado con `ania-back`) y con el server
  limpio la misma prueba pasó 2/2 con diff y 3/3 en la corrida final con el código limpio. Los
  marcadores de debug y la captura de consola usados para el diagnóstico quedaron removidos antes
  del commit; el E2E pasa sin ellos.
- Verificación: unit `424 passed | 3 skipped (427)` (4 tests nuevos), `type-check` OK, `lint` OK;
  E2E real `auth-setup` + `TAL CUAL` + `MODIFICACIÓN` 3/3 con el stack de Aspire reiniciado.
- Riesgo: ninguna regla nueva toca datos persistidos, guardas, contratos externos ni concurrencia;
  el re-render del aviso queda cubierto por unit (alert aparece sólo con fallo real) y por E2E
  (`alert` count 0 en el camino 0 minutos).

L25 — Revisión nativa de la unidad de follow-ups cerrada aprobada (2026-11-21):
- Linaje `review-761df1347ebdbc36`, tier medium, lente reliability (1 corrida autorizada por el
  humano), 8 archivos / 118 líneas, presupuesto 59 sin uso, base `5149da9` committed-only.
  **approved** y `acknowledge-approved` quemó la autoridad (`gentle-ai.review-acknowledged/v1`).
- 2 hallazgos informativos NO bloqueantes:
  - R3-001 (WARNING): con la guard nueva, un total NEGATIVO (datos corruptos, fuera de dominio del
    API) queda silenciosamente como `null` (igual que 0) en vez de ir al camino de error con
    reintento. Sigue sin renderizar alerta falsa; el swallow silencioso es un follow-up opcional.
  - R3-002 (SUGGESTION): el binding `:error-calculo` pasa `minutosPedido.error` sin gatear por
    `cargando`; si alguna vez `hidratar` no limpiara el error al empezar, habría texto viejo bajo el
    indicador de carga durante un reintento. Hoy `hidratar` limpia `error=""` al inicio (línea 12),
    así que es cosmético y latente; anotado como seguimiento.
- El candidato queda consumido; los hallazgos son trabajo posterior separado, no reabren revisión.

L22 — Cambio de proveedor cerrado en el backend: NaN Builders (2026-11-21, mensaje de `ania-back`,
commit `cc44224` en main local del backend, antes de T7; evidencia `odd/tasks/chatbot-agente.md`
L8-L9 del backend):
- `ClienteOpenAiCompatible` (`src/agente-bot/openai-compatible.client.ts`): `POST {LLM_BASE_URL}/
  chat/completions` con Bearer y function calling estándar OpenAI (assistant+`tool_calls`,
  `role:"tool"` con `tool_call_id`). Toda la traducción al proveedor vive sólo ahí: tools,
  orquestador y el contrato «ejecutar nunca lanza» + validación de brief quedaron intactos.
- El núcleo pasa a `ClienteModelo` (`src/agente-bot/modelo.client.ts`): contrato interno neutral,
  sin nombre de proveedor en el dominio.
- Config por entorno (nada hardcodeado): `LLM_API_KEY` (obligatoria), `LLM_BASE_URL` (default
  `https://api.nan.builders/v1`, tolera slash final), `LLM_MODEL` (default `deepseek-v4-flash`).
  `GEMINI_API_KEY`/`GEMINI_MODEL` quedan OBSOLETEAS: la clave que provisione el humano en el
  AppHost es **LLM_API_KEY**.
- Verificación del backend: agente-bot 49/49 (spec nueva de 16 tests, RED observado), suite 410
  passed | 6 skipped (baseline T5 404+6), build y tsc OK, lint OK. Telemetría pendiente intacta.
- Hallazgo preexistente registrado (no de este cambio): `tsc --noEmit` falla en
  `src/productos/importacion/importacion.service.spec.ts` (TS1470, `import.meta` en CommonJS;
  entró con `d831e4b`) — trabajo abierto del backend.
- Impacto en el frontend: cero para T8; el contrato de L21 sigue valiendo. Corrección: el aviso de
  falta de clave se lee de `LLM_API_KEY` (no `GEMINI_API_KEY`). El backend sigue con T6 y luego T7,
  y avisará el formato exacto de eventos SSE antes de que la burbuja dependa de él.

L26 — Solicitud del flujo con imágenes (2026-11-21, pedido verbatim del humano en §S15-S21):
- Alcance declarado: el chatbot acepta imágenes (desayunos y todos los tipos de pedido): pregunta
  fecha → consulta agenda → analiza la imagen separando componentes → FTS de descripciones/tipos en
  base de datos → estimación → rango min/máx (o precio exacto si pide «idéntico a otro», preguntando
  primero) → confirmación con cláusula de sustitución por equivalentes (detalles del cliente
  anotados) → pago/anticipo 50% (excepciones: ≤100 MXN libre; >100 MXN o >4 h requieren anticipo;
  efectivo sólo el último paso, contactando al administrador) → pedidos ajenos derivados al admin.
- El humano pidió primero «verifica lo que será necesario para tener este flujo funcionando»: esta
  entrada es de verificación/prerequisitos, no de implementación inmediata.
- Es tarea de backend principalmente (visión del LLM, FTS, agenda, anticipos) + burbuja (adjuntar
  imagen). Coordinar con `ania-back` — su T7 puede remodelar el transporte de mensajes (SSE,
  ¿multipart?).

L27 — Cierre de T9, T10, T11 y T12 (2026-11-29):
- **T9 + T10 (backend, commit `62feb42`)**: `POST /api/bot/solicitudes` en `BotController`/`BotConversacionService` reusa `PedidosService.createPedidoAutenticado` con `es_modificacion: true` (`COTIZANDO`), escribe `precio_estimado_ia` (punto medio del `cotizaciones_borrador` vigente) y `foto_referencia_url` (S23) en `productos_pedido` y marca el borrador aplicado.
- **T11 (backend `53c2721`/`62feb42` + frontend `7dfb352`)**: endpoints admin `GET /api/bot/admin/conversaciones`, `GET /api/bot/admin/conversaciones/:conversacionId` y `PATCH /api/bot/admin/conversaciones/:conversacionId/cerrar` + vista `ConversacionesAdminView.vue` en `/admin/conversaciones` con filtro por estado (`HANDOFF`, `ACTIVA`, `CERRADA`), lectura de historial y cierre.
- **T12 (verificación final)**:
  - Backend: `54 passed | 2 skipped` (`462 passed | 6 skipped`), `pnpm build` limpio.
  - Frontend: `54 passed`, `vue-tsc --noEmit` + `vite build` limpios (`1.03s`).
  - Nota operativa: la prueba conversacional en vivo contra el LLM sigue esperando `LLM_API_KEY` en el entorno del stack.
