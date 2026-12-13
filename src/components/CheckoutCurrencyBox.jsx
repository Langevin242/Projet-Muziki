import React, { useMemo, useState } from "react";
import { SUPPORTED_CURRENCIES, useCurrency } from "../context/CurrencyContext";

const PAYMENT_METHODS = [
  { id: "mobile_money", label: "Mobile Money (MTN / Airtel / Orange / Wave)" },
  { id: "card", label: "Carte bancaire (Visa / Mastercard)" },
  { id: "paypal", label: "PayPal" },
];

function computeLocalQuote(baseAmountEur, displayCurrency, paymentMethod) {
  const cleanDisplay = SUPPORTED_CURRENCIES[displayCurrency] ? displayCurrency : "EUR";

  let chargeCurrency;
  if (paymentMethod === "mobile_money") {
    chargeCurrency =
      cleanDisplay === "XAF" || cleanDisplay === "XOF" ? cleanDisplay : "XAF";
  } else {
    chargeCurrency = cleanDisplay === "USD" ? "USD" : "EUR";
  }

  const displayMeta = SUPPORTED_CURRENCIES[cleanDisplay];
  const chargeMeta = SUPPORTED_CURRENCIES[chargeCurrency];

  const rawDisplay = baseAmountEur * displayMeta.rateFromEur;
  const rawCharge = baseAmountEur * chargeMeta.rateFromEur;

  const displayAmount =
    displayMeta.decimals === 0 ? Math.round(rawDisplay) : Number(rawDisplay.toFixed(2));
  const chargeAmount =
    chargeMeta.decimals === 0 ? Math.round(rawCharge) : Number(rawCharge.toFixed(2));

  return {
    displayCurrency: cleanDisplay,
    displayAmount,
    chargeCurrency,
    chargeAmount,
    convertedFromDisplayChoice: cleanDisplay !== chargeCurrency,
  };
}

export default function CheckoutCurrencyBox({
  planId = "pro_monthly",
  planLabel = "Abonnement Pro",
  baseAmountEur = 19.99,
  onOrderCreated,
}) {
  const { currency, changeCurrency, formatAmount, currencies } = useCurrency();
  const [paymentMethod, setPaymentMethod] = useState("mobile_money");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [resultOrder, setResultOrder] = useState(null);

  const quote = useMemo(
    () => computeLocalQuote(baseAmountEur, currency, paymentMethod),
    [baseAmountEur, currency, paymentMethod]
  );

  const handleConfirmPurchase = async () => {
    setSubmitting(true);
    setErrorMsg("");
    setResultOrder(null);

    try {
      const response = await fetch("/api/checkout/create", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          planId,
          displayCurrency: currency,
          paymentMethod,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "Impossible de créer la commande.");
      }

      setResultOrder(data);
      if (typeof onOrderCreated === "function") {
        onOrderCreated(data);
      }
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="checkout-currency-box">
      <div className="checkout-header">
        <div>
          <h3>{planLabel}</h3>
          <p className="checkout-price-display">
            Affichage : <strong>{formatAmount(quote.displayAmount, quote.displayCurrency)}</strong>
          </p>
        </div>

        <label className="currency-selector-label">
          Devise d&apos;affichage
          <select
            value={currency}
            onChange={(e) => changeCurrency(e.target.value)}
            aria-label="Choisir la devise d'affichage"
          >
            {Object.values(currencies).map((item) => (
              <option key={item.code} value={item.code}>
                {item.shortLabel}
              </option>
            ))}
          </select>
        </label>
      </div>

      <fieldset className="payment-methods-group">
        <legend>Moyen de paiement</legend>
        {PAYMENT_METHODS.map((method) => (
          <label key={method.id} className="payment-method-option">
            <input
              type="radio"
              name="paymentMethod"
              value={method.id}
              checked={paymentMethod === method.id}
              onChange={(e) => setPaymentMethod(e.target.value)}
            />
            <span>{method.label}</span>
          </label>
        ))}
      </fieldset>

      <div className="checkout-summary">
        <p>
          Montant débité :{" "}
          <strong>{formatAmount(quote.chargeAmount, quote.chargeCurrency)}</strong> ({quote.chargeCurrency})
        </p>
        {quote.convertedFromDisplayChoice && (
          <p className="currency-conversion-notice">
            Votre affichage est en {quote.displayCurrency}, mais ce moyen de paiement encaisse en{" "}
            {quote.chargeCurrency}.
          </p>
        )}
      </div>

      {errorMsg && <p className="checkout-error">{errorMsg}</p>}

      <button type="button" onClick={handleConfirmPurchase} disabled={submitting}>
        {submitting
          ? "Préparation du paiement..."
          : "Payer " + formatAmount(quote.chargeAmount, quote.chargeCurrency)}
      </button>

      {resultOrder?.order && (
        <div className="checkout-confirmation">
          Commande enregistrée (<code>{resultOrder.order.id}</code>) — statut :{" "}
          <strong>{resultOrder.order.status}</strong>.
        </div>
      )}
    </section>
  );
}
