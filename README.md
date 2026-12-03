# Projet-Muziki
Application associative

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

## Inscription et e-mails transactionnels

L'API utilise Node.js 20 ou plus. Configurer `MUZIKI_PUBLIC_APP_URL` avec l'URL
HTTPS du frontend et, sur l'API uniquement, `MUZIKI_SMTP_HOST`
(`smtp-relay.brevo.com`), `MUZIKI_SMTP_PORT` (587 avec STARTTLS ou 465 avec
TLS), `MUZIKI_SMTP_USER`, `MUZIKI_SMTP_PASSWORD` (clé SMTP Brevo, pas clé API)
et `MUZIKI_MAIL_FROM` (par défaut `langevincom+relation@gmail.com`). Ne jamais
placer les identifiants dans le dépôt ou le frontend. Activer l'envoi
transactionnel et vérifier l'expéditeur dans Brevo avant utilisation ; aucun
accès direct de l'application à la boîte Gmail n'est requis.

Brevo peut remplacer l'adresse d'expédition des domaines gratuits tels que
gmail.com pour assurer la délivrabilité ; un domaine personnel authentifié
est recommandé pour conserver une adresse d'expédition maîtrisée
([documentation Brevo](https://help.brevo.com/hc/en-us/articles/14925263522578-Comply-with-Gmail-Yahoo-and-Microsoft-s-requirements-for-email-senders)).

Un compte reste en attente jusqu'à confirmation du lien envoyé par e-mail,
valable 24 heures et utilisable une fois. Le lien ouvre une page de confirmation
du mot de passe, sans activer le compte lors de la simple ouverture par un filtre
de messagerie. En cas d'expiration, d'oubli du mot de passe ou d'erreur
d'envoi, refaire l'inscription avec le même e-mail pour recevoir un nouveau lien :
cela invalide le précédent et remplace le mot de passe du compte en attente.
Après activation, l'option payante ouvre Stripe ; en cas d'échec,
le paiement reste accessible dans Paramètres. Aucun paiement n'est confirmé
avant le webhook Stripe. Les informations associatives sont à compléter dans
Paramètres après connexion.

La migration `007_email_verification.sql` conserve les comptes existants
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
