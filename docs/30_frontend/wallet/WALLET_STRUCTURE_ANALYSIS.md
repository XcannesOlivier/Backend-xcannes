# 📊 Analyse complète : Structure du Wallet XCANNES sur tous les écrans

> **Status:** OUTDATED  
> **Last Reviewed:** 2026-01-01  
> **Superseded By:** `docs/00_product/READMEULTIME.md`

**Date :** 30 décembre 2025  
**Analyse des composants Wallet** 

---

## 🗂️ **Architecture globale**

### **Composants principaux**

```
📁 Wallet System
├── 📄 /pages/wallet.jsx (Page wallet complète)
├── 📄 /pages/dex.jsx (Page DEX avec wallet en sidebar)
├── 📄 /components/componentsGlobal/WalletDashboard.jsx (Composant principal)
├── 📄 /components/dex/DexSidebar.jsx (Wrapper pour le wallet dans DEX)
└── 📄 /components/componentsGlobal/
    ├── CurrencyStatement.jsx (Relevé par devise)
    ├── GlobalStatement.jsx (Relevé global portfolio)
    ├── WalletCurrencySelector.jsx (Sélecteur de devises)
    ├── MoonPayBuyModal.jsx (Achat crypto)
    ├── MoonPaySellModal.jsx (Vente crypto)
    ├── MoonPayKYCModal.jsx (KYC MoonPay)
    ├── KYCStatusBadge.jsx (Statut KYC)
    ├── TokenAmountInput.jsx (Input montant)
    └── QRScanner.jsx (Scanner QR)
```

---

## 📱 **Modes d'affichage du Wallet**

### **1. Page Wallet complète (`/wallet`)**

**Fichier :** `/pages/wallet.jsx`

```jsx
<WalletDashboard preview={!isConnected} isFullPage={true} />
```

#### **Structure :**
```
┌─────────────────────────────────────┐
│ ┌───────────────────────────────┐   │
│ │  Header + SEO                 │   │
│ └───────────────────────────────┘   │
│                                     │
│ ┌───────────────────────────────┐   │
│ │  Container max-w-5xl          │   │
│ │  ┌─────────────────────────┐  │   │
│ │  │  Panel border rounded   │  │   │
│ │  │  ┌───────────────────┐  │  │   │
│ │  │  │ WalletDashboard   │  │  │   │
│ │  │  │ isFullPage={true} │  │  │   │
│ │  │  └───────────────────┘  │  │   │
│ │  └─────────────────────────┘  │   │
│ └───────────────────────────────┘   │
└─────────────────────────────────────┘
```

#### **Caractéristiques :**
- ✅ **Hauteur maximale étendue** : `max-h-80 md:max-h-[650px]`
- ✅ **Liste complète des devises**
- ✅ **Pas de bouton "Open full wallet"** (déjà en mode complet)
- ✅ **Padding responsive** : `px-4 md:px-6 py-4 md:py-6`

---

### **2. Wallet résumé dans DEX (`/dex`)**

**Fichier :** `/pages/dex.jsx` → `/components/dex/DexSidebar.jsx`

```jsx
// DexSidebar.jsx
<WalletDashboard preview={!isConnected} />
// isFullPage = false (par défaut)
```

#### **Structure :**
```
┌──────────────────────────────────────────┐
│  DEX Page Grid Layout                    │
│  ┌─────────────┬──────────┬───────────┐  │
│  │             │          │ Sidebar   │  │
│  │  Orderbook  │  Chart   │ (wallet)  │  │
│  │             │          │           │  │
│  │             │          │ ┌───────┐ │  │
│  │             │          │ │Wallet │ │  │
│  │             │          │ │Resume │ │  │
│  │             │          │ │       │ │  │
│  │             │          │ └───────┘ │  │
│  └─────────────┴──────────┴───────────┘  │
└──────────────────────────────────────────┘
```

#### **Caractéristiques :**
- ✅ **Hauteur réduite** : `max-h-52 md:max-h-[420px]`
- ✅ **Liste limitée** : 3-4 premières devises visibles
- ✅ **Bouton "Open full wallet"** en bas sur mobile si > 3 devises
- ✅ **Sticky dans sidebar** : `xl:sticky xl:top-32 xl:h-[calc(100vh-8rem)]`
- ✅ **Overflow auto** : scroll dans le conteneur

---

## 📐 **Breakpoints responsive**

### **Structure du WalletDashboard**

```jsx
// Ligne 1142 - Liste des tokens
<div className={`p-3 overflow-y-auto overscroll-contain ${
  isFullPage 
    ? 'max-h-80 md:max-h-[650px]'    // Mode page complète
    : 'max-h-52 md:max-h-[420px]'    // Mode résumé (DEX)
}`}>
```

### **Breakpoints Tailwind**

| Breakpoint | Taille | Wallet Page | Wallet Résumé (DEX) |
|------------|--------|-------------|---------------------|
| `xs` | < 640px | 20rem (320px) | 13rem (208px) |
| `md` | ≥ 768px | 40.625rem (650px) | 26.25rem (420px) |
| `lg` | ≥ 1024px | 40.625rem (650px) | 26.25rem (420px) |
| `xl` | ≥ 1280px | 40.625rem (650px) | 26.25rem (420px) + sticky |

---

## 🎯 **Problèmes identifiés sur mobile**

### **1. Wallet résumé (DEX sidebar)**

#### **Symptômes :**
- ❌ Sur smartphone (< 768px), le wallet est trop petit
- ❌ Seulement 2-3 devises visibles sans scroll
- ❌ Scroll peu intuitif dans un conteneur sticky
- ❌ `max-h-52` (208px) insuffisant pour une expérience confortable

#### **Causes techniques :**
```jsx
// Hauteur mobile trop restrictive
className="max-h-52 md:max-h-[420px]"  // 208px sur mobile
```

---

### **2. Modales Statement**

#### **✅ CORRIGÉ** (voir `WALLET_STATEMENT_MOBILE_FIX.md`)

**Avant :**
- ❌ Double scroll imbriqué
- ❌ Contenu "enfermé" dans une structure
- ❌ Relevés partiellement visibles

**Après :**
- ✅ Architecture Flexbox propre
- ✅ Un seul niveau de scroll
- ✅ Tout le contenu accessible

---

## 🔧 **Recommandations d'amélioration**

### **Option 1 : Augmenter la hauteur minimale sur mobile (DEX)**

```jsx
// Proposition ligne 1142
<div className={`p-3 overflow-y-auto overscroll-contain ${
  isFullPage 
    ? 'max-h-80 md:max-h-[650px]'
    : 'max-h-72 md:max-h-[420px]'    // 288px au lieu de 208px
}`}>
```

**Bénéfices :**
- ✅ Plus d'espace pour voir les devises (4-5 au lieu de 2-3)
- ✅ Meilleure expérience mobile
- ✅ Reste compact pour ne pas gêner le chart

---

### **Option 2 : Mode plein écran sur mobile (DEX)**

```jsx
// Sur mobile, afficher le wallet en modal plein écran
{isMobile && walletOpen && (
  <div className="fixed inset-0 z-50 bg-elevated">
    <WalletDashboard preview={!isConnected} isFullPage={true} />
  </div>
)}
```

**Bénéfices :**
- ✅ Expérience optimale sur mobile
- ✅ Pas de compromis sur la taille
- ✅ Navigation claire entre chart et wallet

---

### **Option 3 : Tabs pour optimiser l'espace (DEX)**

```jsx
// Onglets Chart / Wallet / Orderbook sur mobile
<Tabs>
  <Tab label="Chart">...</Tab>
  <Tab label="Wallet">
    <WalletDashboard isFullPage={true} />
  </Tab>
  <Tab label="Orders">...</Tab>
</Tabs>
```

**Bénéfices :**
- ✅ Chaque section en plein écran
- ✅ Navigation intuitive
- ✅ Pas de scroll imbriqué

---

## 📊 **Comparaison des structures**

| Critère | Wallet Page | Wallet DEX | CurrencyStatement | GlobalStatement |
|---------|-------------|------------|-------------------|-----------------|
| **Conteneur** | `max-w-5xl` | Sidebar col | Full screen modal | Full screen modal |
| **Hauteur mobile** | `max-h-80` (320px) | `max-h-52` (208px) | `flex-1` (flexible) | `flex-1` (flexible) |
| **Hauteur desktop** | `max-h-[650px]` | `max-h-[420px]` | `flex-1` (flexible) | `flex-1` (flexible) |
| **Scroll** | Overflow auto | Overflow auto | Flexbox 1 niveau | Flexbox 1 niveau |
| **Sticky header** | Non | Oui (xl:) | Non (flex-shrink-0) | Non (flex-shrink-0) |
| **Bouton "View all"** | Non | Oui (si > 3) | N/A | N/A |

---

## 🎨 **Classes CSS critiques**

### **Container principal**
```css
/* Page wallet complète */
.panel-surface {
  border: 1px solid rgba(255,255,255,0.1);
  border-radius: 0.75rem;
  background: var(--elevated);
}

/* DEX sidebar */
.xl\:sticky { position: sticky; }
.xl\:top-32 { top: 8rem; }
.xl\:h-\[calc\(100vh-8rem\)\] { height: calc(100vh - 8rem); }
```

### **Liste des tokens**
```css
/* Mobile */
.max-h-52 { max-height: 13rem; } /* 208px - DEX */
.max-h-80 { max-height: 20rem; } /* 320px - Page */

/* Desktop (md:) */
.md\:max-h-\[420px\] { max-height: 420px; } /* DEX */
.md\:max-h-\[650px\] { max-height: 650px; } /* Page */
```

### **Modales**
```css
/* Structure Flexbox (après correction) */
.flex.flex-col.overflow-hidden {
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.flex-shrink-0 { flex-shrink: 0; } /* Header fixe */
.flex-1 { flex: 1 1 0%; } /* Contenu scrollable */
.overflow-y-auto { overflow-y: auto; }
```

---

## 🚀 **Actions recommandées**

### **Priorité 1 : Immédiat**
1. ✅ **FAIT** : Corriger les modales Statement (CurrencyStatement, GlobalStatement)
2. ⚠️ **À FAIRE** : Augmenter `max-h-52` → `max-h-72` sur mobile (DEX)

### **Priorité 2 : Court terme**
3. 🔄 **Considérer** : Modal plein écran pour wallet sur mobile (DEX)
4. 🔄 **Tester** : Tabs Chart/Wallet/Orders sur mobile

### **Priorité 3 : Long terme**
5. 📋 **Planifier** : Refonte complète UX mobile DEX
6. 📋 **Analyser** : Comportement utilisateur (analytics)

---

## 📝 **Résumé**

### **✅ Points forts**
- Architecture modulaire et réutilisable
- Responsive bien pensé (breakpoints cohérents)
- Modales Statement corrigées (flex propre)
- Preview mode pour démo sans connexion

### **⚠️ Points d'attention**
- Hauteur mobile trop restrictive en mode DEX (`max-h-52`)
- Scroll imbriqué à surveiller (modales corrigées ✅)
- Expérience mobile DEX à optimiser

### **🎯 Prochaine étape**
**Décider si on augmente la hauteur mobile du wallet DEX** :
- Option simple : `max-h-52` → `max-h-72` (+80px)
- Option avancée : Modal plein écran sur mobile

---

**Fichiers analysés :**
- `/pages/wallet.jsx`
- `/pages/dex.jsx`
- `/components/componentsGlobal/WalletDashboard.jsx`
- `/components/dex/DexSidebar.jsx`
- `/components/componentsGlobal/CurrencyStatement.jsx` ✅
- `/components/componentsGlobal/GlobalStatement.jsx` ✅
