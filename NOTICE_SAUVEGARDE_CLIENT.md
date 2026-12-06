# Notice de sauvegarde et de remise — Muziki (v1.0.0-clean)

**Date de génération :** 2026-12-01  
**Dépôt :** `https://github.com/Langevin242/Projet-Muziki.git` (tag `v1.0.0-clean`)

## 1. Contenu de la sauvegarde
- `src/App.jsx` : application complète (Secrétaire, Trésorier, Président, modales, persistance `localStorage`) nettoyée des profils fictifs et cartes vides.
- `README.md` : présentation générale, fonctionnalités et commandes de build/déploiement.
- `NOTICE_EXPLOITATION.md` : guide d'exploitation et contrôles avant mise en ligne.
- `LIVRABLES_MUZIKI.md` : récapitulatif des livrables de la version.
- `NOTICE_SAUVEGARDE_CLIENT.md` : présente notice de sauvegarde et de remise.

## 2. Restauration locale rapide
1. Extraire l'archive `Muziki_v1.0.0-clean_2026-12-01.zip` dans un dossier dédié (ex. : `C:\mouziki-restore`).
2. Ouvrir un terminal dans ce dossier et installer les dépendances :
   `npm install`
3. Lancer le build de vérification :
   `npm run build`

## 3. Remise à zéro des données locales d'un navigateur
- Si d'anciennes données de test subsistent dans le navigateur d'un poste, vider uniquement les clés `muziki_*` dans le `localStorage` puis recharger la page (`Ctrl + Shift + R`).
