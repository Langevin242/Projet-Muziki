import React from "react";

const MEMBRES_MUZIKI_REQUIS = [
  "Alfred Mbandza",
  "Brice Mbandza",
  "Brice Matingou",
  "Arnaud Nzoungou",
  "Dalin Basimba",
  "Hilaire Mbemba",
  "Jacque Mousikanda",
  "Gheotry Malonga",
  "Tchitche Ngoma",
  "Rock Vounzi",
  "Karl Koubemba"
];

const DEVISES_DISPONIBLES = [
  { code: "EUR", label: "EUR (€)" },
  { code: "USD", label: "USD ($)" },
  { code: "CDF", label: "CDF (FC)" },
  { code: "XAF", label: "XAF (FCFA)" }
];

const MOIS_ANNEE = ["Jan", "Fev", "Mar", "Avr", "Mai", "Juin", "Juil", "Aou", "Sep", "Oct", "Nov", "Dec"];

function obtenirNomMembre(membre, indexFallback) {
  if (!membre) return "Membre " + ((indexFallback || 0) + 1);
  if (membre.nomComplet && String(membre.nomComplet).trim()) {
    return String(membre.nomComplet).trim();
  }
  var combine = [membre.prenom, membre.nom].filter(Boolean).join(" ").trim();
  return combine || ("Membre " + ((indexFallback || 0) + 1));
}

function chargerMembresMuziki() {
  var baseMembres = MEMBRES_MUZIKI_REQUIS.map(function (nomComplet, idx) {
    var parties = nomComplet.trim().split(/\s+/);
    var prenom = parties[0] || nomComplet;
    var nom = parties.slice(1).join(" ") || nomComplet;
    return {
      id: idx + 1,
      nomComplet: nomComplet,
      prenom: prenom,
      nom: nom,
      statut: "A jour",
      cotisationMensuelle: 2000,
      moisCotises: idx % 2 === 0 ? ["Jan", "Fev"] : ["Fev"],
      telephone: "",
      email: ""
    };
  });

  try {
    var raw = localStorage.getItem("muziki_membres_locaux");
    var parsed = raw ? JSON.parse(raw) : [];
    var liste = Array.isArray(parsed) ? parsed : [];
    var existants = {};
    liste.forEach(function (m, idx) {
      var cle = obtenirNomMembre(m, idx).toLowerCase();
      existants[cle] = true;
    });

    var fusion = liste.slice();
    baseMembres.forEach(function (item) {
      if (!existants[item.nomComplet.toLowerCase()]) {
        fusion.push(item);
      }
    });

    var resultat = fusion.length > 0 ? fusion : baseMembres;
    localStorage.setItem("muziki_membres_locaux", JSON.stringify(resultat));
    return resultat;
  } catch (err) {
    return baseMembres;
  }
}

function obtenirNomAssociationMuziki() {
  try {
    var val = localStorage.getItem("muziki_nom_association");
    return val && val.trim() ? val.trim() : "Muziki";
  } catch (err) {
    return "Muziki";
  }
}

function obtenirDeviseDefautMuziki() {
  try {
    var val = localStorage.getItem("muziki_devise_defaut");
    return val && val.trim() ? val.trim().toUpperCase() : "EUR";
  } catch (err) {
    return "EUR";
  }
}

function formaterMontantMuziki(montant, deviseCode) {
  var n = Number(montant);
  var val = Number.isFinite(n) ? n.toLocaleString("fr-FR") : "0";
  var code = String(deviseCode || "EUR").trim().toUpperCase();
  if (code === "EUR") return val + " EUR";
  if (code === "USD") return val + " USD";
  if (code === "CDF") return val + " CDF";
  if (code === "XAF") return val + " XAF";
  return val + " " + code;
}

class MuzikiErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, message: "" };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      message: error && error.message ? error.message : "Erreur d'affichage inattendue"
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div style={{ padding: "20px", fontFamily: "sans-serif", color: "#991b1b", background: "#fef2f2", border: "1px solid #fecaca", borderRadius: "8px", margin: "16px" }}>
          <h3 style={{ marginTop: 0 }}>Muziki - Récupération d'affichage</h3>
          <p>{this.state.message}</p>
          <button
            type="button"
            onClick={function () { window.location.reload(); }}
            style={{ padding: "8px 14px", borderRadius: "6px", border: "none", background: "#b91c1c", color: "#fff", cursor: "pointer" }}
          >
            Recharger la page
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

function MuzikiTresorierEncaissementPanel(props) {
  var membres = props.membres || [];
  var onEncaisser = props.onEncaisser;
  var deviseActuelle = props.deviseActuelle || "EUR";
  var nomAssociation = props.nomAssociation || "Muziki";
  var onChangerNomAssociation = props.onChangerNomAssociation;
  var onTelechargerAppli = props.onTelechargerAppli;

  var premierNom = membres.length > 0 ? obtenirNomMembre(membres[0], 0) : "Alfred Mbandza";

  var _ouvert = React.useState(false);
  var ouvert = _ouvert[0];
  var setOuvert = _ouvert[1];

  var _membreCible = React.useState(premierNom);
  var membreCible = _membreCible[0];
  var setMembreCible = _membreCible[1];

  var _montantEncaisse = React.useState("2000");
  var montantEncaisse = _montantEncaisse[0];
  var setMontantEncaisse = _montantEncaisse[1];

  var _modeEncaissement = React.useState("especes");
  var modeEncaissement = _modeEncaissement[0];
  var setModeEncaissement = _modeEncaissement[1];

  var _envoyerNotif = React.useState(true);
  var envoyerNotif = _envoyerNotif[0];
  var setEnvoyerNotif = _envoyerNotif[1];

  var _noteEncaissement = React.useState("");
  var noteEncaissement = _noteEncaissement[0];
  var setNoteEncaissement = _noteEncaissement[1];

  var _ouvertDownload = React.useState(false);
  var ouvertDownload = _ouvertDownload[0];
  var setOuvertDownload = _ouvertDownload[1];

  var _nomAssoPerso = React.useState(nomAssociation);
  var nomAssoPerso = _nomAssoPerso[0];
  var setNomAssoPerso = _nomAssoPerso[1];

  React.useEffect(function () {
    setNomAssoPerso(nomAssociation || "Muziki");
  }, [nomAssociation]);

  React.useEffect(function () {
    if (membres.length > 0 && !membreCible) {
      setMembreCible(obtenirNomMembre(membres[0], 0));
    }
  }, [membres, membreCible]);

  function handleValiderEncaissement(e) {
    e.preventDefault();
    var somme = parseFloat(String(montantEncaisse).replace(",", "."));
    if (!Number.isFinite(somme) || somme <= 0) return;
    if (typeof onEncaisser === "function") {
      onEncaisser({
        membre: membreCible || premierNom,
        montant: somme,
        mode: modeEncaissement,
        notifier: envoyerNotif,
        note: String(noteEncaissement || "").trim(),
        date: new Date().toISOString()
      });
    }
    setNoteEncaissement("");
    setOuvert(false);
  }

  function handleConfirmerTelechargement(e) {
    e.preventDefault();
    var nomFinal = String(nomAssoPerso || "Muziki").trim() || "Muziki";
    if (typeof onChangerNomAssociation === "function") {
      onChangerNomAssociation(nomFinal);
    }
    if (typeof onTelechargerAppli === "function") {
      onTelechargerAppli(nomFinal);
    }
    setOuvertDownload(false);
  }

  return (
    <div style={{ margin: "12px 0", padding: "12px", border: "1px solid #cbd5e1", borderRadius: "10px", background: "#f8fafc" }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", alignItems: "center", justifyContent: "space-between" }}>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", alignItems: "center" }}>
          <button
            type="button"
            onClick={function () { setOuvert(function (v) { return !v; }); }}
            style={{ background: "#059669", color: "#fff", border: "none", borderRadius: "8px", padding: "8px 14px", fontWeight: 600, cursor: "pointer" }}
          >
            Encaisser
          </button>
          <span style={{ fontSize: "13px", color: "#334155" }}>
            Membres actifs : <strong>{membres.length}</strong> • Association : <strong>{nomAssociation || "Muziki"}</strong>
          </span>
        </div>

        <button
          type="button"
          onClick={function () { setOuvertDownload(function (v) { return !v; }); }}
          style={{ background: "#1d4ed8", color: "#fff", border: "none", borderRadius: "8px", padding: "8px 12px", fontWeight: 600, cursor: "pointer" }}
        >
          Télécharger l'application
        </button>
      </div>

      {ouvert && (
        <form onSubmit={handleValiderEncaissement} style={{ marginTop: "12px", padding: "12px", background: "#fff", borderRadius: "8px", border: "1px solid #e2e8f0", display: "grid", gap: "10px" }}>
          <div style={{ fontWeight: 700, color: "#0f172a" }}>Encaissement trésorier</div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: "8px" }}>
            <label style={{ display: "flex", flexDirection: "column", fontSize: "12px", gap: "4px" }}>
              Membre
              <select
                value={membreCible}
                onChange={function (e) { setMembreCible(e.target.value); }}
                style={{ padding: "6px 8px", borderRadius: "6px", border: "1px solid #cbd5e1" }}
              >
                {membres.map(function (m, i) {
                  var label = obtenirNomMembre(m, i);
                  return (
                    <option key={m && m.id != null ? m.id : i} value={label}>
                      {label}
                    </option>
                  );
                })}
              </select>
            </label>

            <label style={{ display: "flex", flexDirection: "column", fontSize: "12px", gap: "4px" }}>
              Somme encaissée ({deviseActuelle})
              <input
                type="number"
                step="any"
                min="0.01"
                value={montantEncaisse}
                onChange={function (e) { setMontantEncaisse(e.target.value); }}
                required
                style={{ padding: "6px 8px", borderRadius: "6px", border: "1px solid #cbd5e1" }}
              />
            </label>

            <label style={{ display: "flex", flexDirection: "column", fontSize: "12px", gap: "4px" }}>
              Moyen de paiement
              <select
                value={modeEncaissement}
                onChange={function (e) { setModeEncaissement(e.target.value); }}
                style={{ padding: "6px 8px", borderRadius: "6px", border: "1px solid #cbd5e1" }}
              >
                <option value="especes">Espèces</option>
                <option value="cheque">Chèque</option>
              </select>
            </label>
          </div>

          <label style={{ display: "flex", flexDirection: "column", fontSize: "12px", gap: "4px" }}>
            Référence / commentaire (ex. n° chèque ou mois)
            <input
              type="text"
              placeholder="Optionnel..."
              value={noteEncaissement}
              onChange={function (e) { setNoteEncaissement(e.target.value); }}
              style={{ padding: "6px 8px", borderRadius: "6px", border: "1px solid #cbd5e1" }}
            />
          </label>

          <label style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "13px", cursor: "pointer" }}>
            <input
              type="checkbox"
              checked={envoyerNotif}
              onChange={function (e) { setEnvoyerNotif(e.target.checked); }}
            />
            Envoyer une notification (trésorier et membre)
          </label>

          <div style={{ display: "flex", gap: "8px", justifyContent: "flex-end" }}>
            <button
              type="button"
              onClick={function () { setOuvert(false); }}
              style={{ padding: "6px 12px", borderRadius: "6px", border: "1px solid #cbd5e1", background: "#fff", cursor: "pointer" }}
            >
              Annuler
            </button>
            <button
              type="submit"
              style={{ padding: "6px 14px", borderRadius: "6px", border: "none", background: "#059669", color: "#fff", fontWeight: 600, cursor: "pointer" }}
            >
              Valider l'encaissement
            </button>
          </div>
        </form>
      )}

      {ouvertDownload && (
        <form onSubmit={handleConfirmerTelechargement} style={{ marginTop: "12px", padding: "12px", background: "#fff", borderRadius: "8px", border: "1px solid #bfdbfe", display: "grid", gap: "10px" }}>
          <div style={{ fontWeight: 700, color: "#1e3a8a" }}>Personnaliser l'application au téléchargement</div>
          <label style={{ display: "flex", flexDirection: "column", fontSize: "12px", gap: "4px" }}>
            Nom de votre association
            <input
              type="text"
              value={nomAssoPerso}
              onChange={function (e) { setNomAssoPerso(e.target.value); }}
              required
              style={{ padding: "6px 8px", borderRadius: "6px", border: "1px solid #93c5fd" }}
            />
          </label>
          <div style={{ display: "flex", gap: "8px", justifyContent: "flex-end" }}>
            <button
              type="button"
              onClick={function () { setOuvertDownload(false); }}
              style={{ padding: "6px 12px", borderRadius: "6px", border: "1px solid #cbd5e1", background: "#fff", cursor: "pointer" }}
            >
              Fermer
            </button>
            <button
              type="submit"
              style={{ padding: "6px 14px", borderRadius: "6px", border: "none", background: "#1d4ed8", color: "#fff", fontWeight: 600, cursor: "pointer" }}
            >
              {"Télécharger (" + (nomAssoPerso || "Muziki") + ")"}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

function MuzikiAppContent() {
  var _nomAsso = React.useState(obtenirNomAssociationMuziki);
  var nomAssociation = _nomAsso[0];
  var setNomAssociation = _nomAsso[1];

  var _devise = React.useState(obtenirDeviseDefautMuziki);
  var devise = _devise[0];
  var setDevise = _devise[1];

  var _membres = React.useState(chargerMembresMuziki);
  var membres = _membres[0];
  var setMembres = _membres[1];

  var _filtre = React.useState("");
  var filtre = _filtre[0];
  var setFiltre = _filtre[1];

  var _ongletStatut = React.useState("tous");
  var ongletStatut = _ongletStatut[0];
  var setOngletStatut = _ongletStatut[1];

  var _encaissements = React.useState([]);
  var encaissements = _encaissements[0];
  var setEncaissements = _encaissements[1];

  var _notifications = React.useState([]);
  var notifications = _notifications[0];
  var setNotifications = _notifications[1];

  var _toast = React.useState("");
  var toast = _toast[0];
  var setToast = _toast[1];

  function afficherToast(msg) {
    setToast(msg);
  }

  function handleChangerDevise(nouvelleDevise) {
    var code = String(nouvelleDevise || "EUR").trim().toUpperCase();
    setDevise(code);
    try {
      localStorage.setItem("muziki_devise_defaut", code);
    } catch (err) {
      // ignorer erreur stockage
    }
    afficherToast("Devise enregistrée : " + code);
  }

  function handleChangerNomAssociation(nouveauNom) {
    var propre = String(nouveauNom || "Muziki").trim() || "Muziki";
    setNomAssociation(propre);
    try {
      localStorage.setItem("muziki_nom_association", propre);
    } catch (err) {
      // ignorer erreur stockage
    }
  }

  function handleTelechargerAppli(nomPersonnalise) {
    var nomFinal = String(nomPersonnalise || nomAssociation || "Muziki").trim() || "Muziki";
    var payload = {
      application: "Muziki",
      association: nomFinal,
      devise: devise,
      membres: membres,
      encaissements: encaissements,
      exporteLe: new Date().toISOString()
    };
    var blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    var url = URL.createObjectURL(blob);
    var lien = document.createElement("a");
    var slug = nomFinal.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "muziki";
    lien.href = url;
    lien.download = slug + "-configuration.json";
    document.body.appendChild(lien);
    lien.click();
    document.body.removeChild(lien);
    URL.revokeObjectURL(url);
    afficherToast("Configuration téléchargée pour l'association : " + nomFinal);
  }

  function handleEncaisser(payload) {
    var nouveauPaiement = {
      id: Date.now(),
      membre: payload.membre,
      montant: payload.montant,
      mode: payload.mode,
      note: payload.note,
      notifier: payload.notifier,
      date: payload.date
    };

    setEncaissements(function (prev) {
      return [nouveauPaiement].concat(prev);
    });

    setMembres(function (prev) {
      var maj = prev.map(function (m, idx) {
        var nomM = obtenirNomMembre(m, idx);
        if (nomM.toLowerCase() === String(payload.membre || "").toLowerCase()) {
          return Object.assign({}, m, { statut: "A jour" });
        }
        return m;
      });
      try {
        localStorage.setItem("muziki_membres_locaux", JSON.stringify(maj));
      } catch (err) {
        // ignorer erreur stockage
      }
      return maj;
    });

    if (payload.notifier) {
      var texteNotif =
        "Encaissement de " +
        formaterMontantMuziki(payload.montant, devise) +
        " (" +
        (payload.mode === "cheque" ? "Chèque" : "Espèces") +
        ") enregistré pour " +
        payload.membre;
      setNotifications(function (prev) {
        return [
          {
            id: Date.now() + 1,
            message: texteNotif,
            date: new Date().toLocaleTimeString("fr-FR")
          }
        ].concat(prev);
      });
    }

    afficherToast("Encaissement validé pour " + payload.membre + " (" + formaterMontantMuziki(payload.montant, devise) + ")");
  }

  var membresFiltres = membres.filter(function (m, idx) {
    var nomM = obtenirNomMembre(m, idx).toLowerCase();
    var okTexte = !filtre.trim() || nomM.indexOf(filtre.trim().toLowerCase()) !== -1;
    var estAJour = String(m && m.statut ? m.statut : "").toLowerCase().indexOf("jour") !== -1;
    if (ongletStatut === "ajour") return okTexte && estAJour;
    if (ongletStatut === "retard") return okTexte && !estAJour;
    return okTexte;
  });

  var totalEncaissements = encaissements.reduce(function (acc, item) {
    return acc + Number(item.montant || 0);
  }, 0);

  return (
    <div style={{ maxWidth: "960px", margin: "0 auto", padding: "16px", fontFamily: "system-ui, -apple-system, sans-serif", color: "#0f172a" }}>
      <header style={{ display: "flex", flexWrap: "wrap", gap: "12px", justifyContent: "space-between", alignItems: "center", paddingBottom: "12px", borderBottom: "1px solid #e2e8f0" }}>
        <div>
          <h1 style={{ margin: 0, fontSize: "22px" }}>{nomAssociation} — Trésorerie</h1>
          <div style={{ fontSize: "12px", color: "#64748b" }}>Application : Muziki</div>
        </div>

        <label style={{ display: "flex", flexDirection: "column", fontSize: "12px", gap: "4px" }}>
          Devise de l'application
          <select
            value={devise}
            onChange={function (e) { handleChangerDevise(e.target.value); }}
            style={{ padding: "6px 10px", borderRadius: "6px", border: "1px solid #cbd5e1", background: "#fff" }}
          >
            {DEVISES_DISPONIBLES.map(function (d) {
              return (
                <option key={d.code} value={d.code}>
                  {d.label}
                </option>
              );
            })}
          </select>
        </label>
      </header>

      {toast && (
        <div style={{ marginTop: "10px", padding: "8px 12px", borderRadius: "8px", background: "#ecfdf5", border: "1px solid #a7f3d0", color: "#065f46", fontSize: "13px" }}>
          {toast}
        </div>
      )}

      <MuzikiTresorierEncaissementPanel
        membres={membres}
        onEncaisser={handleEncaisser}
        deviseActuelle={devise}
        nomAssociation={nomAssociation}
        onChangerNomAssociation={handleChangerNomAssociation}
        onTelechargerAppli={handleTelechargerAppli}
      />

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "12px", margin: "12px 0" }}>
        <div style={{ padding: "12px", borderRadius: "8px", border: "1px solid #bbf7d0", background: "#f0fdf4" }}>
          <div style={{ fontSize: "12px", color: "#166534", fontWeight: 600 }}>TOTAL ENCAISSÉ</div>
          <div style={{ fontSize: "20px", fontWeight: 700, marginTop: "4px" }}>
            {formaterMontantMuziki(totalEncaissements, devise)}
          </div>
        </div>
        <div style={{ padding: "12px", borderRadius: "8px", border: "1px solid #bfdbfe", background: "#eff6ff" }}>
          <div style={{ fontSize: "12px", color: "#1e40af", fontWeight: 600 }}>MEMBRES ENREGISTRÉS</div>
          <div style={{ fontSize: "20px", fontWeight: 700, marginTop: "4px" }}>{membres.length}</div>
        </div>
      </div>

      <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", margin: "12px 0" }}>
        <button
          type="button"
          onClick={function () { setOngletStatut("tous"); }}
          style={{ padding: "6px 12px", borderRadius: "6px", border: "1px solid #cbd5e1", background: ongletStatut === "tous" ? "#0f172a" : "#fff", color: ongletStatut === "tous" ? "#fff" : "#0f172a", cursor: "pointer" }}
        >
          {"Tous (" + membres.length + ")"}
        </button>
        <button
          type="button"
          onClick={function () { setOngletStatut("ajour"); }}
          style={{ padding: "6px 12px", borderRadius: "6px", border: "1px solid #cbd5e1", background: ongletStatut === "ajour" ? "#059669" : "#fff", color: ongletStatut === "ajour" ? "#fff" : "#0f172a", cursor: "pointer" }}
        >
          À jour
        </button>
        <button
          type="button"
          onClick={function () { setOngletStatut("retard"); }}
          style={{ padding: "6px 12px", borderRadius: "6px", border: "1px solid #cbd5e1", background: ongletStatut === "retard" ? "#d97706" : "#fff", color: ongletStatut === "retard" ? "#fff" : "#0f172a", cursor: "pointer" }}
        >
          Non à jour
        </button>
        <input
          type="text"
          placeholder="Filtrer par membre..."
          value={filtre}
          onChange={function (e) { setFiltre(e.target.value); }}
          style={{ flex: "1 1 200px", padding: "6px 10px", borderRadius: "6px", border: "1px solid #cbd5e1" }}
        />
      </div>

      <div style={{ overflowX: "auto", border: "1px solid #e2e8f0", borderRadius: "8px", background: "#fff" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "13px" }}>
          <thead>
            <tr style={{ background: "#f1f5f9", textAlign: "left" }}>
              <th style={{ padding: "10px" }}>Membre</th>
              <th style={{ padding: "10px" }}>Statut</th>
              <th style={{ padding: "10px" }}>Mois cotisés</th>
              <th style={{ padding: "10px" }}>Cotisation</th>
            </tr>
          </thead>
          <tbody>
            {membresFiltres.map(function (m, idx) {
              var nomAffiche = obtenirNomMembre(m, idx);
              var moisList = Array.isArray(m && m.moisCotises) ? m.moisCotises : [];
              return (
                <tr key={m && m.id != null ? m.id : idx} style={{ borderTop: "1px solid #e2e8f0" }}>
                  <td style={{ padding: "10px", fontWeight: 600 }}>{nomAffiche}</td>
                  <td style={{ padding: "10px" }}>{m && m.statut ? m.statut : "A jour"}</td>
                  <td style={{ padding: "10px" }}>
                    {moisList.length > 0 ? moisList.join(", ") : MOIS_ANNEE[0]}
                  </td>
                  <td style={{ padding: "10px", fontWeight: 600 }}>
                    {formaterMontantMuziki(m && m.cotisationMensuelle ? m.cotisationMensuelle : 2000, devise)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {notifications.length > 0 && (
        <div style={{ marginTop: "16px", padding: "12px", borderRadius: "8px", border: "1px solid #e2e8f0", background: "#f8fafc" }}>
          <div style={{ fontWeight: 700, marginBottom: "6px" }}>Notifications récentes</div>
          <ul style={{ margin: 0, paddingLeft: "18px", fontSize: "13px" }}>
            {notifications.map(function (n) {
              return (
                <li key={n.id}>
                  <strong>[{n.date}]</strong> {n.message}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <MuzikiErrorBoundary>
      <MuzikiAppContent />
    </MuzikiErrorBoundary>
  );
}
