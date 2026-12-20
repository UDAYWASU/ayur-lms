from sqlalchemy import text
from app.db import SessionLocal, engine

print("Database:", engine.url.render_as_string(hide_password=True))
if input("Type RESET to erase ALL data: ") != "RESET":
    raise SystemExit("Cancelled")
with SessionLocal() as db:
    names = db.scalars(text(
        "SELECT tablename FROM pg_tables WHERE schemaname='public' AND tablename <> 'alembic_version'")).all()
    db.execute(text("TRUNCATE TABLE " + ", ".join(f'"{n}"' for n in names) + " RESTART IDENTITY CASCADE"))
    db.commit()
print("Cleared", len(names), "tables")