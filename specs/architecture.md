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

Se documenta al cierre del proyecto (issue #21) si la arquitectura cambió durante el desarrollo.
