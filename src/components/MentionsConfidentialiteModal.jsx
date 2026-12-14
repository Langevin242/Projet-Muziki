import React, { useEffect } from "react";
import { MUZIKI_LEGAL_INFORMATION } from "../legalInformation";

export default function MentionsConfidentialiteModal({ isOpen, onClose }) {
  useEffect(() => {
    if (!isOpen) return undefined;
    const handleEscape = (event) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const sectionStyle = {
    border: "1px solid var(--muziki-border)",
    borderRadius: "12px",
    background: "var(--muziki-surface-alt)",
    padding: "14px",
  };

  return (
    <div
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 10050,
        background: "rgba(15, 23, 42, 0.62)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "16px",
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="muziki-legal-title"
        style={{
          width: "100%",
          maxWidth: "760px",
          maxHeight: "88vh",
          overflowY: "auto",
          borderRadius: "18px",
          border: "1px solid var(--muziki-border)",
          background: "var(--muziki-surface)",
          color: "var(--muziki-text)",
          boxSizing: "border-box",
          boxShadow: "0 24px 64px rgba(15, 23, 42, 0.30)",
        }}
      >
        <header
          style={{
            position: "sticky",
            top: 0,
            zIndex: 1,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "12px",
            borderBottom: "1px solid var(--muziki-border)",
            background: "var(--muziki-surface)",
            padding: "16px 18px",
          }}
        >
          <div>
            <p style={{ margin: "0 0 3px", fontSize: "11px", color: "var(--muziki-muted)", fontWeight: 800 }}>
              DOCUMENTS OFFICIELS MUZIKI
            </p>
            <h2 id="muziki-legal-title" style={{ margin: 0, fontSize: "20px" }}>
              Mentions légales &amp; CGU/CGV
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer les mentions légales"
            style={{
              width: "38px",
              height: "38px",
              flexShrink: 0,
              borderRadius: "50%",
              border: "1px solid var(--muziki-border)",
              background: "var(--muziki-surface-alt)",
              color: "var(--muziki-text)",
              fontSize: "20px",
              lineHeight: 1,
              cursor: "pointer",
            }}
          >
            ×
          </button>
        </header>

        <div style={{ display: "grid", gap: "12px", padding: "16px 18px 18px", fontSize: "13px", lineHeight: 1.55 }}>
          <section style={sectionStyle}>
            <h3 style={{ margin: "0 0 8px", fontSize: "15px" }}>Mentions légales</h3>
            <p style={{ margin: "4px 0" }}><strong>Éditeur du service :</strong> {MUZIKI_LEGAL_INFORMATION.editor}</p>
            <p style={{ margin: "4px 0" }}><strong>Activité :</strong> {MUZIKI_LEGAL_INFORMATION.activity}</p>
            <p style={{ margin: "4px 0" }}><strong>SIRET :</strong> {MUZIKI_LEGAL_INFORMATION.siret}</p>
            <p style={{ margin: "4px 0" }}><strong>SIREN :</strong> {MUZIKI_LEGAL_INFORMATION.siren}</p>
            <p style={{ margin: "4px 0" }}>
              <strong>Contact professionnel :</strong>{" "}
              <a href={`mailto:${MUZIKI_LEGAL_INFORMATION.contact}`} style={{ color: "var(--muziki-accent-strong)" }}>
                {MUZIKI_LEGAL_INFORMATION.contact}
              </a>
            </p>
            <p style={{ margin: "4px 0" }}><strong>Hébergement :</strong> {MUZIKI_LEGAL_INFORMATION.hosting}</p>
          </section>

          <section style={sectionStyle}>
            <h3 style={{ margin: "0 0 8px", fontSize: "15px" }}>Conditions essentielles d'utilisation</h3>
            <ul style={{ margin: 0, paddingLeft: "18px" }}>
              <li>Muziki est une application SaaS destinée à la gestion associative : membres, cotisations, trésorerie, documents, réunions et messagerie interne.</li>
              <li>Chaque utilisateur doit respecter les droits de son rôle : Président, Trésorier, Secrétaire ou Membre. Les accès sont associés à l&apos;association concernée.</li>
              <li>Les mots de passe doivent respecter au minimum 7 caractères, une majuscule, un chiffre et un caractère spécial.</li>
              <li>L&apos;utilisateur demeure responsable de la confidentialité de ses accès et des sauvegardes régulières qu&apos;il exporte en JSON ou CSV.</li>
            </ul>
          </section>

          <section style={sectionStyle}>
            <h3 style={{ margin: "0 0 8px", fontSize: "15px" }}>Abonnement et tarification</h3>
            <p style={{ margin: "0 0 6px" }}>
              Le tarif de référence est de <strong>{MUZIKI_LEGAL_INFORMATION.subscriptionPriceLabel}</strong>. Chaque association bénéficie de{" "}
              <strong>30 jours d&apos;essai gratuit</strong>. La période de grâce couvre les jours J+1 à J+7.
              Au-delà du jour J+7, l&apos;espace passe en mode consultation jusqu&apos;à régularisation.
            </p>
            <p style={{ margin: "0 0 6px" }}>
              <strong>{MUZIKI_LEGAL_INFORMATION.bankPartnerPackLabel}</strong>.
            </p>
            <p style={{ margin: 0 }}>
              Le modèle présenté reste autonome à <strong>0 €</strong>. Toute évolution tarifaire doit être annoncée avant mise en paiement.
            </p>
          </section>

          <section style={sectionStyle}>
            <h3 style={{ margin: "0 0 8px", fontSize: "15px" }}>TVA et données personnelles</h3>
            <p style={{ margin: "0 0 6px" }}>
              <strong>TVA non applicable — article 293 B du Code général des impôts.</strong>
            </p>
            <p style={{ margin: 0 }}>
              Muziki applique les principes du RGPD : minimisation des données, finalités explicites, séparation des associations,
              droits d&apos;accès et de rectification, conservation proportionnée et sécurité des accès. Pour toute demande,
              écrivez à <a href={`mailto:${MUZIKI_LEGAL_INFORMATION.contact}`} style={{ color: "var(--muziki-accent-strong)" }}>{MUZIKI_LEGAL_INFORMATION.contact}</a>.
            </p>
          </section>

          <footer
            style={{
              display: "flex",
              justifyContent: "flex-end",
              borderTop: "1px solid var(--muziki-border)",
              paddingTop: "12px",
            }}
          >
            <button
              type="button"
              onClick={onClose}
              style={{
                minHeight: "40px",
                borderRadius: "9px",
                border: "1px solid var(--muziki-accent-strong)",
                background: "var(--muziki-accent)",
                color: "var(--muziki-on-accent)",
                padding: "9px 16px",
                fontWeight: 800,
                cursor: "pointer",
              }}
            >
              Fermer
            </button>
          </footer>
        </div>
      </section>
    </div>
  );
}
