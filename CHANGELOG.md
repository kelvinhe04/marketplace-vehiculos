# Historial de cambios

Todos los cambios importantes del proyecto se registran aquí, con el issue que los originó. El formato sigue [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/).

## [Sin publicar]

### Agregado

- Láminas de la presentación en `docs/1GS242_He_Kelvin_ProyectoFinal.pptx` (5 láminas con guion y minutaje en las notas) y `docs/presentacion.md` actualizado al formato que pide el PDF: diagramas v1 y v2, equipo de agentes, AI Development Log, resultados y demo (#21).
- Un solo modal de confirmación para toda la app: retirar, desactivar usuario, pausar, eliminar y quitar foto ya no usan el cuadro gris del navegador, y el diálogo de rechazo usa el mismo modal; se ven y se comportan igual que "Cerrar sesión" y "Aprobar" (#115).
- Modal de confirmación al aprobar un anuncio en el panel de admin ("¿Aprobar este anuncio?", con "Cancelar" y "Sí, aprobar"), tanto en la pestaña Pendientes como en Anuncios (#113).
- Modal de confirmación al cerrar sesión ("Cancelar" / "Salir"), modal de éxito al cerrarla ("Sesión cerrada" con "Aceptar") y modal de éxito al crear la cuenta ("¡Cuenta creada!" con "Continuar"), accesibles: foco atrapado y Escape o clic fuera solo en los de cerrar sesión (#103, #107).
- Favoritos del comprador: botón de corazón en las tarjetas y en el detalle, página `/favoritos` ("Mis favoritos") y endpoints `GET /api/me/favoritos`, `PUT` y `DELETE /api/me/favoritos/{anuncio_id}`; un visitante que pulsa el corazón va a iniciar sesión y vuelve a la página. Solo para compradores; el corazón es solo el icono, sin fondo (#97, #99).
- En el detalle del anuncio, la foto grande cambia al pasar el mouse por una miniatura, con un fundido suave de medio segundo (#80, #95).
- Barra de desplazamiento con la identidad visual: delgada, de asfalto y amarilla al pasar el mouse (#82).
- Animación de carga: un carro que avanza sobre la línea de calzada y tarjetas de carga con brillo en el catálogo (#83).
- Animación a pantalla completa al cargar la página, una sola vez: un carro cruza la pantalla durante 1,4 s; no vuelve a aparecer al navegar y se omite con `prefers-reduced-motion` (#86, #89).
- Fotos del interior y equipamiento más completo en los anuncios de demo; el detalle muestra las características sin bandas blancas en las fotos (#55, #57).
- Botón con icono de papelera en la barra del comparador para vaciar los vehículos elegidos (#65, #93).
- Arquitectura v2 en `docs/arquitectura/diagrama-v2.png` y `.svg` (#21).
- Pruebas E2E con Playwright (Chromium) de 5 flujos: buscar y filtrar el catálogo, registrar un vendedor y publicar un anuncio que el admin aprueba, comparar 2 vehículos, chat con recomendaciones y chat que bloquea un prompt injection. `npm run e2e` prepara una base aparte (`*_e2e`: migraciones, semilla y reindexación con `LLM_PROVIDER=fake`) y corre los flujos; el CI tiene un job propio que guarda capturas y traces si un flujo falla (#19).
- Interfaz del chat: botón flotante "Abrir asistente" en todas las páginas, panel con la conversación (se conserva al navegar y empieza vacía al recargar), contador de 500 caracteres, citas `[#ID]` como enlaces al detalle, tarjetas de los vehículos recomendados, aviso aparte para los mensajes bloqueados y mensajes de error para 429, 503 y falta de conexión (#18).
- Guardrails del chat contra prompt injection: detector de ataques en español e inglés sobre el mensaje, el historial y los textos de los anuncios (normaliza mayúsculas, tildes, caracteres invisibles, letras de ancho completo, homoglifos y caracteres de etiqueta); limpieza de los textos de anuncio antes de armar el prompt; validación de la salida del LLM (solo citas de anuncios recuperados, sin filtrar el prompt, con resumen sin LLM como alternativa); límite de 10 mensajes por minuto por IP (429) y tope diario opcional de llamadas al LLM (`LLM_MAX_LLAMADAS_DIA`), con `PROXIES_CONFIABLES` para leer la IP real tras un proxy. Tras la revisión de seguridad se cerraron dos bypasses antes del merge: un anuncio cuyos textos forman una frase de ataque solo después de la limpieza, y la evasión del detector con caracteres invisibles y homoglifos; también se endureció la validación de la salida (citas con otro formato) (#17).
- Endpoint público `POST /api/chat` con RAG: extrae filtros del mensaje, recupera hasta 5 anuncios públicos del catálogo ordenados por similitud (pgvector; sin embeddings usa los más recientes), arma el prompt con el historial y responde con los anuncios citados; si el proveedor de LLM falla, responde 503 con un mensaje en español (#16).
- Embeddings del catálogo en pgvector (tabla `anuncio_embeddings`, migración `0006`): se crean al aprobar o reanudar un anuncio y se borran al editarlo, retirarlo o eliminarlo; un fallo del proveedor no impide aprobar. El script `uv run python -m app.scripts.reindexar` indexa en lotes de 100 lo que falta o quedó desactualizado y es repetible (#15).
- Capa de LLM intercambiable con `LLM_PROVIDER`: `gemini`, `ollama`, `groq` y `fake` (determinista y sin red, para pruebas y CI). Errores propios (`LLMNoConfigurado`, `LLMCuotaAgotada`, `LLMNoDisponible`), sin reintentos y sin exponer las claves de API en logs ni mensajes; embeddings de 768 dimensiones (#14).
- Fotos reales en los datos semilla: 24 fotos de Wikimedia Commons con licencia libre (CC BY, CC BY-SA o CC0), redimensionadas a 900 px, con sus créditos en `backend/app/seed/fotos/CREDITOS.md`, en lugar de ilustraciones. El script `uv run python -m app.scripts.seed` carga 5 usuarios de demo y 30 anuncios y se puede repetir sin duplicar datos (#13).
- Panel administrativo en `/admin` con las pestañas Pendientes, Anuncios, Usuarios y Resumen: aprobar, rechazar (con motivo) y retirar anuncios, y activar o desactivar usuarios. Endpoints `/api/admin/...` solo para el rol admin (#12).
- Perfil público del vendedor (`/vendedores/{id}`) y "Mis anuncios" (`/mis-anuncios`) con el estado de cada anuncio, el motivo del rechazo y las acciones según el estado (ver, editar, pausar, reanudar y eliminar) (#11).
- Comparador de hasta 3 vehículos: `GET /api/anuncios/comparar`, botón "Comparar" en las tarjetas y el detalle, barra "Comparar (n)" con la selección guardada en el navegador y página `/comparar` con la tabla lado a lado (#10).
- Registro, login y `/me` con JWT, roles comprador / vendedor / admin, rutas protegidas por rol en el frontend y mensajes de validación en español (#6).
- Specs del sistema: modelo de datos, reglas de negocio, contrato de API y criterios de aceptación (#5).
- CI con GitHub Actions: lint, migraciones y pruebas del backend con PostgreSQL + pgvector; lint, pruebas y build del frontend (#4).
- Estructura del frontend: React + Vite + TypeScript, Tailwind, React Router, layout, componentes base y cliente HTTP (#3).
- Estructura del backend: FastAPI, SQLAlchemy, Alembic, pgvector y pruebas con base de datos aparte (#2).
- Configuración del repositorio: `CLAUDE.md`, equipo de 5 agentes en `.claude/agents/`, bloqueo del merge para los agentes, Playwright MCP, plantillas de issue y PR, base de datos de desarrollo con Docker y specs base (`outcome`, `architecture`, `agents`, `ai-log`) (#1).

### Cambiado

- La presentación pasa de `docs/presentacion.pptx` a `docs/1GS242_He_Kelvin_ProyectoFinal.pptx` (grupo, apellido, nombre y trabajo, como los demás archivos de entrega); se actualizan sus referencias en `docs/presentacion.md`, el CHANGELOG y el AI log (#136).
- `specs/architecture.md`: se documenta la versión 2 (final) de la arquitectura, con lo que cambió respecto a la v1, las capas y el flujo del chat; el README ya no dice que el director hace el merge, sino el orquestador con el CI en verde; las cifras de las láminas 3 y 5 y de `docs/presentacion.md` quedan al día (#21).
- Arquitectura v2 y presentación al día: el chatbot RAG dentro del backend, el LLM Google Gemini (`gemini-3.5-flash-lite`, embeddings `gemini-embedding-001`), lámina 1 rediseñada con tarjetas, el cambio del LLM en la lista de la lámina 2 y las cifras de la lámina 3 (122 commits, 48 del orquestador) (#133).
- La lámina 2 explica el cambio del chatbot en palabras sencillas (#129).
- La lámina 4 muestra las tres columnas del AI log con etiquetas claras ("Pedí", "La IA generó" y "Decidí yo") (#127).
- La lámina 2 lista solo cambios reales de la arquitectura (fotos en disco local, chat como servicio del backend y favoritos) y la lámina 4 quita una frase sobre un solo agente (#125).
- Ajustes a las láminas y al diagrama v2: el diagrama v2 ya no incluye la franja de cómo se construyó (el equipo de agentes va en la lámina 3), la lámina 2 cuenta qué cambió de la v1 a la v2, la lámina 4 explica qué es el AI log, la lámina 5 no lleva capturas y la demo se reduce al catálogo y al chat (#123).
- El AI log queda completo: las 22 filas que decían `_pendiente_` tienen su columna "Qué corregí o decidí yo", escrita con lo que consta en los PRs, las revisiones y las specs (#121).
- La documentación refleja que no se despliega ni se usa Cloudinary: el diagrama v2, el README y `specs/architecture.md` indican que la demo corre en local, con las fotos en disco (`backend/uploads/`). El soporte opcional de Cloudinary sigue en el código sin usarse (#117).
- Los mensajes del chat tienen más separación: más espacio entre mensajes y más aire entre la respuesta y las tarjetas de vehículos (#109). Las respuestas llevan saltos de línea (cada vehículo en su propia línea, por la regla 8 del prompt) y la pantalla oculta las citas `[#id]`, que la API sigue exigiendo y validando (#111).
- Todas las fotos de vehículos llenan un recuadro 16:9 (`object-cover`), con la misma altura y las esquinas redondeadas iguales en el catálogo, el detalle, el comparador, Mis anuncios, el panel admin y el chat; se recorta un poco el vehículo cuando la proporción de la foto es otra (#71, #73, #75, #78).
- El modelo de chat de Gemini por defecto es `gemini-3.5-flash-lite` (500 solicitudes por día y 15 por minuto en el plan gratis): `gemini-2.5-flash` responde 404 con claves nuevas. Se recomienda `LLM_MAX_LLAMADAS_DIA=400` (#67).
- Favicon más legible: fondo amarillo de señal con el carro grande en trazo grueso color asfalto (#91).
- Las tarjetas del catálogo tienen fotos de la misma altura y el botón "Comparar" es más discreto (#61).
- Los guardrails del chat incorporan el seguimiento de la revisión de seguridad de #17 (#56).
- Ajustes de interfaz: las fotos se ven con el vehículo completo y sin marco ni bandas (catálogo y detalle), se quitaron los subrayados y las líneas de calzada del encabezado y de las fotos, y el catálogo tiene una portada con filtros compactos y tarjetas con foto grande (#41, #43, #47).
- El bloqueo del merge para los agentes cubre Bash, PowerShell, `gh api` y el `push` a `main`; la protección de `main` también aplica al administrador (#1).

### Corregido

- Chat: al llegar la respuesta del asistente, la lista deja arriba el último mensaje del usuario en vez de saltar a las tarjetas del final; mientras espera sigue mostrando el final (#131).
- La selección para comparar se vacía al cerrar la sesión (con "Salir" o porque el token venció) y ya no pasa a la siguiente cuenta que inicie sesión en ese navegador (#105).
- En el comparador, las columnas de los vehículos tienen el mismo ancho y las fotos el mismo tamaño (#101).
- El asistente responde en texto plano: ya no aparecen asteriscos de Markdown en las respuestas (#63).
- El aviso "Solo puedes comparar hasta 3 vehículos." ya no tapa el texto de la tarjeta: es un globo que se oculta solo (#65).
