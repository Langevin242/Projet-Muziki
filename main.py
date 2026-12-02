from fastapi import FastAPI, Header, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import HTMLResponse
from pydantic import BaseModel
from sqlalchemy import create_engine, Column, Integer, String, DateTime, Float
from sqlalchemy.orm import declarative_base, sessionmaker
from datetime import datetime
import hashlib
import hmac
import json
import os
import random, string
import re
import time
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode, urlparse
from urllib.request import Request as UrlRequest, urlopen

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

class StripeCheckoutDB(Base):
    __tablename__ = "stripe_checkouts"
    id = Column(Integer, primary_key=True, index=True)
    checkout_session_id = Column(String, unique=True, index=True, nullable=False)
    subscription_id = Column(String, index=True, nullable=True)
    payment_status = Column(String, default="pending", nullable=False)
    subscription_status = Column(String, default="incomplete", nullable=False)
    current_period_end = Column(Integer, nullable=True)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

class StripeWebhookEventDB(Base):
    __tablename__ = "stripe_webhook_events"
    id = Column(Integer, primary_key=True, index=True)
    event_id = Column(String, unique=True, index=True, nullable=False)
    received_at = Column(DateTime, default=datetime.utcnow)

Base.metadata.create_all(bind=engine)
app = FastAPI()
cors_origins = [
    origin.strip()
    for origin in os.getenv(
        "CORS_ALLOWED_ORIGINS",
        "http://localhost:5173,http://127.0.0.1:5173",
    ).split(",")
    if origin.strip()
]
app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins,
    allow_credentials=False,
    allow_methods=["GET", "POST", "PATCH", "OPTIONS"],
    allow_headers=["Content-Type", "Stripe-Signature"],
)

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

class StripeCheckoutRequest(BaseModel):
    email: str = ""

def _stripe_api_request(path, fields=None):
    secret_key = os.getenv("STRIPE_SECRET_KEY", "").strip()
    if not secret_key.startswith("sk_"):
        raise HTTPException(status_code=503, detail="Paiement Stripe non configuré.")

    body = urlencode(fields or {}).encode("utf-8") if fields is not None else None
    request = UrlRequest(
        f"https://api.stripe.com/v1/{path}",
        data=body,
        headers={
            "Authorization": f"Bearer {secret_key}",
            "Content-Type": "application/x-www-form-urlencoded",
        },
        method="POST" if body is not None else "GET",
    )
    try:
        with urlopen(request, timeout=15) as response:
            return json.loads(response.read().decode("utf-8"))
    except (HTTPError, URLError, TimeoutError, ValueError):
        raise HTTPException(status_code=502, detail="Le service de paiement est momentanément indisponible.")

def _verify_stripe_signature(payload, signature_header, webhook_secret):
    parts = {}
    signatures = []
    for item in (signature_header or "").split(","):
        key, separator, value = item.partition("=")
        if not separator:
            continue
        if key == "v1":
            signatures.append(value)
        else:
            parts[key] = value
    try:
        timestamp = int(parts["t"])
    except (KeyError, ValueError):
        return False
    if abs(int(time.time()) - timestamp) > 300:
        return False

    signed_payload = f"{timestamp}.".encode("utf-8") + payload
    expected = hmac.new(
        webhook_secret.encode("utf-8"),
        signed_payload,
        hashlib.sha256,
    ).hexdigest()
    return any(hmac.compare_digest(expected, signature) for signature in signatures)

# --- ROUTES ---
@app.post("/api/stripe/checkout-session")
def create_stripe_checkout_session(data: StripeCheckoutRequest):
    price_id = os.getenv("STRIPE_PRICE_ID", "").strip()
    public_app_url = os.getenv("MUZIKI_PUBLIC_APP_URL", "").strip().rstrip("/")
    parsed_url = urlparse(public_app_url)
    is_local_http = parsed_url.hostname in {"localhost", "127.0.0.1"} and parsed_url.scheme == "http"
    if not price_id.startswith("price_") or not parsed_url.netloc or (
        parsed_url.scheme != "https" and not is_local_http
    ):
        raise HTTPException(status_code=503, detail="Le paiement Stripe n’est pas configuré.")
    if data.email and not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", data.email.strip()):
        raise HTTPException(status_code=422, detail="Adresse e-mail invalide.")

    fields = {
        "mode": "subscription",
        "line_items[0][price]": price_id,
        "line_items[0][quantity]": "1",
        "success_url": f"{public_app_url}/?billing=success&session_id={{CHECKOUT_SESSION_ID}}",
        "cancel_url": f"{public_app_url}/?billing=cancelled",
    }
    if data.email.strip():
        fields["customer_email"] = data.email.strip()

    checkout = _stripe_api_request("checkout/sessions", fields)
    session_id = checkout.get("id")
    checkout_url = checkout.get("url")
    if not session_id or not checkout_url:
        raise HTTPException(status_code=502, detail="Stripe n’a pas créé la session de paiement.")

    db = SessionLocal()
    try:
        db.add(StripeCheckoutDB(checkout_session_id=session_id))
        db.commit()
    except Exception:
        db.rollback()
        raise HTTPException(status_code=503, detail="Impossible d’enregistrer la session de paiement.")
    finally:
        db.close()
    return {"sessionId": session_id, "url": checkout_url}

@app.get("/api/stripe/payment-status/{session_id}")
def get_stripe_payment_status(session_id: str):
    if not session_id.startswith(("cs_test_", "cs_live_")):
        raise HTTPException(status_code=404, detail="Session de paiement introuvable.")
    db = SessionLocal()
    try:
        checkout = db.query(StripeCheckoutDB).filter_by(checkout_session_id=session_id).first()
        if not checkout:
            raise HTTPException(status_code=404, detail="Session de paiement introuvable.")
        return {
            "paymentStatus": checkout.payment_status,
            "subscriptionStatus": checkout.subscription_status,
            "currentPeriodEnd": checkout.current_period_end,
            "confirmedByWebhook": checkout.payment_status == "paid",
        }
    finally:
        db.close()

@app.post("/api/stripe/webhook")
async def stripe_webhook(
    request: Request,
    stripe_signature: str = Header(default="", alias="Stripe-Signature"),
):
    webhook_secret = os.getenv("STRIPE_WEBHOOK_SECRET", "").strip()
    if not webhook_secret.startswith("whsec_"):
        raise HTTPException(status_code=503, detail="Webhook Stripe non configuré.")
    payload = await request.body()
    if not _verify_stripe_signature(payload, stripe_signature, webhook_secret):
        raise HTTPException(status_code=400, detail="Signature Stripe invalide.")
    try:
        event = json.loads(payload.decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError):
        raise HTTPException(status_code=400, detail="Événement Stripe invalide.")

    event_id = event.get("id")
    event_type = event.get("type")
    obj = event.get("data", {}).get("object", {})
    if not event_id or not event_type:
        raise HTTPException(status_code=400, detail="Événement Stripe incomplet.")

    db = SessionLocal()
    try:
        if db.query(StripeWebhookEventDB).filter_by(event_id=event_id).first():
            return {"received": True}

        if event_type == "checkout.session.completed":
            session_id = obj.get("id")
            checkout = db.query(StripeCheckoutDB).filter_by(checkout_session_id=session_id).first()
            if checkout and obj.get("mode") == "subscription":
                checkout.payment_status = obj.get("payment_status") or "unpaid"
                subscription_id = obj.get("subscription")
                if isinstance(subscription_id, dict):
                    subscription_id = subscription_id.get("id")
                if subscription_id and checkout.payment_status == "paid":
                    subscription = _stripe_api_request(f"subscriptions/{subscription_id}")
                    checkout.subscription_id = subscription_id
                    checkout.subscription_status = subscription.get("status", "unknown")
                    checkout.current_period_end = subscription.get("current_period_end")
        elif event_type in {"customer.subscription.updated", "customer.subscription.deleted"}:
            subscription_id = obj.get("id")
            checkout = db.query(StripeCheckoutDB).filter_by(subscription_id=subscription_id).first()
            if checkout:
                checkout.subscription_status = (
                    "canceled" if event_type == "customer.subscription.deleted"
                    else obj.get("status", "unknown")
                )
                checkout.current_period_end = obj.get("current_period_end")
                if event_type == "customer.subscription.deleted":
                    checkout.payment_status = "canceled"

        db.add(StripeWebhookEventDB(event_id=event_id))
        db.commit()
        return {"received": True}
    except HTTPException:
        db.rollback()
        raise
    except Exception:
        db.rollback()
        raise HTTPException(status_code=503, detail="Impossible d’enregistrer l’événement Stripe.")
    finally:
        db.close()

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
