#!/usr/bin/env python3
"""
Muziki - Module Président (CLI aérée avec menus repliables & export auto vers PV)
"""

import os
import sys
import time
from datetime import datetime
from typing import Dict, List, Optional


class PresidentSessionCLI:
    def __init__(self) -> None:
        self.state = {
            "solde_eur": 0,
            "membres_inscrits": 0,
            "membres_a_jour": 0,
            "membres_non_a_jour": 0,
            "projection_30j_eur": 0,
            "taux_recouvrement_pct": 0,
            "prets_en_cours_eur": 0,
            "documents_publies": 0,
            "alertes_bandeau": (
                "Absence répétée de suite (2+) /// "
                "Tous les membres sont à jour /// "
                "Aucune alerte critique"
            ),
        }

        self.masquage = {
            "bandeau_alertes": False,
            "kpis": False,
            "synthese": False,
            "pv_apercu": False,
        }

        self.odj_points: List[str] = [
            "Ouverture de séance & vérification du quorum",
            "Point financier, cotisations et projections",
        ]
        self.pv_entrees: List[str] = []
        self.scrutins: List[Dict] = []

        self.messages_bureau: List[Dict[str, str]] = [
            {
                "heure": "09:00",
                "auteur": "Secrétaire",
                "texte": "Ordre du jour prêt pour validation.",
            },
            {
                "heure": "09:05",
                "auteur": "Trésorier",
                "texte": "Point de situation trésorerie disponible dans le module.",
            },
        ]

        self.historique_parole: List[str] = []
        self.journal_activite: List[str] = [
            f"[{self._now()}] Session Président initialisée (Mode Essai 30j)."
        ]

    @staticmethod
    def _now() -> str:
        return datetime.now().strftime("%H:%M:%S")

    @staticmethod
    def _clear() -> None:
        os.system("cls" if os.name == "nt" else "clear")

    def _log(self, msg: str) -> None:
        self.journal_activite.append(f"[{self._now()}] {msg}")

    def _append_pv(self, bloc: str) -> None:
        horodatage = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        self.pv_entrees.append(f"[{horodatage}]\n{bloc}")
        self.state["documents_publies"] = len(self.pv_entrees)

    def afficher_dashboard(self) -> None:
        self._clear()
        s = self.state
        print("=" * 68)
        print("  Muziki - President   [ESSAI 30J]            Vue : Tableau de bord")
        print("=" * 68)

        if not self.masquage["bandeau_alertes"]:
            print(f"  [ALERTE] {s['alertes_bandeau']}")
            print("-" * 68)

        if not self.masquage["kpis"]:
            print(f"  Solde du compte     : {s['solde_eur']} EUR")
            print(f"  Membres inscrits    : {s['membres_inscrits']} ({s['membres_a_jour']} à jour)")
            print(f"  Membres non à jour  : {s['membres_non_a_jour']}")
            print(f"  Projection 30j      : {s['projection_30j_eur']} EUR")
            print("-" * 68)

        if not self.masquage["synthese"]:
            print("  SYNTHÈSE PRÉSIDENTIELLE")
            print(
                f"  Taux de recouvrement : {s['taux_recouvrement_pct']}%  |  "
                f"Prêts en cours : {s['prets_en_cours_eur']} EUR  |  "
                f"Documents publiés : {s['documents_publies']}"
            )
            print(f"  Points à l'ODJ : {len(self.odj_points)}  |  Entrées PV du jour : {len(self.pv_entrees)}")
            print("-" * 68)

        if not self.masquage["pv_apercu"] and self.pv_entrees:
            print("  DERNIÈRE ENTRÉE EXPORTÉE AU PV DU JOUR :")
            for ligne in self.pv_entrees[-1].splitlines():
                print(f"    {ligne}")
            print("-" * 68)

        print("  MENUS DÉROULANTS (sélectionner un numéro) :")
        print("    [1] Pilotage de séance (Minuteur parole & Masquage dynamique)")
        print("    [2] Vote interactif (Créer / Suivre / Clôturer + Export auto PV)")
        print("    [3] ODJ & PV du jour (Consulter / Ajouter / Exporter fichier .txt)")
        print("    [4] Messagerie bureau (Président / Secrétaire / Trésorier)")
        print("    [5] Données & Paramètres rapides (Chiffres dashboard / Journal)")
        print("    [0] Quitter")
        print("=" * 68)

    def menu_pilotage_seance(self) -> None:
        while True:
            self._clear()
            print("--- [1] ERGONOMIE & PILOTAGE DE SÉANCE ---")
            print("  1. Lancer un minuteur de temps de parole (décompte en direct)")
            print("  2. Masquage dynamique des blocs du dashboard")
            print("  3. Voir l'historique des temps de parole")
            print("  0. Retour au tableau de bord")
            choix = input("\nChoix : ").strip()

            if choix == "0":
                return
            elif choix == "1":
                self._minuteur_parole()
            elif choix == "2":
                self._masquage_dynamique()
            elif choix == "3":
                self._clear()
                print("--- Historique des temps de parole ---")
                if not self.historique_parole:
                    print("Aucun passage enregistré.")
                else:
                    for item in self.historique_parole:
                        print(f"  - {item}")
                input("\nEntrée pour continuer...")

    def _minuteur_parole(self) -> None:
        intervenant = input("Nom de l'intervenant : ").strip() or "Intervenant"
        duree_str = input("Durée en secondes (ex: 60) : ").strip()
        try:
            duree = int(duree_str)
            if duree <= 0:
                raise ValueError
        except ValueError:
            print("Durée invalide.")
            time.sleep(1)
            return

        print(f"\nMinuteur démarré pour {intervenant} ({duree}s). Ctrl+C pour arrêter.")
        debut = time.monotonic()
        ecoule = 0
        try:
            while ecoule < duree:
                restant = duree - ecoule
                mins, secs = divmod(restant, 60)
                alerte = " [FIN PROCHE]" if restant <= 10 else ""
                sys.stdout.write(f"\r  Temps restant : {mins:02d}:{secs:02d}{alerte}   ")
                sys.stdout.flush()
                time.sleep(1)
                ecoule = int(time.monotonic() - debut)
            print(f"\n  >> Temps écoulé pour {intervenant} !")
        except KeyboardInterrupt:
            ecoule = int(time.monotonic() - debut)
            print(f"\n  >> Minuteur arrêté manuellement après {ecoule}s.")

        statut = "Terminé" if ecoule >= duree else f"Arrêté à {ecoule}s/{duree}s"
        trace = f"{intervenant} — {statut}"
        self.historique_parole.append(trace)
        self._log(f"Parole : {trace}")
        input("\nEntrée pour revenir au menu...")

    def _masquage_dynamique(self) -> None:
        while True:
            self._clear()
            print("--- Masquage dynamique de la vue principale ---")
            cles = list(self.masquage.keys())
            for idx, cle in enumerate(cles, start=1):
                etat = "MASQUÉ" if self.masquage[cle] else "VISIBLE"
                print(f"  {idx}. {cle:<18} : {etat}")
            print("  0. Retour")
            choix = input("\nBasculer un bloc (numéro) : ").strip()
            if choix == "0":
                return
            if choix.isdigit() and 1 <= int(choix) <= len(cles):
                cle_cible = cles[int(choix) - 1]
                self.masquage[cle_cible] = not self.masquage[cle_cible]
                self._log(f"Masquage '{cle_cible}' -> {self.masquage[cle_cible]}")

    def menu_vote_interactif(self) -> None:
        while True:
            self._clear()
            print("--- [2] VOTE INTERACTIF (EXPORT AUTO VERS PV DU JOUR) ---")
            print("  1. Créer un nouveau scrutin")
            print("  2. Enregistrer des voix / Suivi en temps réel")
            print("  3. Clôturer un scrutin & exporter automatiquement au PV du jour")
            print("  0. Retour au tableau de bord")
            choix = input("\nChoix : ").strip()

            if choix == "0":
                return
            elif choix == "1":
                self._creer_scrutin()
            elif choix == "2":
                self._suivi_vote()
            elif choix == "3":
                self._cloturer_et_exporter_scrutin()

    def _creer_scrutin(self) -> None:
        question = input("Intitulé / question du scrutin : ").strip()
        if not question:
            return
        scrutin = {
            "id": len(self.scrutins) + 1,
            "question": question,
            "statut": "OUVERT",
            "voix": {"POUR": 0, "CONTRE": 0, "ABSTENTION": 0},
        }
        self.scrutins.append(scrutin)
        self._log(f"Scrutin #{scrutin['id']} créé : {question}")
        print(f"Scrutin #{scrutin['id']} ouvert.")
        time.sleep(1)

    def _choisir_scrutin(self, uniquement_ouverts: bool = False) -> Optional[Dict]:
        liste = [
            s for s in self.scrutins if (not uniquement_ouverts or s["statut"] == "OUVERT")
        ]
        if not liste:
            print("Aucun scrutin disponible dans cet état.")
            time.sleep(1.2)
            return None
        for s in liste:
            v = s["voix"]
            print(
                f"  #{s['id']} [{s['statut']}] {s['question']} "
                f"(Pour: {v['POUR']} | Contre: {v['CONTRE']} | Abst: {v['ABSTENTION']})"
            )
        num = input("Numéro du scrutin : ").strip()
        for s in liste:
            if str(s["id"]) == num:
                return s
        print("Numéro introuvable.")
        time.sleep(1)
        return None

    def _suivi_vote(self) -> None:
        scrutin = self._choisir_scrutin(uniquement_ouverts=True)
        if not scrutin:
            return
        while True:
            self._clear()
            v = scrutin["voix"]
            total = v["POUR"] + v["CONTRE"] + v["ABSTENTION"]
            print(f"--- Suivi temps réel : Scrutin #{scrutin['id']} ---")
            print(f"Question : {scrutin['question']}")
            print(
                f"POUR: {v['POUR']} | CONTRE: {v['CONTRE']} | "
                f"ABSTENTION: {v['ABSTENTION']} | Total exprimé: {total}"
            )
            print("\n  [P] +1 POUR   [C] +1 CONTRE   [A] +1 ABSTENTION   [Q] Fin du suivi")
            action = input("Action : ").strip().upper()
            if action == "P":
                v["POUR"] += 1
            elif action == "C":
                v["CONTRE"] += 1
            elif action == "A":
                v["ABSTENTION"] += 1
            elif action == "Q":
                break

    def _cloturer_et_exporter_scrutin(self) -> None:
        scrutin = self._choisir_scrutin(uniquement_ouverts=True)
        if not scrutin:
            return
        scrutin["statut"] = "CLOS"
        v = scrutin["voix"]
        if v["POUR"] > v["CONTRE"]:
            decision = "ADOPTÉ"
        elif v["CONTRE"] > v["POUR"]:
            decision = "REJETÉ"
        else:
            decision = "ÉGALITÉ / NON TRANCHÉ"

        bloc_pv = (
            f"RÉSULTAT DE VOTE — Scrutin #{scrutin['id']} : {scrutin['question']}\n"
            f"Pour : {v['POUR']} | Contre : {v['CONTRE']} | Abstention : {v['ABSTENTION']}\n"
            f"Décision : {decision}"
        )
        self._append_pv(bloc_pv)
        self._log(f"Scrutin #{scrutin['id']} clos ({decision}) et exporté vers le PV.")
        print("\nScrutin clôturé et exporté automatiquement vers le PV du jour.")
        input("Entrée pour continuer...")

    def menu_odj_pv(self) -> None:
        while True:
            self._clear()
            print("--- [3] ODJ & PV DU JOUR ---")
            print("  1. Consulter l'Ordre du Jour (ODJ)")
            print("  2. Ajouter un point à l'ODJ")
            print("  3. Consulter le PV du jour")
            print("  4. Ajouter une note manuelle au PV du jour")
            print("  5. Exporter le PV du jour dans un fichier texte (.txt)")
            print("  0. Retour au tableau de bord")
            choix = input("\nChoix : ").strip()

            if choix == "0":
                return
            elif choix == "1":
                self._clear()
                print("--- Ordre du Jour ---")
                for i, pt in enumerate(self.odj_points, start=1):
                    print(f"  {i}. {pt}")
                input("\nEntrée pour continuer...")
            elif choix == "2":
                pt = input("Nouveau point ODJ : ").strip()
                if pt:
                    self.odj_points.append(pt)
                    self._log(f"Point ODJ ajouté : {pt}")
            elif choix == "3":
                self._clear()
                print("--- Procès-Verbal du Jour ---")
                if not self.pv_entrees:
                    print("Aucune entrée dans le PV pour le moment.")
                else:
                    for entree in self.pv_entrees:
                        print("-" * 50)
                        print(entree)
                input("\nEntrée pour continuer...")
            elif choix == "4":
                note = input("Note à ajouter au PV : ").strip()
                if note:
                    self._append_pv(f"NOTE DE SÉANCE :\n{note}")
                    self._log("Note ajoutée au PV du jour.")
            elif choix == "5":
                nom_fichier = f"pv_du_jour_{datetime.now().strftime('%Y%m%d')}.txt"
                contenu = (
                    "PROCÈS-VERBAL DU JOUR — MUZIKI PRESIDENT\n"
                    "========================================\n\n"
                    + ("\n\n".join(self.pv_entrees) if self.pv_entrees else "Aucune entrée.")
                    + "\n"
                )
                with open(nom_fichier, "w", encoding="utf-8") as f:
                    f.write(contenu)
                self._log(f"PV exporté vers {nom_fichier}")
                print(f"Exporté vers {nom_fichier}.")
                time.sleep(1.2)

    def menu_messagerie(self) -> None:
        while True:
            self._clear()
            print("--- [4] MESSAGERIE BUREAU (PRÉSIDENT / SECRÉTAIRE / TRÉSORIER) ---")
            for m in self.messages_bureau[-10:]:
                print(f"  [{m['heure']}] {m['auteur']} : {m['texte']}")
            print("\n  1. Envoyer un message")
            print("  0. Retour au tableau de bord")
            choix = input("\nChoix : ").strip()
            if choix == "0":
                return
            if choix == "1":
                texte = input("Votre message (Président) : ").strip()
                if texte:
                    self.messages_bureau.append(
                        {"heure": self._now(), "auteur": "Président", "texte": texte}
                    )
                    self._log("Message envoyé dans la messagerie bureau.")

    def menu_donnees_journal(self) -> None:
        while True:
            self._clear()
            print("--- [5] DONNÉES DASHBOARD & JOURNAL ---")
            print("  1. Mettre à jour les indicateurs (Solde, Membres, Projection)")
            print("  2. Consulter le journal d'activité")
            print("  0. Retour au tableau de bord")
            choix = input("\nChoix : ").strip()
            if choix == "0":
                return
            elif choix == "1":
                for cle in [
                    "solde_eur",
                    "membres_inscrits",
                    "membres_a_jour",
                    "membres_non_a_jour",
                    "projection_30j_eur",
                    "taux_recouvrement_pct",
                    "prets_en_cours_eur",
                ]:
                    val = input(f"{cle} (actuel: {self.state[cle]}) — Entrée pour garder : ").strip()
                    if val.lstrip("-").isdigit():
                        self.state[cle] = int(val)
                self._log("Indicateurs du dashboard mis à jour.")
            elif choix == "2":
                self._clear()
                print("--- Journal d'activité ---")
                for ligne in self.journal_activite[-20:]:
                    print(f"  {ligne}")
                input("\nEntrée pour continuer...")

    def run(self) -> None:
        while True:
            self.afficher_dashboard()
            choix = input("Sélectionnez un menu [0-5] : ").strip()
            if choix == "0":
                print("Fermeture du module Président.")
                break
            elif choix == "1":
                self.menu_pilotage_seance()
            elif choix == "2":
                self.menu_vote_interactif()
            elif choix == "3":
                self.menu_odj_pv()
            elif choix == "4":
                self.menu_messagerie()
            elif choix == "5":
                self.menu_donnees_journal()


if __name__ == "__main__":
    PresidentSessionCLI().run()
