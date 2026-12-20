
from sqlalchemy import select
from app.db import SessionLocal
from app.models import Subject

DATA = {
    1: {
        "AyUG-SN & AI": "Sanskrit & Ayurved Itihas",
        "AyUG-PV": "Padarth Vigyan",
        "AyUG-KS": "Kriya Sharir",
        "AyUG-RS": "Rachana Sharir",
        "AyUG-SA1": "Samhita Adhyayan 1",
    },
    2: {
        "AyUG-DG": "Dravyaguna",
        "AyUG-RB": "Rasashastra & Bhaishajya Kalpana",
        "AyUG-RN": "Rognidan",
        "AyUG-AT": "Agadtantra",
        "AyUG-SA2": "Samhita Adhyayan 2",
        "AyUG-SW": "Swasthavritta & Yoga",
    },
    3: {
        "AyUG-KC": "Kayachikitsa",
        "AyUG-PK": "Panchakarma",
        "AyUG-ST": "Shalya Tantra",
        "AyUG-SL": "Shalakya Tantra",
        "AyUG-PS": "Prasuti & Streeroga",
        "AyUG-KB": "Kaumarbhritya",
        "AyUG-SA3": "Samhita Adhyayan 3",
        "AyUG-EM": "Emergency Medicine",
        "AyUG-RM": "Research Methodology",
    },
}

with SessionLocal() as db:
    have = set(db.scalars(select(Subject.code)))

    db.add_all(
        Subject(code=code, name=name, phase=phase)
        for phase, subjects in DATA.items()
        for code, name in subjects.items()
        if code not in have
    )

    db.commit()

print("BAMS subjects seeded successfully!")
