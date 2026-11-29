from datetime import UTC, datetime, timedelta
from functools import lru_cache

import jwt
from pwdlib import PasswordHash

from app.config import get_settings

ALGORITMO_JWT = "HS256"

# Argon2 con los parámetros recomendados por pwdlib (RN-4).
_password_hash = PasswordHash.recommended()


def hash_password(password: str) -> str:
    return _password_hash.hash(password)


def verify_password(password: str, password_hash: str) -> bool:
    return _password_hash.verify(password, password_hash)


@lru_cache
def _hash_de_relleno() -> str:
    return _password_hash.hash("contraseña-de-relleno")


def verify_password_de_relleno(password: str) -> None:
    """Gasta el mismo tiempo que una verificación real.

    Se usa cuando el email no existe, para que el tiempo de respuesta del login no delate
    si la cuenta existe (RN-6).
    """
    _password_hash.verify(password, _hash_de_relleno())


def create_access_token(usuario_id: int) -> str:
    """JWT HS256 con `sub` = id del usuario (texto) y `exp` según JWT_EXPIRES_MINUTES (RN-7)."""
    settings = get_settings()
    expira = datetime.now(UTC) + timedelta(minutes=settings.jwt_expires_minutes)
    payload = {"sub": str(usuario_id), "exp": expira}
    return jwt.encode(payload, settings.jwt_secret, algorithm=ALGORITMO_JWT)


def decode_access_token(token: str) -> int | None:
    """Devuelve el id del usuario del token, o None si no sirve (mal firmado, expirado, etc.)."""
    try:
        payload = jwt.decode(
            token,
            get_settings().jwt_secret,
            algorithms=[ALGORITMO_JWT],
            options={"require": ["exp", "sub"]},
        )
        return int(payload["sub"])
    except (jwt.PyJWTError, ValueError):
        return None
