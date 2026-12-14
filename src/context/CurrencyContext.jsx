import React, { createContext, useContext, useMemo, useState } from "react";
import { readApiSession } from "../auth/sessionPersistence";
import { lireDeviseAssociation, normaliserDeviseMonetaire } from "../utils/currency";

export const SUPPORTED_CURRENCIES = {
  EUR: {
    code: "EUR",
    shortLabel: "EUR ()",
    label: "Euro (EUR)",
    locale: "fr-FR",
    rateFromEur: 1,
    decimals: 2,
  },
  USD: {
    code: "USD",
    shortLabel: "USD ($)",
    label: "Dollar américain (USD)",
    locale: "en-US",
    rateFromEur: 1.08,
    decimals: 2,
  },
  XAF: {
    code: "XAF",
    shortLabel: "FCFA (XAF)",
    label: "Franc CFA CEMAC (XAF)",
    locale: "fr-CM",
    rateFromEur: 655.957,
    decimals: 0,
  },
  XOF: {
    code: "XOF",
    shortLabel: "FCFA (XOF)",
    label: "Franc CFA UEMOA (XOF)",
    locale: "fr-SN",
    rateFromEur: 655.957,
    decimals: 0,
  },
};

function detectInitialCurrency() {
  try {
    const session = readApiSession();
    const associationCurrency = lireDeviseAssociation(session);
    if (associationCurrency && SUPPORTED_CURRENCIES[associationCurrency]) {
      return associationCurrency;
    }
    const saved = __muzikiScopedGet("muziki_display_currency");
    if (saved && SUPPORTED_CURRENCIES[saved]) {
      return saved;
    }
    const lang = (navigator.language || "").toLowerCase();
    if (lang.includes("en-us") || lang.endsWith("-us")) return "USD";
    if (lang.includes("cm") || lang.includes("ga") || lang.includes("cg") || lang.includes("td")) {
      return "XAF";
    }
    if (lang.includes("sn") || lang.includes("ci") || lang.includes("ml") || lang.includes("bf")) {
      return "XOF";
    }
  } catch {}
  return "EUR";
}

const CurrencyContext = createContext(null);

export function CurrencyProvider({ children }) {
  const [currency, setCurrency] = useState(detectInitialCurrency);

  const changeCurrency = (nextCode) => {
    const normalized = normaliserDeviseMonetaire(nextCode, "EUR");
    if (!SUPPORTED_CURRENCIES[normalized]) return;
    setCurrency(normalized);
    try {
      __muzikiScopedSet("muziki_display_currency", normalized);
    } catch {}
  };

  const formatAmount = (amount, currencyCode = currency) => {
    const config = SUPPORTED_CURRENCIES[currencyCode] || SUPPORTED_CURRENCIES.EUR;
    return new Intl.NumberFormat(config.locale, {
      style: "currency",
      currency: config.code,
      currencyDisplay: "code",
      minimumFractionDigits: config.decimals,
      maximumFractionDigits: config.decimals,
    }).format(amount);
  };

  const convertFromEur = (amountInEur, currencyCode = currency) => {
    const config = SUPPORTED_CURRENCIES[currencyCode] || SUPPORTED_CURRENCIES.EUR;
    const raw = Number(amountInEur) * config.rateFromEur;
    return config.decimals === 0 ? Math.round(raw) : Number(raw.toFixed(2));
  };

  const formatFromEur = (amountInEur, currencyCode = currency) => {
    return formatAmount(convertFromEur(amountInEur, currencyCode), currencyCode);
  };

  const value = useMemo(
    () => ({
      currency,
      changeCurrency,
      formatAmount,
      convertFromEur,
      formatFromEur,
      currencies: SUPPORTED_CURRENCIES,
    }),
    [currency]
  );

  return <CurrencyContext.Provider value={value}>{children}</CurrencyContext.Provider>;
}

export function useCurrency() {
  const ctx = useContext(CurrencyContext);
  if (!ctx) {
    throw new Error("useCurrency doit être utilisé à l'intérieur de CurrencyProvider.");
  }
  return ctx;
}
