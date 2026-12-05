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
]))].sort();

// Échelle approximative (puissance de 10) pour proposer des montants équivalents à 10–50 EUR
const ECHELLES = {
  1: "EUR USD GBP CHF CAD AUD NZD SGD BND KWD BHD OMR JOD AED SAR QAR ILS PLN BGN RON BRL CNY HKD MYR BAM GEL AZN BYN TND MAD GTQ BOB PEN FJD TOP WST PGK BSD BZD BBD XCD TTD DKK LYD TMT",
  10: "TRY EGP INR SEK NOK CZK MXN ZAR RUB UAH HNL NIO CUP DOP THB PHP TWD KGS MZN MKD SBD MVR BTN UYU ZMW GHS MDL TJS SCR MUR ERN BWP LSL NAD SZL STN SRD VES GMD MRU SLE ZWG VUV",
  100: "JPY BDT PKR LKR NPR ETB KES AMD ALL DZD RSD HUF ISK HTG JMD CVE AFN LRD GYD YER DJF",
  1000: "KMF KZT CLP KRW CRC NGN TZS UGX RWF BIF CDF MGA SOS SSP AOA MWK IQD MMK MNT KPW COP ARS SDG",
  10000: "GNF SYP UZS VND LAK KHR IDR PYG",
  100000: "IRR LBP",
};
const ECHELLE_PAR_DEVISE = {};
Object.entries(ECHELLES).forEach(([echelle, codes]) => {
  codes.split(" ").forEach((c) => {
    ECHELLE_PAR_DEVISE[c] = Number(echelle);
  });
});

const MONTANTS_FIXES = {
  XAF: [2000, 5000, 10000, 20000],
  XOF: [2000, 5000, 10000, 20000],
};

export function montantsPourDevise(devise) {
  if (MONTANTS_FIXES[devise]) return MONTANTS_FIXES[devise];
  const echelle = ECHELLE_PAR_DEVISE[devise] || 1;
  return [10, 20, 30, 50].map((m) => m * echelle);
}

export function deviseDuPays(pays) {
  const ligne = PAYS_DEVISES.find((p) => p[0] === pays);
  return ligne ? ligne[1] : "";
}
