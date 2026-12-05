import { useEffect, useState } from "react";
import { PAYS_DEVISES, DEVISES } from "../data/paysDevises";
import { evaluatePasswordRules } from "../auth/passwordRules.js";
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
  const input = (label, key, type = "text", required = false) => </fieldset>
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





