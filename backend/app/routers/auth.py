from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from app.core.deps import SesionDb, get_current_user
from app.core.security import (
    create_access_token,
    hash_password,
    verify_password,
    verify_password_de_relleno,
)
from app.models.usuario import Usuario
from app.schemas.auth import AuthRespuesta, LoginEntrada, RegistroEntrada
from app.schemas.usuario import UsuarioRespuesta

router = APIRouter(prefix="/auth", tags=["auth"])

EMAIL_REPETIDO = "Ya existe una cuenta con ese email."
CREDENCIALES_INCORRECTAS = "Email o contraseña incorrectos."
CUENTA_DESACTIVADA = "Tu cuenta está desactivada. Contacta al administrador."


def _respuesta_con_token(usuario: Usuario) -> AuthRespuesta:
    return AuthRespuesta(
        access_token=create_access_token(usuario.id),
        usuario=UsuarioRespuesta.model_validate(usuario),
    )


@router.post("/registro", response_model=AuthRespuesta, status_code=status.HTTP_201_CREATED)
def registro(datos: RegistroEntrada, db: SesionDb) -> AuthRespuesta:
    """Crea una cuenta de comprador o vendedor y deja la sesión iniciada (RN-2 a RN-5, RN-7)."""
    if db.scalar(select(Usuario.id).where(Usuario.email == datos.email)) is not None:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=EMAIL_REPETIDO)

    usuario = Usuario(
        nombre=datos.nombre,
        email=datos.email,
        password_hash=hash_password(datos.password),
        telefono=datos.telefono,
        rol=datos.rol,
    )
    db.add(usuario)
    try:
        db.commit()
    except IntegrityError:
        # Dos registros simultáneos con el mismo email: gana el que llega primero a la base.
        db.rollback()
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=EMAIL_REPETIDO) from None
    return _respuesta_con_token(usuario)


@router.post("/login", response_model=AuthRespuesta)
def login(datos: LoginEntrada, db: SesionDb) -> AuthRespuesta:
    """Inicia sesión con email y contraseña (RN-6, RN-9)."""
    usuario = db.scalar(select(Usuario).where(Usuario.email == datos.email))
    if usuario is None:
        # Misma respuesta y mismo tiempo que con una contraseña incorrecta.
        verify_password_de_relleno(datos.password)
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, CREDENCIALES_INCORRECTAS)
    if not verify_password(datos.password, usuario.password_hash):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, CREDENCIALES_INCORRECTAS)
    if not usuario.activo:
        raise HTTPException(status.HTTP_403_FORBIDDEN, CUENTA_DESACTIVADA)
    return _respuesta_con_token(usuario)


@router.get("/me", response_model=UsuarioRespuesta)
def me(usuario: Annotated[Usuario, Depends(get_current_user)]) -> Usuario:
    """Devuelve el usuario dueño del token."""
    return usuario
