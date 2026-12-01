import React, { useState, useEffect } from "react";
import { createPortal } from "react-dom";

export default function LangevincomBadge() {
  const [open, setOpen] = useState(false);
  const [activeTab, setActiveTab] = useState("presentation"); // "presentation" | "messagerie" | "devis"

  // État messagerie directe
  const [msgNom, setMsgNom] = useState("");
  const [msgContact, setMsgContact] = useState("");
  const [msgSujet, setMsgSujet] = useState("");
  const [msgTexte, setMsgTexte] = useState("");
  const [msgEnvoyes, setMsgEnvoyes] = useState([]);

  // État devis personnalisé
  const [devisNom, setDevisNom] = useState("");
  const [devisOrganisation, setDevisOrganisation] = useState("");
  const [devisEmail, setDevisEmail] = useState("");
  const [devisTypeProjet, setDevisTypeProjet] = useState("Application web & gestion");
  const [devisBudget, setDevisBudget] = useState("1 500  – 5 000 ");
  const [devisDetails, setDevisDetails] = useState("");
  const [devisValide, setDevisValide] = useState(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  const handleEnvoyerMessage = (e) => {
    e.preventDefault();
    if (!msgTexte.trim()) return;

    const nouveauMessage = {
      id: Date.now(),
      date: new Date().toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }),
      expediteur: msgNom.trim() || "Visiteur",
      contact: msgContact.trim() || "Non précisé",
      sujet: msgSujet.trim() || "Prise de contact",
      contenu: msgTexte.trim(),
    };

    setMsgEnvoyes((prev) => [nouveauMessage, ...prev]);
    setMsgSujet("");
    setMsgTexte("");
  };

  const handleDemandeDevis = (e) => {
    e.preventDefault();
    if (!devisDetails.trim()) return;

    setDevisValide({
      id: `DEV-${Math.floor(100000 + Math.random() * 900000)}`,
      nom: devisNom.trim() || "Client",
      organisation: devisOrganisation.trim() || "Structure indépendante",
      email: devisEmail.trim() || "langevicom@gmail.com",
      typeProjet: devisTypeProjet,
      budget: devisBudget,
      details: devisDetails.trim(),
    });
  };

  if (typeof document === "undefined") return null;

  return createPortal(
    <>
      {/* Logo circulaire fixe en bas à gauche */}
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Langevincom — Éditeur de logiciels"
        title="Découvrir Langevincom"
        style={{
          position: "fixed",
          left: "20px",
          bottom: "20px",
          width: "56px",
          height: "56px",
          borderRadius: "50%",
          padding: 0,
          border: "2px solid #0284c7",
          background: "#ffffff",
          boxShadow: "0 8px 22px rgba(2, 132, 199, 0.25)",
          cursor: "pointer",
          overflow: "hidden",
          zIndex: 9999,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          transition: "transform 0.18s ease, box-shadow 0.18s ease",
        }}
      >
        <img
          src="/langevincom.jpg"
          alt="Langevincom"
          style={{
            width: "100%",
            height: "100%",
            objectFit: "cover",
            display: "block",
          }}
        />
      </button>

      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Langevincom — Éditeur de logiciels"
          onClick={() => setOpen(false)}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(15, 23, 42, 0.52)",
            backdropFilter: "blur(2px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "16px",
            zIndex: 10000,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: "100%",
              maxWidth: "560px",
              maxHeight: "88vh",
              overflowY: "auto",
              background: "#ffffff",
              color: "#0f172a",
              borderRadius: "16px",
              padding: "22px",
              boxShadow: "0 22px 50px rgba(15, 23, 42, 0.28)",
              border: "1px solid #e2e8f0",
            }}
          >
            {/* En-tête */}
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "12px",
                paddingBottom: "14px",
                borderBottom: "1px solid #e2e8f0",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                <img
                  src="/langevincom.jpg"
                  alt="Logo Langevincom"
                  style={{
                    width: "44px",
                    height: "44px",
                    borderRadius: "50%",
                    objectFit: "cover",
                    border: "1px solid #cbd5e1",
                  }}
                />
                <div>
                  <h2 style={{ margin: 0, fontSize: "1.15rem", fontWeight: 800, color: "#0f172a" }}>
                    LANGEVINCOM
                  </h2>
                  <p style={{ margin: "2px 0 0", fontSize: "0.84rem", fontWeight: 700, color: "#0284c7" }}>
                    Éditeur de logiciels • Solutions digitales sur mesure
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setOpen(false)}
                style={{
                  border: "1px solid #cbd5e1",
                  background: "#f8fafc",
                  color: "#334155",
                  borderRadius: "8px",
                  padding: "6px 12px",
                  fontWeight: 700,
                  fontSize: "0.84rem",
                  cursor: "pointer",
                }}
              >
                Fermer
              </button>
            </div>

            {/* Navigation des onglets */}
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(3, 1fr)",
                gap: "8px",
                marginTop: "14px",
                marginBottom: "16px",
              }}
            >
              <button
                type="button"
                onClick={() => setActiveTab("presentation")}
                style={{
                  padding: "9px 10px",
                  borderRadius: "10px",
                  border: activeTab === "presentation" ? "1px solid #0284c7" : "1px solid #e2e8f0",
                  background: activeTab === "presentation" ? "#0284c7" : "#f8fafc",
                  color: activeTab === "presentation" ? "#ffffff" : "#334155",
                  fontWeight: 700,
                  fontSize: "0.84rem",
                  cursor: "pointer",
                }}
              >
                Qui sommes-nous
              </button>

              <button
                type="button"
                onClick={() => setActiveTab("messagerie")}
                style={{
                  padding: "9px 10px",
                  borderRadius: "10px",
                  border: activeTab === "messagerie" ? "1px solid #0284c7" : "1px solid #e2e8f0",
                  background: activeTab === "messagerie" ? "#0284c7" : "#f8fafc",
                  color: activeTab === "messagerie" ? "#ffffff" : "#334155",
                  fontWeight: 700,
                  fontSize: "0.84rem",
                  cursor: "pointer",
                }}
              >
                Messagerie
              </button>

              <button
                type="button"
                onClick={() => setActiveTab("devis")}
                style={{
                  padding: "9px 10px",
                  borderRadius: "10px",
                  border: activeTab === "devis" ? "1px solid #059669" : "1px solid #e2e8f0",
                  background: activeTab === "devis" ? "#059669" : "#f8fafc",
                  color: activeTab === "devis" ? "#ffffff" : "#334155",
                  fontWeight: 700,
                  fontSize: "0.84rem",
                  cursor: "pointer",
                }}
              >
                Devis personnalisé
              </button>
            </div>

            {/* ONGLET 1 : QUI SOMMES-NOUS / CE QUE NOUS FAISONS / COORDONNÉES */}
            {activeTab === "presentation" && (
              <div style={{ display: "grid", gap: "14px" }}>
                <div
                  style={{
                    background: "linear-gradient(135deg, #f0f9ff 0%, #eef2ff 100%)",
                    border: "1px solid #bae6fd",
                    borderRadius: "12px",
                    padding: "14px",
                  }}
                >
                  <h3 style={{ margin: "0 0 6px", fontSize: "0.98rem", fontWeight: 800, color: "#0369a1" }}>
                    Qui sommes-nous ? — Éditeur de logiciels
                  </h3>
                  <p style={{ margin: 0, fontSize: "0.9rem", lineHeight: 1.55, color: "#1e293b" }}>
                    <strong>Langevincom</strong> est un éditeur de logiciels engagé aux côtés des
                    organisations, associations et entreprises ambitieuses. Nous concevons des
                    outils numériques fiables, fluides et pensés pour transformer vos opérations du
                    quotidien en véritable avantage compétitif.
                  </p>
                </div>

                <div
                  style={{
                    background: "#f8fafc",
                    border: "1px solid #e2e8f0",
                    borderRadius: "12px",
                    padding: "14px",
                  }}
                >
                  <h3 style={{ margin: "0 0 8px", fontSize: "0.98rem", fontWeight: 800, color: "#0f172a" }}>
                    Ce que nous faisons pour accélérer votre activité
                  </h3>
                  <ul
                    style={{
                      margin: 0,
                      paddingLeft: "18px",
                      display: "grid",
                      gap: "6px",
                      fontSize: "0.88rem",
                      lineHeight: 1.5,
                      color: "#334155",
                    }}
                  >
                    <li>
                      <strong>Applications &amp; plateformes métier :</strong> conception de solutions
                      sur mesure adaptées à vos règles de gestion, de suivi et de pilotage.
                    </li>
                    <li>
                      <strong>Automatisation &amp; gain de temps :</strong> élimination des tâches
                      répétitives, fiabilisation des données et tableaux de bord décisionnels.
                    </li>
                    <li>
                      <strong>Accompagnement évolutif :</strong> des logiciels pérennes, évolutifs
                      et faciles à prendre en main par vos équipes dès le premier jour.
                    </li>
                  </ul>
                </div>

                <div
                  style={{
                    background: "#f8fafc",
                    border: "1px solid #e2e8f0",
                    borderRadius: "12px",
                    padding: "14px",
                  }}
                >
                  <h3 style={{ margin: "0 0 8px", fontSize: "0.98rem", fontWeight: 800, color: "#0f172a" }}>
                    Nos coordonnées directes
                  </h3>
                  <div style={{ display: "grid", gap: "8px", fontSize: "0.9rem" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <span style={{ color: "#64748b", fontWeight: 600 }}>Téléphone :</span>
                      <a
                        href="tel:0644266200"
                        style={{ color: "#0284c7", fontWeight: 800, textDecoration: "none" }}
                      >
                        0644266200
                      </a>
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <span style={{ color: "#64748b", fontWeight: 600 }}>E-mail :</span>
                      <a
                        href="mailto:langevicom@gmail.com"
                        style={{ color: "#0284c7", fontWeight: 800, textDecoration: "none" }}
                      >
                        langevicom@gmail.com
                      </a>
                    </div>
                  </div>
                </div>

                <div style={{ display: "flex", gap: "10px", justifyContent: "flex-end" }}>
                  <button
                    type="button"
                    onClick={() => setActiveTab("messagerie")}
                    style={{
                      padding: "9px 14px",
                      borderRadius: "9px",
                      border: "1px solid #0284c7",
                      background: "#f0f9ff",
                      color: "#0369a1",
                      fontWeight: 700,
                      fontSize: "0.86rem",
                      cursor: "pointer",
                    }}
                  >
                    Ouvrir la messagerie
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab("devis")}
                    style={{
                      padding: "9px 14px",
                      borderRadius: "9px",
                      border: "none",
                      background: "#059669",
                      color: "#ffffff",
                      fontWeight: 700,
                      fontSize: "0.86rem",
                      cursor: "pointer",
                    }}
                  >
                    Demander un devis personnalisé
                  </button>
                </div>
              </div>
            )}

            {/* ONGLET 2 : MESSAGERIE */}
            {activeTab === "messagerie" && (
              <div style={{ display: "grid", gap: "12px" }}>
                <p style={{ margin: 0, fontSize: "0.88rem", color: "#475569", lineHeight: 1.5 }}>
                  Une question, un projet ou besoin d&apos;un échange rapide ? Laissez-nous un
                  message — notre équipe vous répond avec réactivité (<strong>langevicom@gmail.com</strong>{" "}
                  • <strong>0644266200</strong>).
                </p>

                <form onSubmit={handleEnvoyerMessage} style={{ display: "grid", gap: "10px" }}>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
                    <input
                      type="text"
                      placeholder="Votre nom / prénom"
                      value={msgNom}
                      onChange={(e) => setMsgNom(e.target.value)}
                      style={{
                        padding: "9px 11px",
                        borderRadius: "8px",
                        border: "1px solid #cbd5e1",
                        fontSize: "0.88rem",
                      }}
                    />
                    <input
                      type="text"
                      placeholder="Téléphone ou e-mail"
                      value={msgContact}
                      onChange={(e) => setMsgContact(e.target.value)}
                      style={{
                        padding: "9px 11px",
                        borderRadius: "8px",
                        border: "1px solid #cbd5e1",
                        fontSize: "0.88rem",
                      }}
                    />
                  </div>

                  <input
                    type="text"
                    placeholder="Objet de votre message"
                    value={msgSujet}
                    onChange={(e) => setMsgSujet(e.target.value)}
                    style={{
                      padding: "9px 11px",
                      borderRadius: "8px",
                      border: "1px solid #cbd5e1",
                      fontSize: "0.88rem",
                    }}
                  />

                  <textarea
                    rows={4}
                    placeholder="Écrivez votre message ici..."
                    value={msgTexte}
                    onChange={(e) => setMsgTexte(e.target.value)}
                    required
                    style={{
                      padding: "9px 11px",
                      borderRadius: "8px",
                      border: "1px solid #cbd5e1",
                      fontSize: "0.88rem",
                      resize: "vertical",
                    }}
                  />

                  <div style={{ display: "flex", justifyContent: "flex-end" }}>
                    <button
                      type="submit"
                      style={{
                        padding: "9px 16px",
                        borderRadius: "9px",
                        border: "none",
                        background: "#0284c7",
                        color: "#ffffff",
                        fontWeight: 700,
                        fontSize: "0.88rem",
                        cursor: "pointer",
                      }}
                    >
                      Envoyer le message
                    </button>
                  </div>
                </form>

                {msgEnvoyes.length > 0 && (
                  <div
                    style={{
                      marginTop: "6px",
                      borderTop: "1px solid #e2e8f0",
                      paddingTop: "10px",
                      display: "grid",
                      gap: "8px",
                    }}
                  >
                    <strong style={{ fontSize: "0.84rem", color: "#0f172a" }}>
                      Messages enregistrés dans la session ({msgEnvoyes.length})
                    </strong>
                    {msgEnvoyes.map((m) => (
                      <div
                        key={m.id}
                        style={{
                          background: "#f0f9ff",
                          border: "1px solid #bae6fd",
                          borderRadius: "10px",
                          padding: "10px 12px",
                          fontSize: "0.84rem",
                        }}
                      >
                        <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 700 }}>
                          <span>
                            {m.expediteur} — {m.sujet}
                          </span>
                          <span style={{ color: "#0284c7" }}>{m.date}</span>
                        </div>
                        <p style={{ margin: "4px 0 0", color: "#334155" }}>{m.contenu}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* ONGLET 3 : DEVIS PERSONNALISÉ */}
            {activeTab === "devis" && (
              <div style={{ display: "grid", gap: "12px" }}>
                <p style={{ margin: 0, fontSize: "0.88rem", color: "#475569", lineHeight: 1.5 }}>
                  Chaque organisation a des enjeux uniques. Décrivez votre projet logiciel et
                  recevez une proposition claire, calibrée à vos objectifs et à votre budget.
                </p>

                <form onSubmit={handleDemandeDevis} style={{ display: "grid", gap: "10px" }}>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
                    <input
                      type="text"
                      placeholder="Votre nom complet"
                      value={devisNom}
                      onChange={(e) => setDevisNom(e.target.value)}
                      style={{
                        padding: "9px 11px",
                        borderRadius: "8px",
                        border: "1px solid #cbd5e1",
                        fontSize: "0.88rem",
                      }}
                    />
                    <input
                      type="text"
                      placeholder="Organisation / Entreprise"
                      value={devisOrganisation}
                      onChange={(e) => setDevisOrganisation(e.target.value)}
                      style={{
                        padding: "9px 11px",
                        borderRadius: "8px",
                        border: "1px solid #cbd5e1",
                        fontSize: "0.88rem",
                      }}
                    />
                  </div>

                  <input
                    type="email"
                    placeholder="Votre adresse e-mail de contact"
                    value={devisEmail}
                    onChange={(e) => setDevisEmail(e.target.value)}
                    style={{
                      padding: "9px 11px",
                      borderRadius: "8px",
                      border: "1px solid #cbd5e1",
                      fontSize: "0.88rem",
                    }}
                  />

                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
                    <select
                      value={devisTypeProjet}
                      onChange={(e) => setDevisTypeProjet(e.target.value)}
                      style={{
                        padding: "9px 11px",
                        borderRadius: "8px",
                        border: "1px solid #cbd5e1",
                        fontSize: "0.88rem",
                        background: "#ffffff",
                      }}
                    >
                      <option value="Application web & gestion">Application web &amp; gestion</option>
                      <option value="Logiciel métier sur mesure">Logiciel métier sur mesure</option>
                      <option value="Automatisation & intégration">Automatisation &amp; intégration</option>
                      <option value="Refonte & optimisation existant">Refonte &amp; optimisation existant</option>
                    </select>

                    <select
                      value={devisBudget}
                      onChange={(e) => setDevisBudget(e.target.value)}
                      style={{
                        padding: "9px 11px",
                        borderRadius: "8px",
                        border: "1px solid #cbd5e1",
                        fontSize: "0.88rem",
                        background: "#ffffff",
                      }}
                    >
                      <option value="Moins de 1 500 ">Moins de 1 500 </option>
                      <option value="1 500  – 5 000 ">1 500  – 5 000 </option>
                      <option value="5 000  – 15 000 ">5 000  – 15 000 </option>
                      <option value="Plus de 15 000 ">Plus de 15 000 </option>
                    </select>
                  </div>

                  <textarea
                    rows={3}
                    placeholder="Précisez vos fonctionnalités attendues, vos délais ou vos objectifs..."
                    value={devisDetails}
                    onChange={(e) => setDevisDetails(e.target.value)}
                    required
                    style={{
                      padding: "9px 11px",
                      borderRadius: "8px",
                      border: "1px solid #cbd5e1",
                      fontSize: "0.88rem",
                      resize: "vertical",
                    }}
                  />

                  <div style={{ display: "flex", justifyContent: "flex-end" }}>
                    <button
                      type="submit"
                      style={{
                        padding: "9px 16px",
                        borderRadius: "9px",
                        border: "none",
                        background: "#059669",
                        color: "#ffffff",
                        fontWeight: 700,
                        fontSize: "0.88rem",
                        cursor: "pointer",
                      }}
                    >
                      Générer ma demande de devis
                    </button>
                  </div>
                </form>

                {devisValide && (
                  <div
                    style={{
                      background: "#ecfdf5",
                      border: "1px solid #a7f3d0",
                      borderRadius: "10px",
                      padding: "12px",
                      fontSize: "0.86rem",
                      color: "#065f46",
                    }}
                  >
                    <strong>Demande préparée ({devisValide.id}) :</strong> {devisValide.typeProjet} •
                    Budget indicatif : <strong>{devisValide.budget}</strong>. Vous pouvez la
                    transmettre directement à <strong>langevicom@gmail.com</strong> ou appeler le{" "}
                    <strong>0644266200</strong>.
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </>,
    document.body
  );
}
