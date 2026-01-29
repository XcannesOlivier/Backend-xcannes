# Todolist

- [x] Definir et implementer l update de lastLedgerIndex/lastTxHash par ligne + tests de replay
- [x] Centraliser les schemas de memos (versionnes) et la validation cote creation + parsing
- [x] Tests de validation des schemas de memos
- [x] Ajouter des tests pour origin=manual|spread et pour conversion sans amountRlusdGross
- [x] Securiser l encodage/decodage memo (hex + JSON) avec gestion d erreurs et metriques
- [ ] Implementer ou clarifier since/until, maxPages et une strategie cache/snapshot du replay
- [x] Ajouter un ancrage de solde par ligne (`allocatedRlusdAfter`) + replay full si ancrage manquant
- [x] Modale ajustement RLUSD auto + repartition par lignes + memo allocation_adjust (fee RLUSD)
- [x] Releve RLUSD: bouton "Ajuster maintenant" + auto ouverture si deficit
- [x] Releve devise: inclure les ajustements allocation_adjust dans les transactions
- [ ] Aligner clairement amountRlusd vs displayAmount/displayCurrencyCode dans l API/UI et referencer le glossaire
- [x] Mouvement RLUSD `PAYMENT_IN_PENDING` + metadata pour ligne inactive
- [x] Tests: payreq recu apres suppression de la ligne => pending (pas d allocation)
- [x] Tests: `PAYMENT_IN_PENDING` dans le releve RLUSD uniquement
- [x] Suppression UI pending (activation/credit) + endpoint `/wallet/pending-allocations`
- [x] Limiter l historique on-chain a 13 mois (since par defaut) pour `/wallet/statement`, `/wallet/xrpl/payments` et `/wallet/label`
- [x] MoonPay: tag buy XRPL (589 XRP, 590 RLUSD) + memo sell (devise/montant) + detection replay (buy par tag, sell par memo)
- [x] UI: afficher "MoonPay buy/sell" dans l onglet XRPL + montant; releve devise utilise montant/solde avec solde calcule sur buy uniquement (stop sur sell)
