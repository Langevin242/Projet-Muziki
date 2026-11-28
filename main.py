from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import HTMLResponse
from pydantic import BaseModel
from sqlalchemy import create_engine, Column, Integer, String, DateTime, Float
from sqlalchemy.orm import declarative_base, sessionmaker
from datetime import datetime
import random, string

SQLALCHEMY_DATABASE_URL = "sqlite:///./mouziki.db"
engine = create_engine(SQLALCHEMY_DATABASE_URL, connect_args={"check_same_thread": False})
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()

# --- MODÈLES ---
class MembreDB(Base):
    __tablename__ = "membres"
    id = Column(Integer, primary_key=True, index=True)
    nom = Column(String, index=True)
    telephone = Column(String, nullable=True)
    email = Column(String, nullable=True)
    adresse = Column(String, nullable=True)
    nom_conjoint = Column(String, nullable=True)
    noms_enfants = Column(String, nullable=True)
    nom_pere = Column(String, nullable=True)
    nom_mere = Column(String, nullable=True)
    statut = Column(String, default="retard")

class DocumentDB(Base):
    __tablename__ = "documents"
    id = Column(Integer, primary_key=True, index=True)
    titre = Column(String)
    type_doc = Column(String)
    date_evenement = Column(String)
    contenu = Column(String)
    date_creation = Column(DateTime, default=datetime.utcnow)

class DepenseDB(Base):
    __tablename__ = "depenses"
    id = Column(Integer, primary_key=True, index=True)
    motif = Column(String)
    montant = Column(Float)
    date_creation = Column(DateTime, default=datetime.utcnow)

class PretDB(Base):
    __tablename__ = "prets"
    id = Column(Integer, primary_key=True, index=True)
    nom_membre = Column(String)
    montant = Column(Float)
    motif = Column(String)
    date_creation = Column(DateTime, default=datetime.utcnow)

class AbsenceDB(Base):
    __tablename__ = "absences"
    id = Column(Integer, primary_key=True, index=True)
    nom_membre = Column(String)
    motif = Column(String)
    date_creation = Column(DateTime, default=datetime.utcnow)

class AuditLog(Base):
    __tablename__ = "audit_logs"
    id = Column(Integer, primary_key=True, index=True)
    action = Column(String)
    details = Column(String)
    date = Column(DateTime, default=datetime.utcnow)

Base.metadata.create_all(bind=engine)
app = FastAPI()
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

db = SessionLocal()
if db.query(MembreDB).count() == 0:
    db.add_all([
        MembreDB(nom="Marie Kabila", telephone="+243810000001", email="marie@email.com", statut="paye"),
        MembreDB(nom="Jean Mukendi", telephone="+243820000002", email="jean@email.com", statut="retard"),
        MembreDB(nom="Sylvie Ngoy", telephone="+243890000003", email="sylvie@email.com", statut="retard"),
    ])
    db.add(PretDB(nom_membre="Paul Ilunga", montant=50000, motif="Frais de scolarité"))
    db.add(AbsenceDB(nom_membre="Jean Mukendi", motif="Travail"))
    db.commit()
db.close()

# --- SCHÉMAS ---
class NouveauMembre(BaseModel):
    nom: str
    telephone: str = ""
    email: str = ""
    adresse: str = ""
    nom_conjoint: str = ""
    noms_enfants: str = ""
    nom_pere: str = ""
    nom_mere: str = ""

class ModifStatut(BaseModel):
    statut: str

class NouvelleDepense(BaseModel):
    motif: str
    montant: float

class NouveauPret(BaseModel):
    nom_membre: str
    montant: float
    motif: str

class NouvelleAbsence(BaseModel):
    nom_membre: str
    motif: str

class NouveauDoc(BaseModel):
    titre: str
    type_doc: str
    date_evenement: str
    contenu: str

class GenererCode(BaseModel):
    role: str

# --- ROUTES ---
@app.get("/api/membres")
def get_membres():
    db = SessionLocal()
    membres = db.query(MembreDB).all()
    db.close()
    return [
        {
            "id": m.id,
            "nom": m.nom,
            "telephone": m.telephone,
            "email": m.email,
            "adresse": m.adresse,
            "nom_conjoint": m.nom_conjoint,
            "noms_enfants": m.noms_enfants,
            "nom_pere": m.nom_pere,
            "nom_mere": m.nom_mere,
            "statut": m.statut,
        }
        for m in membres
    ]

@app.post("/api/membres")
def ajouter_membre(membre: NouveauMembre):
    db = SessionLocal()
    nouveau = MembreDB(**membre.dict(), statut="retard")
    db.add(nouveau)
    db.add(AuditLog(action="Ajout membre", details=f"{membre.nom} ajouté"))
    db.commit()
    db.close()
    return {"success": True}

@app.patch("/api/membres/{membre_id}/statut")
def changer_statut(membre_id: int, data: ModifStatut):
    db = SessionLocal()
    membre = db.query(MembreDB).filter(MembreDB.id == membre_id).first()
    if membre:
        membre.statut = data.statut
        db.add(AuditLog(action="Statut membre", details=f"{membre.nom} -> {data.statut}"))
        db.commit()
    db.close()
    return {"success": True}

@app.post("/api/payer/{membre_id}")
def payer(membre_id: int, mode: str = "cash"):
    db = SessionLocal()
    membre = db.query(MembreDB).filter(MembreDB.id == membre_id).first()
    if membre:
        membre.statut = "paye"
        db.add(AuditLog(action="Paiement", details=f"{membre.nom} a payé ({mode})"))
        db.commit()
    db.close()
    return {"success": True}

@app.get("/api/recu/{membre_id}", response_class=HTMLResponse)
def recu_paiement(membre_id: int):
    db = SessionLocal()
    membre = db.query(MembreDB).filter(MembreDB.id == membre_id).first()
    db.close()
    if not membre:
        raise HTTPException(status_code=404, detail="Membre introuvable")
    return f"""
    <html>
      <head><meta charset="utf-8"><title>Reçu - {membre.nom}</title></head>
      <body style="font-family:system-ui;padding:32px;max-width:480px;margin:auto;">
        <h2>Mouziki Matete 1 — Reçu de cotisation</h2>
        <p><strong>Membre :</strong> {membre.nom}</p>
        <p><strong>Statut :</strong> {membre.statut.upper()}</p>
        <p><strong>Date d'édition :</strong> {datetime.now().strftime("%d/%m/%Y %H:%M")}</p>
        <button onclick="window.print()" style="padding:10px 18px;cursor:pointer;">Imprimer / PDF</button>
      </body>
    </html>
    """

@app.get("/api/depenses")
def get_depenses():
    db = SessionLocal()
    dep = db.query(DepenseDB).order_by(DepenseDB.date_creation.desc()).all()
    db.close()
    return [{"id": d.id, "motif": d.motif, "montant": d.montant, "date": d.date_creation.strftime("%d/%m/%Y")} for d in dep]

@app.post("/api/depenses")
def ajouter_depense(dep: NouvelleDepense):
    db = SessionLocal()
    db.add(DepenseDB(**dep.dict()))
    db.add(AuditLog(action="Dépense", details=f"{dep.motif} (-{dep.montant} CDF)"))
    db.commit()
    db.close()
    return {"success": True}

@app.get("/api/prets")
def get_prets():
    db = SessionLocal()
    prets = db.query(PretDB).order_by(PretDB.date_creation.desc()).all()
    db.close()
    return [{"id": p.id, "nom_membre": p.nom_membre, "montant": p.montant, "motif": p.motif, "date": p.date_creation.strftime("%d/%m/%Y")} for p in prets]

@app.post("/api/prets")
def ajouter_pret(pret: NouveauPret):
    db = SessionLocal()
    db.add(PretDB(**pret.dict()))
    db.add(AuditLog(action="Prêt", details=f"Prêt de {pret.montant} CDF à {pret.nom_membre}"))
    db.commit()
    db.close()
    return {"success": True}

@app.get("/api/absences")
def get_absences():
    db = SessionLocal()
    absences = db.query(AbsenceDB).order_by(AbsenceDB.date_creation.desc()).all()
    db.close()
    return [{"id": a.id, "nom_membre": a.nom_membre, "motif": a.motif, "date": a.date_creation.strftime("%d/%m/%Y")} for a in absences]

@app.post("/api/absences")
def ajouter_absence(abs: NouvelleAbsence):
    db = SessionLocal()
    db.add(AbsenceDB(**abs.dict()))
    db.add(AuditLog(action="Absence", details=f"{abs.nom_membre} absent : {abs.motif}"))
    db.commit()
    db.close()
    return {"success": True}

@app.get("/api/documents")
def get_docs():
    db = SessionLocal()
    docs = db.query(DocumentDB).order_by(DocumentDB.date_creation.desc()).all()
    db.close()
    return [{"id": d.id, "titre": d.titre, "type_doc": d.type_doc, "date_evenement": d.date_evenement, "contenu": d.contenu} for d in docs]

@app.post("/api/documents")
def ajouter_doc(doc: NouveauDoc):
    db = SessionLocal()
    db.add(DocumentDB(**doc.dict()))
    db.add(AuditLog(action="Document", details=f"Document : {doc.titre}"))
    db.commit()
    db.close()
    return {"success": True}

@app.get("/api/dashboard")
def dashboard():
    db = SessionLocal()
    total = db.query(MembreDB).count()
    payes = db.query(MembreDB).filter(MembreDB.statut == "paye").count()

    total_cotisations = payes * 2000
    total_depenses = sum([d.montant for d in db.query(DepenseDB).all()])
    total_prets = sum([p.montant for p in db.query(PretDB).all()])
    tresorerie = 482000 + total_cotisations - total_depenses - total_prets

    db.close()
    return {
        "tresorerie": tresorerie,
        "total_prets": total_prets,
        "taux_recouvrement": round((payes / total) * 100) if total > 0 else 0,
        "membres_actifs": total,
        "en_retard": total - payes,
    }

@app.post("/api/acces/generer")
def generer_code(data: GenererCode):
    code = "MZK-" + "".join(random.choices(string.ascii_uppercase + string.digits, k=4))
    return {"code": code}
