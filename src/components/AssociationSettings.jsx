import React, { useEffect, useState } from "react";
import { DEVISES } from "../data/paysDevises";
import { normaliserDeviseMonetaire } from "../utils/currency";

const champStyle = {
  display: "block",
  width: "100%",
  boxSizing: "border-box",
  padding: 8,
  marginTop: 4,
  borderRadius: 8,
  border: "1px solid #cbd5e1",
};

const normaliserPresident = (accounts) => {
  const p = accounts?.president;
  if (typeof p === "string") {
    return { email: p, password: "" };
  }
  return {
    email: p?.email || "",
    password: p?.password || "",
  };
};

export default function AssociationSettings({ api, headers, onClose, onSaved }) {
  const [form, setForm] = useState({
    name: "",
    logo: "",
    currency: "EUR",
    accounts: {
      president: { email: "", password: "" },
    },
  });
  const [erreur, setErreur] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let actif = true;
    (async () => {
      try {
        const res = await fetch(`${api}/api/association/settings`, {
          credentials: "include",
          headers: typeof headers === "function" ? headers() : headers || {},
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data.error || "Chargement des paramètres impossible.");
        }
        if (!actif) return;
        setForm({
          name: data.name || "",
          logo: data.logo || "",
          currency: normaliserDeviseMonetaire(data.currency, "EUR"),
          accounts: {
            president: normaliserPresident(data.accounts),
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
      const payload = {
        ...form,
        name: String(form.name || "").trim(),
        logo: String(form.logo || "").trim(),
        currency: normaliserDeviseMonetaire(form.currency, "EUR"),
        accounts: {
          ...form.accounts,
          president: normaliserPresident(form.accounts),
        },
      };
      const baseHeaders = typeof headers === "function" ? headers() : headers || {};
      const res = await fetch(`${api}/api/association/settings`, {
        method: "PUT",
        credentials: "include",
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
          Logo (URL)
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
                currency: normaliserDeviseMonetaire(e.target.value, "EUR"),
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