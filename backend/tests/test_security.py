"""Security controls that run without external services."""

from datetime import timedelta
from types import SimpleNamespace
import uuid

import pytest
from fastapi import HTTPException

from app.api.deps import get_current_admin
from app.api.routes.users import _require_owner_or_admin
from app.core.security import create_access_token, decode_token, hash_password, verify_password


def test_password_hash_is_not_plaintext_and_verifies():
    password = "StrongExample123!"
    password_hash = hash_password(password)

    assert password_hash != password
    assert verify_password(password, password_hash)
    assert not verify_password("wrong-password", password_hash)


def test_signed_token_round_trip():
    token = create_access_token(
        {"sub": "22222222-2222-2222-2222-222222222201"},
        expires_delta=timedelta(minutes=5),
    )
    payload = decode_token(token)

    assert payload is not None
    assert payload["sub"] == "22222222-2222-2222-2222-222222222201"


def test_tampered_token_is_rejected():
    token = create_access_token({"sub": "22222222-2222-2222-2222-222222222201"})
    header, payload, signature = token.split(".")
    middle = len(signature) // 2
    replacement = "a" if signature[middle] != "a" else "b"
    tampered_signature = f"{signature[:middle]}{replacement}{signature[middle + 1:]}"
    tampered = ".".join((header, payload, tampered_signature))

    assert decode_token(tampered) is None


@pytest.mark.asyncio
async def test_admin_dependency_rejects_normal_user():
    with pytest.raises(HTTPException) as error:
        await get_current_admin(SimpleNamespace(is_admin=False))

    assert error.value.status_code == 403


def test_owner_check_rejects_cross_user_access():
    owner_id = uuid.UUID("22222222-2222-2222-2222-222222222201")
    other_id = uuid.UUID("22222222-2222-2222-2222-222222222202")
    user = SimpleNamespace(id=owner_id, is_admin=False)

    with pytest.raises(HTTPException) as error:
        _require_owner_or_admin(user, other_id)

    assert error.value.status_code == 403


def test_owner_check_allows_owner_and_admin():
    owner_id = uuid.UUID("22222222-2222-2222-2222-222222222201")
    other_id = uuid.UUID("22222222-2222-2222-2222-222222222202")

    _require_owner_or_admin(SimpleNamespace(id=owner_id, is_admin=False), owner_id)
    _require_owner_or_admin(SimpleNamespace(id=owner_id, is_admin=True), other_id)
