# Todolist

- [x] Definir et implementer l update de lastLedgerIndex/lastTxHash par ligne + tests de replay
- [x] Centraliser les schemas de memos (versionnes) et la validation cote creation + parsing
- [x] Tests de validation des schemas de memos
- [ ] Ajouter des tests pour origin=manual|spread et pour conversion sans amountRlusdGross
- [ ] Securiser l encodage/decodage memo (hex + JSON) avec gestion d erreurs et metriques
- [ ] Implementer ou clarifier since/until, maxPages et une strategie cache/snapshot du replay
- [ ] Aligner clairement amountRlusd vs displayAmount/displayCurrencyCode dans l API/UI et referencer le glossaire
- [x] Mouvement RLUSD `PAYMENT_IN_PENDING` + metadata pour ligne inactive
- [x] Tests: payreq recu apres suppression de la ligne => pending (pas d allocation)
- [x] Tests: `PAYMENT_IN_PENDING` dans le releve RLUSD uniquement
- [x] Suppression UI pending (activation/credit) + endpoint `/wallet/pending-allocations`
