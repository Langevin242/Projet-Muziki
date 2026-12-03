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

## Relais Make et console Super-Admin

L'application ne se connecte pas à Gmail et n'envoie aucun e-mail. Le routage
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
