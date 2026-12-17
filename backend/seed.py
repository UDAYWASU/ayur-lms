from sqlalchemy import select
from app.db import SessionLocal
from app.models import Subject

DATA = {
    1: {"PV": "Padarth Vigyan", "SN": "Samskrit & Ayurved Itihas", "KS": "Kriya Sharir",
        "RS": "Rachana Sharir", "SA1": "Samhita Adhyayan 1"},
    2: {"DG": "Dravyaguna", "RB": "Rasashastra & Bhaishajya Kalpana", "RN": "Rognidan",
        "AT": "Agadtantra", "SW": "Swasthavritta & Yoga", "SA2": "Samhita Adhyayan 2"},
    3: {"KC": "Kaychikitsa", "PK": "Panchakarma", "ST": "Shalya Tantra", "SK": "Shalakya Tantra",
        "PS": "Prasuti & Streerog", "KB": "Kaumarbhritya", "SA3": "Samhita Adhyayan 3",
        "RM": "Research Methodology", "EM": "Emergency Medicine"},
}

with SessionLocal() as db:
    have = set(db.scalars(select(Subject.code)))
    db.add_all(Subject(code=c, name=n, phase=p) for p, s in DATA.items()
               for c, n in s.items() if c not in have)
    db.commit()
print("Subjects seeded")