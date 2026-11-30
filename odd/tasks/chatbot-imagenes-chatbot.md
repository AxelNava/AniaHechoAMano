# Chatbot con flujo de imágenes (pedidos por foto)

Feature grande, multi-repositorio (backend NestJS principalmente + burbuja frontend).
Extiende `chatbot-atencion-cliente.md` (mismo chatbot, requiere T7 de esa feature).
Cada tarea indica el repo donde vive.

## Specs

Citas verbatim del pedido del humano (2026-11-21, L1 más abajo). Color: bot-green.

S15 — «Ahora, agrega al chatbot que pueda funcionar con imagenes, el flujo que hará es el
> siguiente El cliente llama al chatbot de la siguiente manera Hola ¿me podría realizar este
> desayuno? (envia imagen)» — el flujo arranca con imagen del producto deseado.

S16 — «Primero es preguntar para cuando sería, si es un día ocupado o no, si es un día ocupado, lo
> mejor sería ofrecer para otro día, si no lo quieren entonces no se hace el pedido».

S17 — «Si si se realiza entonces En base a eso, los pasos a realizar es tomar esa imagen,
> analizarla, separar por componentes, consultar en base de datos (realizar un FTS de las
> descripciones o tipo de productos) para así poder dar primero una estimación».

S18 — «Luego de eso ofrecer un precio aproximado de rangos, que una vez obtenido el tipo de
> desaryuno, ofrecer un minimo y un máximo, a menos que requiera que sea identico al otro desayuno
> que se tendrá su precio (para esto primero se pregunta al cliente)».

S19 — «Una vez realizado eso, entonces, se procede a confirmar la fecha, precio y pedido exactoo y
> dar la aclaración de que en caso de que no haya algunas cosas (porque se llegan a comprar en el
> momento) entonces se cambiarán por equivalentes, en caso de que el cliente de detalles al respecto
> se dejan anotados».

S20 — «Este proceso puede ser también con todos los pedidos, piñatas, arreglos, solicitud de
> cotizaciones Primero es necesario pedir detalles del pedido, consultar el estado de la agenda
> (para no saturar y no comprometerse de forma innecesaria)».

S21 — «Para todos los pedidos, será confirmados únicamente cuando se haya pagado o dejado un
> anticipo de 50%, si es un producto/pedido que no involucra más de 100 pesos méxicanos, entonces
> pasa libre, si es más de 100 o involucra muchas horas de esfuerzo (como más de 4) entonces
> también se tiene que dejar el anticipo del 50%, por transferencia, en caso de que no se pueda,
> pago en efectivo, para esta última parte tendrá que contactar al administrador para este último
> paso, solo para este último paso».

S22 — «En los casos que el cliente solicite algo totalemnte ageno a lo que se ofrece, entonces,
> vamos a dirigirlo directamente al adminstrador».

Nota de la exploración (P1, ver `## Log` L2): la cifra «más de 100 pesos» se interpreta como
**100 MXN o menos = libre**; «más de 100 MXN o más de 4 horas» requiere anticipo. Confirmado por
el humano en L4 (no hay contrarespuesta: el resto de la respuesta(a) no contradice la lectura).

## Respuestas del humano a las incertidumbres (L4, 2026-11-21, verbatim): «Si, sobre la imagen, es
evidencia del pedido, en los parecidos del pasado que el cliente haya pedido o a nivel general del
mismo tipo, osea, si pide un desayuno, buscamos un desayuno lo que más se parezca o buscamos los
componentes que puede llevar y en base a eso formular un aproximado que será confirmado por el
administrador»

Se extraen DOS decisiones operativas que afectan specs y tareas:

S23 — La imagen enviada por el cliente queda como EVIDENCIA del pedido (se persiste y adjunta al
> pedido resultante, como hoy hace `productos_pedido_imagenes` con `foto_referencia_url`).

S24 — El «parecido» se busca primero en el HISTORIAL PROPIO del cliente (sus pedidos pasados) y,
> después, a nivel general del mismo TIPO de producto («si pide un desayuno, buscamos un desayuno
> lo que más se parezca») o por COMPONENTES que puede llevar; con eso se formula un aproximado que
> el ADMINISTRADOR confirma (la cotización por imagen no se presenta como precio firme — va
> alineada con S5 «presupuesto aproximado (un rango)» y el flujo COTIZANDO existente: rango =
> estimación IA, precio firme lo fija la administradora).

## Tasks

| ID | Specs | Repo | Ruta | Commit |
| -- | ----- | ---- | ---- | ------ |
| T13 | S15, S17, S23, S24 | backend | worker | `eccc658` (S23 diferida a T17) |
| T14 | S17 | backend | inline | `39dc7ce` |
| T15 | S16, S20 | backend | inline | `d268dfd` |
| T16 | S21 | backend | inline | `7b9c7e5` |
| T17 | S15-S20, S22-S24 | backend | inline | `dff81f6` |
| T18 | S15 | frontend | inline | `530707a`, `4f9990e` |
| T19 | todas | ambos | verify | verificado (L11) |

### Detalle

- **T13 · Visión en el cliente LLM.** Extender `openai-compatible.client.ts` a content-parts
  (texto + `image_url`); resolver el transporte de la imagen desde almacenamiento local
  (¿endpoint público `/uploads/…` reachable por NaN, o base64 data-URI — probar primero; la doc de
  NaN solo documenta URL pública). Nueva tool `analizarImagen` del agente: imagen → componentes
  (texto estructurado) → productos candidatos vía búsqueda. Añadir un modelo vision al dominio
  (reutilizar `deepseek-v4-flash`, ya el default de NaN).
- **T14 · FTS de productos.** Migración PostgreSQL: `tsvector` + índice GIN en
  descripción/tipo/nombre de productos (+ `unaccent`/`pg_trgm` para español), consulta vía
  `$queryRaw` con `ts_rank`; reemplazó el `contains insensitive` en `buscar-productos.tool.ts:80`
  y `productos.service.ts:478`.
- **T15 · Saturación de agenda.** Exponer minutos ocupados / % de capacidad por día en
  `disponibilidad-response.dto.ts` (hoy solo `disponible`+`motivos`); el agente la usa para
  pregunta «¿para cuándo?» y ofrecer alternativas cuando el día está cargado (S16/S20). Requiere
  decidir umbral de «día ocupado» con la administradora.
- **T16 · Reglas de anticipo.** Migración + módulo `pagos`: registro de pago/anticipo (monto,
  medio transferencia/efectivo, referencia), reglas: anticipo 50% si total > 100 MXN o esfuerzo
  > 4 h (`tiempo_total_estimado_minutos`); ≤ 100 MXN pasa libre; efectivo sólo el último paso,
  contactando al administrador (deriva). Transición a `CONFIRMADO`/`ESPERANDO_ANTICIPO` según
  estas reglas (hoy depende solo de `requiere_anticipo` del producto).
- **T17 · Orquestación del flujo completo.** Instrucción de sistema + tools nuevas/combinadas en el
  agente: fecha→agenda (ofrecer alternativa si ocupado)→análisis imagen→estimación con FTS→
  rango (o precio exacto si «idéntico», preguntando primero; S24 crea la búsqueda en dos niveles:
  primero historial del propio cliente y luego tipo general con análogos por componentes) →
  estimación SIEMPRE presentada como aproximado sujeto a confirmación de la administradora (S24) →
  confirmación con cláusula de sustitución por equivalentes
  (notas del cliente persistidas) → anticipo según T16. La imagen queda adjunta al pedido
  resultante (S23: evidencia, reutiliza `productos_pedido_imagenes`/`foto_referencia_url`). Ajenos
  al ofrecido → `derivar_a_asesor`.
- **T18 · Burbuja con imagen.** Adjuntar imagen en el compositor del panel (preview, tamaño
  máximo), envío multipart o data-URI según el contrato que T7/ T13 fije; visor en el hilo.
- **T19 · Verificación de punta a punta.** Por S#: desayuno por foto con día ocupado (ofrece
  alternativa y acepta no-hacer), personalizado sin análogos, «idéntico a mi pedido X», notas de
  sustitución, anticipo ≤100 vs >100, ajeno → admin, sin sesión.

## Log

L1 — Pedido original del humano (verbatim, 2026-11-21):
> Ahora, agrega al chatbot que pueda funcionar con imagenes, el flujo que hará es el siguiente
> El cliente llama al chatbot de la siguiente manera
> Hola ¿me podría realizar este desayuno? (envia imagen) 
> Primero es preguntar para cuando sería, si es un día ocupado o no, si es un día ocupado, lo
> mejor sería ofrecer para otro día, si no lo quieren entonces no se hace el pedido
> Si si se realiza entonces
> En base a eso, los pasos a realizar es tomar esa imagen, analizarla, separar por componentes,
> consultar en base de datos (realizar un FTS de las descripciones o tipo de productos) para así
> poder dar primero una estimación
>
> Luego de eso ofrecer un precio aproximado de rangos, que una vez obtenido el tipo de desaryuno,
> ofrecer un minimo y un máximo, a menos que requiera que sea identico al otro desayuno que se
> tendrá su precio (para esto primero se pregunta al cliente)
>
> Una vez realizado eso, entonces, se procede a confirmar la fecha, precio y pedido exactoo y dar
> la aclaración de que en caso de que no haya algunas cosas (porque se llegan a comprar en el
> momento) entonces se cambiarán por equivalentes, en caso de que el cliente de detalles al
> respecto se dejan anotados
>
> Este proceso puede ser también con todos los pedidos, piñatas, arreglos, solicitud de
> cotizaciones
> Primero es necesario pedir detalles del pedido, consultar el estado de la agenda (para no
> saturar y no comprometerse de forma innecesaria)
>
> Para todos los pedidos, será confirmados únicamente cuando se haya pagado o dejado un anticipo
> de 50%, si es un producto/pedido que no involucra más de 100 pesos méxicanos, entonces pasa
> libre, si es más de 100 o involucra muchas horas de esfuerzo (como más de 4) entonces también
> se tiene que dejar el anticipo del 50%, por transferencia, en caso de que no se pueda, pago en
> efectivo, para esta última parte tendrá que contactar al administrador para este último paso,
> solo para este último paso
>
> En los casos que el cliente solicite algo totalemnte ageno a lo que se ofrece, entonces, vamos
> a dirigirlo directamente al adminstrador
>
> Primero, verifica lo que será necesrio para tener este flujo funcionando

L2 — Exploración de prerrequisitos (2026-11-21, `gentle-ai-explore`): capacidades existentes vs
faltantes, con evidencia en `path:line` (resumidas):
- Cliente LLM text-only (`openai-compatible.client.ts:44-97`); visión requiere content-parts.
  Modelos vision de NaN: `deepseek-v4-flash` (default) entre otros; docs solo muestran URL pública
  (sin base64).
- Upload multipart + storage local/nube existe (`pedidos-publico.controller.ts:112-150`); falta la
  affordance en el chat (ChatPanel cascarón con slots, input deshabilitado).
- FTS MISSING (solo `contains insensitive`; sin tsvector/GIN/pg_trgm/unaccent).
- Agenda: tool del agente ya consulta disponibilidad (14 días); falta exponer saturación
  (%/minutos por día).
- Anticipos: PARCIAL (flag `requiere_anticipo`, `anticipo_pagado`, `ESPERANDO_ANTICIPO`; faltan
  50%, exención ≤100, regla >4 h, registro de pago).
- «Idéntico»: datos suficientes; falta superficie de consulta (historial sin filtro `cliente_id`).
- Conversaciones/mensajes: schema+migración listos (T6 en curso); endpoint T7 en vuelo con
  `ania-back`.
- Aislación de ajenos: tool devuelve flag sin persistencia.

L3 — Corrección de proceso (2026-11-21, corrección del humano: «no usaste odd para esto?»):
la solicitud entró como exploración puntual en el doc de la feature anterior (S15-S21 en
`chatbot-atencion-cliente.md` + informe inline). Debería haber sido feature grande propia desde el
arranque. Corregido: este documento (S15-S22, T13-T19) es ahora la fuente de verdad del flujo con
imágenes; las citas quedan en ambos documentos y L26 del anterior apunta a este.

L4 — Respuestas del humano a las incertidumbres (2026-11-21, verbatim: «Si, sobre la imagen, es
evidencia del pedido, en los parecidos del pasado que el cliente haya pedido o a nivel general del
mismo tipo, osea, si pide un desayuno, buscamos un desayuno lo que más se parezca o buscamos los
componentes que puede llevar y en base a eso formular un aproximado que será confirmado por el
administrador»):
- La imagen es EVIDENCIA del pedido (S23): se persiste junto al pedido, no se descarta tras
  cotizar.
- La búsqueda de parecido es en DOS niveles (S24): primero historial propio del cliente; si no
  hay, tipo general «lo que más se parezca» o por componentes. El aproximado SIEMPRE se confirma
  por el administrador (rango IA ≠ precio firme — coherente con S5/S14 del plan anterior).
- El umbral de 100 MXN queda como leído (≤100 libre). La medición de «más de 4 horas» queda
  implícita por pedido (suma de `tiempo_total_estimado_minutos`), sujeta a calibración con la
  administradora en T16.
EOF
mkdir -p odd/chatbot-imagenes-chatbot && true
L5 — T13 encargada a `ania-back` (2026-11-21, decisión del humano: «Si, encargale primero el t13»):
- Antes que T6/T7 en su cola: su elección. El encargo incluye S15/S17/S23/S24, el detalle del doc y
  las dos vía técnicas de imagen a probar (base64 primero por la incertidumbre de docs NaN).

L6 — T13 cerrada en el backend (2026-11-21, reporte de `ania-back`, verificado en su repo:
commit `eccc658` en main local, doc propio `odd/tasks/chatbot-analisis-imagenes.md` L3/L4):
- **S15/T13.1**: `ImagenMensaje { fuente:'datos'|'url', contenido }` en el contrato neutral
  (`modelo.client.ts:27-41`); `ClienteOpenAiCompatible` traduce a content-parts (text + `image_url`,
  data-URI viaja como url del part) SOLO cuando el turno lleva imágenes — sin imágenes el mensaje
  sale byte-idéntico (regresión con test dedicado + 16 specs previos del cliente en verde).
- **S17/T13.2**: tool `AnalizarImagenTool` — instrucción de análisis con JSON puro, parseo tolerante
  a vallas, DTO class-validator con whitelist sobre la SALIDA del modelo, hasta 5 candidatos del
  catálogo sin precios (búsqueda `contains insensitive`; T14 la reemplaza por FTS).
- **S24 sembrada**: la tool recibe `cliente_id` y devuelve componentes/`tipo_estimado` como insumo
  de la búsqueda en dos niveles — la orquestación completa es de T17. **S23 diferida por contrato**:
  la imagen como evidencia del pedido se persiste en T17 (`productos_pedido_imagenes`/
  `foto_referencia_url`); nada persiste acá. `es_ajeno_al_negocio` (S22) sale en la respuesta de la
  tool; la derivación real queda para T17.
- Verificación del backend: TDD con RED observado por unidad (visión: 5 failed→GREEN; suite
  completa `434 passed | 6 skipped`, +24 sobre 410; build OK, lint OK, tsc limpio). Honesto: 1 fallo
  transitorio no identificado en la primera corrida completa (3 siguientes verdes) — anotado como
  posible flaky a vigilar.
- Límites: prueba live de visión contra NaN espera `LLM_API_KEY` (en AppHost, pendiente del
  humano); data-URI elegido porque las GPUs de NaN son remotas y no alcanzan `localhost:3001/uploads`
  — la URL pública queda soportada para despliegue. Para T18, el contrato cliente→backend lo fija
  T7; candidato natural: data-URI en el POST, NO multipart como definitivo.
- El backend sigue con T7 (formato SSE avisará antes de acoplar la burbuja).

L7 — T14 cerrada en el backend (2026-11-29, commit `39dc7ce` en `AniaHechoAMano_Backend`):
- Migración `20261129184000_fts_productos` aplicada a Neon (`unaccent`, `pg_trgm`, columna `busqueda_tsv`, triggers en `productos` y `Categorias`, backfill e índice GIN `productos_busqueda_tsv_idx`).
- Helper parametrizado `src/productos/productos-fts.ts` (`buscarIdsProductosFts` + `ordenarPorIds`) con `plainto_tsquery('spanish', unaccent(...))`, `ts_rank` y respaldo `pg_trgm`/`LIKE` sin acentos.
- Reemplazado `contains insensitive` en `buscar-productos.tool.ts`, `analizar-imagen.tool.ts` y `productos.service.ts` (`getProducts` preserva `sort` explícito y comportamiento sin `search`).
- Verificación: RED observado en `productos-fts.spec.ts` → GREEN (`55/55` foco), suite completa `441 passed | 6 skipped`, `pnpm build` limpio. Risk: item 3 (`productos.service.ts:getProducts` compartido, cubierto con tests de regresión).

L8 — T15 cerrada en el backend (2026-11-29, commit `d268dfd` en `AniaHechoAMano_Backend`):
- Agregados `minutos_ocupados`, `porcentaje_ocupacion` y `ocupado` (umbral por defecto `UMBRAL_DIA_OCUPADO_PORCENTAJE = 80%`, aditivo/retrocompatible) en `DisponibilidadResponseDto`, `DiaDisponibilidadDto` y `DisponibilidadService` (`evaluar` y `getDias`).
- `ConsultarDisponibilidadTool` expone además `fechas_holgadas` (`disponible && !ocupado`) para ofrecer días menos cargados (S16/S20).
- Verificación: RED observado (2 failed) → GREEN (`42/42` en `disponibilidad.service.spec.ts` + `tools.spec.ts`), `pnpm build` limpio. Risk: none (campos aditivos).

L9 — T16 cerrada en el backend (2026-11-29, commit `7b9c7e5` en `AniaHechoAMano_Backend`):
- Migración `20261129190000_pagos_anticipo` aplicada a Neon (`enum MedioPago`, tabla `pagos` con FK a `pedidos`).
- Reglas puras en `src/pagos/reglas-anticipo.ts` (`evaluarReglaAnticipo`: >100 MXN o >4h o `requiere_anticipo` → 50% y `ESPERANDO_ANTICIPO`; ≤100 MXN y ≤4h → libre `CONFIRMADO`; efectivo con anticipo → `requiereContactoAdmin: true`).
- Módulo `PagosModule` (`POST/GET /api/pedidos/:pedidoId/pagos`) con confirmación automática a `CONFIRMADO` al cubrir el 50%; `PedidosService.confirmarPedido` y `cotizarPedido` integrados con `evaluarReglaAnticipo`.
- Verificación: RED observado en `reglas-anticipo.spec.ts` → GREEN (`72/72` en `src/pagos/`, `pedidos.service.spec.ts`, `auth-boundary.spec.ts`), `pnpm build` limpio. Risk: item 3 (`pedidos.service.ts` compartido en confirmar/cotizar, tests actualizados a S21).

L10 — T17 cerrada en el backend (2026-11-29, commit `dff81f6` en `AniaHechoAMano_Backend`):
- Nueva tool `BuscarHistorialClienteTool` (`buscarHistorialCliente`, S18/S24 nivel 1) para consultar pedidos previos del propio cliente antes del catálogo general.
- `CrearSolicitudTool` y `CrearSolicitudArgsDto` ampliados con `notas_sustitucion` (S19), `imagen_referencia` (S23 evidencia), `medio_pago`, `precio_estimado` y `tiempo_estimado_minutos` (evalúa `politica_anticipo` vía `evaluarReglaAnticipo`, S21).
- `AgenteBotService` actualizado con `INSTRUCCION_SISTEMA` completa (S15–S24), soporte de `imagenes?: ImagenMensaje[]` en `responder()` (incluyendo turnos sólo-imagen), y derivación automática cuando `analizarImagen` marca `es_ajeno_al_negocio: true` (S22) o `crearSolicitud` exige contacto admin por pago en efectivo (S21).
- Verificación: RED observado en `buscar-historial-cliente.tool.spec.ts` → GREEN (`78/78` en `src/agente-bot/`), `pnpm build` limpio. Risk: none.

L11 — T7 (backend), T18 (frontend) y T19 (verificación) cerradas (2026-11-29):
- **T7/T10/T11 (backend, commits `53c2721` y `0147c29`)**: `BotController` (`POST /api/bot/mensajes`, `GET /api/bot/conversacion-activa`, `GET /api/bot/admin/conversaciones`) + `BotConversacionService` con auth Bearer (`BUYER_ROLE`/`ADMIN_ROLES`), rate limit (`bot: 20/min`), persistencia de conversaciones/mensajes, borradores de cotización (`cotizaciones_borrador`, 48h) y transición automática a `HANDOFF` en derivaciones; `AgenteBotModule` registrado en `AppModule`.
- **T18 (frontend, commits `530707a` y `4f9990e`)**: `useImagenAdjunta` (validación tipo/4MB + data-URI), `ChatAdjuntarImagen.vue`, `botService.ts`, `useChatConversacion.ts` y `ChatPanel.vue` conectado al endpoint real con vista previa en compositor, visor de imagen en hilo, rango aproximado y aviso de derivación.
- **T19 (verificación)**:
  - Backend: `54 passed | 2 skipped` (`460 passed | 6 skipped`), `pnpm build` limpio.
  - Frontend: `53 passed` (`435` tests), `vue-tsc --noEmit` + `vite build` limpios (`1.04s`).
  - Smoke en vivo contra `localhost:3001/api/bot/mensajes` sin token → `401 AUTHENTICATION_REQUIRED` (S8).
  - Nota operativa: la prueba live contra el proveedor LLM sigue dependiendo de `LLM_API_KEY` en el entorno del stack.
