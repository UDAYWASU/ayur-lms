import secrets
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from ..db import get_db
from ..models import Department, Role, User
from ..security import hasher, require

router = APIRouter(tags=["users"])

CAN_CREATE = {
    Role.super_admin: {Role.principal, Role.hod, Role.teacher, Role.student},
    Role.principal: {Role.hod},
    Role.hod: {Role.teacher},
}
issuer = require(*CAN_CREATE)

class NewUser(BaseModel):
    login_id: str
    name: str
    role: Role
    department_id: int | None = None

class NewDepartment(BaseModel):
    name: str

def set_temp_password(u: User):
    temp = secrets.token_urlsafe(8)
    u.password_hash = hasher.hash(temp)
    u.must_change_password = True
    return temp

@router.post("/departments")
def add_department(body: NewDepartment, db: Session = Depends(get_db),
                   _=Depends(require(Role.super_admin))):
    d = Department(name=body.name.strip())
    db.add(d)
    try:
        db.commit()
    except IntegrityError:
        raise HTTPException(409, "Department exists")
    return {"id": d.id, "name": d.name}

@router.get("/departments")
def departments(db: Session = Depends(get_db), _=Depends(issuer)):
    return [{"id": d.id, "name": d.name} for d in db.scalars(select(Department).order_by(Department.name))]

@router.post("/users")
def create_user(body: NewUser, me: User = Depends(issuer), db: Session = Depends(get_db)):
    if body.role not in CAN_CREATE[me.role]:
        raise HTTPException(403, f"You cannot create a {body.role.value}")
    dept = me.department_id if me.role == Role.hod else body.department_id
    if body.role in (Role.hod, Role.teacher) and not (dept and db.get(Department, dept)):
        raise HTTPException(400, "A valid department is required")
    if body.role not in (Role.hod, Role.teacher):
        dept = None
    u = User(login_id=body.login_id.strip(), name=body.name.strip(), role=body.role,
             department_id=dept, created_by=me.id)
    temp = set_temp_password(u)
    db.add(u)
    try:
        db.commit()
    except IntegrityError:
        raise HTTPException(409, "Login ID already exists")
    return {"id": u.id, "login_id": u.login_id, "temp_password": temp}

def manageable(user_id: int, me: User = Depends(issuer), db: Session = Depends(get_db)):
    u = db.get(User, user_id)
    if not u or u.id == me.id or (me.role != Role.super_admin and u.created_by != me.id):
        raise HTTPException(404, "User not found")
    return u

@router.get("/users")
def list_users(me: User = Depends(issuer), db: Session = Depends(get_db)):
    q = select(User).order_by(User.name)
    if me.role != Role.super_admin:
        q = q.where(User.created_by == me.id)
    return [{"id": u.id, "login_id": u.login_id, "name": u.name, "role": u.role,
             "is_active": u.is_active} for u in db.scalars(q)]

@router.post("/users/{user_id}/reset-password")
def reset(u: User = Depends(manageable), db: Session = Depends(get_db)):
    temp = set_temp_password(u)
    db.commit()
    return {"temp_password": temp}

@router.post("/users/{user_id}/toggle-active")
def toggle(u: User = Depends(manageable), db: Session = Depends(get_db)):
    u.is_active = not u.is_active
    db.commit()
    return {"is_active": u.is_active}