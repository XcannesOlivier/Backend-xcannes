# 📊 Bank Statement Feature

> **Status:** ACTIVE  
> **Last Reviewed:** 2026-01-01  
> **Note:** une partie des données est encore en démo côté UI (transactions mock).

## Vue d'ensemble

Système de relevés bancaires intégré au Wallet Dashboard, permettant aux utilisateurs de consulter leurs transactions de manière professionnelle et détaillée.

## Composants

### 1. GlobalStatement.jsx
**Relevé global de portefeuille** - Vue consolidée de toutes les devises

**Fonctionnalités :**
- 📈 Vue d'ensemble du portfolio complet
- 💰 Total en USD équivalent
- 📊 Répartition par catégories (Stablecoins, Crypto, Exchange Rates)
- 🔄 Tri par solde ou par nom
- 📋 Liste détaillée de tous les assets
- 🎯 Navigation rapide vers le relevé d'une devise spécifique
- 📄 Export PDF/CSV (à implémenter)
- 🖨️ Fonction d'impression

**Stats affichées :**
- Total Portfolio (≈USD)
- Total Stablecoins
- Total Crypto Assets  
- Nombre de Exchange Rates

### 2. CurrencyStatement.jsx
**Relevé bancaire par devise** - Détail d'une devise spécifique

**Fonctionnalités :**
- 💵 Solde d'ouverture et de clôture
- ➕ Total des crédits (entrées)
- ➖ Total des débits (sorties)
- 📊 Variation en pourcentage
- 🗓️ Historique complet des transactions
- 🔍 Filtres : All / Credits / Debits
- 📝 Description détaillée de chaque transaction
- 👤 Adresse de la contrepartie
- 💱 Icônes par type (Send, Receive, Exchange, Buy, Sell)
- 📄 Export PDF/CSV (à implémenter)
- 🖨️ Fonction d'impression

**Types de transactions :**
- ↗ Send (Envoi)
- ↙ Receive (Réception)
- ⇄ Exchange (Échange)
- \+ Buy (Achat)
- − Sell (Vente)

## Intégration dans WalletDashboard

### Boutons d'accès

1. **Bouton Global Statement**
   - Position : Sous le solde total principal
   - Label : "📊 View Portfolio Statement"
   - Action : Ouvre la vue consolidée de toutes les devises

2. **Boutons par devise**
   - Position : À droite de chaque ligne de devise
   - Icône : 📊
   - Action : Ouvre le relevé détaillé de cette devise

### États React

```javascript
const [showGlobalStatement, setShowGlobalStatement] = useState(false);
const [showCurrencyStatement, setShowCurrencyStatement] = useState(false);
const [selectedStatementToken, setSelectedStatementToken] = useState(null);
```

## Design

### Style bancaire professionnel
- 🎨 Dégradés subtils (from-xcannes-green/20 to-emerald-500/20)
- 🔲 Cards avec bordures et ombres
- 📊 Couleurs codées par type :
  - Bleu : Solde d'ouverture
  - Vert : Crédits / Positif
  - Rouge : Débits / Négatif
  - Xcannes Green : Solde de clôture
- 🔤 Police monospace pour les montants
- 📱 Responsive design
- ⚡ Animations et transitions fluides

### Footer professionnel
- Watermark : "XCANNES LEDGER - Blockchain Statement"
- Timestamp de génération
- Boutons d'export stylisés

## Données

### Format des transactions

```javascript
{
  date: "2025-12-28",              // Date ISO
  description: "Receive from...",  // Description
  category: "receive",             // send|receive|exchange|buy|sell
  type: "credit",                  // credit|debit
  amount: "250.00",                // Montant
  counterparty: "rPa...",          // Adresse XRPL
  runningBalance: 5300             // Solde cumulé
}
```

### Intégration API (À implémenter)

Les transactions actuelles sont en mode demo. Pour l'intégration complète :

1. Créer endpoint API : `GET /wallet/transactions/:currency`
2. Récupérer l'historique depuis XRPL
3. Parser les transactions XRPL en format statement
4. Calculer les running balances
5. Catégoriser automatiquement les transactions

## Améliorations futures

### V1 (Actuel - Demo)
- [x] Interface complète
- [x] Relevé global
- [x] Relevé par devise
- [x] Filtres de transactions
- [x] Design professionnel
- [x] Boutons d'export (UI seulement)

### V2 (À venir)
- [ ] Vraies transactions depuis XRPL
- [ ] Export PDF fonctionnel
- [ ] Export CSV fonctionnel
- [ ] Graphiques d'évolution du solde
- [ ] Recherche de transactions
- [ ] Filtres par date
- [ ] Pagination des transactions
- [ ] Notes personnelles sur transactions

### V3 (Avancé)
- [ ] Catégorisation automatique intelligente
- [ ] Tags personnalisés
- [ ] Budgets et alertes
- [ ] Statistiques avancées
- [ ] Comparaison période à période
- [ ] Prédictions de solde
- [ ] Export multi-formats (XLS, ODS, QIF)
- [ ] Impression personnalisée

## Utilisation

```jsx
// Relevé global
<GlobalStatement
  tokens={augmentedTokens}
  walletAddress={effectiveWallet}
  period="December 2025"
  onClose={() => setShowGlobalStatement(false)}
  onViewCurrency={(token) => {
    setSelectedStatementToken(token);
    setShowCurrencyStatement(true);
  }}
/>

// Relevé par devise
<CurrencyStatement
  currency="EUR"
  balance={5300}
  issuer="Trustline"
  walletAddress={effectiveWallet}
  transactions={transactionsArray}
  period="December 2025"
  onClose={() => setShowCurrencyStatement(false)}
/>
```

## Screenshots

(À ajouter)

## Notes techniques

- **Framework** : React + Next.js
- **Styling** : Tailwind CSS
- **Animations** : Transitions CSS natives
- **Format montants** : Intl.NumberFormat
- **Format dates** : Intl.DateTimeFormat
- **Modal** : Portal avec backdrop blur

## Auteur

XCANNES Development Team
Date : December 28, 2025
