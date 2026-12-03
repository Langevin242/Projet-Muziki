export function evaluatePasswordRules(password = "") {
  const value = String(password);
  const rules = {
    minLength: Array.from(value).length >= 8,
    maxLength: value.length <= 1024,
    hasUppercase: /[A-Z]/.test(value),
    hasLowercase: /[a-z]/.test(value),
    hasNumber: /[0-9]/.test(value),
    printable: !/[\p{Cc}\p{Cs}\p{Zl}\p{Zp}]/u.test(value),
  };
  return {
    rules,
    isValid: Object.values(rules).every(Boolean),
    summary: "Au moins 8 caractères, une majuscule, une minuscule et un chiffre ; caractères imprimables uniquement.",
  };
}
