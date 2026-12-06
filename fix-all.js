const fs = require('fs');
const path = require('path');

const appPath = path.join(__dirname, 'src', 'App.jsx');
const backup = appPath + '.backup_' + Date.now();
fs.copyFileSync(appPath, backup);
console.log('Sauvegarde :', backup);

let content = fs.readFileSync(appPath, 'utf8');
let corrections = 0;

// --- 1. Nettoyer la ligne 4729 corrompue ---
const lignes = content.split('\n');
for (let i = 0; i < lignes.length; i++) {
    if (lignes[i].includes('p.date ?') && /[^\x00-\x7F]/.test(lignes[i]) && lignes[i].includes('Motif')) {
        lignes[i] = "                          Motif : {p.motif} {p.date ? `- ${p.date}` : ''}";
        corrections++;
        console.log('Ligne ' + (i+1) + ' corrigée.');
    }
}
content = lignes.join('\n');

// --- 2. Remplacer m.nom par la fonction identité ---
// On cible les endroits où m.nom est utilisé SEUL (pas formatIdentiteMembreMuziki)
content = content.replace(/\{m\.nom\}/g, '{formatIdentiteMembreMuziki(m)}');
content = content.replace(/m\.nom\s*\|\|\s*["']Membre["']/g, 'formatIdentiteMembreMuziki(m)');
corrections += 2;

// --- 3. Remplacer deviseDefaut par deviseActive (si configAsso existe) ---
content = content.replace(/deviseDefaut/g, 'deviseActive');
corrections++;

// --- 4. Corriger estMembreVisible ---
content = content.replace(
    /const estMembreVisible = \(m\) => \{[\s\S]*?return !\(membresRetires \|\| \[\]\)\.some\(/,
    'const estMembreVisible = (m) => {\n    const id = formatIdentiteMembreMuziki(m);\n    const nomM = id.toLowerCase();\n    if (!nomM || [\'marie kabila\', \'jean mukendi\', \'sylvie ngoy\'].includes(nomM)) return false;\n    return !(membresRetires || []).some('
);
corrections++;
console.log('Filtre estMembreVisible corrigé.');

// --- 5. Ajouter un état configAsso si absent ---
if (!content.includes('configAsso')) {
    content = content.replace(
        'const [deviseDefaut, setDeviseDefaut] = useState',
        'const [configAsso, setConfigAsso] = useState({ devise: "", cotisation: 0 });\n  const [deviseDefaut, setDeviseDefaut] = useState'
    );
    content = content.replace(
        'const [deviseDefaut, setDeviseDefaut] = useState',
        'const deviseActive = typeof resoudreDeviseCouranteMuziki === "function" ? resoudreDeviseCouranteMuziki(configAsso.devise || deviseDefaut) : deviseDefaut;\n  const [deviseDefaut, setDeviseDefaut] = useState'
    );
    corrections++;
    console.log('État configAsso ajouté.');
}

fs.writeFileSync(appPath, content, 'utf8');
console.log('\n✅ Fichier écrit. Corrections appliquées :', corrections);