import crypto from "node:crypto";

const CSV_ALIASES = {
  date: ["date", "dateoperation", "datevaleur", "bookingdate", "valuedate"],
  description: ["description", "libelle", "label", "memo", "name", "details"],
  amount: ["amount", "montant", "solde", "value"],
  debit: ["debit", "debits", "sortie", "withdrawal"],
  credit: ["credit", "credits", "entree", "deposit"],
  reference: ["reference", "ref", "id", "fitid", "transactionid"],
  currency: ["currency", "devise", "ccy"],
};

function normalizeHeader(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]/gi, "")
    .toLowerCase();
}

function parseCsvRows(content) {
  const text = String(content || "").replace(/^\uFEFF/, "");
  const firstLine = text.split(/\r?\n/, 1)[0] || "";
  const delimiter = [
    { value: ";", count: (firstLine.match(/;/g) || []).length },
    { value: "\t", count: (firstLine.match(/\t/g) || []).length },
    { value: ",", count: (firstLine.match(/,/g) || []).length },
  ].sort((a, b) => b.count - a.count)[0]?.value || ",";
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (quoted) {
      if (char === '"' && text[index + 1] === '"') {
        field += '"';
        index += 1;
      } else if (char === '"') {
        quoted = false;
      } else {
        field += char;
      }
      continue;
    }
    if (char === '"') {
      quoted = true;
    } else if (char === delimiter) {
      row.push(field);
      field = "";
    } else if (char === "\n") {
      row.push(field.replace(/\r$/, ""));
      if (row.some((item) => item.trim())) rows.push(row);
      row = [];
      field = "";
    } else {
      field += char;
    }
  }
  if (quoted) throw new Error("Le fichier CSV contient une valeur entre guillemets incomplète.");
  row.push(field.replace(/\r$/, ""));
  if (row.some((item) => item.trim())) rows.push(row);
  return rows;
}

function findColumn(headers, aliases) {
  return headers.findIndex((header) => aliases.includes(header));
}

function parseDate(value) {
  const text = String(value || "").trim();
  let year;
  let month;
  let day;
  const iso = text.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  const french = text.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/);
  const compact = text.match(/^(\d{4})(\d{2})(\d{2})/);
  if (iso) [, year, month, day] = iso;
  else if (french) [, day, month, year] = french;
  else if (compact) [, year, month, day] = compact;
  if (!year || !month || !day) return null;
  const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
  if (
    date.getUTCFullYear() !== Number(year) ||
    date.getUTCMonth() !== Number(month) - 1 ||
    date.getUTCDate() !== Number(day)
  ) {
    return null;
  }
  return date.toISOString().slice(0, 10);
}

function parseAmount(value, { negative = false } = {}) {
  let text = String(value ?? "").trim();
  if (!text) return null;
  const parentheses = /^\(.*\)$/.test(text);
  text = text
    .replace(/[^\d,.\-+]/g, "")
    .replace(/\s/g, "");
  if (text.includes(",") && text.includes(".")) {
    if (text.lastIndexOf(",") > text.lastIndexOf(".")) text = text.replace(/\./g, "").replace(",", ".");
    else text = text.replace(/,/g, "");
  } else if (text.includes(",")) {
    const decimals = text.length - text.lastIndexOf(",") - 1;
    text = decimals === 2 ? text.replace(",", ".") : text.replace(/,/g, "");
  }
  const amount = Number(text);
  if (!Number.isFinite(amount)) return null;
  if (parentheses || negative) return -Math.abs(amount);
  return amount;
}

function parseCsv(content) {
  const rows = parseCsvRows(content);
  if (rows.length < 2) throw new Error("Le fichier CSV ne contient aucune ligne de relevé.");
  const headers = rows[0].map(normalizeHeader);
  const columns = Object.fromEntries(
    Object.entries(CSV_ALIASES).map(([key, aliases]) => [key, findColumn(headers, aliases)]),
  );
  if (columns.date < 0 || (columns.amount < 0 && (columns.debit < 0 || columns.credit < 0))) {
    throw new Error("Colonnes CSV attendues : date, montant (ou débit/crédit), libellé.");
  }

  return rows.slice(1).map((row, index) => {
    const date = parseDate(row[columns.date]);
    const directAmount = columns.amount >= 0 ? parseAmount(row[columns.amount]) : null;
    const debit = columns.debit >= 0 ? parseAmount(row[columns.debit], { negative: true }) : null;
    const credit = columns.credit >= 0 ? parseAmount(row[columns.credit]) : null;
    const amount = directAmount ?? (credit || 0) + (debit || 0);
    if (!date || !Number.isFinite(amount) || amount === 0) {
      throw new Error(`Ligne CSV ${index + 2} invalide : date ou montant manquant.`);
    }
    return {
      bookedAt: date,
      description: String(columns.description >= 0 ? row[columns.description] || "" : "").trim().slice(0, 500),
      amount,
      reference: String(columns.reference >= 0 ? row[columns.reference] || "" : "").trim().slice(0, 255),
      currency: String(columns.currency >= 0 ? row[columns.currency] || "" : "").trim().toUpperCase(),
    };
  });
}

function parseOfx(content) {
  const records = String(content || "").match(/<STMTTRN\b[^>]*>[\s\S]*?<\/STMTTRN>|<STMTTRN\b[^>]*>[\s\S]*?(?=<STMTTRN\b|<\/BANKTRANLIST>|$)/gi) || [];
  const transactions = [];
  for (const [index, record] of records.entries()) {
    const tag = (name) => {
      const match = record.match(new RegExp(`<${name}>([^<\\r\\n]*)`, "i"));
      return match ? match[1].trim() : "";
    };
    const bookedAt = parseDate(tag("DTPOSTED"));
    const amount = parseAmount(tag("TRNAMT"));
    if (!bookedAt || amount === null || amount === 0) {
      throw new Error(`Transaction OFX ${index + 1} invalide : date ou montant manquant.`);
    }
    transactions.push({
      bookedAt,
      description: [tag("NAME"), tag("MEMO")].filter(Boolean).join(" · ").slice(0, 500),
      amount,
      reference: tag("FITID").slice(0, 255),
      currency: tag("CURRENCY").trim().toUpperCase(),
    });
  }
  if (!transactions.length) throw new Error("Le fichier OFX ne contient aucune transaction.");
  return transactions;
}

function parseBankStatement({ content, fileName = "", format }) {
  const requestedFormat = String(format || fileName.split(".").pop() || "").toLowerCase();
  if (!["csv", "ofx"].includes(requestedFormat)) {
    throw new Error("Format non pris en charge. Importez un fichier CSV ou OFX.");
  }
  const transactions = requestedFormat === "csv" ? parseCsv(content) : parseOfx(content);
  if (transactions.length > 5000) throw new Error("Le relevé dépasse la limite de 5 000 opérations.");
  return transactions;
}

function bankTransactionFingerprint(transaction) {
  return crypto
    .createHash("sha256")
    .update([
      transaction.bookedAt,
      Number(transaction.amount).toFixed(2),
      transaction.description.trim().toLowerCase(),
      transaction.reference.trim().toLowerCase(),
    ].join("\u001f"))
    .digest("hex");
}

export { bankTransactionFingerprint, parseBankStatement, parseCsv, parseOfx };
