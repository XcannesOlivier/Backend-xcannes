Parcours connexion (simple)
1) Tu cliques sur "Connect wallet" (le bouton XummConnectButton).
2) Le bouton appelle `connect()` (dans XummContext).
3) `connect()` envoie une requete HTTP au serveur API sur `/xumm/connect`.
4) Le serveur API cree la demande XUMM et renvoie un QR code + un lien.
5) Le site affiche le QR code (desktop) ou ouvre XUMM (mobile).
6) Quand l utilisateur valide dans XUMM, le site verifie (via /xumm/check) et recupere l adresse du wallet.
7) Ensuite le site ouvre une session cote serveur (token de session) pour les actions suivantes.
7b) En arriere-plan, le site lance un rebuild complet du releve (full replay) et le met en cache localStorage pour accelerer les ecrans.
8) Si tu signes sur mobile, XUMM ouvre le lien de retour sur le telephone, donc le wallet peut se connecter aussi sur mobile (normal aujourd hui). Pour eviter ca plus tard: ne pas envoyer de return_url pour les connexions lancees depuis desktop, ou ignorer le ticket sur mobile.
9) Activation XRP (etat actuel): si le wallet n est pas active, un message d activation est affiche dans la ligne XRP ("reserve minimale de 1 XRP" + bouton Activer), et certaines actions sont bloquees (ex: lignes de devises). Souhait: bloquer tout sauf le modal achat/vente fiat tant que le wallet n est pas active.
10) Nom du wallet obligatoire: deja en place, si aucun nom n est trouve, le site force l edition du nom et bloque les actions. Regle: 2 mots max, 6 lettres max par mot, lettres uniquement (pas de chiffres ni caracteres speciaux). A faire: bloquer absolument tout (sauf achat/vente fiat) tant que le nom n est pas defini. Exemple de memo envoye lors du nommage: { xcannes: "wallet_label", schema: "xcannes-wallet-label-v1", v: 1, label: "MON WALLET" }.
11) Activation ligne de compte (detail): l utilisateur ouvre "Currency lines", choisit une devise, puis clique "Activer". Le site verifie que le wallet est active et que la trustline RLUSD existe. Ensuite il prepare un paiement de 1 RLUSD vers le wallet XCANNES avec un memo "currency_line / activate". L utilisateur signe dans XUMM. Le serveur verifie la signature et la transaction, puis cree la ligne. Le site recharge et affiche la ligne active. (Le memo sert de preuve on-chain.) Exemple de memo: { xcannes: "currency_line", schema: "xcannes-currency-line-v1", v: 1, action: "activate", currencyCode: "EUR" }.
12) Suppression ligne de compte (detail): l utilisateur clique "Supprimer" sur une ligne. Si la ligne n est pas a zero, la suppression est refusee. Le site demande confirmation, puis prepare un paiement de 1 RLUSD vers le wallet XCANNES avec un memo "currency_line / delete". L utilisateur signe dans XUMM. Le serveur verifie la signature et la transaction, puis marque la ligne supprimee. Le site recharge et la ligne disparait. (Le memo sert de preuve on-chain.) Exemple de memo: { xcannes: "currency_line", schema: "xcannes-currency-line-v1", v: 1, action: "delete", currencyCode: "EUR" }.
Note: les schemas/version des memos sont centralises dans `utils/xcannesMemoSchemas.js`
(builders front dans `Xcannes-/src/utils/xrplMemo.js`) pour eviter les hardcodes.
13) Activation trustline XRPL (RLUSD, XCS, autres): si une trustline manque, l utilisateur clique "Activer". Le site demande confirmation puis prepare une transaction XRPL "TrustSet" (currency + issuer). L utilisateur signe dans XUMM. Apres signature, le site rafraichit le solde et la trustline apparait. (Si l issuer n est pas connu dans la config, on bloque.)
14) Mode sans DB (100% on-chain): voir `docs/moteur_onchain_memos_replay.md`.



Note: aujourd hui, si le nom manque, les boutons Send/Receive/Convert/Buy-Sell sont bloques. A modifier: garder Buy-Sell (achat/vente fiat) accessible, et bloquer le reste.
Note: MoonPay buy ajoute un DestinationTag (589 pour XRP, 590 pour RLUSD); MoonPay sell ajoute un memo moonpay avec devise/montant.
Note: la CSP est ajoutee en mode report-only pour l instant. On l activera plus tard en mode bloquant.
Note: si on passe au WebSocket XUMM, la CSP doit autoriser les WebSocket (connect-src wss:/ws:).
Note: on prevoit de passer a WebSocket XUMM pour eviter le polling trop frequent sur /xumm/check.


Parcours conversion (allocation RLUSD)
1) L utilisateur ouvre "Convert", choisit 2 devises et saisit un montant.
2) L app calcule le taux et les frais, puis affiche un resume.
3) L utilisateur signe une seule fois dans XUMM (paiement des frais en RLUSD).
4) Le backend applique la conversion interne: on retire sur la devise source, on ajoute sur la devise cible.
5) L ecran se rafraichit avec les nouveaux soldes.
Note: la conversion est interne; sur XRPL on ne voit que le paiement des frais, le memo sert de preuve.
Note: pour XRP/XCS <-> RLUSD, on passe par le DEX (`/dex/orders/preview` -> `/dex/orders` -> `/dex/orders/confirm`).
Note: pour les conversions entre actifs XRPL (XRP, RLUSD, XCS), pas de spread (hors frais XRPL).
Si un memo conversion est emis, amountRlusdGross et amountBase/fxRate peuvent etre omis; hors XRPL, au moins l un des deux est requis.
Exemple format memo XRPL (JSON avant encodage hex): { xcannes: "conversion", schema: "xcannes-convert-v1", v: 1, base: "EUR", quote: "USD", amountBase: 100, amountQuote: 108.5, amountRlusd: 108.5, amountRlusdGross: 110, fxRate: 1.1, fxSource: "PYTH", spreadRlusd: 1.5, spreadTier: "A" }.

Parcours deconnexion (simple)
1) L utilisateur clique sur "Deconnecter".
2) Le site appelle `disconnect()` (XummContext).
3) `disconnect()` envoie `POST /wallet/session/disconnect` avec l adresse + le token.
4) Le serveur ferme la session.
5) Le site efface le wallet et le token du navigateur.
Note: le cache localStorage des releves est conserve tant que l utilisateur ne le vide pas manuellement.
Note: plus tard, on prevoit aussi une fermeture automatique cote UI quand la session backend expire.
