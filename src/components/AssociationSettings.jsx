import React, { useEffect, useState } from "react";
import { normaliserDevise } from "../data/paysDevises";
import { DEVISES } from "../data/paysDevises";

const champStyle = {
  display: "block",
  width: "100%",
  boxSizing: "border-box",
  padding: 8,
  marginTop: 4,
  borderRadius: 8,
  border: "1px solid #cbd5e1",
};

const normaliserRoleAccount = (acc) => {
  if (typeof acc === "string") {
    return { email: acc, password: "" };
  }
  return {
    email: acc?.email || "",
    password: acc?.password || "",
  };
};

export default function AssociationSettings({ api, headers, onClose, onSaved }) {
  const [form, setForm] = useState({
    name: "",
    presidentName: "",
    country: "France",
    logo: "",
    currency: "EUR",
    contribution: 0,
    motto: "",
    address: "",
    phone: "",
    accounts: {
      president: { email: "", password: "" },
      treasurer: { email: "", password: "" },
      secretaire: { email: "", password: "" },
    },
  });
  const [erreur, setErreur] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let actif = true;
    (async () => {
      try {
        const res = await fetch(`${api}/api/association/settings`, {
          headers: typeof headers === "function" ? headers() : headers || {},
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data.error || "Chargement des paramètres impossible.");
        }
        if (!actif) return;
        const s = data.settings && typeof data.settings === "object" ? data.settings : data;
        setForm({
          name: data.name || s.name || "",
          presidentName: s.presidentName || data.presidentName || "",
          country: s.country || data.country || "France",
          logo: s.logo || data.logo || "",
          currency: normaliserDevise(s.currency || data.currency, "EUR"),
          contribution: Number.isFinite(Number(s.contribution)) ? Number(s.contribution) : 0,
          motto: s.motto || "",
          address: s.address || "",
          phone: s.phone || "",
          accounts: {
            president: normaliserRoleAccount(data.accounts?.president || s.accounts?.president),
            treasurer: normaliserRoleAccount(data.accounts?.treasurer || s.accounts?.treasurer),
            secretaire: normaliserRoleAccount(data.accounts?.secretaire || s.accounts?.secretaire),
          },
        });
      } catch (err) {
        if (actif) {
          setErreur(err.message || "Erreur lors du chargement.");
        }
      }
    })();
    return () => {
      actif = false;
    };
  }, [api, headers]);

  const enregistrer = async (e) => {
    e.preventDefault();
    setBusy(true);
    setErreur("");
    try {
      const cleanName = String(form.name || "").trim();
      const cleanPresEmail = String(form.accounts?.president?.email || "").trim();
      const cleanPresName = String(form.presidentName || "").trim() || cleanPresEmail || cleanName;
      const cleanCountry = String(form.country || "").trim() || "France";
      const cleanLogo = String(form.logo || "").trim();
      const cleanBase64Logo = /^data:image\/(png|jpe?g|webp);base64,/i.test(cleanLogo) ? cleanLogo : "";

      const payload = {
        name: cleanName,
        presidentName: cleanPresName,
        country: cleanCountry,
        logo: cleanBase64Logo,
        currency: normaliserDevise(form.currency, "EUR"),
        contribution: Number.isFinite(Number(form.contribution)) ? Number(form.contribution) : 0,
        motto: String(form.motto || "").trim(),
        address: String(form.address || "").trim(),
        phone: String(form.phone || "").trim(),
        accounts: {
          president: normaliserRoleAccount(form.accounts?.president),
          treasurer: normaliserRoleAccount(form.accounts?.treasurer),
          secretaire: normaliserRoleAccount(form.accounts?.secretaire),
        },
      };

      const baseHeaders = typeof headers === "function" ? headers() : headers || {};
      const res = await fetch(`${api}/api/association/settings`, {
        method: "PUT",
        headers: {
          ...baseHeaders,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Enregistrement impossible.");
      }
      onSaved?.(payload, data.session || data);
      onClose?.();
    } catch (err) {
      setErreur(err.message || "Erreur lors de l'enregistrement.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Paramètres de l'association"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 99999,
        background: "rgba(15,23,42,.58)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 14,
      }}
    >
      <form
        onSubmit={enregistrer}
        style={{
          background: "#fff",
          color: "#0f172a",
          borderRadius: 14,
          padding: 18,
          width: "100%",
          maxWidth: 480,
          display: "grid",
          gap: 12,
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <strong style={{ fontSize: 16 }}>Paramètres de l'association</strong>
          <button type="button" onClick={onClose} aria-label="Fermer">
            ✕
          </button>
        </div>

        <label>
          Nom de l'association
          <input
            style={champStyle}
            value={form.name}
            onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
            required
          />
        </label>

        <label>
          Nom du Président
          <input
            style={champStyle}
            value={form.presidentName}
            onChange={(e) => setForm((prev) => ({ ...prev, presidentName: e.target.value }))}
          />
        </label>

        <label>
          Pays
          <input
            style={champStyle}
            value={form.country}
            onChange={(e) => setForm((prev) => ({ ...prev, country: e.target.value }))}
          />
        </label>

        <label>
          Logo (Base64 data:image/...)
          <input
            style={champStyle}
            value={form.logo}
            onChange={(e) => setForm((prev) => ({ ...prev, logo: e.target.value }))}
          />
        </label>

        <label>
          Devise
          <select
            style={champStyle}
            value={form.currency}
            onChange={(e) =>
              setForm((prev) => ({
                ...prev,
                currency: normaliserDevise(e.target.value, "EUR"),
              }))
            }
          >
            {DEVISES.map((d) => (
              <option key={d.code} value={d.code}>
                {d.label}
              </option>
            ))}
          </select>
        </label>

        <label>
          E-mail du Président
          <input
            type="email"
            style={champStyle}
            value={form.accounts.president.email}
            onChange={(e) =>
              setForm((prev) => ({
                ...prev,
                accounts: {
                  ...prev.accounts,
                  president: {
                    ...prev.accounts.president,
                    email: e.target.value,
                  },
                },
              }))
            }
          />
        </label>

        {erreur && (
          <p role="alert" style={{ color: "#b91c1c", margin: 0, fontSize: 13 }}>
            {erreur}
          </p>
        )}

        <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 4 }}>
          <button type="button" onClick={onClose} disabled={busy}>
            Annuler
          </button>
          <button type="submit" disabled={busy}>
            {busy ? "Enregistrement…" : "Enregistrer"}
          </button>
        </div>
      </form>
    </div>
  );
}