import hashlib
from datetime import datetime, timedelta, timezone
import jwt
from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pwdlib import PasswordHash
from sqlalchemy.orm import Session
from .db import get_db, settings
from .models import Role, User

hasher = PasswordHash.recommended()
bearer = HTTPBearer()

def _stamp(u: User):  # changes with the password, so old tokens stop working
    return hashlib.sha256(u.password_hash.encode()).hexdigest()[:16]

def make_token(u: User):
    exp = datetime.now(timezone.utc) + timedelta(hours=12)
    return jwt.encode({"sub": str(u.id), "pw": _stamp(u), "exp": exp}, settings.jwt_secret, "HS256")

def current_user(c: HTTPAuthorizationCredentials = Depends(bearer), db: Session = Depends(get_db)) -> User:
    try:
        data = jwt.decode(c.credentials, settings.jwt_secret, algorithms=["HS256"])
    except jwt.PyJWTError:
        raise HTTPException(401, "Invalid or expired token")
    u = db.get(User, int(data["sub"]))
    if not u or not u.is_active or data["pw"] != _stamp(u):
        raise HTTPException(401, "Please log in again")
    return u

def require(*roles: Role):
    def dep(u: User = Depends(current_user)):
        if u.must_change_password:
            raise HTTPException(403, "Change your password first")
        if u.role not in roles:
            raise HTTPException(403, "Not allowed")
        return u
    return dep