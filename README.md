# Projet-Muziki
Application associative

## Déploiement Render : site statique et API

Le site statique ne sert pas l'API Express. Une réponse vide `200` à
`POST https://muzikigo.onrender.com/api/auth/signup` n'est pas une inscription.
Le frontend utilise `VITE_API_URL` au **moment du build** ; s'il est vide,
il utilise `/api` sur sa propre origine et nécessite donc un véritable proxy
vers l'API. Une simple réécriture SPA vers `index.html` ne suffit pas.
Le formulaire refuse désormais une réponse de succès qui ne correspond pas
au JSON de création du backend.

Pour la configuration actuelle :

1. Sur le **Web Service** backend, conserver la racine du dépôt comme Root
   Directory (le serveur utilise également `db/` et `public/`). Utiliser Node
   20 ou plus, `npm ci --prefix server --omit=dev` comme Build Command et
   `npm --prefix server start` comme Start Command. Le service utilise le
   `PORT` fourni par Render. Vérifier le journal `[DB] Migrations à jour` et
   `https://muziki-api-k69m.onrender.com/api/health`.
2. Sur ce Web Service, renseigner les variables ci-dessous dans Environment.
   Les secrets restent dans Render, jamais dans le frontend ou le dépôt :

   | Variable | Valeur ou rôle |
   | --- | --- |
   | `DATABASE_URL` | URL PostgreSQL Neon de la base voulue, avec SSL |
   | `JWT_SECRET` | Secret stable de signature des sessions ; ne pas le changer sans prévoir la déconnexion des sessions |
   | `MUZIKI_SUPPORT_ALIAS` | `langevincom+support@gmail.com` |
   | `MUZIKI_RELATION_ALIAS` | `langevincom+relation@gmail.com` |
   | `MUZIKI_INBOUND_WEBHOOK_SECRET` | Secret aléatoire long, identique dans Make |
   | `MUZIKI_SMTP_HOST` | `smtp.gmail.com` |
   | `MUZIKI_SMTP_PORT` | `587` (STARTTLS) ou `465` (TLS) |
   | `MUZIKI_SMTP_USER` | `langevincom@gmail.com` |
   | `MUZIKI_SMTP_PASSWORD` | Mot de passe d'application Google, à conserver uniquement sur l'API |
   | `MUZIKI_MAIL_FROM` | `langevincom@gmail.com` |
   | `MUZIKI_MAIL_MODE` | `smtp` (valeur par défaut) |
   | `MUZIKI_PUBLIC_APP_URL` | `https://app.muziki.fr` ; liens de validation et retours Stripe |
   | `CORS_ALLOWED_ORIGINS` | `https://app.muziki.fr,https://muziki.fr,https://www.muziki.fr` ; plusieurs origines séparées par des virgules |
   | `STRIPE_SECRET_KEY` | Clé secrète Stripe, nécessaire au paiement |
   | `STRIPE_WEBHOOK_SECRET` | Secret du webhook Stripe, nécessaire à la confirmation du paiement |

   Le code ne lit pas de variable `FRONTEND_URL` : utiliser
   `MUZIKI_PUBLIC_APP_URL` et `CORS_ALLOWED_ORIGINS`.
3. Sur le **Static Site** `muzikigo`, définir
   `VITE_API_URL=https://muziki-api-k69m.onrender.com`, Build Command
   `npm ci && npm run build`, Publish Directory `dist`, puis relancer le
   build et le déploiement. Un simple redémarrage ne modifie pas un bundle
   Vite déjà compilé. Vérifier dans Network que l'inscription est envoyée au
   Web Service, et non au Static Site.

   `VITE_API_URL` doit être l'URL HTTP(S) du backend, pas une clé ni un jeton.
   Les variables `VITE_` sont publiques dans le JavaScript du site : si une
   valeur secrète y a été placée, la révoquer ou la renouveler auprès du service
   concerné. Sans session, le statut de l'association n'est pas accessible :
   il faut se connecter ou créer un compte.

Après une inscription valide, `201` contient un message JSON et le compte
est normalement inactif, avec un jeton **haché** en base jusqu'à validation.
Si SMTP manque ou échoue, un **nouveau** compte démo est activé sans vérifier
l'adresse ; le formulaire le signale. Un compte existant n'est pas activé
par ce mécanisme. Pour une inscription payante, SMTP reste obligatoire :
configuration absente `503`, échec d'envoi `502`. La file de bienvenue ne
reçoit une entrée qu'après validation de l'adresse. Vérifier l'envoi et
l'arrivée réels avec une adresse de recette autorisée.

## Diagnostic et remise à zéro de la trésorerie

Le solde PostgreSQL est calculé exclusivement depuis :

1. les cotisations de `contributions` ;
2. les transactions persistées, avec `expense` et `loan` négatifs ;
3. les ajustements de `treasury_corrections`.

Aucun montant initial, membre ou mouvement fictif n'est injecté par les
migrations ou au démarrage. Les montants « Compte courant », « Trésorerie
totale » et « Hors caisse d'activité » représentent donc le même agrégat tant
qu'aucun compte d'épargne ou caisse d'activité distinct n'a été alimenté.

Depuis un terminal possédant `psql` et la variable Render `DATABASE_URL`,
identifier l'origine ligne par ligne avec :

```bash
psql "$DATABASE_URL" -v association_id='<UUID_ASSOCIATION>' \
  -f db/scripts/diagnose-association-treasury.sql
```

La requête est en lecture seule et affiche les contributions, transactions
et rectifications qui composent exactement le solde.

Pour repartir de zéro sur une association, vérifier d'abord le diagnostic,
puis exécuter :

```bash
psql "$DATABASE_URL" -v association_id='<UUID_ASSOCIATION>' \
  -f db/scripts/reset-association-treasury.sql
```

Le nettoyage est transactionnel et limité à l'association fournie. Il supprime
ses membres, cotisations, dépenses/transactions, rectifications et
notifications de rectification, sans supprimer les comptes Président ou
Trésorier de cette association. Recharger ensuite le frontend dans une
navigation privée : le solde initial affiché doit être `0,00 €` (ou la devise
configurée), avec zéro membre.

Recette du parcours vierge :

1. Ajouter un membre et vérifier qu'il possède un UUID serveur.
2. Enregistrer une cotisation de test (par exemple `100,00`).
3. Vérifier que `GET /api/dashboard` renvoie `contributions: 100` et
   `solde: 100`.
4. Enregistrer une dépense (par exemple `25,00`) et vérifier
   `transactions: -25`, `solde: 75`.
5. Rectifier une valeur avec un motif ; le résultat et la notification Président
   doivent être créés dans la même transaction PostgreSQL.

Recette des modes de règlement :

1. Enregistrer une cotisation en espèces. Elle crédite exclusivement
   `caisseEspeces` et reçoit une référence de reçu horodatée.
2. Utiliser « Remettre en banque » sur cette cotisation. `caisseEspeces`
   diminue et `compteCourant` augmente du même montant.
3. Enregistrer un chèque avec son numéro, sa banque, son titulaire et sa date.
   Il apparaît dans `chequesEnPortefeuille`, pas dans le compte courant.
4. Remettre le chèque en banque, ou le signaler impayé avec un motif. Le rejet
   exclut le montant des soldes tout en conservant son historique.
5. Ouvrir « Rectifier le solde », choisir `Ajouter (+)` ou `Retirer (-)`,
   saisir un montant positif et un motif. La notification Président doit
   mentionner le sens et le montant.

Recette du contexte et de la date d'encaissement :

1. Ouvrir « Encaisser » sur un membre : le menu de contexte propose les
   libellés normalisés et « Autre (préciser) » affiche un champ obligatoire.
2. Modifier la date/heure d'un reçu différé. L'année de cotisation suit la date,
   mais reste ajustable pour rattacher l'opération à un autre exercice.
3. Après validation, vérifier le contexte, la référence du reçu et la date au
   format `JJ/MM/AAAA HH:mm` dans les entrées financières.
4. Cliquer sur « Ouvrir le reçu » et vérifier que la date/heure complète,
   le membre, le contexte et le montant y figurent.
5. Recharger la page : l'horodatage doit rester exactement celui enregistré.

## Recette de la messagerie intermembres

1. Ouvrir deux sessions séparées avec deux comptes membres actifs de la même
   association.
2. Dans le premier Espace Membre, déplier « Messagerie entre membres »,
   sélectionner le second membre et envoyer un message réel.
3. Dans le second Espace Membre, vérifier l’indicateur de message non lu,
   ouvrir le fil et constater le passage à « Lu ».
4. Répondre depuis le second compte et vérifier que la réponse apparaît
   uniquement dans les deux fils concernés.
5. Sélectionner « Contacter le bureau / Président » pour créer une demande
   privée au bureau ; le Président reçoit une notification non lue.
6. Avec un membre d’une autre association, vérifier que les participants de
   la première association ne sont ni proposés ni accessibles.
7. Vérifier dans le menu les libellés `Nom — Membre`, `Nom — Trésorier`,
   `Nom — Secrétaire` et `Nom — Président`, puis tester un message direct vers
   chaque rôle. L’échange doit rester une conversation privée un-à-un.

## Recette des dettes et de l’éligibilité

La dette affichée couvre uniquement les cotisations mensuelles de l’année en
cours : `montant mensuel × mois écoulés − cotisations mensuelles réelles`.
Les cotisations exceptionnelles, remboursements, allocations et aides n’effacent
donc pas une dette de cotisation.

1. Si le montant mensuel attendu est absent, vérifier que la dette et le taux
   sont `Non calculée` / `—`, le statut `Non calculé` et l’éligibilité
   `Indéterminée`.
2. Configurer un montant mensuel réel, par exemple `10`, puis créer un membre.
   Avant tout paiement, sa dette doit être `10 × mois écoulés` et son
   pourcentage `100 %`.
3. Enregistrer ses cotisations mensuelles dues à date. La dette passe à `0`,
   le statut à `À jour`, le taux à `0 %` et, sans prêt en cours, il devient
   `Éligible`.
4. Enregistrer seulement une partie du dû pour un autre membre : la dette,
   le taux et le motif d’éligibilité doivent refléter le reliquat exact.
5. Ajouter un prêt/dette en cours : un membre même à jour devient
   `Non éligible — Prêt ou dette en cours`.
6. Vérifier que la présence reste informative : aucun critère d’ancienneté ou
   de présence n’est appliqué tant qu’un barème associatif officiel n’est pas
   configuré.

### Recette locale sans SMTP

Uniquement avec une base de test jetable et un serveur local non exposé,
configurer `NODE_ENV=test`, `MUZIKI_MAIL_MODE=preview` et
`MUZIKI_PUBLIC_APP_URL=http://localhost:5173` sur l'API, ainsi que
`CORS_ALLOWED_ORIGINS=http://localhost:5173`. Sur le frontend local, définir
`VITE_API_URL=http://localhost:8000`. Démarrer l'API avec
`npm --prefix server start` et Vite avec `npm run dev`. Une inscription de
recette renvoie un lien de validation dans sa réponse JSON et le formulaire
l'affiche ; **aucun e-mail n'est envoyé**. Ce lien est confidentiel : ne pas
le partager ou le journaliser. Les e-mails de bienvenue restent en attente.
Le mode aperçu refuse le mode production, Render, les URL non locales et les
requêtes non locales ou transmises par proxy. Ne jamais l'utiliser en production.

## Paramètres de l'association

Les paramètres et les comptes du bureau sont enregistrés par association dans
PostgreSQL. Les migrations `004_association_settings.sql` et `005_user_session_version.sql`
sont exécutées au démarrage de l'API. Une session API Président est nécessaire pour les consulter, les
modifier ou exporter les données serveur en CSV. Les mots de passe ne sont pas
renvoyés ; leur modification invalide les sessions utilisant l'ancien mot de
passe. Les jetons antérieurs sans version restent valables jusqu'à leur expiration
ou au prochain changement de mot de passe. Les anciens paramètres et données locaux
ne sont pas migrés automatiquement.

Le paiement nécessite la configuration Stripe et le webhook serveur ; l'état
affiché provient de la base après traitement des événements Stripe. L'export CSV
couvre les données enregistrées en base, pas les données historiques du navigateur.
Le choix des couleurs utilise le thème de l'installation et reste enregistré
sur l'appareil, contrairement aux paramètres d'association en base.

## Inscription et e-mails transactionnels

L'API utilise Node.js 20 ou plus. Configurer `MUZIKI_PUBLIC_APP_URL` avec l'URL
HTTPS du frontend et, sur l'API uniquement, `MUZIKI_SMTP_HOST=smtp.gmail.com`,
`MUZIKI_SMTP_PORT=587` (STARTTLS ; 465 utilise TLS direct),
`MUZIKI_SMTP_USER=langevincom@gmail.com` et `MUZIKI_MAIL_FROM=langevincom@gmail.com`.
Activer la validation en deux étapes Google, puis créer un mot de passe
d'application et le renseigner dans `MUZIKI_SMTP_PASSWORD` sans les espaces
d'affichage. Ne jamais placer ce secret dans le dépôt ou le frontend.
SMTP sert uniquement à envoyer les e-mails de validation et de bienvenue ;
l'application ne lit pas la boîte Gmail. La réception des messages reste
assurée par le scénario Make, et les réponses sont envoyées manuellement.
Les services Web Render **Free** bloquent les connexions sortantes sur les
ports SMTP 465 et 587 : Gmail SMTP nécessite une offre de calcul payante ou
un hébergement autorisant ces ports. Voir [les limitations Render](https://render.com/docs/free#other-limitations).

Lorsque l'envoi fonctionne, un compte reste en attente jusqu'à confirmation du lien envoyé par e-mail,
valable 24 heures et utilisable une fois. Le lien ouvre une page de confirmation
du mot de passe, sans activer le compte lors de la simple ouverture par un filtre
de messagerie. En cas d'expiration, d'oubli du mot de passe ou d'erreur
d'envoi, refaire l'inscription avec le même e-mail pour recevoir un nouveau lien :
cela invalide le précédent et remplace le mot de passe du compte en attente.
En cas d'indisponibilité SMTP, seul un nouveau compte démo peut accéder à
l'essai sans validation. Son adresse n'est pas prouvée : ne pas s'en servir
comme preuve d'identité : un tiers peut s'inscrire avec une adresse qui ne
lui appartient pas. Pour la vérifier plus tard, se déconnecter et recommencer
l'inscription avec le même e-mail et le même mot de passe après rétablissement de SMTP, puis
suivre le lien ; l'essai existant est conservé. Un identifiant déjà utilisé
ne peut pas être repris par ce mécanisme.
Après activation, l'option payante ouvre Stripe ; en cas d'échec,
le paiement reste accessible dans Paramètres. Aucun paiement n'est confirmé
avant le webhook Stripe. Les informations associatives sont à compléter dans
Paramètres après connexion. La connexion d'un compte existant ne déclenche pas
de paiement. Pour les nouveaux mots de passe : au moins 8 caractères, une
majuscule, une minuscule et un chiffre, avec des caractères imprimables ;
les anciens mots de passe restent utilisables pour se connecter.

Les migrations `007_email_verification.sql` et `008_unverified_demo.sql` conservent les comptes existants
vérifiés, les nouveaux jetons sous forme de hash et une file d'e-mails de
bienvenue. L'API retente les envois échoués ; surveiller les logs et la table
`welcome_mail_queue`. Une interruption entre l'acceptation SMTP et la mise à
jour en base peut produire un doublon. Les migrations doivent réussir avant le
démarrage de l'API. Faire une sauvegarde et tester les migrations avant
déploiement.

## Relais Make et console Super-Admin

L'application ne se connecte pas à Gmail ; les réponses aux messages entrants
restent envoyées manuellement. Le routage
des agents est déterministe : Super-Agent coordonne Help Desk / Bugs &
Correctifs pour Support, Mails / Finance & Facturation pour Relation Client,
et signale les mots-clés Sécurité. Les résumés et réponses sont des modèles à
relire, pas des réponses produites ou envoyées automatiquement par une IA.

1. Configurer `MUZIKI_SUPPORT_ALIAS`, `MUZIKI_RELATION_ALIAS` et un secret
   aléatoire long `MUZIKI_INBOUND_WEBHOOK_SECRET` sur l'API Render. Ne pas
   publier ce secret. La migration `006_inbound_mail.sql` crée la file au
   démarrage. La promotion d'un compte existant en `super_admin` doit être
   effectuée uniquement par un administrateur de base de données ; aucune
   inscription publique ne peut attribuer ce rôle. Utiliser un compte dédié :
   la promotion remplace son rôle précédent. Par exemple, après avoir identifié
   son UUID de manière sûre, l'administrateur peut exécuter
   `UPDATE users SET role = 'super_admin' WHERE id = '<UUID_DU_COMPTE>' AND is_active = TRUE;`.
2. Dans Make, créer un scénario **Gmail > Watch emails**, puis filtrer les
   destinataires exacts `langevincom+support@gmail.com` et
   `langevincom+relation@gmail.com`. Les alias peuvent être configurés via les
   variables ci-dessus. Ne transmettre que ces messages à l'application.
3. Ajouter **HTTP > Make a request**, méthode POST vers
   `https://muziki-api-k69m.onrender.com/api/super-admin/inbound-mail`,
   en-têtes `Content-Type: application/json` et
   `X-Muziki-Webhook-Secret: <secret>`. Conserver le secret dans Make, hors du
   dépôt. Exemple de corps (remplacer les valeurs par les champs Gmail) :

   ```json
   {"deliveredTo":"langevincom+support@gmail.com","from":"client@example.org","subject":"Besoin d'aide","bodyText":"Bonjour, ...","messageId":"identifiant-gmail","receivedAt":"2026-01-01T10:00:00Z"}
   ```

`to` peut remplacer `deliveredTo`, `text` ou `html` remplacer `bodyText`.
Le `messageId` doit être stable pour éviter les doublons lors des rejeux.
Si les deux alias figurent parmi les destinataires, `deliveredTo` est prioritaire ;
sinon le premier alias reconnu est utilisé pour classer le message.
Les e-mails et les brouillons sont conservés en base ; limiter l'accès et
définir une politique de conservation adaptée. Une correspondance d'expéditeur
est indicative : l'adresse `From` peut être usurpée et ne prouve pas l'identité.
La console est réservée au rôle serveur `super_admin`. Une réponse est copiée
et envoyée manuellement après validation ; modifier une réponse approuvée la
repasse en brouillon. `sent` signifie uniquement qu'un opérateur l'a marqué
comme envoyé.

### Configuration et recette du relais

Variables API Render : `DATABASE_URL`, `JWT_SECRET`, `MUZIKI_SUPPORT_ALIAS`,
`MUZIKI_RELATION_ALIAS`, `MUZIKI_INBOUND_WEBHOOK_SECRET`. Pour Stripe :
`STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` et `MUZIKI_PUBLIC_APP_URL`.
`CORS_ALLOWED_ORIGINS` définit les origines frontend autorisées et `PORT` est
fourni par l'hébergeur. `VITE_API_URL` est défini au build du frontend. Ne
jamais exposer les secrets dans le frontend ou dans le dépôt.

Les migrations sont exécutées au démarrage ; vérifier le journal
`[DB] Migrations à jour`. `006_inbound_mail.sql` crée les tickets et leurs
événements ; `subscriptions` conserve l'état Stripe et les montants.
L'inscription attend la confirmation par e-mail avant d'activer le compte.

Pour vérifier puis attribuer le rôle, identifier le compte exact et examiner
le résultat avant l'UPDATE. La promotion remplace son rôle ; utiliser un compte
dédié. Exécuter dans une transaction et ne valider que si une ligne est visée :

```sql
SELECT id, email, role, is_active FROM users WHERE lower(email) = lower('ADRESSE_DU_COMPTE');
BEGIN;
UPDATE users SET role = 'super_admin'
WHERE id = 'UUID_DU_COMPTE' AND is_active = TRUE
RETURNING id, email, role;
-- Vérifier le résultat avant COMMIT ; sinon ROLLBACK.
COMMIT;
SELECT id, email, role, is_active FROM users WHERE id = 'UUID_DU_COMPTE';
```

Dans Make, configurer **Gmail > Watch emails** pour le compte autorisé et le
libellé ciblé. Ajouter un filtre ne laissant passer que les deux adresses
complètes, sans tenir compte de la casse ; si plusieurs destinataires sont
présents, examiner chaque adresse séparément. Éviter les tests de sous-chaîne.
Puis ajouter **HTTP > Make a request** : POST, URL indiquée ci-dessus, corps
`Raw` en `application/json`, avec `X-Muziki-Webhook-Secret`. Mapper les valeurs
du message Gmail dans les champs JSON suivants :

| JSON | Donnée Gmail |
| --- | --- |
| `to` ou `deliveredTo` | adresse(s) destinataire(s), préférer Delivered-To si disponible |
| `from` | adresse From |
| `subject` | sujet |
| `bodyText` | corps texte ; utiliser `html` si seul le HTML est disponible |
| `messageId` | identifiant Gmail stable |
| `receivedAt` | date de réception au format ISO 8601 |

Utiliser le constructeur JSON de Make pour échapper les caractères. Les noms
des champs et la disponibilité de Delivered-To dépendent du module Gmail :
contrôler un bundle d'essai et le filtre avant d'activer le scénario. La
réponse doit être 201 à la première livraison et 200 avec `duplicate: true`
au rejeu. Le webhook répond 400 hors périmètre et 401 sans secret.

Ce test crée **un ticket réel** sur l'environnement ciblé. Utiliser de
préférence une base de test. Renseigner le secret uniquement dans la session
PowerShell locale, jamais dans l'historique partagé :

```powershell
$base = 'http://127.0.0.1:8000' # Ou https://muziki-api-k69m.onrender.com
$secret = Read-Host 'Secret webhook' -AsSecureString
$bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secret)
try {
  $token = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr)
  $url = "$base/api/super-admin/inbound-mail"
  $payload = @{
    deliveredTo = 'langevincom+support@gmail.com'
    from = 'recette@example.org'
    subject = 'Test du relais'
    bodyText = 'Message de recette'
    messageId = "recette-$([guid]::NewGuid())"
    receivedAt = (Get-Date).ToUniversalTime().ToString('o')
  }
  function Invoke-Relay($data, $headers) {
    try {
      $r = Invoke-WebRequest -UseBasicParsing -Uri $url -Method Post `
        -ContentType 'application/json' -Headers $headers `
        -Body (ConvertTo-Json $data -Compress) -ErrorAction Stop
      return "$($r.StatusCode) $($r.Content)"
    } catch {
      if ($_.Exception.Response) { return [int]$_.Exception.Response.StatusCode }
      throw
    }
  }
  Write-Host "Sans secret (attendu 401) : $(Invoke-Relay $payload @{})"
  $headers = @{ 'X-Muziki-Webhook-Secret' = $token }
  $outside = $payload.Clone(); $outside.deliveredTo = 'hors-perimetre@example.org'
  Write-Host "Hors périmètre (attendu 400) : $(Invoke-Relay $outside $headers)"
  Write-Host "Création (attendu 201) : $(Invoke-Relay $payload $headers)"
  Write-Host "Rejeu (attendu 200 duplicate true) : $(Invoke-Relay $payload $headers)"
} finally {
  [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)
  Remove-Variable token -ErrorAction SilentlyContinue
}
```

Vérifier ensuite le statut `draft` dans la console Super-Admin ; le webhook ne
retourne pas le contenu du ticket. Les essais locaux exigent une API démarrée
avec PostgreSQL et les variables ci-dessus.
