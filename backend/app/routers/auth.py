from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session
from ..db import get_db
from ..models import User
from ..security import current_user, hasher, make_token

router = APIRouter(prefix="/auth", tags=["auth"])

class Login(BaseModel):
    login_id: str
    password: str

class ChangePassword(BaseModel):
    old_password: str
    new_password: str = Field(min_length=8)

def session_for(u: User):
    return {"token": make_token(u), "name": u.name, "role": u.role,
            "must_change_password": u.must_change_password}

@router.post("/login")
def login(body: Login, db: Session = Depends(get_db)):
    u = db.scalar(select(User).where(User.login_id == body.login_id.strip()))
    if not u or not u.is_active or not hasher.verify(body.password, u.password_hash):
        raise HTTPException(401, "Wrong ID or password")
    return session_for(u)

@router.post("/change-password")
def change(body: ChangePassword, u: User = Depends(current_user), db: Session = Depends(get_db)):
    if not hasher.verify(body.old_password, u.password_hash) or body.old_password == body.new_password:
        raise HTTPException(400, "Old password is wrong or new one is the same")
    u.password_hash = hasher.hash(body.new_password)
    u.must_change_password = False
    db.commit()
    return session_for(u)