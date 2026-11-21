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
**100 MXN o menos = libre**; «más de 100 MXN o más de 4 horas» requiere anticipo. Confirmar humo
al planificar T16.

## Tasks

| ID | Specs | Repo | Ruta | Commit |
| -- | ----- | ---- | ---- | ------ |
| T13 | S15, S17 | backend | worker | — |
| T14 | S17 | backend | inline | — |
| T15 | S16, S20 | backend | inline | — |
| T16 | S21 | backend | worker | — |
| T17 | S15-S20, S22 | backend | inline | — |
| T18 | S15 | frontend | inline | — |
| T19 | todas | ambos | verify | — |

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
  rango (o precio exacto si «idéntico», preguntando primero; necesita tool de historial del
  cliente con filtro `cliente_id`) → confirmación con cláusula de sustitución por equivalentes
  (notas del cliente persistidas) → anticipo según T16. Ajenos al ofrecido → `derivar_a_asesor`.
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
EOF
mkdir -p odd/chatbot-imagenes-chatbot && true