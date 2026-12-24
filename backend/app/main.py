from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from .db import settings
from .routers import auth, users
from .routers import academics, auth, timetable, users , attendance,content, assessments,promotion,mentor,reports,leaves,notices

app = FastAPI(title="Ayur LMS")
app.add_middleware(CORSMiddleware, allow_origins=settings.cors_origins,
                   allow_methods=["*"], allow_headers=["*"])


app.include_router(academics.router)
app.include_router(timetable.router)
app.include_router(auth.router)
app.include_router(users.router)
app.include_router(attendance.router)
app.include_router(content.router)
app.include_router(assessments.router)
app.include_router(promotion.router)
app.include_router(mentor.router)
app.include_router(reports.router)
app.include_router(leaves.router)
app.include_router(notices.router)

@app.get("/health")
def health():
    return {"ok": True}