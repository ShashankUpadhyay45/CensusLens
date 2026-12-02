"""Authentication routes for CensusLens."""
import re
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field, field_validator

from ..auth import create_access_token, hash_password, require_user, verify_password
from ..database import get_connection

router = APIRouter(prefix="/api/auth", tags=["Authentication"])
EMAIL_REGEX = re.compile(r"^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$")


class LoginRequest(BaseModel):
    email: str
    password: str


class RegisterRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=80)
    email: str = Field(..., min_length=5, max_length=120)
    password: str = Field(..., min_length=6, max_length=100)

    @field_validator("email")
    @classmethod
    def validate_email(cls, v: str) -> str:
        cleaned = v.strip().lower()
        if not EMAIL_REGEX.match(cleaned):
            raise ValueError("Invalid email address format")
        return cleaned


@router.post("/login")
def login(payload: LoginRequest):
    conn = get_connection()
    try:
        user = conn.execute(
            "SELECT * FROM users WHERE LOWER(email) = LOWER(?)",
            (payload.email.strip(),),
        ).fetchone()
        if not user or not verify_password(payload.password, user["password_hash"]):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid email or password",
            )
        token = create_access_token(
            {"sub": str(user["id"]), "email": user["email"], "name": user["name"], "role": user["role"]}
        )
        return {
            "access_token": token,
            "token_type": "bearer",
            "user": {
                "id": user["id"],
                "name": user["name"],
                "email": user["email"],
                "role": user["role"],
            },
        }
    finally:
        conn.close()


@router.post("/register", status_code=status.HTTP_201_CREATED)
def register(payload: RegisterRequest):
    conn = get_connection()
    try:
        existing = conn.execute(
            "SELECT id FROM users WHERE LOWER(email) = LOWER(?)", (payload.email.strip(),)
        ).fetchone()
        if existing:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="An account with this email already exists",
            )
        now_iso = datetime.now(timezone.utc).isoformat()
        pw_hash = hash_password(payload.password)
        cur = conn.cursor()
        cur.execute(
            "INSERT INTO users (name, email, password_hash, role, created_at) VALUES (?, ?, ?, 'analyst', ?)",
            (payload.name.strip(), payload.email.strip().lower(), pw_hash, now_iso),
        )
        user_id = cur.lastrowid
        conn.commit()
        token = create_access_token(
            {"sub": str(user_id), "email": payload.email.strip().lower(), "name": payload.name.strip(), "role": "analyst"}
        )
        return {
            "access_token": token,
            "token_type": "bearer",
            "user": {
                "id": user_id,
                "name": payload.name.strip(),
                "email": payload.email.strip().lower(),
                "role": "analyst",
            },
        }
    finally:
        conn.close()


@router.get("/me")
def me(current_user: dict = Depends(require_user)):
    return {
        "id": int(current_user["sub"]),
        "name": current_user["name"],
        "email": current_user["email"],
        "role": current_user["role"],
    }
