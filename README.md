# Projet-Muziki
Application associative

## Paramètres de l'association

Les paramètres et les comptes du bureau sont enregistrés par association dans
PostgreSQL. La migration `004_association_settings.sql` est exécutée au démarrage
de l'API. Une session API Président est nécessaire pour les consulter, les
modifier ou exporter les données serveur en CSV. Les mots de passe ne sont pas
renvoyés ; leur modification invalide les sessions utilisant l'ancien mot de
passe. Les anciens paramètres et données locaux ne sont pas migrés automatiquement.

Le paiement nécessite la configuration Stripe et le webhook serveur ; l'état
affiché provient de la base après traitement des événements Stripe. L'export CSV
couvre les données enregistrées en base, pas les données historiques du navigateur.
