from getpass import getpass
from app.db import SessionLocal
from app.models import Role, User
from app.security import hasher

login_id, name, pw = input("Login ID: ").strip(), input("Name: ").strip(), getpass("Password: ")
assert len(pw) >= 8, "Use at least 8 characters"
with SessionLocal() as db:
    db.add(User(login_id="superad@ad.com", name="Parul Nandgaonkar", role=Role.super_admin,
                password_hash=hasher.hash("LMS@superad26"), must_change_password=False))
    db.commit()
print("Super admin created")