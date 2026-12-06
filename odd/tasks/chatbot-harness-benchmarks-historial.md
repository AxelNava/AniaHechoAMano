# Feature: Chatbot Harness, Image/Performance Benchmarks, Per-Order History & E2E

Track: Large (spans `AniaHechoAManoBackend` and `AniaHechoAMano`; multiple deliverables across benchmarks, agent harness, chat history UX/API, and E2E).

## Specs

- **S1 (Versioned benchmark dataset & folder)**: "vamos a crear una carpeta con estos, que serán versionados, para que lo tomes en cuenta y así poder ir haciendo todo el testing correctamente, dime como se llama la carpeta par que pueda poner ahí las imagenes"
- **S2 (Performance & accuracy benchmarks)**: "para poder ver las mejoras hagamos benchmarks de rendimiento y de objetivo, es decir, dada una imagen, el agente responda correctamente, para ver que el 'entrenamiento' esté funcionando bien y la identificación de los objetos en una imagen del cliente esté bien"
- **S3 (Reinforced agent harness for order classification & pricing)**: "vamos a reforzar el harness que tenemos ahora mismo... Lo que quiero será un agente que catalogue el pedido del cliente, y haga todo el consumo de precios, etc, con tal de poder realizar obtener los mejores resultados a su petición"
- **S4 (Per-order chat history + 'Nuevo pedido' flow)**: "prepara el chat para poder tener un historial de chats, que sea por pedido, que en el mismo chat se pueda dar la opción de 'nuevo pedido' o que se de la opción de crear nuevo pedido cuando el cliente esté pidiendo algo nuevo, para así tener el contexto limpio y atender mejor al cliente"
- **S5 (Chatbot E2E tests)**: "Prepara también tests e2e para ir probando ya con mensajes y todo"

## Tasks

- [x] **T1** (S1, S2) — Create versioned benchmark folder (`AniaHechoAManoBackend/benchmarks/agente-bot/images/`), seed dataset (`dataset.json`), and runnable accuracy + latency benchmark harness (`route: inline`, `commit: pending`)
- [x] **T2** (S2, S3) — Run baseline benchmark, identify classification/tool-use/pricing gaps, and reinforce the agent harness (`analizarImagen`, prompt/tooling, new-order intent signal) (`route: inline`, `commit: pending`)
- [x] **T3** (S4) — Backend per-order chat history endpoints (`GET /api/bot/conversaciones`, `GET /api/bot/conversaciones/:id`, `POST /api/bot/conversaciones/nueva`) + unit tests (`route: inline`, `commit: pending`)
- [x] **T4** (S4) — Frontend chat history selector per order + "Nuevo pedido" button & contextual suggestion inside `ChatPanel` + unit tests (`route: inline`, `commit: pending`)
- [x] **T5** (S5) — Real E2E tests for chatbot messaging, image analysis, per-order history switching, and "Nuevo pedido" clean context (`route: inline`, `commit: pending`)

## Log

- **L1** (2026-12-05): "Bien, ya funcionó bien, ahora vamos a construir un harness para que el agente pueda realizar solamente el procesamiento de la clasificación y todo esto, o mejor dicho, vamos a reforzar el harness que tenemos ahora mismo, para poder ver las mejoras hagamos benchmarks de rendimiento y de objetivo, es decir, dada una imagen, el agente responda correctamente, para ver que el \"entrenamiento\" esté funcionando bien y la identificación de los objetos en una imagen del cliente esté bien\nLo que quiero será un agente que catalogue el pedido del cliente, y haga todo el consumo de precios, etc, con tal de poder realizar obtener los mejores resultados a su petición\nPrepara también tests e2e para ir probando ya con mensajes y todo, y prepara el chat para poder tener un historial de chats, que sea por pedido, que en el mismo chat se pueda dar la opción de \"nuevo pedido\" o que se de la opción de crear nuevo pedido cuando el cliente esté pidiendo algo nuevo, para así tener el contexto limpio y atender mejor al cliente"
- **L2** (2026-12-05): "si, arrancahmos con un dataset ya existentes, como los que ahora hay son de prueba y no reales, vamos a crear una carpeta con estos, que serán versionados, para que lo tomes en cuenta y así poder ir haciendo todo el testing correctamente, dime como se llama la carpeta par que pueda poner ahí las imagenes"
