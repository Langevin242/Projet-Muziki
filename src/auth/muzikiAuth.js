export const ACCESS_STATE_STORAGE_KEY = "muziki_access_state_v1";
const PASSWORD_HASH_ITERATIONS = 310000;

function bytesToBase64(bytes) {
  return btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join(""));
}

function base64ToBytes(value) {
  return Uint8Array.from(atob(value), (char) => char.charCodeAt(0));
}

async function hashPassword(password, salt = null) {
  const cryptoApi = globalThis.crypto;
  if (!cryptoApi?.subtle || !cryptoApi?.getRandomValues) {
    throw new Error("Le navigateur doit fournir Web Crypto pour protéger les mots de passe.");
  }
  const saltBytes = salt
    ? salt instanceof Uint8Array ? salt : base64ToBytes(salt)
    : cryptoApi.getRandomValues(new Uint8Array(16));
  const key = await cryptoApi.subtle.importKey(
    "raw",
    new TextEncoder().encode(String(password)),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await cryptoApi.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: saltBytes, iterations: PASSWORD_HASH_ITERATIONS },
    key,
    256,
  );
  return {
    algorithm: "PBKDF2-SHA256",
    iterations: PASSWORD_HASH_ITERATIONS,
    salt: bytesToBase64(saltBytes),
    hash: bytesToBase64(new Uint8Array(bits)),
  };
}

async function verifyPassword(password, record) {
  if (
    record?.algorithm !== "PBKDF2-SHA256" ||
    !Number.isInteger(record.iterations) ||
    record.iterations < 100000 ||
    record.iterations > 600000 ||
    typeof record.salt !== "string" ||
    typeof record.hash !== "string"
  ) {
    return false;
  }
  const cryptoApi = globalThis.crypto;
  if (!cryptoApi?.subtle) {
    throw new Error("Le navigateur doit fournir Web Crypto pour vérifier les mots de passe.");
  }
  const key = await cryptoApi.subtle.importKey(
    "raw",
    new TextEncoder().encode(String(password)),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await cryptoApi.subtle.deriveBits(
    {
      name: "PBKDF2",
      hash: "SHA-256",
      salt: base64ToBytes(record.salt),
      iterations: record.iterations,
    },
    key,
    256,
  );
  const actual = bytesToBase64(new Uint8Array(bits));
  return actual === record.hash;
}

export async function protectAccessState(state) {
  if (!state || typeof state !== "object") return { state, changed: false };
  const nextState = { ...state, modules: { ...(state.modules || {}) } };
  let changed = false;

  if (typeof nextState.mainPassword === "string") {
    if (!nextState.mainPasswordHash && nextState.mainPassword.length > 0) {
      nextState.mainPasswordHash = await hashPassword(nextState.mainPassword);
    }
    delete nextState.mainPassword;
    changed = true;
  }

  for (const [moduleKey, moduleState] of Object.entries(nextState.modules)) {
    if (!moduleState || typeof moduleState !== "object") continue;
    const nextModule = { ...moduleState };
    if (typeof nextModule.password === "string") {
      if (!nextModule.passwordHash && nextModule.password.length > 0) {
        nextModule.passwordHash = await hashPassword(nextModule.password);
      }
      delete nextModule.password;
      nextState.modules[moduleKey] = nextModule;
      changed = true;
    }
  }

  return { state: nextState, changed };
}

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
    "Objet : Bienvenue sur Muziki â€” Notice d'organisation des acces, de l'essai (1er mois) et de la securite",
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
    "Objet : Muziki â€” Version payante activee : mots de passe des modules actifs",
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

export async function createAccessState({
  loginId,
  mainPassword,
  presidentEmail,
  treasurerEmail = "",
  secretaryEmail = "",
  modulePasswords,
  trialStartDate = new Date().toISOString(),
  isPaidVersion = false,
}) {
  const passwordValues = [mainPassword, ...Object.values(modulePasswords || {}).filter((p) => p)];
  const invalidPassword = passwordValues.find((password) => !evaluatePasswordRules(password).isValid);
  if (invalidPassword !== undefined) {
    throw new Error(evaluatePasswordRules(invalidPassword).summary);
  }
  const hashOptional = (password) => (password ? hashPassword(password) : Promise.resolve(null));
  const [mainPasswordHash, presidentPasswordHash, treasurerPasswordHash, secretaryPasswordHash] =
    await Promise.all([
      hashPassword(mainPassword),
      hashOptional(modulePasswords?.president),
      hashOptional(modulePasswords?.treasurer),
      hashOptional(modulePasswords?.secretaire),
    ]);
  const state = {
    loginId: String(loginId || "").trim(),
    mainPasswordHash,
    presidentEmail: String(presidentEmail || "").trim(),
    treasurerEmail: String(treasurerEmail || "").trim(),
    secretaryEmail: String(secretaryEmail || "").trim(),
    trialStartDate,
    isPaidVersion: Boolean(isPaidVersion),
    paidActivatedAt: isPaidVersion ? new Date().toISOString() : null,
    modules: {
      president: {
        passwordHash: presidentPasswordHash,
        mustResetOnFirstLogin: true,
        updatedAt: null,
      },
      treasurer: {
        passwordHash: treasurerPasswordHash,
        mustResetOnFirstLogin: true,
        updatedAt: null,
      },
      secretaire: {
        passwordHash: secretaryPasswordHash,
        mustResetOnFirstLogin: true,
        updatedAt: null,
      },
    },
  };

  const signupMail = {
    to: state.presidentEmail,
    subject: "Muziki â€” Notice d'inscription et d'organisation des acces",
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

export async function authenticateMainLogin({ state, loginId, password }) {
  if (
    state &&
    String(loginId || "").trim() === state.loginId &&
    await verifyPassword(password, state.mainPasswordHash)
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

export function canResetMainPassword({ activeRole }) {
  return activeRole === "president";
}

export async function resetMainPassword({ state, activeRole, isAdmin, newPassword }) {
  if (!state || !canResetMainPassword({ activeRole })) {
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
  const { mainPassword: _legacyPassword, ...safeState } = state;
  return {
    ok: true,
    state: {
      ...safeState,
      mainPasswordHash: await hashPassword(newPassword),
      mainPasswordUpdatedAt: new Date().toISOString(),
    },
  };
}

export async function requestModuleAccess({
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
    if (!(await verifyPassword(modulePassword, mod.passwordHash))) {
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

export async function resetModulePassword({ state, moduleKey, newPassword }) {
  const mod = state?.modules?.[moduleKey];
  if (!mod) {
    return { ok: false, error: "Module inconnu.", state };
  }
  const check = evaluatePasswordRules(newPassword);
  if (!check.isValid) {
    return { ok: false, error: check.summary, state };
  }

  const { password: _legacyPassword, ...safeModule } = mod;
  return {
    ok: true,
    state: {
      ...state,
      modules: {
        ...state.modules,
        [moduleKey]: {
          ...safeModule,
          passwordHash: await hashPassword(newPassword),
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
    subject: "Muziki â€” Passage a la version payante : activation des mots de passe",
    body: buildPaidTransitionPresidentNotice(updatedState),
    sentAt: new Date().toISOString(),
  };

  return { state: updatedState, paidMail };
}
