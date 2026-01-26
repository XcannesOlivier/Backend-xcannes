# Decisions figees (a date)

Ces points sont consideres comme fixes. Si un point est faux, on le corrige ici.

- Produit non custodial; utilisateur garde le controle total.
- XRPL est le ledger de reference pour les soldes.
- Signatures via Xumm/Xaman pour toute action critique.
- RLUSD est la reference de valeur; les devises locales representent des allocations RLUSD.
- Conversions internes + frais via spread; details visibles avant validation.
- Nom du wallet et gestion des lignes de compte via transactions 1 RLUSD avec memo; la derniere transaction fait foi.
- Sources de prix: Pyth prioritaire, Fawaz en secours.
- Stack backend Node + PM2; base de donnees MongoDB; cache Redis.
- Frontend en Next.js; service MoonPay separe.
