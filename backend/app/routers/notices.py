import time
from datetime import date, datetime, timedelta, timezone
from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session
from ..db import get_db
from ..models import Notice, Role, User
from ..security import require

router = APIRouter(prefix="/notices", tags=["notices"])
poster = require(Role.super_admin, Role.principal)
IST = timezone(timedelta(hours=5, minutes=30))
TTL = 600
_cache: dict = {"at": 0.0, "data": None}

class NewNotice(BaseModel):
    title: str = Field(min_length=3, max_length=150)
    body: str = Field(min_length=3, max_length=1000)
    expires_on: date | None = None

@router.get("/public")
def public(resp: Response, db: Session = Depends(get_db)):
    """No login needed. Served from memory, so most calls never touch the database."""
    if _cache["data"] is None or time.time() - _cache["at"] > TTL:
        rows = db.scalars(select(Notice).order_by(Notice.id.desc()).limit(30)).all()
        _cache["data"] = [{"id": n.id, "title": n.title, "body": n.body,
                           "date": n.created_at.date().isoformat(), "expires_on": n.expires_on} for n in rows]
        _cache["at"] = time.time()
    resp.headers["Cache-Control"] = "public, max-age=300"
    today = datetime.now(IST).date()
    return [{k: v for k, v in n.items() if k != "expires_on"} for n in _cache["data"]
            if not n["expires_on"] or n["expires_on"] >= today][:10]

@router.get("")
def list_all(db: Session = Depends(get_db), _=Depends(poster)):
    q = select(Notice, User.name).join(User, User.id == Notice.created_by).order_by(Notice.id.desc())
    return [{"id": n.id, "title": n.title, "body": n.body, "expires_on": n.expires_on,
             "created_at": n.created_at, "by": by} for n, by in db.execute(q)]

@router.post("")
def create(b: NewNotice, me: User = Depends(poster), db: Session = Depends(get_db)):
    db.add(Notice(created_by=me.id, title=b.title.strip(), body=b.body.strip(), expires_on=b.expires_on))
    db.commit()
    _cache["data"] = None
    return {"ok": True}

@router.delete("/{nid}")
def delete(nid: int, db: Session = Depends(get_db), _=Depends(poster)):
    n = db.get(Notice, nid)
    if not n:
        raise HTTPException(404, "Not found")
    db.delete(n)
    db.commit()
    _cache["data"] = None
    return {"ok": True}