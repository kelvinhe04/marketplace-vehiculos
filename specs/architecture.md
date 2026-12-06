# Spec — Arquitectura

## Versión 1 (original, entregada en la Fase 2)

![Diagrama de arquitectura v1](../docs/arquitectura/diagrama-v1.png)

Fuente editable: `docs/arquitectura/diagrama-v1.svg`.

### Capas

| Capa | Componentes | Tecnología |
|---|---|---|
| Usuarios | Comprador (busca, filtra, compara), vendedor (publica, gestiona), administrador (modera) | Navegador web |
| Frontend web | Catálogo y filtros, comparador, publicar / editar anuncio, perfil de vendedor y chat, panel administrativo | React + Vite |
| Backend API REST | Auth y roles (JWT), servicio de anuncios, búsqueda y comparación, perfiles y publicaciones, servicio de chatbot | FastAPI (Python) |
| Datos y almacenamiento | Usuarios, anuncios y fotos; embeddings de los anuncios; archivos de imagen | PostgreSQL + pgvector; disco local (`backend/uploads/`) |
| Capa de IA | Chatbot RAG, guardrails contra prompt injection, embeddings del catálogo, proveedor de LLM intercambiable | Gemini API, Ollama (local) o Groq |

### Flujos principales

- **Frontend → Backend:** HTTPS / REST con JSON. El token JWT va en el encabezado `Authorization: Bearer`.
- **Backend → PostgreSQL:** SQL con SQLAlchemy.
- **Chatbot → pgvector:** búsqueda por similitud de los embeddings de los anuncios aprobados.
- **Chatbot → LLM:** el backend arma el prompt con los anuncios recuperados y llama al proveedor configurado en `LLM_PROVIDER`.
- **Backend → Almacén de imágenes:** las fotos de los anuncios.

### Decisiones

| Decisión | Motivo |
|---|---|
| Un solo backend (monolito modular) | Proyecto individual de dos semanas; la separación es por módulos (`routers/`, `services/`), no por servicios desplegados aparte |
| pgvector dentro de PostgreSQL | Evita una base vectorial aparte: los anuncios y sus embeddings viven en la misma base |
| LLM intercambiable con `LLM_PROVIDER` | Desarrollar con Ollama sin gastar el cupo gratis de Gemini (20 peticiones de chat por día) y presentar con Gemini |
| Embeddings siempre con el mismo modelo | Los vectores de modelos distintos no se pueden comparar; cambiar de modelo obliga a reindexar |
| Almacenamiento local de fotos si no hay `CLOUDINARY_URL` | La demo no usa Cloudinary: las fotos se guardan en disco. El soporte de Cloudinary sigue en el código como opción, sin usarse |

### Entornos

| Entorno | Base de datos | Backend | Frontend | LLM |
|---|---|---|---|---|
| Desarrollo | PostgreSQL + pgvector en Docker (`docker compose up -d db`, puerto 5434) | `uvicorn` local | `vite` local | Ollama |
| Pruebas y CI | PostgreSQL + pgvector (Docker local o servicio de GitHub Actions) | pytest | Vitest | Proveedor `fake` |
| Demo (local) | PostgreSQL + pgvector en Docker | `uvicorn` local | `vite` local | Gemini |

El backend debe ejecutarse con un solo worker de `uvicorn`: el límite de peticiones por IP y el tope diario de llamadas al LLM del chat (RN-84 y RN-91) viven en la memoria de cada proceso, y con varios workers el límite real se multiplicaría. No se usa un almacén compartido (como Redis) porque la demo corre en una sola instancia.

## Versión 2 (final)

![Diagrama de arquitectura v2](../docs/arquitectura/diagrama-v2.png)

Fuente editable: `docs/arquitectura/diagrama-v2.svg`.

### Qué cambió de la v1 a la v2

| Cambio | Detalle |
|---|---|
| Fotos en disco local | Las fotos pasan de un servicio externo (S3 o Cloudinary) al disco local (`backend/uploads/`). El soporte de Cloudinary sigue en el código como opción, sin usarse |
| El chatbot es parte del backend | Deja de ser un bloque aparte: es un módulo del backend (`services/chat/`), no un servicio desplegado por separado. El diagrama muestra sus pasos: guardrails de entrada (anti prompt injection), recuperación (filtros y similitud con pgvector), prompt de catálogo (solo anuncios aprobados) y validación de la salida (solo citas `[#ID]` de anuncios recuperados) |
| LLM: Google Gemini | La demo usa Gemini (`gemini-3.5-flash-lite` para el chat y `gemini-embedding-001` para los embeddings de 768 dimensiones). El código conserva `LLM_PROVIDER` (`gemini`, `ollama`, `groq` o `fake`), pero el diagrama muestra solo el que se usa |
| Favoritos del comprador | Se suman los favoritos: los anuncios que el comprador guarda, en la base de datos |
| Ejecución local | La demo corre en local (Vite, `uvicorn` y PostgreSQL con pgvector en Docker); no hay despliegue en la nube |

### Capas

| Capa | Componentes | Tecnología |
|---|---|---|
| Usuarios | Comprador (busca, compara, favoritos), vendedor (publica, gestiona), administrador (modera) | Navegador web |
| Frontend | Catálogo, filtros y detalle; comparador (hasta 3); publicar y mis anuncios; panel admin y chat flotante | React + Vite + TypeScript |
| Backend | Auth y roles (JWT), anuncios y comparador, moderación, fotos y el chatbot RAG (guardrails de entrada, recuperación, prompt de catálogo y validación de salida) | FastAPI + SQLAlchemy |
| Datos | Anuncios, favoritos y embeddings (768 dimensiones) | PostgreSQL 17 + pgvector |
| LLM | Generación de las respuestas del chat y embeddings | Google Gemini |

### Flujo del chat

1. El frontend envía el mensaje a `POST /api/chat`.
2. El backend revisa la pregunta con los guardrails de entrada (si detecta un ataque, responde con un mensaje fijo y no llama al LLM).
3. Recupera anuncios aprobados del catálogo con filtros y similitud en pgvector.
4. Arma el prompt solo con esos anuncios y llama a Gemini.
5. Valida la respuesta (solo cita anuncios recuperados y no filtra el prompt); si no pasa, devuelve un resumen fijo de los anuncios encontrados.

Las decisiones de la v1 siguen vigentes (monolito modular, pgvector dentro de PostgreSQL, un solo worker de `uvicorn`), salvo el almacenamiento de las fotos y el LLM de la demo descritos arriba.
