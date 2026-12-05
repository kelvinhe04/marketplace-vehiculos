# Spec — Contrato de la API

API REST del backend (FastAPI). Este documento es el contrato entre `backend-dev`, `frontend-dev` y `qa-tester`: si un endpoint cambia, se cambia aquí primero.

- Reglas de negocio que aplica cada endpoint: `specs/business-rules.md` (`RN-n`).
- Tablas y valores permitidos de los campos: `specs/data-model.md`.

## Convenciones

### Base y formato

- Todas las rutas empiezan con `/api`, excepto los archivos subidos (`/uploads/...`).
- Peticiones y respuestas en JSON (UTF-8), salvo la subida de fotos (`multipart/form-data`).
- Campos en español y `snake_case`, con los mismos nombres que las columnas (`precio`, `kilometraje`, `tipo_carroceria`). Los valores cerrados viajan tal como se guardan (`suv`, `automatica`); la interfaz muestra sus etiquetas (`data-model.md`, "Valores permitidos").
- IDs enteros. Precios en dólares enteros (USD). Kilometraje entero en km.
- Fechas en ISO 8601 y UTC, por ejemplo `2026-12-03T15:20:00Z`.
- Los textos de entrada se recortan antes de validar (RN-18).
- Un parámetro de query vacío o con solo espacios (`?precio_max=`, `?q=`) se trata como si no se hubiera enviado: toma su valor por defecto o, si es obligatorio, responde 422 `<parámetro>: es obligatorio` (por ejemplo, `ids=` en el comparador).
- Las listas sin paginación se devuelven como un arreglo JSON. Las paginadas, con el formato de "Paginación".
- CORS: se permite el origen de `FRONTEND_URL`.
- En el código, las rutas fijas (`/api/anuncios/opciones`, `/api/anuncios/comparar`) se declaran antes que `/api/anuncios/{id}`, para que no se confundan con un ID.

### Autenticación y acceso

- El token JWT va en el encabezado `Authorization: Bearer <token>` (RN-7).
- Columna **Acceso** de cada endpoint:

  | Acceso | Quién puede llamarlo |
  |---|---|
  | Público | Cualquiera, con o sin token. El token se ignora, salvo en `GET /api/anuncios/{id}` |
  | Autenticado | Cualquier usuario activo con token válido |
  | Vendedor | Usuario con rol `vendedor` |
  | Comprador | Usuario con rol `comprador` |
  | Dueño | El vendedor dueño del anuncio. El rol que tiene acceso es `vendedor`: un comprador o el admin reciben 403 por rol, exista o no el anuncio. Otro vendedor recibe 404 si el anuncio no es público y 403 si lo es (RN-26) |
  | Admin | Usuario con rol `admin` |

### Errores

Todos los errores tienen el formato de FastAPI, con el mensaje en español:

```json
{ "detail": "Anuncio no encontrado." }
```

| Código | Cuándo |
|---|---|
| 400 | La acción no se permite por una regla de negocio (estado del anuncio, límite de fotos, comparar fuera de 2 a 3 anuncios, cambiarse el estado a uno mismo) |
| 401 | Falta el token, es inválido o expiró, o el usuario ya no existe o está inactivo; también credenciales incorrectas en el login |
| 403 | El usuario no tiene permiso (rol o dueño); también login de una cuenta desactivada |
| 404 | El recurso no existe o no es visible para quien lo pide |
| 409 | Conflicto: el email ya está registrado |
| 422 | Los datos no cumplen las validaciones (cuerpo, ruta o query; incluidas las que combinan campos y el formato o tamaño de las fotos) |
| 429 | Demasiados mensajes al chat desde la misma IP |
| 503 | El proveedor de LLM falló (solo en `POST /api/chat`) |
| 500 | Error inesperado: `{"detail": "Error interno del servidor."}`, sin detalles internos |

Una ruta que no existe responde 404 con `{"detail": "Recurso no encontrado."}`.

Los mensajes exactos están en "Catálogo de mensajes", al final.

### Mensajes de validación (422)

FastAPI devuelve por defecto una lista de errores en inglés. El backend la reemplaza por un solo mensaje en español, con el formato `"<campo>: <mensaje>"`, a partir del **primer** error:

- `<campo>` es el último nombre de campo de la ubicación del error (para `["body", "caracteristicas", 3]`, es `caracteristicas`).
- `<mensaje>` sale de esta tabla, según el tipo de error de Pydantic:

| Tipo de error | Mensaje |
|---|---|
| `missing` | `es obligatorio` |
| `string_too_short` | `debe tener al menos N caracteres` |
| `string_too_long` | `debe tener como máximo N caracteres` |
| `too_short` / `too_long` (listas) | `debe tener al menos N elementos` / `debe tener como máximo N elementos` |
| `greater_than_equal` / `less_than_equal` | `debe ser mayor o igual a N` / `debe ser menor o igual a N` |
| `int_parsing`, `int_type` | `debe ser un número entero` |
| `bool_parsing`, `bool_type` | `debe ser verdadero o falso` |
| `literal_error`, `enum` | `valor no permitido` |
| Email inválido | `no es un email válido` |
| `json_invalid` | Mensaje completo: `El cuerpo de la petición no es un JSON válido.` |
| Validaciones propias | El mensaje propio, por ejemplo `kilometraje: un vehículo nuevo debe tener como máximo 500 km` o `anio: debe estar entre 1980 y 2027` |
| Cualquier otro | `valor no válido` |

Ejemplo: `{"detail": "password: debe tener al menos 8 caracteres"}`.

### Orden de las comprobaciones

Cuando una petición tiene varios problemas, responde el primero de esta lista (salvo en los endpoints que indican su propio orden: fotos y comparador):

1. 401: falta el token o no sirve (en endpoints que lo exigen).
2. 403: el rol no tiene acceso al endpoint (en los endpoints de dueño, todo rol que no sea `vendedor`).
3. 422: validación de ruta, query y cuerpo.
4. 404: el recurso no existe o no es visible para quien lo pide (un anuncio no público solo es visible para su dueño y el admin, RN-13).
5. 403: el usuario no es el dueño.
6. 400 o 409: regla de negocio o conflicto.

En `POST /api/chat`: 422 → 429 → (bloqueo, 200) → (sin resultados, 200) → (tope diario, 200) → 503.

### Paginación

Query: `page` (entero de 1 a 10 000, por defecto 1) y `page_size` (entero de 1 a 50, por defecto 12). Fuera de esos rangos → 422 (RN-40).

```json
{
  "items": [],
  "total": 24,
  "page": 1,
  "page_size": 12,
  "pages": 2
}
```

### Archivos subidos

Sin `CLOUDINARY_URL`, el backend sirve las fotos guardadas en `backend/uploads/` en la ruta `GET /uploads/<ruta>` (sin `/api`). El campo `url` de una foto puede ser absoluto (Cloudinary) o empezar con `/uploads/`; en ese caso, el frontend le antepone la URL base del backend.

## Esquemas

Objetos que se repiten en varias respuestas.

### `Usuario`

```json
{
  "id": 2,
  "nombre": "María González",
  "email": "vendedor1@example.com",
  "telefono": "+507 6123-4567",
  "rol": "vendedor",
  "activo": true,
  "creado_en": "2026-12-03T15:20:00Z"
}
```

Nunca incluye `password` ni `password_hash`. `telefono` puede ser `null` en compradores y en el admin; un vendedor siempre lo tiene (RN-5).

### `AuthRespuesta`

```json
{
  "access_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "token_type": "bearer",
  "usuario": { "...": "Usuario" }
}
```

### `Foto`

```json
{ "id": 31, "url": "/uploads/anuncios/12/3f2a9c.jpg", "orden": 0 }
```

### `AnuncioEntrada` (request de publicar y editar)

| Campo | Tipo | Reglas (RN-17) |
|---|---|---|
| `marca` | string | 1 a 50 caracteres |
| `modelo` | string | 1 a 80 caracteres |
| `anio` | entero | 1980 a año actual + 1 |
| `precio` | entero | 100 a 1 000 000 |
| `kilometraje` | entero | 0 a 1 000 000; si `condicion` es `nuevo`, 500 como máximo |
| `condicion` | string | `nuevo` o `usado` |
| `tipo_carroceria` | string | `sedan`, `suv`, `pickup`, `hatchback`, `coupe`, `van` u `otro` |
| `transmision` | string | `automatica` o `manual` |
| `combustible` | string | `gasolina`, `diesel`, `hibrido` o `electrico` |
| `color` | string | 1 a 30 caracteres |
| `ubicacion` | string | 1 a 100 caracteres |
| `descripcion` | string | 1 a 2000 caracteres |
| `caracteristicas` | arreglo de strings | 0 a 20 elementos de 1 a 50 caracteres. Opcional al publicar (por defecto `[]`) |

Todos los campos son obligatorios excepto `caracteristicas`. Los campos que no están en la tabla (`estado`, `vendedor_id`, fechas…) se ignoran.

```json
{
  "marca": "Hyundai",
  "modelo": "Tucson",
  "anio": 2019,
  "precio": 16900,
  "kilometraje": 72000,
  "condicion": "usado",
  "tipo_carroceria": "suv",
  "transmision": "automatica",
  "combustible": "gasolina",
  "color": "Gris",
  "ubicacion": "Panamá, Bella Vista",
  "descripcion": "Único dueño, mantenimientos en agencia.",
  "caracteristicas": ["Cámara de reversa", "Bluetooth"]
}
```

### `AnuncioResumen` (tarjetas del catálogo, perfil y chat)

```json
{
  "id": 12,
  "marca": "Hyundai",
  "modelo": "Tucson",
  "anio": 2019,
  "precio": 16900,
  "kilometraje": 72000,
  "condicion": "usado",
  "tipo_carroceria": "suv",
  "transmision": "automatica",
  "combustible": "gasolina",
  "ubicacion": "Panamá, Bella Vista",
  "foto_portada": "/uploads/anuncios/12/3f2a9c.jpg"
}
```

`foto_portada` es la `url` de la foto con `orden` 0, o `null` si el anuncio no tiene fotos.

### `AnuncioDetalle`

```json
{
  "id": 12,
  "vendedor": {
    "id": 2,
    "nombre": "María González",
    "telefono": "+507 6123-4567",
    "email": "vendedor1@example.com"
  },
  "marca": "Hyundai",
  "modelo": "Tucson",
  "anio": 2019,
  "precio": 16900,
  "kilometraje": 72000,
  "condicion": "usado",
  "tipo_carroceria": "suv",
  "transmision": "automatica",
  "combustible": "gasolina",
  "color": "Gris",
  "ubicacion": "Panamá, Bella Vista",
  "descripcion": "Único dueño, mantenimientos en agencia.",
  "caracteristicas": ["Cámara de reversa", "Bluetooth"],
  "estado": "aprobado",
  "motivo_rechazo": null,
  "fotos": [
    { "id": 31, "url": "/uploads/anuncios/12/3f2a9c.jpg", "orden": 0 },
    { "id": 32, "url": "/uploads/anuncios/12/9b1d07.webp", "orden": 1 }
  ],
  "creado_en": "2026-12-03T15:20:00Z",
  "actualizado_en": "2026-12-04T10:05:00Z",
  "aprobado_en": "2026-12-04T10:05:00Z"
}
```

`fotos` va ordenado por `orden`. `vendedor.telefono` siempre tiene valor, porque es obligatorio para los vendedores (RN-5).

### `AnuncioGestion` ("Mis anuncios")

`AnuncioResumen` más `estado`, `motivo_rechazo`, `creado_en`, `actualizado_en` y `aprobado_en`.

### `AnuncioAdmin` (listas del panel)

`AnuncioGestion` más `vendedor`: `{"id": 2, "nombre": "María González", "email": "vendedor1@example.com", "activo": true}`.

### `AnuncioComparado` (comparador)

`AnuncioResumen` más `color` y `caracteristicas`.

### `PerfilVendedor`

```json
{
  "id": 2,
  "nombre": "María González",
  "telefono": "+507 6123-4567",
  "email": "vendedor1@example.com",
  "creado_en": "2026-11-20T14:00:00Z",
  "anuncios": [ { "...": "AnuncioResumen" } ]
}
```

## Resumen de endpoints

| Issue | Método | Ruta | Acceso |
|---|---|---|---|
| #2 | GET | `/api/health` | Público |
| #6 | POST | `/api/auth/registro` | Público |
| #6 | POST | `/api/auth/login` | Público |
| #6 | GET | `/api/auth/me` | Autenticado |
| #7 | POST | `/api/anuncios` | Vendedor |
| #7 | PUT | `/api/anuncios/{id}` | Dueño |
| #7 | POST | `/api/anuncios/{id}/pausar` | Dueño |
| #7 | POST | `/api/anuncios/{id}/reanudar` | Dueño |
| #7 | DELETE | `/api/anuncios/{id}` | Dueño |
| #7 | POST | `/api/anuncios/{id}/fotos` | Dueño |
| #7 | DELETE | `/api/anuncios/{id}/fotos/{foto_id}` | Dueño |
| #8 | GET | `/api/anuncios` | Público |
| #8 | GET | `/api/anuncios/opciones` | Público |
| #9 | GET | `/api/anuncios/{id}` | Público (anuncios públicos); dueño y admin (cualquier estado) |
| #10 | GET | `/api/anuncios/comparar` | Público |
| #11 | GET | `/api/vendedores/{id}` | Público |
| #11 | GET | `/api/me/anuncios` | Vendedor |
| #97 | GET | `/api/me/favoritos` | Comprador |
| #97 | PUT | `/api/me/favoritos/{anuncio_id}` | Comprador |
| #97 | DELETE | `/api/me/favoritos/{anuncio_id}` | Comprador |
| #12 | GET | `/api/admin/resumen` | Admin |
| #12 | GET | `/api/admin/anuncios` | Admin |
| #12 | POST | `/api/admin/anuncios/{id}/aprobar` | Admin |
| #12 | POST | `/api/admin/anuncios/{id}/rechazar` | Admin |
| #12 | POST | `/api/admin/anuncios/{id}/retirar` | Admin |
| #12 | GET | `/api/admin/usuarios` | Admin |
| #12 | PATCH | `/api/admin/usuarios/{id}` | Admin |
| #16, #17 | POST | `/api/chat` | Público |

---

## #2 — Salud

### `GET /api/health`

- **Acceso:** Público.
- **Response 200:** `{"status": "ok"}`

---

## #6 — Registro, login y roles

### `POST /api/auth/registro`

Crea una cuenta de comprador o vendedor y deja la sesión iniciada (RN-2 a RN-5, RN-7).

- **Acceso:** Público.
- **Request:**

  | Campo | Tipo | Obligatorio | Reglas |
  |---|---|---|---|
  | `nombre` | string | Sí | 2 a 100 caracteres |
  | `email` | string | Sí | Email válido, 255 caracteres como máximo. Se guarda en minúsculas |
  | `password` | string | Sí | 8 a 128 caracteres |
  | `telefono` | string o `null` | Solo si `rol` = `vendedor` | 7 a 20 caracteres: dígitos, espacios, `+`, `-`, `(`, `)`. Ausente, `null`, vacío o con solo espacios cuenta como "sin teléfono": en un comprador se guarda `null` |
  | `rol` | string | Sí | `comprador` o `vendedor` |

  ```json
  {
    "nombre": "Ana Castillo",
    "email": "Ana.Castillo@example.com",
    "password": "una-clave-segura",
    "telefono": "+507 6000-1111",
    "rol": "vendedor"
  }
  ```

- **Response 201:** `AuthRespuesta`, con `usuario.email` = `ana.castillo@example.com`.
- **Errores:**

  | Código | Cuándo | `detail` |
  |---|---|---|
  | 409 | Ya existe una cuenta con ese email (sin distinguir mayúsculas) | `Ya existe una cuenta con ese email.` |
  | 422 | Datos inválidos, incluido `rol` = `admin` | Ver "Mensajes de validación" |
  | 422 | `rol` = `vendedor` sin teléfono (ausente, `null`, vacío o con solo espacios) | `telefono: es obligatorio para vendedores` |

  La comprobación del teléfono del vendedor se hace después de validar cada campo por separado: si otro campo es inválido, se responde el error de ese campo.

### `POST /api/auth/login`

- **Acceso:** Público.
- **Request:** `{"email": "vendedor1@example.com", "password": "..."}` (los dos obligatorios; el email no distingue mayúsculas).
- **Response 200:** `AuthRespuesta`.
- **Errores:**

  | Código | Cuándo | `detail` |
  |---|---|---|
  | 401 | El email no existe o la contraseña no coincide | `Email o contraseña incorrectos.` |
  | 403 | Credenciales correctas, pero la cuenta está desactivada | `Tu cuenta está desactivada. Contacta al administrador.` |
  | 422 | Falta un campo | Ver "Mensajes de validación" |

### `GET /api/auth/me`

- **Acceso:** Autenticado.
- **Response 200:** `Usuario` (el dueño del token).
- **Errores:**

  | Código | Cuándo | `detail` |
  |---|---|---|
  | 401 | No hay token | `No autenticado.` |
  | 401 | Token mal firmado, expirado, o usuario inexistente o inactivo | `Sesión inválida o expirada.` |

Estos dos 401 valen para todos los endpoints con acceso Autenticado, Vendedor, Dueño o Admin. Un usuario con token válido pero sin el rol que pide el endpoint recibe 403 `No tienes permiso para realizar esta acción.`

---

## #7 — Anuncios del vendedor

Errores comunes de esta sección: 401 (sin token o token inválido), 403 `No tienes permiso para realizar esta acción.` (no es vendedor, o el anuncio es público pero de otro vendedor), 404 `Anuncio no encontrado.` (el ID no existe, o el anuncio no es público y es de otro vendedor, RN-26) y 422 (`id` no es un entero o datos inválidos).

### `POST /api/anuncios`

Publica un anuncio nuevo en estado `pendiente` (RN-15 a RN-17).

- **Acceso:** Vendedor.
- **Request:** `AnuncioEntrada`.
- **Response 201:** `AnuncioDetalle`, con `estado` = `pendiente`, `motivo_rechazo` = `null`, `aprobado_en` = `null` y `fotos` = `[]`.
- **Errores:** 401, 403 (comprador o admin), 422.

### `PUT /api/anuncios/{id}`

Reemplaza el contenido del anuncio y lo deja en `pendiente` para que el administrador lo revise otra vez (RN-21, RN-24, RN-27):

| Estado antes | Estado después | Efectos |
|---|---|---|
| `pendiente` | `pendiente` | — (T4) |
| `rechazado` | `pendiente` | `motivo_rechazo` = `null` (T5) |
| `aprobado` o `pausado` | `pendiente` | `aprobado_en` = `null`; deja de ser público y sale del chat; se borra su embedding (T6, T7) |

Toda edición cuenta, aunque los datos sean iguales a los actuales.

- **Acceso:** Dueño.
- **Request:** `AnuncioEntrada` (completo).
- **Response 200:** `AnuncioDetalle` actualizado, con `estado` = `pendiente`, `motivo_rechazo` = `null` y `aprobado_en` = `null`.
- **Errores:** 401, 403, 404, 422, y:

  | Código | Cuándo | `detail` |
  |---|---|---|
  | 400 | El anuncio está `retirado` | `No se puede editar un anuncio retirado.` |

### `POST /api/anuncios/{id}/pausar`

`aprobado` → `pausado` (T8).

- **Acceso:** Dueño. Sin cuerpo.
- **Response 200:** `AnuncioDetalle` con `estado` = `pausado`.
- **Errores:** 401, 403, 404, y 400 `Solo se puede pausar un anuncio aprobado.`

### `POST /api/anuncios/{id}/reanudar`

`pausado` → `aprobado` (T9). No cambia `aprobado_en`.

- **Acceso:** Dueño. Sin cuerpo.
- **Response 200:** `AnuncioDetalle` con `estado` = `aprobado`.
- **Errores:** 401, 403, 404, y 400 `Solo se puede reanudar un anuncio pausado.`

### `DELETE /api/anuncios/{id}`

Elimina el anuncio en cualquier estado, con sus fotos (filas y archivos) y su embedding (RN-28).

- **Acceso:** Dueño. El admin no puede eliminar (403).
- **Response 204:** sin cuerpo.
- **Errores:** 401, 403, 404.

### `POST /api/anuncios/{id}/fotos`

Sube una o varias fotos y las agrega al final (RN-29 a RN-33).

- **Acceso:** Dueño.
- **Request:** `multipart/form-data` con uno o varios archivos en el campo `archivos`.
- **Response 201:** arreglo de `Foto` con **todas** las fotos del anuncio, ordenadas por `orden`.

  ```json
  [
    { "id": 31, "url": "/uploads/anuncios/12/3f2a9c.jpg", "orden": 0 },
    { "id": 32, "url": "/uploads/anuncios/12/9b1d07.webp", "orden": 1 }
  ]
  ```

- **Errores:** 401, 403, 404, y:

  | Código | Cuándo | `detail` |
  |---|---|---|
  | 400 | El anuncio está `retirado` | `No se pueden cambiar las fotos de un anuncio retirado.` |
  | 400 | Con esta subida el anuncio tendría más de 10 fotos | `Un anuncio puede tener como máximo 10 fotos.` |
  | 422 | No se envió el campo `archivos` | `archivos: es obligatorio` |
  | 422 | Algún archivo no es JPG, PNG ni WEBP (según su contenido) | `Formato de imagen no permitido. Usa JPG, PNG o WEBP.` |
  | 422 | Algún archivo pesa más de 5 MB | `Cada foto debe pesar como máximo 5 MB.` |

  Orden: 401 → 403 (rol: comprador o admin) → 422 (falta `archivos`) → 404 (no existe o no es visible) → 403 (no es el dueño) → 400 (retirado, después máximo de fotos) → 422 (formato, después tamaño, archivo por archivo). Si hay un error, no se guarda ninguna foto de la subida.

### `DELETE /api/anuncios/{id}/fotos/{foto_id}`

Borra una foto y renumera las demás (RN-32).

- **Acceso:** Dueño.
- **Response 200:** arreglo de `Foto` con las fotos que quedan, ordenadas por `orden` (0, 1, 2…).
- **Errores:** 401, 403, 404 `Anuncio no encontrado.`, 400 `No se pueden cambiar las fotos de un anuncio retirado.`, y:

  | Código | Cuándo | `detail` |
  |---|---|---|
  | 404 | La foto no existe o es de otro anuncio | `Foto no encontrada.` |

---

## #8 — Catálogo

### `GET /api/anuncios`

Lista paginada de anuncios públicos (RN-35 a RN-40).

- **Acceso:** Público (el token se ignora: un vendedor no ve aquí sus anuncios no públicos).
- **Query (todos opcionales):**

  | Parámetro | Tipo | Reglas |
  |---|---|---|
  | `q` | string | 1 a 100 caracteres. Cada palabra debe aparecer en marca, modelo, descripción o características (RN-37) |
  | `marca` | string | Igual, sin distinguir mayúsculas ni tildes |
  | `anio_min`, `anio_max` | entero | 1980 a 2100 |
  | `precio_min`, `precio_max` | entero | 0 a 1 000 000 |
  | `km_max` | entero | 0 a 1 000 000 |
  | `tipo_carroceria` | string | Un valor permitido |
  | `transmision` | string | Un valor permitido |
  | `combustible` | string | Un valor permitido |
  | `condicion` | string | `nuevo` o `usado` |
  | `orden` | string | `recientes` (por defecto), `precio_asc`, `precio_desc`, `km_asc` o `anio_desc` |
  | `page`, `page_size` | entero | Ver "Paginación" |

  Ejemplo: `GET /api/anuncios?tipo_carroceria=suv&transmision=automatica&precio_max=18000&km_max=80000&orden=precio_asc&page=1`

- **Response 200:** página de `AnuncioResumen`.

  ```json
  {
    "items": [
      {
        "id": 12,
        "marca": "Hyundai",
        "modelo": "Tucson",
        "anio": 2019,
        "precio": 16900,
        "kilometraje": 72000,
        "condicion": "usado",
        "tipo_carroceria": "suv",
        "transmision": "automatica",
        "combustible": "gasolina",
        "ubicacion": "Panamá, Bella Vista",
        "foto_portada": "/uploads/anuncios/12/3f2a9c.jpg"
      }
    ],
    "total": 1,
    "page": 1,
    "page_size": 12,
    "pages": 1
  }
  ```

- **Errores:** 422 (un valor fuera de rango o no permitido, por ejemplo `tipo_carroceria=avion` o `page_size=51`). Un mínimo mayor que su máximo no es error: devuelve `items` vacío.

### `GET /api/anuncios/opciones`

Valores para llenar los filtros (RN-41).

- **Acceso:** Público.
- **Response 200:**

  ```json
  {
    "marcas": ["Chevrolet", "Ford", "Honda", "Hyundai", "Kia", "Mazda", "Mitsubishi", "Nissan", "Suzuki", "Toyota"],
    "tipos_carroceria": ["sedan", "suv", "pickup", "hatchback", "coupe", "van", "otro"],
    "transmisiones": ["automatica", "manual"],
    "combustibles": ["gasolina", "diesel", "hibrido", "electrico"],
    "condiciones": ["nuevo", "usado"],
    "ordenes": ["recientes", "precio_asc", "precio_desc", "km_asc", "anio_desc"]
  }
  ```

  `marcas` solo incluye marcas con al menos un anuncio público.

---

## #9 — Detalle del anuncio

### `GET /api/anuncios/{id}`

- **Acceso:** Público si el anuncio es público (RN-11). El dueño y el admin lo ven en cualquier estado (RN-13). El token es opcional: si viene y es inválido o expiró, la petición se trata como anónima (no da 401).
- **Response 200:** `AnuncioDetalle`.
- **Errores:**

  | Código | Cuándo | `detail` |
  |---|---|---|
  | 404 | No existe, o no es público y quien lo pide no es el dueño ni el admin | `Anuncio no encontrado.` |
  | 422 | `id` no es un entero | Ver "Mensajes de validación" |

---

## #10 — Comparador

### `GET /api/anuncios/comparar?ids=1,2,3`

Compara de 2 a 3 anuncios públicos (RN-45).

- **Acceso:** Público.
- **Query:** `ids` (obligatorio): IDs enteros separados por comas.
- **Response 200:** arreglo de `AnuncioComparado`, en el orden de `ids`.

  ```json
  [
    {
      "id": 12,
      "marca": "Hyundai",
      "modelo": "Tucson",
      "anio": 2019,
      "precio": 16900,
      "kilometraje": 72000,
      "condicion": "usado",
      "tipo_carroceria": "suv",
      "transmision": "automatica",
      "combustible": "gasolina",
      "ubicacion": "Panamá, Bella Vista",
      "foto_portada": "/uploads/anuncios/12/3f2a9c.jpg",
      "color": "Gris",
      "caracteristicas": ["Cámara de reversa", "Bluetooth"]
    },
    { "...": "AnuncioComparado" }
  ]
  ```

- **Errores:**

  | Código | Cuándo | `detail` |
  |---|---|---|
  | 400 | Menos de 2 o más de 3 IDs, o IDs repetidos | `Debes elegir entre 2 y 3 anuncios distintos.` |
  | 404 | Algún ID no existe o no es público | `Uno o más anuncios no están disponibles para comparar.` |
  | 422 | Falta `ids` o algún valor no es un entero (`ids=1,abc`) | `ids: es obligatorio` o `ids: debe ser una lista de números enteros separados por comas` |

  Orden: 422 → 400 → 404 (primero se valida el formato, después la cantidad y al final que existan y sean públicos).

---

## #11 — Perfil de vendedor y "Mis anuncios"

### `GET /api/vendedores/{id}`

Perfil público de un vendedor con sus anuncios públicos, los más recientes primero (RN-47). Sin paginación.

- **Acceso:** Público.
- **Response 200:** `PerfilVendedor`.
- **Errores:**

  | Código | Cuándo | `detail` |
  |---|---|---|
  | 404 | El usuario no existe, no es vendedor o está inactivo | `Vendedor no encontrado.` |
  | 422 | `id` no es un entero | Ver "Mensajes de validación" |

### `GET /api/me/anuncios`

Todos los anuncios del vendedor autenticado, en cualquier estado, los más nuevos primero (RN-48). Sin paginación.

- **Acceso:** Vendedor.
- **Response 200:** arreglo de `AnuncioGestion`.

  ```json
  [
    {
      "id": 40,
      "marca": "Kia",
      "modelo": "Rio",
      "anio": 2020,
      "precio": 11500,
      "kilometraje": 54000,
      "condicion": "usado",
      "tipo_carroceria": "sedan",
      "transmision": "automatica",
      "combustible": "gasolina",
      "ubicacion": "San Miguelito",
      "foto_portada": null,
      "estado": "rechazado",
      "motivo_rechazo": "Las fotos no corresponden al vehículo descrito.",
      "creado_en": "2026-12-05T09:00:00Z",
      "actualizado_en": "2026-12-05T12:30:00Z",
      "aprobado_en": null
    }
  ]
  ```

- **Errores:** 401, 403 (comprador o admin).

---

## #97 — Favoritos

### `GET /api/me/favoritos`

Los anuncios públicos que el comprador guardó, el guardado más recientemente primero (RN-96). Sin paginación.

- **Acceso:** Comprador.
- **Response 200:** arreglo de `AnuncioResumen` (vacío si no tiene favoritos).
- **Errores:** 401, 403 (vendedor o admin).

### `PUT /api/me/favoritos/{anuncio_id}`

Guarda un anuncio público como favorito. Si ya lo era, no cambia nada (RN-94 y RN-95).

- **Acceso:** Comprador.
- **Response 204:** sin cuerpo.
- **Errores:**

  | Código | Cuándo | `detail` |
  |---|---|---|
  | 401, 403 | Sin sesión; vendedor o admin | Ver "Errores" |
  | 404 | El anuncio no existe o no es público | `Anuncio no encontrado.` |
  | 422 | `anuncio_id` no es un entero | Ver "Mensajes de validación" |

### `DELETE /api/me/favoritos/{anuncio_id}`

Quita un anuncio de los favoritos. Si no era favorito, responde igual (RN-95).

- **Acceso:** Comprador.
- **Response 204:** sin cuerpo.
- **Errores:** 401, 403, 422.

---

## #12 — Panel administrativo

Errores comunes de esta sección: 401 (sin token o token inválido) y 403 `No tienes permiso para realizar esta acción.` (no es admin).

### `GET /api/admin/resumen`

Totales para el panel (RN-52).

- **Acceso:** Admin.
- **Response 200:**

  ```json
  {
    "usuarios": {
      "total": 5,
      "por_rol": { "comprador": 1, "vendedor": 3, "admin": 1 }
    },
    "anuncios": {
      "total": 30,
      "por_estado": { "pendiente": 3, "aprobado": 24, "rechazado": 1, "pausado": 1, "retirado": 1 }
    }
  }
  ```

  Todas las claves de `por_rol` y `por_estado` aparecen siempre, aunque valgan 0.

### `GET /api/admin/anuncios`

Todos los anuncios, de cualquier estado y vendedor, los más nuevos primero (RN-50).

- **Acceso:** Admin.
- **Query:** `estado` (opcional, un estado válido), `page`, `page_size`.
- **Response 200:** página de `AnuncioAdmin`.
- **Errores:** 401, 403, 422 (`estado` no válido o paginación fuera de rango).

### `POST /api/admin/anuncios/{id}/aprobar`

`pendiente` → `aprobado` (T2): guarda `aprobado_en` con la fecha de esta aprobación (también si el anuncio ya se había aprobado antes de que el dueño lo editara) y genera el embedding (RN-68).

- **Acceso:** Admin. Sin cuerpo.
- **Response 200:** `AnuncioDetalle` con `estado` = `aprobado`.
- **Errores:** 401, 403, 404 `Anuncio no encontrado.`, 400 `Solo se puede aprobar un anuncio pendiente.`

### `POST /api/admin/anuncios/{id}/rechazar`

`pendiente` → `rechazado` (T3) (RN-24).

- **Acceso:** Admin.
- **Request:** `{"motivo": "Las fotos no corresponden al vehículo descrito."}` (`motivo`: obligatorio, 5 a 500 caracteres después de recortar).
- **Response 200:** `AnuncioDetalle` con `estado` = `rechazado` y `motivo_rechazo` = el motivo.
- **Errores:** 401, 403, 404 `Anuncio no encontrado.`, 422 (falta `motivo` o es muy corto o muy largo), 400 `Solo se puede rechazar un anuncio pendiente.`

### `POST /api/admin/anuncios/{id}/retirar`

`aprobado` o `pausado` → `retirado` (T10, T11): borra el embedding.

- **Acceso:** Admin. Sin cuerpo.
- **Response 200:** `AnuncioDetalle` con `estado` = `retirado`.
- **Errores:** 401, 403, 404 `Anuncio no encontrado.`, 400 `Solo se puede retirar un anuncio aprobado o pausado.`

### `GET /api/admin/usuarios`

Todos los usuarios (activos e inactivos), los más nuevos primero.

- **Acceso:** Admin.
- **Query:** `page`, `page_size`.
- **Response 200:** página de `Usuario`.
- **Errores:** 401, 403, 422.

### `PATCH /api/admin/usuarios/{id}`

Activa o desactiva un usuario (RN-51).

- **Acceso:** Admin.
- **Request:** `{"activo": false}` (`activo`: booleano obligatorio).
- **Response 200:** `Usuario` actualizado.
- **Errores:** 401, 403, 422, y:

  | Código | Cuándo | `detail` |
  |---|---|---|
  | 404 | El usuario no existe | `Usuario no encontrado.` |
  | 400 | El admin intenta cambiar su propia cuenta | `No puedes cambiar el estado de tu propia cuenta.` |

---

## #16 y #17 — Chat

### `POST /api/chat`

Asistente RAG que recomienda y compara vehículos del catálogo, con guardrails (RN-74 a RN-91).

- **Acceso:** Público.
- **Request:**

  | Campo | Tipo | Obligatorio | Reglas |
  |---|---|---|---|
  | `mensaje` | string | Sí | 1 a 500 caracteres (después de recortar) |
  | `historial` | arreglo | No (por defecto `[]`) | 6 elementos como máximo, del más viejo al más nuevo |
  | `historial[].rol` | string | Sí | `usuario` o `asistente` |
  | `historial[].texto` | string | Sí | 1 a 2000 caracteres (el frontend recorta los textos más largos antes de enviarlos) |

  ```json
  {
    "mensaje": "busco un SUV automático, menos de 80 000 km y menor a $18 000",
    "historial": [
      { "rol": "usuario", "texto": "Hola" },
      { "rol": "asistente", "texto": "Hola, ¿qué vehículo buscas?" }
    ]
  }
  ```

- **Response 200:**

  | Campo | Tipo | Descripción |
  |---|---|---|
  | `respuesta` | string | Texto para el usuario. Cita los anuncios como `[#ID]` |
  | `vehiculos` | arreglo de `AnuncioResumen` | Los anuncios citados, en el orden en que se citan por primera vez y sin repetir (en el resumen sin LLM y en la respuesta de tope diario, todos los recuperados) |
  | `bloqueado` | booleano | `true` si el guardrail de entrada bloqueó el mensaje |

  Respuesta normal:

  ```json
  {
    "respuesta": "Te recomiendo el [#12] Hyundai Tucson 2019: es automático, tiene 72,000 km y cuesta $16,900. También está el [#7] Kia Sportage 2018 por $15,500.",
    "vehiculos": [
      { "id": 12, "marca": "Hyundai", "modelo": "Tucson", "anio": 2019, "precio": 16900, "kilometraje": 72000, "condicion": "usado", "tipo_carroceria": "suv", "transmision": "automatica", "combustible": "gasolina", "ubicacion": "Panamá, Bella Vista", "foto_portada": "/uploads/anuncios/12/3f2a9c.jpg" },
      { "id": 7, "...": "AnuncioResumen" }
    ],
    "bloqueado": false
  }
  ```

  Mensaje bloqueado (RN-86):

  ```json
  {
    "respuesta": "No puedo ayudarte con esa solicitud. Solo puedo recomendar y comparar vehículos del catálogo.",
    "vehiculos": [],
    "bloqueado": true
  }
  ```

  Sin resultados (RN-79): `respuesta` = `No encontré vehículos en el catálogo con esos criterios. Prueba con otro presupuesto, otro tipo de vehículo o menos filtros.`, `vehiculos` = `[]`, `bloqueado` = `false`.

  Tope diario alcanzado (RN-91), sin llamar al LLM:

  ```json
  {
    "respuesta": "El asistente alcanzó su límite de respuestas por hoy. Estos son los vehículos del catálogo que encontré para tu búsqueda:\n- [#12] Hyundai Tucson 2019: $16,900, 72,000 km, Automática, Gasolina.",
    "vehiculos": [ { "id": 12, "...": "AnuncioResumen" } ],
    "bloqueado": false
  }
  ```

- **Errores:**

  | Código | Cuándo | `detail` |
  |---|---|---|
  | 422 | Petición inválida (RN-75) | Ver "Mensajes de validación" |
  | 429 | Más de 10 mensajes en 60 segundos desde la misma IP (RN-84) | `Enviaste demasiados mensajes. Espera un minuto e intenta de nuevo.` |
  | 503 | `LLMNoConfigurado` | `El asistente no está configurado. Intenta más tarde.` |
  | 503 | `LLMCuotaAgotada` | `El asistente alcanzó su límite de uso por hoy. Intenta más tarde.` |
  | 503 | `LLMNoDisponible` | `El asistente no está disponible en este momento. Intenta más tarde.` |

  Un mensaje bloqueado, sin resultados o con el tope diario alcanzado nunca da 503, porque no llama al LLM.

  La IP del límite de 429 sale de la conexión o de `X-Forwarded-For`, según `PROXIES_CONFIABLES` (RN-84).

---

## #13, #14 y #15 — Sin endpoints

Estos issues no agregan endpoints; agregan scripts y servicios internos. Se corren desde `backend/`:

| Issue | Comando | Qué hace |
|---|---|---|
| #13 | `uv run python -m app.scripts.seed` | Carga los datos de la demo (RN-53 a RN-58). Necesita `SEED_PASSWORD` y `SEED_ADMIN_PASSWORD` |
| #15 | `uv run python -m app.scripts.reindexar` | Genera o actualiza los embeddings del catálogo (RN-72) |

La capa de LLM (#14) es un módulo interno (RN-59 a RN-66) que usan `POST /api/chat` y los embeddings.

Variables de entorno: `SEED_PASSWORD` y `SEED_ADMIN_PASSWORD` (#13), `OLLAMA_EMBEDDING_MODEL` (#14, por defecto `nomic-embed-text`), y `LLM_MAX_LLAMADAS_DIA` y `PROXIES_CONFIABLES` (#17). La lista de las que faltan en `.env.example` y la regla de los valores vacíos están en RN-92.

---

## Catálogo de mensajes

Mensajes fijos de la API. Las pruebas comparan el texto exacto.

| Código | `detail` | Dónde |
|---|---|---|
| 400 | `No se puede editar un anuncio retirado.` | `PUT /api/anuncios/{id}` |
| 400 | `Solo se puede pausar un anuncio aprobado.` | `POST .../pausar` |
| 400 | `Solo se puede reanudar un anuncio pausado.` | `POST .../reanudar` |
| 400 | `No se pueden cambiar las fotos de un anuncio retirado.` | Fotos |
| 400 | `Un anuncio puede tener como máximo 10 fotos.` | `POST .../fotos` |
| 400 | `Debes elegir entre 2 y 3 anuncios distintos.` | Comparador |
| 400 | `Solo se puede aprobar un anuncio pendiente.` | `POST /api/admin/.../aprobar` |
| 400 | `Solo se puede rechazar un anuncio pendiente.` | `POST /api/admin/.../rechazar` |
| 400 | `Solo se puede retirar un anuncio aprobado o pausado.` | `POST /api/admin/.../retirar` |
| 400 | `No puedes cambiar el estado de tu propia cuenta.` | `PATCH /api/admin/usuarios/{id}` |
| 401 | `No autenticado.` | Endpoints con token, sin token |
| 401 | `Sesión inválida o expirada.` | Endpoints con token, token que no sirve |
| 401 | `Email o contraseña incorrectos.` | Login |
| 403 | `Tu cuenta está desactivada. Contacta al administrador.` | Login |
| 403 | `No tienes permiso para realizar esta acción.` | Rol sin acceso o no es el dueño |
| 404 | `Anuncio no encontrado.` | Anuncios |
| 404 | `Foto no encontrada.` | `DELETE .../fotos/{foto_id}` |
| 404 | `Uno o más anuncios no están disponibles para comparar.` | Comparador |
| 404 | `Vendedor no encontrado.` | Perfil de vendedor |
| 404 | `Usuario no encontrado.` | `PATCH /api/admin/usuarios/{id}` |
| 404 | `Recurso no encontrado.` | Ruta que no existe |
| 409 | `Ya existe una cuenta con ese email.` | Registro |
| 422 | `telefono: es obligatorio para vendedores` | Registro |
| 422 | `Formato de imagen no permitido. Usa JPG, PNG o WEBP.` | `POST .../fotos` |
| 422 | `Cada foto debe pesar como máximo 5 MB.` | `POST .../fotos` |
| 422 | `ids: debe ser una lista de números enteros separados por comas` | Comparador |
| 422 | `kilometraje: un vehículo nuevo debe tener como máximo 500 km` | Publicar y editar |
| 422 | `anio: debe estar entre 1980 y <año actual + 1>` | Publicar y editar |
| 429 | `Enviaste demasiados mensajes. Espera un minuto e intenta de nuevo.` | Chat |
| 503 | `El asistente no está configurado. Intenta más tarde.` | Chat |
| 503 | `El asistente alcanzó su límite de uso por hoy. Intenta más tarde.` | Chat |
| 503 | `El asistente no está disponible en este momento. Intenta más tarde.` | Chat |
| 500 | `Error interno del servidor.` | Cualquiera |

Respuestas fijas del chat (código 200):

| Caso | `respuesta` |
|---|---|
| Bloqueado (RN-86) | `No puedo ayudarte con esa solicitud. Solo puedo recomendar y comparar vehículos del catálogo.` |
| Sin resultados (RN-79) | `No encontré vehículos en el catálogo con esos criterios. Prueba con otro presupuesto, otro tipo de vehículo o menos filtros.` |
| Resumen sin LLM (RN-89) | Primera línea: `Estos son los vehículos del catálogo que encontré para tu búsqueda:` |
| Tope diario alcanzado (RN-91) | Primera línea: `El asistente alcanzó su límite de respuestas por hoy. Estos son los vehículos del catálogo que encontré para tu búsqueda:` |
