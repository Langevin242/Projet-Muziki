import React, { useCallback, useEffect, useState } from "react";
import axios from "axios";

const ACCOUNT_LABELS = {
  compte_courant: "Compte courant / chèque",
  compte_epargne: "Compte épargne",
};

export default function BankAccountsPanel({
  apiUrl,
  currency,
  onChanged,
  onAudit,
  showToast,
}) {
  const [accounts, setAccounts] = useState([]);
  const [audit, setAudit] = useState([]);
  const [openingDrafts, setOpeningDrafts] = useState({});
  const [openingReasons, setOpeningReasons] = useState({});
  const [transfer, setTransfer] = useState({
    fromAccountCode: "compte_courant",
    toAccountCode: "compte_epargne",
    amount: "",
    reason: "",
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState("");
  const activeCurrency = String(currency || "EUR").toUpperCase();

  const formatMoney = (value) => {
    const numeric = Number(value);
    const safeCurrency = /^[A-Z]{3}$/.test(activeCurrency) ? activeCurrency : "EUR";
    return new Intl.NumberFormat("fr-FR", {
      style: "currency",
      currency: safeCurrency,
      currencyDisplay: "code",
      maximumFractionDigits: 2,
    }).format(Number.isFinite(numeric) ? numeric : 0);
  };

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [accountsResponse, auditResponse] = await Promise.all([
        axios.get(`${apiUrl}/api/treasury/bank-accounts`),
        axios.get(`${apiUrl}/api/treasury/bank-audit`),
      ]);
      const loadedAccounts = Array.isArray(accountsResponse.data?.accounts)
        ? accountsResponse.data.accounts
        : [];
      setAccounts(loadedAccounts);
      setOpeningDrafts(Object.fromEntries(
        loadedAccounts.map((account) => [account.accountCode, String(account.openingBalance ?? 0)]),
      ));
      setAudit(Array.isArray(auditResponse.data) ? auditResponse.data : []);
    } catch (error) {
      showToast?.(error?.response?.data?.error || "Impossible de charger les comptes bancaires.");
    } finally {
      setLoading(false);
    }
  }, [apiUrl]);

  useEffect(() => {
    load();
  }, [load]);

  const saveOpeningBalance = async (accountCode) => {
    const amount = Number(openingDrafts[accountCode]);
    const reason = String(openingReasons[accountCode] || "").trim();
    if (!Number.isFinite(amount)) {
      showToast?.("Saisissez un solde de reprise valide.");
      return;
    }
    if (reason.length < 10) {
      showToast?.("Le motif du solde de reprise doit contenir au moins 10 caractères.");
      return;
    }
    setSaving(accountCode);
    try {
      const response = await axios.put(
        `${apiUrl}/api/treasury/bank-accounts/${accountCode}/opening-balance`,
        { amount, reason },
      );
      onAudit?.(
        "SOLDE INITIAL REPRISE",
        `${ACCOUNT_LABELS[accountCode]} : ${formatMoney(response.data?.audit?.before_amount)} → ${formatMoney(response.data?.audit?.after_amount)} — ${reason}`,
      );
      setOpeningReasons((current) => ({ ...current, [accountCode]: "" }));
      await load();
      await onChanged?.();
      showToast?.("Solde de reprise enregistré et Président notifié.");
    } catch (error) {
      showToast?.(error?.response?.data?.error || "Impossible d’enregistrer le solde de reprise.");
    } finally {
      setSaving("");
    }
  };

  const submitTransfer = async (event) => {
    event.preventDefault();
    const amount = Number(transfer.amount);
    const reason = String(transfer.reason || "").trim();
    if (!Number.isFinite(amount) || amount <= 0) {
      showToast?.("Saisissez un montant positif pour le virement.");
      return;
    }
    if (reason.length < 10) {
      showToast?.("Le motif du virement doit contenir au moins 10 caractères.");
      return;
    }
    setSaving("transfer");
    try {
      await axios.post(`${apiUrl}/api/treasury/transfers`, {
        ...transfer,
        amount,
        reason,
      });
      onAudit?.(
        "VIREMENT INTERNE",
        `${ACCOUNT_LABELS[transfer.fromAccountCode]} → ${ACCOUNT_LABELS[transfer.toAccountCode]} : ${formatMoney(amount)} — ${reason}`,
      );
      setTransfer((current) => ({ ...current, amount: "", reason: "" }));
      await load();
      await onChanged?.();
      showToast?.("Virement interne enregistré et Président notifié.");
    } catch (error) {
      showToast?.(error?.response?.data?.error || "Impossible d’enregistrer le virement.");
    } finally {
      setSaving("");
    }
  };

  return (
    <section style={panelStyle}>
      <div style={headingStyle}>
        <div>
          <h3 style={{ margin: 0, fontSize: 16 }}>Comptes bancaires &amp; paramètres</h3>
          <p style={{ margin: "4px 0 0", color: "#64748b", fontSize: 12 }}>
            Soldes de reprise, virements internes et journal d’audit de l’association.
          </p>
        </div>
        <span style={currencyBadgeStyle}>{activeCurrency}</span>
      </div>

      <div style={accountGridStyle}>
        {["compte_courant", "compte_epargne"].map((accountCode) => {
          const account = accounts.find((item) => item.accountCode === accountCode) || {
            accountCode,
            openingBalance: 0,
            balance: 0,
          };
          return (
            <div key={accountCode} style={accountCardStyle}>
              <div style={{ color: "#475569", fontSize: 12, fontWeight: 800 }}>
                {ACCOUNT_LABELS[accountCode]}
              </div>
              <div style={{ margin: "5px 0 12px", fontSize: 24, fontWeight: 900, color: "#0f172a" }}>
                {formatMoney(account.balance)}
              </div>
              <label style={labelStyle}>Solde de reprise</label>
              <input
                type="number"
                step="0.01"
                value={openingDrafts[accountCode] ?? "0"}
                onChange={(event) => setOpeningDrafts((current) => ({
                  ...current,
                  [accountCode]: event.target.value,
                }))}
                style={inputStyle}
              />
              <label style={labelStyle}>Motif obligatoire (10 caractères minimum)</label>
              <textarea
                value={openingReasons[accountCode] || ""}
                onChange={(event) => setOpeningReasons((current) => ({
                  ...current,
                  [accountCode]: event.target.value,
                }))}
                minLength={10}
                maxLength={500}
                placeholder="Ex. : reprise bancaire au 01/01 selon relevé validé"
                style={{ ...inputStyle, minHeight: 64, resize: "vertical" }}
              />
              <button
                type="button"
                disabled={loading || Boolean(saving)}
                onClick={() => saveOpeningBalance(accountCode)}
                style={primaryButtonStyle}
              >
                {saving === accountCode ? "Enregistrement…" : "Enregistrer le solde de reprise"}
              </button>
            </div>
          );
        })}
      </div>

      <form onSubmit={submitTransfer} style={transferFormStyle}>
        <h4 style={{ margin: "0 0 10px", fontSize: 14 }}>Virement interne</h4>
        <div style={transferGridStyle}>
          <label style={labelStyle}>
            Débiter
            <select
              value={transfer.fromAccountCode}
              onChange={(event) => {
                const fromAccountCode = event.target.value;
                setTransfer((current) => ({
                  ...current,
                  fromAccountCode,
                  toAccountCode: fromAccountCode === "compte_courant" ? "compte_epargne" : "compte_courant",
                }));
              }}
              style={inputStyle}
            >
              <option value="compte_courant">Compte courant / chèque</option>
              <option value="compte_epargne">Compte épargne</option>
            </select>
          </label>
          <label style={labelStyle}>
            Créditer
            <select value={transfer.toAccountCode} disabled style={inputStyle}>
              <option value="compte_courant">Compte courant / chèque</option>
              <option value="compte_epargne">Compte épargne</option>
            </select>
          </label>
          <label style={labelStyle}>
            Montant
            <input
              type="number"
              min="0.01"
              step="0.01"
              value={transfer.amount}
              onChange={(event) => setTransfer((current) => ({ ...current, amount: event.target.value }))}
              style={inputStyle}
              required
            />
          </label>
        </div>
        <label style={labelStyle}>
          Motif obligatoire (10 caractères minimum)
          <textarea
            value={transfer.reason}
            onChange={(event) => setTransfer((current) => ({ ...current, reason: event.target.value }))}
            minLength={10}
            maxLength={500}
            placeholder="Ex. : placement de la trésorerie excédentaire"
            style={{ ...inputStyle, minHeight: 58, resize: "vertical" }}
            required
          />
        </label>
        <button type="submit" disabled={loading || Boolean(saving)} style={secondaryButtonStyle}>
          {saving === "transfer" ? "Virement en cours…" : "Enregistrer le virement interne"}
        </button>
      </form>

      <div style={{ marginTop: 14 }}>
        <h4 style={{ margin: "0 0 8px", fontSize: 14 }}>Journal d’audit bancaire</h4>
        {audit.length === 0 ? (
          <p style={{ margin: 0, color: "#64748b", fontSize: 12 }}>Aucune opération bancaire auditée.</p>
        ) : (
          <div style={{ display: "grid", gap: 7, maxHeight: 240, overflowY: "auto" }}>
            {audit.map((entry) => (
              <div key={entry.id} style={auditRowStyle}>
                <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: 6 }}>
                  <strong>{entry.action}</strong>
                  <span>{new Date(entry.created_at).toLocaleString("fr-FR")}</span>
                </div>
                <div>{entry.actor_name} ({entry.actor_role}) · {ACCOUNT_LABELS[entry.account_code] || "Trésorerie"}</div>
                <div>
                  {entry.before_amount === null || entry.after_amount === null
                    ? formatMoney(entry.metadata?.amount)
                    : `${formatMoney(entry.before_amount)} → ${formatMoney(entry.after_amount)}`}
                </div>
                <div>Motif : {entry.reason}</div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

const panelStyle = {
  padding: 14,
  border: "1px solid #cbd5e1",
  borderRadius: 12,
  background: "var(--muziki-surface, #fff)",
  boxSizing: "border-box",
  maxWidth: "100%",
  overflowX: "hidden",
};
const headingStyle = { display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10, marginBottom: 12 };
const currencyBadgeStyle = { background: "#e0f2fe", color: "#0369a1", borderRadius: 999, padding: "4px 9px", fontSize: 11, fontWeight: 900 };
const accountGridStyle = { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(260px, 100%), 1fr))", gap: 10 };
const accountCardStyle = { border: "1px solid #e2e8f0", borderRadius: 10, padding: 12, minWidth: 0, background: "#f8fafc" };
const labelStyle = { display: "block", color: "#334155", fontSize: 12, fontWeight: 700, marginBottom: 6 };
const inputStyle = { display: "block", width: "100%", boxSizing: "border-box", border: "1px solid #cbd5e1", borderRadius: 8, padding: "8px 9px", marginTop: 4, marginBottom: 9, background: "#fff", font: "inherit" };
const primaryButtonStyle = { width: "100%", border: 0, borderRadius: 8, padding: "9px 10px", background: "#0f766e", color: "#fff", fontWeight: 800, cursor: "pointer" };
const secondaryButtonStyle = { border: 0, borderRadius: 8, padding: "9px 12px", background: "#0369a1", color: "#fff", fontWeight: 800, cursor: "pointer" };
const transferFormStyle = { marginTop: 12, border: "1px solid #bae6fd", borderRadius: 10, padding: 12, background: "#f0f9ff" };
const transferGridStyle = { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 8 };
const auditRowStyle = { border: "1px solid #e2e8f0", borderRadius: 8, padding: 9, color: "#475569", fontSize: 11, lineHeight: 1.5, overflowWrap: "anywhere" };
