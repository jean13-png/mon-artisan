# Recharge du quota artisan

Les artisans commencent avec 10 prestations. Une prestation est consommée lors de la validation client. À quota nul, l’artisan disparaît des recherches jusqu’à une recharge de 1 000 FCFA, qui rétablit 10 prestations.

## Configuration Firebase

Le dépôt utilise maintenant Firebase Functions v2 pour créer et vérifier les transactions FedaPay côté serveur. Associer d’abord le projet Firebase avec `firebase use --add`, puis configurer la clé secrète :

```bash
firebase functions:secrets:set FEDAPAY_SECRET_KEY
```

Le bac à sable est utilisé par défaut. Pour changer d’environnement, définir `FEDAPAY_BASE_URL` dans la configuration des paramètres Functions, par exemple `https://api.fedapay.com/v1` pour la production.

Déployer les fonctions et les règles avec :

```bash
firebase deploy --only functions,firestore:rules
```

Les fonctions `createQuotaRecharge` et `confirmQuotaRecharge` vérifient le montant, la devise, le propriétaire et les métadonnées FedaPay. Le client ne peut pas lire ou modifier les écritures de recharge.