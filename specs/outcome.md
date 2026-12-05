# Proyecto Final — Problema / Outcome

## Marketplace de Vehículos con IA Generativa

### Problema

Comprar o vender un vehículo en línea sigue siendo un proceso fragmentado y poco confiable:

- **Compradores:** deben revisar decenas de anuncios con información incompleta o inconsistente, sin una forma sencilla de comparar modelos por marca, año, precio, kilometraje y características. Tampoco tienen a quién preguntarle en lenguaje natural qué vehículo les conviene.
- **Vendedores:** no tienen un lugar centralizado y sencillo para publicar sus vehículos y administrar sus anuncios, y sus ofertas se pierden entre muchas otras.
- **Administradores:** deben revisar manualmente cada publicación para detectar anuncios duplicados, engañosos o con contenido inapropiado.

### Outcome (resultado que queremos conseguir)

El proyecto se desarrolla con **ODD (Outcome-Driven Development)**: primero se define el resultado que se quiere lograr para cada usuario, y a partir de él se escriben las especificaciones (SDD) y se construye con agentes de IA.

**Para el comprador:** encontrar el vehículo adecuado en minutos, filtrando y comparando modelos lado a lado, y apoyándose en un asistente de IA que responde en lenguaje natural (por ejemplo: *"busco un SUV automático, menos de 80 000 km y menor a $18 000"*) usando únicamente los datos reales del catálogo.

**Para el vendedor:** publicar un anuncio completo en pocos pasos, con fotos y datos del vehículo, y administrar todas sus publicaciones desde un perfil propio.

**Para el administrador:** mantener un marketplace confiable con mínimo esfuerzo manual. El panel administrativo muestra el estado de todos los anuncios y vendedores y permite aprobar, rechazar o retirar publicaciones.

**Para el proceso de desarrollo:** demostrar que la IA puede acelerar el ciclo completo de desarrollo de software **sin sacrificar calidad**, usando agentes de IA en cada etapa (especificación, diseño, implementación, pruebas, revisión, seguridad y despliegue), con puertas de calidad automáticas y revisión humana.

### Alcance

**Incluye:**

- Plataforma web de marketplace de vehículos nuevos y usados.
- Publicación, edición y administración de anuncios (con fotos) por parte de vendedores.
- Búsqueda, filtros y comparación de modelos por marca, año, precio, kilometraje y características.
- Perfiles de vendedores y panel administrativo para la gestión de publicaciones.
- Favoritos del comprador: guardar anuncios y verlos después en "Mis favoritos".
- Chatbot de IA (RAG sobre el catálogo, con proveedor de modelo intercambiable: Gemini API, Ollama local o Groq) que recomienda y compara vehículos, con protección contra prompt injection.
- Desarrollo orientado por resultados (ODD) y guiado por especificaciones (SDD), con agentes de IA, pruebas automáticas y CI/CD.

**No incluye:**

- Procesamiento de pagos o financiamiento.
- Transacciones de compra-venta dentro de la plataforma (el contacto se hace entre comprador y vendedor).
- Aplicación móvil nativa.

### Criterios de éxito

| Indicador | Meta |
|---|---|
| Búsqueda y filtrado | Resultados en menos de 2 segundos |
| Publicación de un anuncio | Menos de 5 minutos |
| Respuestas del asistente de IA | Basadas solo en datos reales del catálogo, sin inventar vehículos |
| Seguridad del chatbot | Intentos de prompt injection bloqueados en las pruebas |
| Calidad del código | Pruebas automáticas en verde y revisión humana antes de cada despliegue |
