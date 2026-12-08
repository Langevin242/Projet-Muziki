import React, { useState, useEffect } from "react";

const LANGEVINCOM_EMAIL = "langevicom@gmail.com";
const LANGEVINCOM_PHONE = "0644266200";

function buildMailtoLink(subject, body) {
  const params = new URLSearchParams({
    subject: subject || "",
    body: body || "",
  });
  return `mailto:${LANGEVINCOM_EMAIL}?${params.toString().replace(/\+/g, "%20")}`;
}

export default function LangevincomButton({ size = 44 }) {
  const [open, setOpen] = useState(false);
  const [imgOk, setImgOk] = useState(true);
  const [activeTab, setActiveTab] = useState("presentation");
  const [autoOpenMail, setAutoOpenMail] = useState(true);

  const [msgNom, setMsgNom] = useState("");
  const [msgContact, setMsgContact] = useState("");
  const [msgSujet, setMsgSujet] = useState("");
  const [msgTexte, setMsgTexte] = useState("");
  const [msgEnvoyes, setMsgEnvoyes] = useState([]);

  const [devisNom, setDevisNom] = useState("");
  const [devisOrganisation, setDevisOrganisation] = useState("");
  const [devisEmail, setDevisEmail] = useState("");
  const [devisTypeProjet, setDevisTypeProjet] = useState("Application web & gestion métier");
  const [devisBudget, setDevisBudget] = useState("1 500  – 5 000 ");
  const [devisDelai, setDevisDelai] = useState("1 à 2 mois");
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

  const triggerMailDraft = (subject, body) => {
    if (!autoOpenMail || typeof window === "undefined") return;
    window.location.href = buildMailtoLink(subject, body);
  };

  const handleEnvoyerMessage = (e) => {
    e.preventDefault();
    if (!msgTexte.trim()) return;

    const expediteur = msgNom.trim() || "Visiteur";
    const contact = msgContact.trim() || "Non précisé";
    const sujet = msgSujet.trim() || "Prise de contact — Langevincom";
    const contenu = msgTexte.trim();

    setMsgEnvoyes((prev) => [
      {
        id: Date.now(),
        date: new Date().toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }),
        expediteur,
        contact,
        sujet,
        contenu,
      },
      ...prev,
    ]);

    const corpsMail = [
      "Bonjour l'équipe Langevincom,",
      "",
      `Nom / Prénom : ${expediteur}`,
      `Contact : ${contact}`,
      `Objet : ${sujet}`,
      "",
      "Message :",
      contenu,
    ].join("\n");

    triggerMailDraft(`[Langevincom] ${sujet}`, corpsMail);
    setMsgSujet("");
    setMsgTexte("");
  };

  const handleDemandeDevis = (e) => {
    e.preventDefault();
    if (!devisDetails.trim()) return;

    const ref = `DEV-${Math.floor(100000 + Math.random() * 900000)}`;
    const nom = devisNom.trim() || "Client";
    const organisation = devisOrganisation.trim() || "Organisation / Structure";
    const emailClient = devisEmail.trim() || "Non précisé";
    const details = devisDetails.trim();

    setDevisValide({
      id: ref,
      nom,
      organisation,
      email: emailClient,
      typeProjet: devisTypeProjet,
      budget: devisBudget,
      delai: devisDelai,
      details,
    });

    const sujetMail = `[Devis ${ref}] ${devisTypeProjet} — ${organisation}`;
    const corpsMail = [
      "Bonjour l'équipe Langevincom,",
      "",
      `Nouvelle demande de devis personnalisé (${ref}) :`,
      `- Contact : ${nom} (${emailClient})`,
      `- Organisation : ${organisation}`,
      `- Type de solution : ${devisTypeProjet}`,
      `- Enveloppe budgétaire indicative : ${devisBudget}`,
      `- Horizon souhaité : ${devisDelai}`,
      "",
      "Cahier des besoins :",
      details,
    ].join("\n");

    triggerMailDraft(sujetMail, corpsMail);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Ouvrir la fenêtre Langevincom"
        title="Langevincom — Éditeur de logiciels"
        style={{
          position: "fixed",
          bottom: "calc(60px + env(safe-area-inset-bottom))",
          left: "max(12px, env(safe-area-inset-left))",
          zIndex: 30,
          width: `${size}px`,
          height: `${size}px`,
          borderRadius: "50%",
          padding: 0,
          border: "2px solid #0284c7",
          background: "#ffffff",
          boxShadow: "0 8px 24px rgba(15, 23, 42, 0.25)",
          cursor: "pointer",
          overflow: "hidden",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {imgOk ? (
          <img
            src="/logo-m.svg"
            alt="Muziki - Langevincom"
            onError={(e) => { if (!e.currentTarget.dataset.fb) { e.currentTarget.dataset.fb = "1"; e.currentTarget.src = "/langevincom.jpg"; } else { setImgOk(false); } }}
            style={{
              width: "100%",
              height: "100%",
              objectFit: "cover",
              display: "block",
            }}
          />
        ) : (
          <span style={{ fontWeight: 800, fontSize: "0.75rem", color: "#0284c7" }}>LV</span>
        )}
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
            background: "rgba(15, 23, 42, 0.55)",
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
              maxWidth: "580px",
              maxHeight: "88vh",
              overflowY: "auto",
              background: "#ffffff",
              color: "#0f172a",
              borderRadius: "16px",
              padding: "22px",
              boxShadow: "0 24px 54px rgba(15, 23, 42, 0.3)",
              border: "1px solid #e2e8f0",
            }}
          >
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
                {imgOk ? (
                  <img
                    src="/logo-m.svg"
                    alt="Logo Muziki - Langevincom"
                    onError={(e) => { if (!e.currentTarget.dataset.fb) { e.currentTarget.dataset.fb = "1"; e.currentTarget.src = "/langevincom.jpg"; } else { setImgOk(false); } }}
                    style={{
                      width: "46px",
                      height: "46px",
                      borderRadius: "50%",
                      objectFit: "cover",
                      border: "1px solid #cbd5e1",
                    }}
                  />
                ) : null}
                <div>
                  <h2 style={{ margin: 0, fontSize: "1.18rem", fontWeight: 800, color: "#0f172a" }}>
                    LANGEVINCOM
                  </h2>
                  <p style={{ margin: "2px 0 0", fontSize: "0.85rem", fontWeight: 700, color: "#0284c7" }}>
                    Éditeur de logiciels • Des solutions digitales taillées pour votre performance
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
                    Chez <strong>Langevincom</strong>, nous imaginons et éditons des logiciels
                    pensés pour donner à vos équipes clarté, rapidité et maîtrise. Là où les outils
                    génériques imposent leurs limites, nous bâtissons des environnements vivants,
                    fiables et alignés sur la réalité de votre terrain.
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
                    Ce que nous faisons — Transformer vos idées en leviers durables
                  </h3>
                  <ul
                    style={{
                      margin: 0,
                      paddingLeft: "18px",
                      display: "grid",
                      gap: "7px",
                      fontSize: "0.88rem",
                      lineHeight: 1.5,
                      color: "#334155",
                    }}
                  >
                    <li>
                      <strong>Applications &amp; logiciels métier sur mesure :</strong> des interfaces
                      claires, intuitives et robustes pour piloter vos activités, vos membres, vos
                      opérations et vos décisions.
                    </li>
                    <li>
                      <strong>Fluidité &amp; gain de temps au quotidien :</strong> moins de saisies
                      fastidieuses, une vision consolidée en temps réel et des processus
                      structurés.
                    </li>
                    <li>
                      <strong>Évolutivité &amp; proximité :</strong> des solutions conçues pour
                      grandir avec vos ambitions, soutenues par un accompagnement direct et réactif.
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
                    Coordonnées directes
                  </h3>
                  <div style={{ display: "grid", gap: "8px", fontSize: "0.9rem" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <span style={{ color: "#64748b", fontWeight: 600 }}>Téléphone :</span>
                      <a
                        href={`tel:${LANGEVINCOM_PHONE}`}
                        style={{ color: "#0284c7", fontWeight: 800, textDecoration: "none" }}
                      >
                        {LANGEVINCOM_PHONE}
                      </a>
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <span style={{ color: "#64748b", fontWeight: 600 }}>E-mail :</span>
                      <a
                        href={`mailto:${LANGEVINCOM_EMAIL}`}
                        style={{ color: "#0284c7", fontWeight: 800, textDecoration: "none" }}
                      >
                        {LANGEVINCOM_EMAIL}
                      </a>
                    </div>
                  </div>
                </div>

                <div style={{ display: "flex", flexWrap: "wrap", gap: "10px", justifyContent: "flex-end" }}>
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
                    Écrire un message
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
                    Obtenir un devis personnalisé
                  </button>
                </div>
              </div>
            )}

            {activeTab === "messagerie" && (
              <div style={{ display: "grid", gap: "12px" }}>
                <p style={{ margin: 0, fontSize: "0.88rem", color: "#475569", lineHeight: 1.5 }}>
                  Un besoin précis, une question ou une collaboration en vue ? Rédigez votre message
                  et ouvrez automatiquement votre brouillon vers{" "}
                  <strong>{LANGEVINCOM_EMAIL}</strong> (ligne directe :{" "}
                  <strong>{LANGEVINCOM_PHONE}</strong>).
                </p>

                <label
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "8px",
                    fontSize: "0.83rem",
                    color: "#334155",
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  <input
                    type="checkbox"
                    checked={autoOpenMail}
                    onChange={(e) => setAutoOpenMail(e.target.checked)}
                  />
                  Ouvrir automatiquement le brouillon e-mail prérempli lors de l&apos;envoi
                </label>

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
                    placeholder="Décrivez votre message en quelques lignes..."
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
                      Envoyer &amp; préparer l&apos;e-mail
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
                      Messages préparés ({msgEnvoyes.length})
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
                        <p style={{ margin: "4px 0 6px", color: "#334155" }}>{m.contenu}</p>
                        <a
                          href={buildMailtoLink(
                            `[Langevincom] ${m.sujet}`,
                            `Nom : ${m.expediteur}\nContact : ${m.contact}\n\n${m.contenu}`
                          )}
                          style={{ fontSize: "0.8rem", fontWeight: 700, color: "#0284c7" }}
                        >
                          Ouvrir le brouillon e-mail
                        </a>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {activeTab === "devis" && (
              <div style={{ display: "grid", gap: "12px" }}>
                <p style={{ margin: 0, fontSize: "0.88rem", color: "#475569", lineHeight: 1.5 }}>
                  Donnez vie à votre projet logiciel avec un cadrage clair et transparent.
                  Renseignez vos paramètres ci-dessous pour générer votre demande de devis et
                  ouvrir un brouillon prêt à être envoyé à <strong>{LANGEVINCOM_EMAIL}</strong>.
                </p>

                <label
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "8px",
                    fontSize: "0.83rem",
                    color: "#334155",
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  <input
                    type="checkbox"
                    checked={autoOpenMail}
                    onChange={(e) => setAutoOpenMail(e.target.checked)}
                  />
                  Ouvrir automatiquement le brouillon e-mail prérempli lors de la validation
                </label>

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
                    placeholder="Votre adresse e-mail de retour"
                    value={devisEmail}
                    onChange={(e) => setDevisEmail(e.target.value)}
                    style={{
                      padding: "9px 11px",
                      borderRadius: "8px",
                      border: "1px solid #cbd5e1",
                      fontSize: "0.88rem",
                    }}
                  />

                  <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "10px" }}>
                    <select
                      value={devisTypeProjet}
                      onChange={(e) => setDevisTypeProjet(e.target.value)}
                      style={{
                        padding: "9px 10px",
                        borderRadius: "8px",
                        border: "1px solid #cbd5e1",
                        fontSize: "0.85rem",
                        background: "#ffffff",
                      }}
                    >
                      <option value="Application web & gestion métier">Application web &amp; gestion métier</option>
                      <option value="Logiciel sur mesure">Logiciel sur mesure</option>
                      <option value="Automatisation & outils">Automatisation &amp; outils</option>
                      <option value="Évolution / refonte">Évolution / refonte</option>
                    </select>

                    <select
                      value={devisBudget}
                      onChange={(e) => setDevisBudget(e.target.value)}
                      style={{
                        padding: "9px 10px",
                        borderRadius: "8px",
                        border: "1px solid #cbd5e1",
                        fontSize: "0.85rem",
                        background: "#ffffff",
                      }}
                    >
                      <option value="Moins de 1 500 ">Moins de 1 500 </option>
                      <option value="1 500  – 5 000 ">1 500  – 5 000 </option>
                      <option value="5 000  – 15 000 ">5 000  – 15 000 </option>
                      <option value="Plus de 15 000 ">Plus de 15 000 </option>
                    </select>

                    <select
                      value={devisDelai}
                      onChange={(e) => setDevisDelai(e.target.value)}
                      style={{
                        padding: "9px 10px",
                        borderRadius: "8px",
                        border: "1px solid #cbd5e1",
                        fontSize: "0.85rem",
                        background: "#ffffff",
                      }}
                    >
                      <option value="Urgent (< 1 mois)">Urgent (&lt; 1 mois)</option>
                      <option value="1 à 2 mois">1 à 2 mois</option>
                      <option value="Trimestre en cours">Trimestre en cours</option>
                      <option value="À cadrer ensemble">À cadrer ensemble</option>
                    </select>
                  </div>

                  <textarea
                    rows={3}
                    placeholder="Précisez vos objectifs, fonctionnalités souhaitées ou contraintes..."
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
                      Valider &amp; ouvrir le brouillon devis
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
                      display: "grid",
                      gap: "6px",
                    }}
                  >
                    <div>
                      <strong>Référence {devisValide.id} :</strong> {devisValide.typeProjet} • Budget :{" "}
                      <strong>{devisValide.budget}</strong> • Délai :{" "}
                      <strong>{devisValide.delai}</strong>
                    </div>
                    <a
                      href={buildMailtoLink(
                        `[Devis ${devisValide.id}] ${devisValide.typeProjet} — ${devisValide.organisation}`,
                        `Nom : ${devisValide.nom}\nEmail : ${devisValide.email}\nOrganisation : ${devisValide.organisation}\nType : ${devisValide.typeProjet}\nBudget : ${devisValide.budget}\nDélai : ${devisValide.delai}\n\nBesoins :\n${devisValide.details}`
                      )}
                      style={{ fontWeight: 700, color: "#047857" }}
                    >
                      Ouvrir / réouvrir le brouillon e-mail vers {LANGEVINCOM_EMAIL}
                    </a>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}