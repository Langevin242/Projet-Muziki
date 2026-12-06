export const ADMIN_BACKUP_CREDENTIALS = {
  username: "projetmuziki",
  password: "Muzikioye26!",
};

export const LOCAL_ADMIN_SESSION_KEY = "muziki_local_admin_session_v1";
export const ACCESS_STATE_STORAGE_KEY = "muziki_access_state_v1";

export function evaluatePasswordRules(password = "") {
  const value = String(password);
  const rules = {
    minLength: value.length >= 7,
    hasUppercase: /[A-Z]/.test(value),
    hasNumber: /[0-9]/.test(value),
    hasSpecial: /[^A-Za-z0-9]/.test(value),
  };

  return {
    rules,
    isValid:
      rules.minLength &&
      rules.hasUppercase &&
      rules.hasNumber &&
      rules.hasSpecial,
    summary:
      "Au moins 7 caracteres, 1 lettre majuscule, 1 chiffre et 1 caractere special.",
  };
}

export function buildSignupPresidentNotice(state) {
  return [
    "Objet : Bienvenue sur Muziki — Notice d'organisation des acces, de l'essai (1er mois) et de la securite",
    "",
    "Bonjour Monsieur/Madame le President,",
    "",
    `Votre espace Muziki (identifiant commun : ${state.loginId}) est actif.`,
    "- Connexion bureau : transmettez l'identifiant commun et le mot de passe principal au Tresorier et au Secretaire. Ils n'ont pas besoin de creer d'autres comptes pour se connecter.",
    `- Adresses enregistrees : Tresorier (${state.treasurerEmail || "non renseignee"}) | Secretaire (${state.secretaryEmail || "non renseignee"}).`,
    "- 1er mois d'essai : les modules President, Tresorier et Secretaire sont accessibles sans mot de passe de module afin que chacun decouvre leur fonctionnement.",
    "- Passage en version payante : les mots de passe des 3 modules s'activent automatiquement. Chaque module exigera l'identifiant commun et son mot de passe propre. Vous recevrez un mail avec la notice dediee.",
    "- Reinitialisation : chaque module doit etre reinitialise a la premiere connexion (et peut l'etre a tout moment par son utilisateur). Seul le President peut reinitialiser le mot de passe de la connexion principale.",
    "- Regles des mots de passe : au moins 7 caracteres, 1 lettre majuscule, 1 chiffre et 1 caractere special.",
  ].join("\n");
}

export function buildPaidTransitionPresidentNotice(state) {
  return [
    "Objet : Muziki — Version payante activee : mots de passe des modules actifs",
    "",
    "Bonjour Monsieur/Madame le President,",
    "",
    `La version payante est desormais active pour l'espace ${state.loginId}.`,
    "- Les mots de passe sont automatiquement actives sur les modules President, Tresorier et Secretaire.",
    "- Chaque module n'est accessible qu'avec l'identifiant commun et le mot de passe propre a ce module ; les autres membres n'y ont pas acces.",
    "- Chaque utilisateur devra reinitialiser le mot de passe de son module a la premiere connexion (et pourra le modifier ensuite quand il le souhaite).",
    "- La reinitialisation du mot de passe de la connexion principale reste reservee exclusivement au President.",
  ].join("\n");
}

export function createAccessState({
  loginId,
  mainPassword,
  presidentEmail,
  treasurerEmail = "",
  secretaryEmail = "",
  modulePasswords,
  trialStartDate = new Date().toISOString(),
  isPaidVersion = false,
}) {
  const state = {
    loginId: String(loginId || "").trim(),
    mainPassword: String(mainPassword || ""),
    presidentEmail: String(presidentEmail || "").trim(),
    treasurerEmail: String(treasurerEmail || "").trim(),
    secretaryEmail: String(secretaryEmail || "").trim(),
    trialStartDate,
    isPaidVersion: Boolean(isPaidVersion),
    paidActivatedAt: isPaidVersion ? new Date().toISOString() : null,
    modules: {
      president: {
        password: String(modulePasswords?.president || ""),
        mustResetOnFirstLogin: true,
        updatedAt: null,
      },
      treasurer: {
        password: String(modulePasswords?.treasurer || ""),
        mustResetOnFirstLogin: true,
        updatedAt: null,
      },
      secretaire: {
        password: String(modulePasswords?.secretaire || ""),
        mustResetOnFirstLogin: true,
        updatedAt: null,
      },
    },
  };

  const signupMail = {
    to: state.presidentEmail,
    subject: "Muziki — Notice d'inscription et d'organisation des acces",
    body: buildSignupPresidentNotice(state),
    sentAt: new Date().toISOString(),
  };

  return { state, signupMail };
}

export function isFirstTrialMonthActive(state, now = new Date()) {
  if (!state || state.isPaidVersion) return false;
  const startMs = new Date(state.trialStartDate).getTime();
  if (Number.isNaN(startMs)) return false;
  const thirtyDaysMs = 30 * 24 * 60 * 60 * 1000;
  return now.getTime() - startMs <= thirtyDaysMs;
}

export function authenticateMainLogin({ state, loginId, password, storage = globalThis.localStorage }) {
  if (storage?.getItem(LOCAL_ADMIN_SESSION_KEY) === "active") {
    return {
      authenticated: true,
      role: "admin",
      isAdmin: true,
      mode: "LOCAL_PRIMARY_ADMIN",
    };
  }

  if (
    String(loginId || "").trim() === ADMIN_BACKUP_CREDENTIALS.username &&
    String(password || "") === ADMIN_BACKUP_CREDENTIALS.password
  ) {
    storage?.setItem(LOCAL_ADMIN_SESSION_KEY, "active");
    return {
      authenticated: true,
      role: "admin",
      isAdmin: true,
      mode: "REMOTE_ADMIN_CREDENTIALS",
    };
  }

  if (
    state &&
    String(loginId || "").trim() === state.loginId &&
    String(password || "") === state.mainPassword
  ) {
    return {
      authenticated: true,
      role: "bureau",
      isAdmin: false,
      mode: "SHARED_BUREAU_LOGIN",
    };
  }

  return {
    authenticated: false,
    role: null,
    isAdmin: false,
    mode: "DENIED",
  };
}

export function canResetMainPassword({ activeRole, isAdmin }) {
  return activeRole === "president" || isAdmin === true;
}

export function resetMainPassword({ state, activeRole, isAdmin, newPassword }) {
  if (!canResetMainPassword({ activeRole, isAdmin })) {
    return {
      ok: false,
      error: "Seul le President peut reinitialiser le mot de passe de la connexion principale.",
      state,
    };
  }
  const check = evaluatePasswordRules(newPassword);
  if (!check.isValid) {
    return { ok: false, error: check.summary, state };
  }
  return {
    ok: true,
    state: {
      ...state,
      mainPassword: newPassword,
      mainPasswordUpdatedAt: new Date().toISOString(),
    },
  };
}

export function requestModuleAccess({
  state,
  moduleKey,
  loginId,
  modulePassword,
  isAdmin = false,
  now = new Date(),
}) {
  const mod = state?.modules?.[moduleKey];
  if (!mod) {
    return { allowed: false, error: "Module inconnu." };
  }

  if (isFirstTrialMonthActive(state, now)) {
    return {
      allowed: true,
      trialOpenAccess: true,
      mustResetFirstLogin: false,
    };
  }

  if (!isAdmin) {
    if (String(loginId || "").trim() !== state.loginId) {
      return { allowed: false, error: "Identifiant commun invalide." };
    }
    if (String(modulePassword || "") !== mod.password) {
      return {
        allowed: false,
        error: "Mot de passe incorrect pour ce module.",
      };
    }
  }

  return {
    allowed: true,
    trialOpenAccess: false,
    mustResetFirstLogin: Boolean(mod.mustResetOnFirstLogin),
  };
}

export function resetModulePassword({ state, moduleKey, newPassword }) {
  const mod = state?.modules?.[moduleKey];
  if (!mod) {
    return { ok: false, error: "Module inconnu.", state };
  }
  const check = evaluatePasswordRules(newPassword);
  if (!check.isValid) {
    return { ok: false, error: check.summary, state };
  }

  return {
    ok: true,
    state: {
      ...state,
      modules: {
        ...state.modules,
        [moduleKey]: {
          ...mod,
          password: newPassword,
          mustResetOnFirstLogin: false,
          updatedAt: new Date().toISOString(),
        },
      },
    },
  };
}

export function activatePaidVersionWithNotice(state) {
  const updatedState = {
    ...state,
    isPaidVersion: true,
    paidActivatedAt: new Date().toISOString(),
  };

  const paidMail = {
    to: updatedState.presidentEmail,
    subject: "Muziki — Passage a la version payante : activation des mots de passe",
    body: buildPaidTransitionPresidentNotice(updatedState),
    sentAt: new Date().toISOString(),
  };

  return { state: updatedState, paidMail };
}