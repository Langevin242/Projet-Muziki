const http = require('http');

let nextId = 1;
let membres = [];
let depenses = [];
let prets = [];
let absences = [];
let documents = [
  {
    id: 1,
    titre: 'Ordre du jour — Reunion mensuelle',
    type_doc: 'ordre_du_jour',
    date_evenement: new Date().toISOString().slice(0, 10),
    contenu: '1. Point cotisations\n2. Prets et depenses\n3. Questions diverses',
  },
];

function sendJson(res, status, data) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET,POST,PATCH,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  });
  res.end(JSON.stringify(data));
}

function readBody(req) {
  return new Promise((resolve) => {
    let raw = '';
    req.on('data', (chunk) => { raw += chunk; });
    req.on('end', () => {
      try { resolve(raw ? JSON.parse(raw) : {}); }
      catch { resolve({}); }
    });
  });
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    return sendJson(res, 204, {});
  }

  const urlObj = new URL(req.url, 'http://localhost:8000');
  const pathname = urlObj.pathname;

  if (pathname === '/api/membres' && req.method === 'GET') {
    return sendJson(res, 200, membres);
  }

  if (pathname === '/api/membres' && req.method === 'POST') {
    if (membres.length >= 10) {
      return sendJson(res, 402, { detail: 'Plafond de 10 membres atteint' });
    }
    const body = await readBody(req);
    const nouveau = {
      id: nextId++,
      nom: body.nom || 'Sans nom',
      telephone: body.telephone || '',
      email: body.email || '',
      adresse: body.adresse || '',
      nom_conjoint: body.nom_conjoint || '',
      noms_enfants: body.noms_enfants || '',
      nom_pere: body.nom_pere || '',
      nom_mere: body.nom_mere || '',
      statut: 'retard',
      mois_cotises: [],
    };
    membres.push(nouveau);
    return sendJson(res, 201, nouveau);
  }

  const statutMatch = pathname.match(/^\/api\/membres\/(\d+)\/statut$/);
  if (statutMatch && req.method === 'PATCH') {
    const id = Number(statutMatch[1]);
    const body = await readBody(req);
    const m = membres.find((x) => x.id === id);
    if (!m) return sendJson(res, 404, { detail: 'Membre introuvable' });
    m.statut = body.statut || m.statut;
    return sendJson(res, 200, m);
  }

  const payerMatch = pathname.match(/^\/api\/payer\/(\d+)$/);
  if (payerMatch && req.method === 'POST') {
    const id = Number(payerMatch[1]);
    const m = membres.find((x) => x.id === id);
    if (!m) return sendJson(res, 404, { detail: 'Membre introuvable' });
    m.statut = 'paye';
    const moisCourant = ['Jan','Fev','Mar','Avr','Mai','Juin','Juil','Aou','Sep','Oct','Nov','Dec'][new Date().getMonth()];
    if (!m.mois_cotises.includes(moisCourant)) m.mois_cotises.push(moisCourant);
    return sendJson(res, 200, { ok: true, membre: m });
  }

  if (pathname === '/api/dashboard' && req.method === 'GET') {
    const totalPayes = membres.filter((m) => m.statut === 'paye').length * 2000;
    const totalDep = depenses.reduce((s, d) => s + (Number(d.montant) || 0), 0);
    return sendJson(res, 200, { tresorerie: Math.max(0, totalPayes - totalDep) });
  }

  if (pathname === '/api/documents' && req.method === 'GET') {
    return sendJson(res, 200, documents);
  }
  if (pathname === '/api/documents' && req.method === 'POST') {
    const body = await readBody(req);
    const doc = { id: nextId++, date: new Date().toISOString().slice(0, 10), ...body };
    documents.unshift(doc);
    return sendJson(res, 201, doc);
  }

  if (pathname === '/api/depenses' && req.method === 'GET') {
    return sendJson(res, 200, depenses);
  }
  if (pathname === '/api/depenses' && req.method === 'POST') {
    const body = await readBody(req);
    const dep = { id: nextId++, date: new Date().toISOString().slice(0, 10), ...body };
    depenses.unshift(dep);
    return sendJson(res, 201, dep);
  }

  if (pathname === '/api/prets' && req.method === 'GET') {
    return sendJson(res, 200, prets);
  }
  if (pathname === '/api/prets' && req.method === 'POST') {
    const body = await readBody(req);
    const pret = { id: nextId++, date: new Date().toISOString().slice(0, 10), ...body };
    prets.unshift(pret);
    return sendJson(res, 201, pret);
  }

  if (pathname === '/api/absences' && req.method === 'GET') {
    return sendJson(res, 200, absences);
  }
  if (pathname === '/api/absences' && req.method === 'POST') {
    const body = await readBody(req);
    const abs = { id: nextId++, date: new Date().toISOString().slice(0, 10), ...body };
    absences.unshift(abs);
    return sendJson(res, 201, abs);
  }

  sendJson(res, 404, { detail: 'Route non trouvee' });
});

server.listen(8000, '0.0.0.0', () => {
  console.log('API mock Muziki en ecoute sur http://localhost:8000');
});