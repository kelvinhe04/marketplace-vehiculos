"""Dependencias de autenticación y roles, reutilizables en todos los routers.

- `get_current_user`: exige un token válido (accesos Autenticado, Vendedor, Dueño y Admin).
- `get_current_user_optional`: acepta visitantes; un token que no sirve se trata como anónimo.
- `require_roles(...)`: exige además que el usuario tenga uno de los roles indicados.
"""

from collections.abc import Callable
from typing import Annotated

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.core.security import decode_access_token
from app.db import get_db
from app.models.usuario import Usuario

MENSAJE_NO_AUTENTICADO = "No autenticado."
MENSAJE_SESION_INVALIDA = "Sesión inválida o expirada."
MENSAJE_SIN_PERMISO = "No tienes permiso para realizar esta acción."

# auto_error=False: la dependencia decide el mensaje y el código de cada caso.
bearer_scheme = HTTPBearer(auto_error=False)

CredencialesOpcionales = Annotated[HTTPAuthorizationCredentials | None, Depends(bearer_scheme)]
SesionDb = Annotated[Session, Depends(get_db)]


def _error_401(detalle: str) -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail=detalle,
        headers={"WWW-Authenticate": "Bearer"},
    )


def _usuario_del_token(token: str, db: Session) -> Usuario | None:
    """Carga el usuario de la base (RN-8). None si el token no sirve o el usuario está inactivo."""
    usuario_id = decode_access_token(token)
    if usuario_id is None:
        return None
    usuario = db.get(Usuario, usuario_id)
    if usuario is None or not usuario.activo:
        return None
    return usuario


def get_current_user(credenciales: CredencialesOpcionales, db: SesionDb) -> Usuario:
    """Usuario activo dueño del token. 401 si falta el token o no sirve."""
    if credenciales is None:
        raise _error_401(MENSAJE_NO_AUTENTICADO)
    usuario = _usuario_del_token(credenciales.credentials, db)
    if usuario is None:
        raise _error_401(MENSAJE_SESION_INVALIDA)
    return usuario


def get_current_user_optional(credenciales: CredencialesOpcionales, db: SesionDb) -> Usuario | None:
    """Usuario activo dueño del token, o None si no hay token o no sirve (nunca da 401)."""
    if credenciales is None:
        return None
    return _usuario_del_token(credenciales.credentials, db)


def require_roles(*roles: str) -> Callable[[Usuario], Usuario]:
    """Crea una dependencia que deja pasar solo a usuarios con alguno de `roles`.

    Uso: `usuario: Annotated[Usuario, Depends(require_roles("vendedor"))]`.
    Primero se comprueba el token (401) y después el rol (403).
    """

    def dependencia(usuario: Annotated[Usuario, Depends(get_current_user)]) -> Usuario:
        if usuario.rol not in roles:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=MENSAJE_SIN_PERMISO)
        return usuario

    return dependencia
