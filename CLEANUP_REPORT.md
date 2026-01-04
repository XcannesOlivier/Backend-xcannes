## Nettoyage / rangement (audit rapide)

### Frontend `Xcannes-` (Next.js)

Analyse via graphe d’imports (Madge). Attention: les fichiers `pages/*` et `pages/api/*` apparaissent “orphans” mais restent des *entrypoints* Next.js (donc à garder).

**Fichiers supprimés car non importés nulle part dans le code:**
- `Xcannes-/components/ChartFooter.jsx` (re-export non utilisé)
- `Xcannes-/components/FxPairSelector.jsx` (re-export non utilisé)
- `Xcannes-/components/componentsGlobal/KYCStatusBadge.jsx`
- `Xcannes-/components/componentsGlobal/SetupPanel.jsx`
- `Xcannes-/components/componentsGlobal/WSStatus.jsx`
- `Xcannes-/components/componentsGlobal/WalletDashboardOverlays.jsx`
- `Xcannes-/components/componentsGlobal/MoonPayKYCModal.jsx`
- `Xcannes-/components/componentsGlobal/hooks/useFxCurrencies.js`
- `Xcannes-/components/dex/WalletSummary.jsx`
- `Xcannes-/components/dex/hooks/useExternalPriceWS.js`
- `Xcannes-/components/home/BuyXCSSection.jsx`
- `Xcannes-/components/home/FAQSection.jsx`
- `Xcannes-/components/home/RoadmapDistributionSection.jsx`
- `Xcannes-/components/home/TokenomicsSimplified.jsx`
- `Xcannes-/components/home/TrustlineBlock.jsx`

**Dépendances supprimées car non utilisées (aucun import trouvé dans `Xcannes-`):**
- `aos`, `axios`, `mongodb`, `recharts`, `xrpl`

Commandes utiles:
- `cd Xcannes- && npx --yes madge@6.1.0 --extensions js,jsx --orphans pages components`
- `cd Xcannes- && npm run lint`
- `cd Xcannes- && npm run build`

### Backend (repo racine)

**Changement:**
- Ajout de `.tmp/` dans `.gitignore` (artefacts locaux de dev/runtime).

**Dépendances possiblement inutilisées (à confirmer avant suppression):**
- `nodemon` (devDependency)

Commandes utiles:
- `npx --yes depcheck@1.4.7`
- `npx --yes madge@6.1.0 --extensions js --orphans services utils`
