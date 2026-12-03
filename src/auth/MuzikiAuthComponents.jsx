import React, { useMemo, useState } from "react";
import {
  evaluatePasswordRules,
  createAccessState,
  isFirstTrialMonthActive,
  requestModuleAccess,
  resetModulePassword,
  resetMainPassword,
} from "./muzikiAuth";

export function PasswordRulesChecklist({ password = "" }) {
  const { rules } = useMemo(() => evaluatePasswordRules(password), [password]);

  return (
    <ul style={{ margin: "6px 0 12px", paddingLeft: "18px", fontSize: "0.9rem" }}>
      <li>{rules.minLength ? "OK" : "A faire"} : Au moins 8 caracteres</li>
      <li>{rules.hasUppercase ? "OK" : "A faire"} : Au moins 1 lettre majuscule</li>
      <li>{rules.hasLowercase ? "OK" : "A faire"} : Au moins 1 lettre minuscule</li>
      <li>{rules.hasNumber ? "OK" : "A faire"} : Au moins 1 chiffre</li>
      <li>{rules.printable && rules.maxLength ? "OK" : "A faire"} : Caracteres imprimables, 1024 maximum</li>
    </ul>
  );
}

export function MuzikiSignupForm({ onCreated }) {
  const [loginId, setLoginId] = useState("");
  const [mainPassword, setMainPassword] = useState("");
  const [presidentEmail, setPresidentEmail] = useState("");
  const [treasurerEmail, setTreasurerEmail] = useState("");
  const [secretaryEmail, setSecretaryEmail] = useState("");
  const [modulePasswords, setModulePasswords] = useState({
    president: "",
    treasurer: "",
    secretaire: "",
  });
  const [error, setError] = useState("");
  const [sentNotice, setSentNotice] = useState(null);

  const mainCheck = evaluatePasswordRules(mainPassword);
  const presCheck = evaluatePasswordRules(modulePasswords.president);
  const tresCheck = evaluatePasswordRules(modulePasswords.treasurer);
  const secCheck = evaluatePasswordRules(modulePasswords.secretaire);

  const allValid =
    loginId.trim().length > 0 &&
    mainCheck.isValid &&
    presCheck.isValid &&
    tresCheck.isValid &&
    secCheck.isValid;

  async function handleSubmit(e) {
    e.preventDefault();
    if (!allValid) {
      setError(
        "Verifiez l'identifiant et le mot de passe : 8 caracteres, une majuscule, une minuscule et un chiffre."
      );
      return;
    }

    try {
      const { state, signupMail } = await createAccessState({
        loginId,
        mainPassword,
        presidentEmail,
        treasurerEmail,
        secretaryEmail,
        modulePasswords,
        isPaidVersion: false,
      });
      setError("");
      setSentNotice(signupMail);
      if (typeof onCreated === "function") {
        onCreated({ state, signupMail });
      }
    } catch (err) {
      setError(err.message || "Impossible de protéger les mots de passe dans ce navigateur.");
    }
  }

  return (
    <form onSubmit={handleSubmit}>
      <h3>Inscription — Creation de l'espace bureau</h3>
      <p>
        Transmettez l'identifiant commun et le mot de passe principal au Tresorier et au
        Secretaire : ils n'ont pas besoin de creer d'autres comptes pour se connecter.
      </p>

      <label>
        Identifiant commun (connexion appli & modules)
        <input
          type="text"
          value={loginId}
          onChange={(e) => setLoginId(e.target.value)}
          required
        />
      </label>

      <label>
        Mot de passe de connexion principale (seul le President peut le reinitialiser)
        <input
          type="password"
          value={mainPassword}
          onChange={(e) =>`r`n<label><input type="checkbox" onChange={(e) => { const inp = e.target.closest("form")?.querySelector("input[name*=password i], input[type=password], input[type=text]"); if (inp) inp.type = e.target.checked ? "text" : "password"; }} /> Afficher le mot de passe</label> setMainPassword(e.target.value)}
          required
        />
      </label>
      <PasswordRulesChecklist password={mainPassword} />

      <label>
        E-mail du President (reception automatique de la notice)
        <input
          type="email"
          value={presidentEmail}
          onChange={(e) => setPresidentEmail(e.target.value)}
        />
      </label>

      <label>
        E-mail du Tresorier (adresse reelle ou aleatoire/test)
        <input
          type="text"
          value={treasurerEmail}
          onChange={(e) => setTreasurerEmail(e.target.value)}
        />
      </label>

      <label>
        E-mail du Secretaire (adresse reelle ou aleatoire/test)
        <input
          type="text"
          value={secretaryEmail}
          onChange={(e) => setSecretaryEmail(e.target.value)}
        />
      </label>

      <label>
        Mot de passe initial — Module President
        <input
          type="password"
          value={modulePasswords.president}
          onChange={(e) =>`r`n<label><input type="checkbox" onChange={(e) => { const inp = e.target.closest("form")?.querySelector("input[name*=password i], input[type=password], input[type=text]"); if (inp) inp.type = e.target.checked ? "text" : "password"; }} /> Afficher le mot de passe</label>
            setModulePasswords((prev) => ({ ...prev, president: e.target.value }))
          }
          required
        />
      </label>
      <PasswordRulesChecklist password={modulePasswords.president} />

      <label>
        Mot de passe initial — Module Tresorier
        <input
          type="password"
          value={modulePasswords.treasurer}
          onChange={(e) =>`r`n<label><input type="checkbox" onChange={(e) => { const inp = e.target.closest("form")?.querySelector("input[name*=password i], input[type=password], input[type=text]"); if (inp) inp.type = e.target.checked ? "text" : "password"; }} /> Afficher le mot de passe</label>
            setModulePasswords((prev) => ({ ...prev, treasurer: e.target.value }))
          }
          required
        />
      </label>
      <PasswordRulesChecklist password={modulePasswords.treasurer} />

      <label>
        Mot de passe initial — Module Secretaire
        <input
          type="password"
          value={modulePasswords.secretaire}
          onChange={(e) =>`r`n<label><input type="checkbox" onChange={(e) => { const inp = e.target.closest("form")?.querySelector("input[name*=password i], input[type=password], input[type=text]"); if (inp) inp.type = e.target.checked ? "text" : "password"; }} /> Afficher le mot de passe</label>
            setModulePasswords((prev) => ({ ...prev, secretaire: e.target.value }))
          }
          required
        />
      </label>
      <PasswordRulesChecklist password={modulePasswords.secretaire} />

      {error && <p style={{ color: "#b91c1c" }}>{error}</p>}

      <button type="submit" disabled={!allValid}>
        Valider l'inscription et envoyer la notice au President
      </button>

      {sentNotice && (
        <div style={{ marginTop: "12px", padding: "10px", border: "1px solid #ccc" }}>
          <strong>Notice generee pour : {sentNotice.to || "President"}</strong>
          <pre style={{ whiteSpace: "pre-wrap" }}>{sentNotice.body}</pre>
        </div>
      )}
    </form>
  );
}

export function ModuleAccessGate({
  accessState,
  setAccessState,
  moduleKey,
  moduleLabel,
  activeRole,
  isAdmin = false,
  onOpenModule,
  onPresidentNotice,
}) {
  const [loginIdInput, setLoginIdInput] = useState("");
  const [modulePasswordInput, setModulePasswordInput] = useState("");
  const [newPasswordInput, setNewPasswordInput] = useState("");
  const [newMainPasswordInput, setNewMainPasswordInput] = useState("");
  const [showResetModal, setShowResetModal] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [moduleAuthenticated, setModuleAuthenticated] = useState(false);

  const trialActive = isFirstTrialMonthActive(accessState);
  const canResetMain = activeRole === "president";

  async function handleEnterModule() {
    try {
      const res = await requestModuleAccess({
        state: accessState,
        moduleKey,
        loginId: loginIdInput,
        modulePassword: modulePasswordInput,
        isAdmin,
      });

      if (!res.allowed) {
        setModuleAuthenticated(false);
        setFeedback(res.error);
        return;
      }

      setFeedback("");
      setModuleAuthenticated(true);
      if (!trialActive && res.mustResetFirstLogin) {
        setShowResetModal(true);
        setFeedback(
          "Première connexion sur ce module après l’essai : réinitialisez son mot de passe avant de continuer."
        );
        return;
      }

    } catch (err) {
      setFeedback(err.message || "Impossible de vérifier le mot de passe.");
    }
  }

  async function handleSaveModulePassword(e) {
    e.preventDefault();
    try {
      const res = await resetModulePassword({
        state: accessState,
        moduleKey,
        newPassword: newPasswordInput,
      });
      if (!res.ok) {
        setFeedback(res.error);
        return;
      }
      setAccessState(res.state);
      setNewPasswordInput("");
      setShowResetModal(false);
      setModuleAuthenticated(true);
      setFeedback("Mot de passe du module mis à jour.");
    } catch (err) {
      setFeedback(err.message || "Impossible de protéger le nouveau mot de passe.");
    }
  }

  async function handleSaveMainPassword(e) {
    e.preventDefault();
    try {
      const res = await resetMainPassword({
        state: accessState,
        activeRole,
        newPassword: newMainPasswordInput,
      });
      if (!res.ok) {
        setFeedback(res.error);
        return;
      }
      setAccessState(res.state);
      setNewMainPasswordInput("");
      setFeedback("Mot de passe de la connexion principale mis à jour.");
    } catch (err) {
      setFeedback(err.message || "Impossible de protéger le nouveau mot de passe.");
    }
  }

  return (
    <div style={{ border: "1px solid #d1d5db", padding: "12px", borderRadius: "8px" }}>
      <h4>Module {moduleLabel}</h4>
      {trialActive ? (
        <p>
          <strong>1er mois d'essai actif :</strong> ce module est accessible sans mot de passe
          pour permettre la decouverte.
        </p>
      ) : (
        <div>
          <label>
            Identifiant commun
            <input
              type="text"
              value={loginIdInput}
              placeholder={accessState?.loginId || "Identifiant commun"}
              onChange={(e) => setLoginIdInput(e.target.value)}
            />
          </label>
          <label>
            Mot de passe du module {moduleLabel}
            <input
              type="password"
              value={modulePasswordInput}
              onChange={(e) =>`r`n<label><input type="checkbox" onChange={(e) => { const inp = e.target.closest("form")?.querySelector("input[name*=password i], input[type=password], input[type=text]"); if (inp) inp.type = e.target.checked ? "text" : "password"; }} /> Afficher le mot de passe</label> setModulePasswordInput(e.target.value)}
            />
          </label>
        </div>
      )}

      <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", marginTop: "8px" }}>
        <button type="button" onClick={handleEnterModule}>
          Vérifier l’accès au module {moduleLabel}
        </button>
        {!trialActive && moduleAuthenticated && (
          <button type="button" onClick={() => setShowResetModal((v) => !v)}>
            Modifier le mot de passe du module
          </button>
        )}
      </div>

      {showResetModal && (
        <form onSubmit={handleSaveModulePassword} style={{ marginTop: "10px" }}>
          <label>
            Nouveau mot de passe du module {moduleLabel}
            <input
              type="password"
              value={newPasswordInput}
              onChange={(e) =>`r`n<label><input type="checkbox" onChange={(e) => { const inp = e.target.closest("form")?.querySelector("input[name*=password i], input[type=password], input[type=text]"); if (inp) inp.type = e.target.checked ? "text" : "password"; }} /> Afficher le mot de passe</label> setNewPasswordInput(e.target.value)}
              required
            />
          </label>
          <PasswordRulesChecklist password={newPasswordInput} />
          <button type="submit">Enregistrer le nouveau mot de passe du module</button>
        </form>
      )}

      {canResetMain && !trialActive && moduleAuthenticated && (
        <form onSubmit={handleSaveMainPassword} style={{ marginTop: "12px" }}>
          <label>
            Nouveau mot de passe de connexion principale (réservé au Président)
            <input
              type="password"
              value={newMainPasswordInput}
              onChange={(e) =>`r`n<label><input type="checkbox" onChange={(e) => { const inp = e.target.closest("form")?.querySelector("input[name*=password i], input[type=password], input[type=text]"); if (inp) inp.type = e.target.checked ? "text" : "password"; }} /> Afficher le mot de passe</label> setNewMainPasswordInput(e.target.value)}
              required
            />
          </label>
          <PasswordRulesChecklist password={newMainPasswordInput} />
          <button type="submit">Reinitialiser le mot de passe principal</button>
        </form>
      )}

      {moduleAuthenticated && (
        <button
          type="button"
          onClick={() => typeof onOpenModule === "function" && onOpenModule(moduleKey)}
          style={{ marginTop: "10px" }}
        >
          Continuer vers le module {moduleLabel}
        </button>
      )}

      {feedback && <p style={{ marginTop: "8px" }}>{feedback}</p>}
    </div>
  );
}
