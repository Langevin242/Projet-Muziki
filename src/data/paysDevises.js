const LIGNES = `Afghanistan|AFN
Afrique du Sud|ZAR
Albanie|ALL
Algérie|DZD
Allemagne|EUR
Andorre|EUR
Angola|AOA
Antigua-et-Barbuda|XCD
Arabie saoudite|SAR
Argentine|ARS
Arménie|AMD
Australie|AUD
Autriche|EUR
Azerbaïdjan|AZN
Bahamas|BSD
Bahreïn|BHD
Bangladesh|BDT
Barbade|BBD
Belgique|EUR
Belize|BZD
Bénin|XOF
Bhoutan|BTN
Biélorussie|BYN
Birmanie (Myanmar)|MMK
Bolivie|BOB
Bosnie-Herzégovine|BAM
Botswana|BWP
Brésil|BRL
Brunei|BND
Bulgarie|BGN
Burkina Faso|XOF
Burundi|BIF
Cambodge|KHR
Cameroun|XAF
Canada|CAD
Cap-Vert|CVE
Centrafrique|XAF
Chili|CLP
Chine|CNY
Chypre|EUR
Colombie|COP
Comores|KMF
Congo|XAF
RD Congo|CDF
Corée du Nord|KPW
Corée du Sud|KRW
Costa Rica|CRC
Côte d'Ivoire|XOF
Croatie|EUR
Cuba|CUP
Danemark|DKK
Djibouti|DJF
Dominique|XCD
Égypte|EGP
Émirats arabes unis|AED
Équateur|USD
Érythrée|ERN
Espagne|EUR
Estonie|EUR
Eswatini|SZL
États-Unis|USD
Éthiopie|ETB
Fidji|FJD
Finlande|EUR
France|EUR
Gabon|XAF
Gambie|GMD
Géorgie|GEL
Ghana|GHS
Grèce|EUR
Grenade|XCD
Guatemala|GTQ
Guinée|GNF
Guinée-Bissau|XOF
Guinée équatoriale|XAF
Guyana|GYD
Haïti|HTG
Honduras|HNL
Hongrie|HUF
Îles Cook|NZD
Îles Marshall|USD
Îles Salomon|SBD
Inde|INR
Indonésie|IDR
Irak|IQD
Iran|IRR
Irlande|EUR
Islande|ISK
Israël|ILS
Italie|EUR
Jamaïque|JMD
Japon|JPY
Jordanie|JOD
Kazakhstan|KZT
Kenya|KES
Kirghizistan|KGS
Kiribati|AUD
Koweït|KWD
Laos|LAK
Lesotho|LSL
Lettonie|EUR
Liban|LBP
Liberia|LRD
Libye|LYD
Liechtenstein|CHF
Lituanie|EUR
Luxembourg|EUR
Macédoine du Nord|MKD
Madagascar|MGA
Malaisie|MYR
Malawi|MWK
Maldives|MVR
Mali|XOF
Malte|EUR
Maroc|MAD
Maurice|MUR
Mauritanie|MRU
Mexique|MXN
Micronésie|USD
Moldavie|MDL
Monaco|EUR
Mongolie|MNT
Monténégro|EUR
Mozambique|MZN
Namibie|NAD
Nauru|AUD
Népal|NPR
Nicaragua|NIO
Niger|XOF
Nigeria|NGN
Norvège|NOK
Nouvelle-Zélande|NZD
Oman|OMR
Ouganda|UGX
Ouzbékistan|UZS
Pakistan|PKR
Palaos|USD
Palestine|ILS
Panama|USD
Papouasie-Nouvelle-Guinée|PGK
Paraguay|PYG
Pays-Bas|EUR
Pérou|PEN
Philippines|PHP
Pologne|PLN
Portugal|EUR
Qatar|QAR
République dominicaine|DOP
République tchèque|CZK
Roumanie|RON
Royaume-Uni|GBP
Russie|RUB
Rwanda|RWF
Saint-Christophe-et-Niévès|XCD
Sainte-Lucie|XCD
Saint-Marin|EUR
Saint-Vincent-et-les-Grenadines|XCD
Salvador|USD
Samoa|WST
Sao Tomé-et-Principe|STN
Sénégal|XOF
Serbie|RSD
Seychelles|SCR
Sierra Leone|SLE
Singapour|SGD
Slovaquie|EUR
Slovénie|EUR
Somalie|SOS
Soudan|SDG
Soudan du Sud|SSP
Sri Lanka|LKR
Suède|SEK
Suisse|CHF
Suriname|SRD
Syrie|SYP
Tadjikistan|TJS
Taïwan|TWD
Tanzanie|TZS
Tchad|XAF
Thaïlande|THB
Timor oriental|USD
Togo|XOF
Tonga|TOP
Trinité-et-Tobago|TTD
Tunisie|TND
Turkménistan|TMT
Turquie|TRY
Tuvalu|AUD
Ukraine|UAH
Uruguay|UYU
Vanuatu|VUV
Vatican|EUR
Venezuela|VES
Viêt Nam|VND
Yémen|YER
Zambie|ZMW
Zimbabwe|ZWG`;

export const PAYS_DEVISES = LIGNES.split("\n").map((l) => l.split("|"));

export const DEVISES = [
  { code: "EUR", label: "Euro (EUR)" },
  { code: "XAF", label: "Franc CFA - CEMAC (XAF / FCFA)" },
  { code: "XOF", label: "Franc CFA - UEMOA (XOF / FCFA)" },
  { code: "USD", label: "Dollar US (USD)" },
  { code: "CDF", label: "Franc congolais (CDF)" },
];

export const CODES_DEVISES = DEVISES.map((d) => d.code);

export function normaliserDevise(valeur, repli = "EUR") {
  const brut = String(valeur || "").toUpperCase();
  const m = brut.match(/\b(EUR|XAF|XOF|USD|CDF)\b/);
  if (m) return m[1];
  if (/FCFA|CFA/.test(brut)) return "XAF";
  if (brut.includes("\u20AC") || brut.includes("EURO")) return "EUR";
  if (brut.includes("$") || brut.includes("DOLLAR")) return "USD";
  if (/CONGOLAIS|^FC$/.test(brut)) return "CDF";
  return repli;
}

const ECHELLE_DEVISE = { EUR: 1, USD: 1, CDF: 1000 };
const MONTANTS_FIXES_DEVISE = {
  XAF: [2000, 5000, 10000, 20000],
  XOF: [2000, 5000, 10000, 20000],
};

export function montantsPourDevise(devise) {
  const code = normaliserDevise(devise);
  return MONTANTS_FIXES_DEVISE[code] || [10, 20, 30, 50].map((m) => m * ECHELLE_DEVISE[code]);
}

export function deviseDuPays(pays) {
  const ligne = PAYS_DEVISES.find((p) => p[0] === pays);
  return normaliserDevise(ligne ? ligne[1] : "");
}
