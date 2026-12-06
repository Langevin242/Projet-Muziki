const fs = require('fs');
const path = require('path');

const filePath = path.join(__dirname, 'src', 'App.jsx');
const backupPath = filePath + '.backup_cli_' + Date.now();

fs.copyFileSync(filePath, backupPath);
console.log('Sauvegarde :', path.basename(backupPath));

let content = fs.readFileSync(filePath, 'utf8');
let modifs = 0;

// --- 1. Remplacer getNomMembreSafe ---
const oldSafe = `function getNomMembreSafe(m, idx = 0, overrides = null) {
  const n = idx + 1;
  if (typeof m === "string") return m.trim() || ("Membre #" + n);
  if (!m || typeof m !== "object") return "Membre #" + n;
  const obj = m.membre || m.user || m.data || m;
  const id = obj.id ?? m.id ?? "";
  const ov = (overrides && typeof overrides === "object" && id !== "" && overrides[String(id)]) || {};
  const list = [
    ov.nom, ov.name, ov.nom_complet,
    obj.nom, obj.name, obj.nom_complet, obj.nomComplet, obj.fullName, obj.displayName, obj.pseudo,
    m.nom, m.name, m.nom_complet, m.membreNom,
    [obj.prenom || m.prenom, obj.nom_famille || obj.nomFamille || m.nom_famille || m.nomFamille].filter(Boolean).join(" "),
    obj.email || m.email,
    obj.telephone || m.telephone
  ];
  for (const val of list) {
    if (typeof val === "string" && val.trim()) return val.trim();
  }
  return "Membre #" + n;
}`;

const newSafe = `function getNomMembreSafe(m, idx = 0, overrides = null) {
  const n = idx + 1;
  if (typeof m === "string") return m.trim() || ("Membre #" + n);
  if (!m || typeof m !== "object") return "Membre #" + n;
  const obj = m.membre || m.user || m.data || m;
  const id = obj.id ?? m.id ?? "";
  const ov = (overrides && typeof overrides === "object" && id !== "" && overrides[String(id)]) || {};
  
  const prenom = String(ov.prenom ?? ov.first_name ?? obj.first_name ?? obj.firstName ?? obj.prenom ?? m.first_name ?? m.firstName ?? m.prenom ?? "").trim();
  const nomFamille = String(ov.nom ?? ov.last_name ?? obj.last_name ?? obj.lastName ?? obj.nom ?? m.last_name ?? m.lastName ?? m.nom ?? "").trim();
  
  if (prenom && nomFamille) return (prenom + " " + nomFamille).trim();
  if (prenom) return prenom;
  if (nomFamille) return nomFamille;
  
  const list = [
    ov.nom, ov.name, ov.nom_complet,
    obj.nom, obj.name, obj.nom_complet, obj.nomComplet, obj.fullName, obj.displayName, obj.pseudo,
    m.nom, m.name, m.nom_complet, m.membreNom,
    obj.email || m.email,
    obj.telephone || m.telephone
  ];
  for (const val of list) {
    if (typeof val === "string" && val.trim()) return val.trim();
  }
  return "Membre #" + n;
}`;

if (content.includes(oldSafe)) {
    content = content.replace(oldSafe, newSafe);
    modifs++;
    console.log('OK: getNomMembreSafe corrige.');
} else {
    console.log('ATTENTION: motif getNomMembreSafe non trouve.');
}

// --- 2. Remplacer le bloc __MUZIKI_ACTIVE_MEMBERS__ ---
const oldActive = `window.__MUZIKI_ACTIVE_MEMBERS__ = membresVisibles
      .filter((m) => {
        const nm = String(m?.nom || m?.nomComplet || m?.fullName || m?.name || "").trim();
        return nm && !retiredSet.has(nm.toLowerCase());
      })
      .map((m) => ({
        id: m?.id || "",
        name: String(m?.nom || m?.nomComplet || m?.fullName || m?.name || "").trim(),`;

const newActive = `window.__MUZIKI_ACTIVE_MEMBERS__ = membresVisibles
      .filter((m) => {
        const nm = getNomMembreSafe(m, 0, overridesMembres);
        return nm && !retiredSet.has(nm.toLowerCase());
      })
      .map((m) => ({
        id: m?.id || "",
        name: getNomMembreSafe(m, 0, overridesMembres),`;

if (content.includes(oldActive)) {
    content = content.replace(oldActive, newActive);
    modifs++;
    console.log('OK: Bloc __MUZIKI_ACTIVE_MEMBERS__ corrige.');
} else {
    console.log('ATTENTION: motif __MUZIKI_ACTIVE_MEMBERS__ non trouve.');
}

// --- 3. Remplacer le filtre appliquerFiltreEtOverrides ---
const oldFiltre = `if (nomsRetires.has((m?.nom || '').trim().toLowerCase())) return false;`;
const newFiltre = `const nomComplet = typeof getNomMembreSafe === "function" ? getNomMembreSafe(m, 0, overridesActuels) : (m?.nom || "");
          if (nomsRetires.has(nomComplet.trim().toLowerCase())) return false;`;

if (content.includes(oldFiltre)) {
    content = content.replace(oldFiltre, newFiltre);
    modifs++;
    console.log('OK: Filtre appliquerFiltreEtOverrides corrige.');
} else {
    console.log('ATTENTION: motif filtre non trouve.');
}

// --- 4. Remplacer estMembreVisible ---
const oldVisible = `const estMembreVisible = (m) => {
    const nomM = (m?.nom || '').trim().toLowerCase();
    if (!nomM || ['marie kabila', 'jean mukendi', 'sylvie ngoy'].includes(nomM)) return false;`;

const newVisible = `const estMembreVisible = (m) => {
    if (!m) return false;
    const nomComplet = typeof getNomMembreSafe === "function" ? getNomMembreSafe(m, 0, overridesMembres) : (m.nom || "");
    const nomM = nomComplet.trim().toLowerCase();
    if (!nomM || ['marie kabila', 'jean mukendi', 'sylvie ngoy'].includes(nomM)) return false;`;

if (content.includes(oldVisible)) {
    content = content.replace(oldVisible, newVisible);
    modifs++;
    console.log('OK: estMembreVisible corrige.');
} else {
    console.log('ATTENTION: motif estMembreVisible non trouve.');
}

fs.writeFileSync(filePath, content, 'utf8');
console.log('\nFichier mis a jour. Modifications appliquees :', modifs);
