import { useEffect, useState } from "react";
import { PAYS_DEVISES, DEVISES } from "../data/paysDevises";
import { evaluatePasswordRules } from "../auth/passwordRules.js";
import { PasswordInput } from "../auth/PasswordInput.jsx";
import { MUZIKI_THEMES_10 } from "../muzikiFeatures.jsx";

const field = { display: "block", width: "100%", boxSizing: "border-box", padding: 8, marginTop: 4, border: "1px solid #cbd5e1", borderRadius: 8 };
const section = { border: "1px solid #cbd5e1", borderRadius: 10, padding: 12, display: "grid", gap: 8 };
const roles = [["president", "Président"], ["treasurer", "Trésorier"], ["secretaire", "Secrétaire"]];

export default function AssociationSettings({ api, headers, onClose, onSaved }) {
  const [showRolePasswords, setShowRolePasswords] = useState({});
  const [original, setOriginal] = useState(null);
  const [form, setForm] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    fetch(`${api}/api/association/settings`, { headers: headers() })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Chargement impossible.");
        const accounts = Object.fromEntries(roles.map(([role]) => [role, { email: data.accounts[role] || "", password: "" }]));
        let themeId = "nantes-ardoise";
        try {
          const saved = JSON.parse(localStorage.getItem("muziki_config_installation") || "null");
          if (MUZIKI_THEMES_10.some((theme) => theme.id === saved?.themeId)) themeId = saved.themeId;
        } catch { /* The installation theme will use its default. */ }
        const initial = { name: data.name || "", presidentName: data.presidentName || "", logo: data.logo || "", motto: data.motto || "", address: data.address || "", phone: data.phone || "", country: data.country || "France", currency: data.currency || "EUR", contribution: data.contribution ?? 0, receiptFooter: data.receiptFooter || "", subscription: data.subscription, accounts, themeId };
        if (active) { setOriginal(initial); setForm(initial); }
      })
      .catch((err) => { if (active) setError(err.message); });
    return () => { active = false; };
  }, [api]);

  const update = (key, value) => setForm((prev) => ({ ...prev, [key]: value }));
  const updateAccount = (role, key, value) => setForm((prev) => ({ ...prev, accounts: { ...prev.accounts, [role]: { ...prev.accounts[role], [key]: value } } }));
  const save = async (event) => {
    event.preventDefault();
    setError("");
    const invalid = roles.some(([role]) => {
      const password = form.accounts[role].password;
      return password && !evaluatePasswordRules(password).isValid;
    });
    if (invalid) { setError(evaluatePasswordRules("").summary); return; }
    setBusy(true);
    try {
      const response = await fetch(`${api}/api/association/settings`, { method: "PUT", headers: { ...headers(), "Content-Type": "application/json" }, body: JSON.stringify(form) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Enregistrement impossible.");
      window.dispatchEvent(new CustomEvent("muziki:theme-changed", { detail: form.themeId }));
      onSaved(form, data.session);
      onClose();
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  };
  const exportCsv = async () => {
    setError("");
    try {
      const response = await fetch(`${api}/api/association/export.csv`, { headers: headers() });
      if (!response.ok) { const data = await response.json(); throw new Error(data.error || "Export impossible."); }
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url; link.download = "muziki-export.csv"; link.click();
      URL.revokeObjectURL(url);
    } catch (err) { setError(err.message); }
  };
  const openCheckout = async () => {
    setError("");
    try {
      const response = await fetch(`${api}/api/stripe/checkout-session`, { method: "POST", headers: { ...headers(), "Content-Type": "application/json" }, body: JSON.stringify({ email: form.accounts.president.email }) });
      const data = await response.json();
      if (!response.ok || !data.url) throw new Error(data.error || "Paiement Stripe indisponible.");
      window.location.assign(data.url);
    } catch (err) { setError(err.message); }
  };
  const changeLogo = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type) || file.size > 350000) {
      setError("Logo PNG, JPEG ou WebP de 350 Ko maximum.");
      event.target.value = "";
      return;
    }
    const reader = new FileReader();
    reader.onload = () => update("logo", String(reader.result));
    reader.onerror = () => setError("Lecture du logo impossible.");
    reader.readAsDataURL(file);
  };
  const input = (label, key, type = "text", required = false) => <label>{label}<input style={field} type={type} required={required} value={form[key]} onChange={(e) => update(key, e.target.value)} /></label>;

  return <div role="dialog" aria-modal="true" aria-label="Paramètres de l'Association" style={{ position: "fixed", inset: 0, zIndex: 99999, background: "rgba(15,23,42,.58)", display: "flex", justifyContent: "center", alignItems: "center", padding: 14 }}>
    <div style={{ width: "100%", maxWidth: 520, maxHeight: "90dvh", background: "#fff", color: "#0f172a", borderRadius: 14, padding: 18, display: "flex", flexDirection: "column", boxSizing: "border-box" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}><h3 style={{ margin: 0 }}>Paramètres de l'Association</h3><button type="button" onClick={onClose}>Fermer</button></div>
      <form onSubmit={save} style={{ display: "flex", flexDirection: "column", minHeight: 0, gap: 10, marginTop: 12, fontSize: 13 }}>
        <div style={{ overflowY: "auto", display: "grid", gap: 10 }}>
          {form && <>
            <fieldset style={section}><legend>Identité &amp; Coordonnées</legend>
              {input("Nom de l'association", "name", "text", true)}
              <label>Logo <input type="file" accept="image/png,image/jpeg,image/webp" onChange={changeLogo} /></label>
              {form.logo && <><img src={form.logo} alt="Logo de l'association" style={{ maxWidth: 160, maxHeight: 80, objectFit: "contain" }} /><button type="button" onClick={() => update("logo", "")}>Supprimer le logo</button></>}
              <label>Couleurs (sur cet appareil)<select style={field} value={form.themeId} onChange={(e) => update("themeId", e.target.value)}>{MUZIKI_THEMES_10.map((theme) => <option key={theme.id} value={theme.id}>{theme.nom}</option>)}</select></label>
              {input("Devise (mot d'ordre)", "motto")}{input("Adresse du siège", "address")}{input("Numéro de téléphone", "phone", "tel")}{input("Prénom et nom du Président", "presidentName", "text", true)}
              <label>Adresse e-mail du Président<input style={field} type="email" required value={form.accounts.president.email} onChange={(e) => updateAccount("president", "email", e.target.value)} /></label>
            </fieldset>
            <fieldset style={section}><legend>Accès et mots de passe du bureau</legend>
              <small>8 caractères minimum, une majuscule, une minuscule et un chiffre. Laissez le mot de passe vide pour le conserver.</small>
              {roles.map(([role, label]) => <div key={role} style={{ display: "grid", gap: 6 }}><strong>{label}</strong>
                {role !== "president" && <label>Identifiant / e-mail<input style={field} type="email" value={form.accounts[role].email} onChange={(e) => updateAccount(role, "email", e.target.value)} /></label>}
<<<<<<< HEAD
                <label>Nouveau mot de passe<PasswordInput style={field} autoComplete="new-password" value={form.accounts[role].password} onChange={(e) =>updateAccount(role, "password", e.target.value)} /></label>
=======
                <label>Nouveau mot de passe<input style={field} type={showRolePasswords[role] ? "text" : "password"} autoComplete="new-password" value={form.accounts[role].password} onChange={(e) => updateAccount(role, "password", e.target.value)} /></label><label style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12, cursor: "pointer" }}><input type="checkbox" checked={Boolean(showRolePasswords[role])} onChange={(e) => setShowRolePasswords((prev) => ({ ...prev, [role]: e.target.checked }))} /><span>Afficher le mot de passe</span></label>
>>>>>>> 2612a28 (fix(super-admin): repair mainPassword string literal and verify build/tests)
              </div>)}
            </fieldset>
            <fieldset style={section}><legend>Règles de cotisation</legend>
              <label>Pays<select style={field} value={form.country} onChange={(e) => { const country = e.target.value; setForm((prev) => ({ ...prev, country, currency: PAYS_DEVISES.find(([name]) => name === country)?.[1] || prev.currency })); }}>{PAYS_DEVISES.map(([country]) => <option key={country}>{country}</option>)}</select></label>
              <label>Monnaie<select style={field} value={form.currency} onChange={(e) => update("currency", e.target.value)}>{DEVISES.map((currency) => <option key={currency}>{currency}</option>)}</select></label>
              <label>Cotisation mensuelle<input style={field} type="number" min="0" max="100000000" step="0.01" required value={form.contribution} onChange={(e) => update("contribution", e.target.value)} /></label>
              <label>Pied de page des reçus/rapports<textarea style={field} maxLength={1000} value={form.receiptFooter} onChange={(e) => update("receiptFooter", e.target.value)} /></label>
            </fieldset>
            <fieldset style={section}><legend>Abonnement Muziki (5,99 € / mois)</legend>
              <span>Statut Muziki : {form.subscription?.status || "indisponible"} — Stripe : {form.subscription?.stripe_status || "non confirmé"} {form.subscription?.current_period_end ? `— échéance ${new Date(form.subscription.current_period_end).toLocaleDateString("fr-FR")}` : ""}</span>
              <button type="button" onClick={openCheckout}>Ouvrir le paiement Stripe</button>
              <button type="button" onClick={exportCsv}>Exporter les données serveur en CSV</button>
            </fieldset>
          </>}
          {error && <p role="alert" style={{ color: "#b91c1c" }}>{error}</p>}
          {!form && !error && <p>Chargement…</p>}
        </div>
        <div style={{ display: "flex", gap: 6 }}><button type="button" onClick={onClose}>Annuler</button><button type="button" disabled={!original || busy} onClick={() => { setForm(original); setError(""); }}>Réinitialiser</button><button type="submit" disabled={!form || busy}>Enregistrer</button></div>
      </form>
    </div>
  </div>;
}





