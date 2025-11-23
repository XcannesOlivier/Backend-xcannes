# 📄 Pages Next.js

**Routes et pages de l'application frontend**

---

## 📍 Localisation

**Dossier** : `Xcannes-/pages/`  
**Framework** : Next.js 14 (Pages Router)  
**Nombre** : 9 pages principales + 3 API routes

---

## 🗺️ Structure des routes

```
pages/
├── _app.jsx                 🎯 Root component (providers, contexts)
├── _document.js             📜 HTML document (RTL, scripts)
├── index.jsx                🏠 Homepage (landing)
├── dex.jsx                  💹 DEX page (trading)
├── contact.jsx              📧 Contact form
├── disclaimer.jsx           ⚖️ Legal terms + LLC info
├── whitepaper.jsx           📘 Whitepaper XCS
├── success.js               ✅ Payment success (Stripe callback)
├── cancel.js                ❌ Payment cancelled
└── api/
    ├── contact.js           📨 Contact form handler
    ├── create-checkout-session.js  💳 Stripe checkout
    ├── stripe/              Stripe webhooks
    └── xumm/                XUMM webhooks
```

---

## 🎯 Pages Principales

### 1. **_app.jsx** - Root Component

**Rôle** : Point d'entrée, wrapping providers globaux.

**Code :**
```jsx
import { XummProvider } from "../context/XummContext";
import { XcannesWSProvider } from "../context/XcannesWSContext";
import { appWithTranslation } from "next-i18next";

function App({ Component, pageProps }) {
  return (
    <XummProvider>
      <XcannesWSProvider>
        <Component {...pageProps} />
      </XcannesWSProvider>
    </XummProvider>
  );
}

export default appWithTranslation(App, nextI18NextConfig);
```

**Fonctionnalités :**
- ✅ Wrapping XummProvider (wallet)
- ✅ Wrapping XcannesWSProvider (WebSocket)
- ✅ Intégration i18next (20+ langues)
- ✅ Styles globaux (globals.css, animations.css)

---

### 2. **_document.js** - HTML Document

**Rôle** : Customisation `<html>`, support RTL (arabe, ourdou).

**Code :**
```jsx
export default function Document(props) {
  const locale = props.__NEXT_DATA__.locale || "en";
  
  const rtlLocales = [
    "ar", "ar-AE", "ar-QA", "ar-KW", "ar-BH", "ar-OM", 
    "ar-YE", "ar-EG", "ar-SD", "ar-LB", "ar-SY", "ar-MA",
    "ar-DZ", "ar-TN", "ar-LY", "ar-MR", "ar-JO", "ar-PS", 
    "ar-IQ", "ur-PK",
  ];

  const isRTL = rtlLocales.includes(locale);
  const direction = isRTL ? "rtl" : "ltr";

  return (
    <Html lang={locale} dir={direction}>
      <Head>
        <script src="https://xumm.app/assets/cdn/xumm.min.js"></script>
      </Head>
      <body>
        <Main />
        <NextScript />
      </body>
    </Html>
  );
}
```

**Fonctionnalités :**
- ✅ Direction RTL pour 20 locales arabes + ourdou
- ✅ Chargement XUMM SDK (script CDN)
- ✅ Lang attribute dynamique

---

### 3. **index.jsx** - Homepage (Landing)

**Rôle** : Page d'accueil marketing avec hero, stats, sections.

**Sections :**
```jsx
<Header />

{/* Hero Section */}
<main className="hero">
  <h1>{t("hero_title")}</h1>
  <p>{t("hero_description_line1")}</p>
  
  {/* CTA Buttons */}
  <Link href="/dex">
    <button>{t("hero_cta_primary")}</button>
  </Link>
  
  {/* Stats Grid */}
  <div className="stats-grid">
    <StatCard value="0.05%" label="Spread" />
    <StatCard value="Real-Time" label="Price" />
    <StatCard value="3-5s" label="Settlement" />
  </div>
</main>

{/* Price Ticker - Full Width */}
<PriceTicker pairs={availablePairs} />

{/* Content Sections */}
<WhyXcannesSection />
<XummSecuritySection />
<TokenomicsSimplified />
<RoadmapDistributionSection />
<BuyXCSSection />
<TrustlineBlock />
<FAQSection />

<FooterPro />
```

**Data Fetching :**
```jsx
const [availablePairs, setAvailablePairs] = useState([
  "XRP/RLUSD", "XCS/XRP", "XCS/RLUSD" // Fallback
]);

useEffect(() => {
  const fetchPairs = async () => {
    const markets = await xcannesApi.getMarkets();
    const pairsList = markets.map(m => `${m.base}/${m.quote}`);
    setAvailablePairs(pairsList);
  };
  fetchPairs();
}, []);
```

**Fonctionnalités :**
- ✅ Hero section avec gradient text
- ✅ Grid stats corporate elegant
- ✅ Chargement dynamique paires (API)
- ✅ PriceTicker toutes paires
- ✅ 8 sections marketing
- ✅ i18next (20+ langues)

**SEO :**
```jsx
<SEOHead
  title="XCannes - Digital Asset Exchange on XRP Ledger"
  description="Trade XCS tokens instantly. Fast, secure, transparent blockchain exchange built on XRPL technology."
  canonical="/"
/>
```

**SSG :**
```jsx
export async function getStaticProps({ locale }) {
  return {
    props: {
      ...(await serverSideTranslations(locale, ["common"])),
    },
  };
}
```

---

### 4. **dex.jsx** - DEX Trading Page

**Rôle** : Page principale trading (chart + orderbook + panel).

**Layout :**
```jsx
<Header />
<PriceTicker pairs={pairs} fixed={true} />

<main>
  <h1>{t("dex_title")}</h1>
  
  {/* Chart Pleine Largeur */}
  <XrplCandleChartRaw
    pair={selectedPair}
    interval={interval}
    onPairChange={setSelectedPair}
    onIntervalChange={setInterval}
    availablePairs={pairs}
  />
  
  {/* Trading Panel */}
  <TradingPanel pair={selectedPair} />
  
  {/* Setup Panel (Trustline + Fiat) */}
  <SetupPanel />
  
  {/* Wallet Info */}
  {isConnected && (
    <p>{t("dex_wallet_connected")} {wallet}</p>
  )}
</main>

<FooterPro />
```

**State Management :**
```jsx
const [selectedPair, setSelectedPair] = useState("XRP/RLUSD");
const [interval, setInterval] = useState("1d");
const [availablePairs, setAvailablePairs] = useState(["XRP/RLUSD"]);
const { wallet, isConnected } = useXumm();
```

**Data Fetching :**
```jsx
useEffect(() => {
  const fetchPairs = async () => {
    const markets = await xcannesApi.getMarkets();
    const pairsList = markets.map(m => `${m.base}/${m.quote}`);
    setAvailablePairs(pairsList);
  };
  fetchPairs();
}, []);
```

**Fonctionnalités :**
- ✅ Chart dynamique SSR-free (dynamic import)
- ✅ Sélection paire + interval
- ✅ TradingPanel unifié (BUY/SELL)
- ✅ SetupPanel (Trustline + Fiat)
- ✅ PriceTicker fixed header
- ✅ Wallet connection status

**Optimisations :**
```jsx
// Chart sans SSR (lightweight)
const XrplCandleChartRaw = dynamic(
  () => import("../components/XrplCandleChartRaw"),
  {
    ssr: false,
    loading: () => <LoadingSpinner />
  }
);
```

---

### 5. **contact.jsx** - Contact Form

**Rôle** : Formulaire de contact avec reCAPTCHA.

**Layout :**
```jsx
<Header />

<main>
  {/* Header */}
  <h1>{t("contact_title")}</h1>
  
  {/* Grid 2 colonnes */}
  <div className="grid md:grid-cols-2">
    {/* Contact Info Cards */}
    <div>
      <InfoCard icon="📧" title="Email" value="xcannesdao@gmail.com" />
      <InfoCard icon="🌐" title="Website" value="xcannes.com" />
      <InfoCard icon="🏢" title="Company" value="XCANNES LLC (Delaware)" />
    </div>
    
    {/* Contact Form */}
    <form onSubmit={handleSubmit}>
      <input name="name" required />
      <input name="email" type="email" required />
      <textarea name="message" required />
      
      <ReCAPTCHA
        sitekey="VOTRE_CLE_RECAPTCHA_ICI"
        onChange={(token) => setCaptchaToken(token)}
      />
      
      <button disabled={!captchaToken}>
        {status === "loading" ? "Sending..." : "Send"}
      </button>
    </form>
  </div>
</main>

<FooterPro />
```

**Fonctionnalités :**
- ✅ Formulaire 3 champs (nom, email, message)
- ✅ reCAPTCHA v2 (dark theme)
- ✅ Status messages (success/error)
- ✅ Cards info company
- ✅ Back button (from=dex query param)

**Submit Handler :**
```jsx
const handleSubmit = async (e) => {
  e.preventDefault();
  setStatus("loading");

  const res = await fetch("/api/contact", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...form, captchaToken }),
  });

  if (res.ok) {
    setStatus("success");
    setForm({ name: "", email: "", message: "" });
  } else {
    setStatus("error");
  }
};
```

---

### 6. **disclaimer.jsx** - Legal Terms + LLC Info

**Rôle** : Informations légales XCANNES LLC + CGU.

**Structure :**
```jsx
<Header />

<main>
  {/* Header */}
  <h1>Legal Information & Compliance</h1>
  
  {/* Section 1: LLC Information */}
  <section>
    <h2>🏛️ Company Information</h2>
    
    <CompanyCard
      name="XCANNES LLC"
      state="Delaware"
      fileNumber="10157026"
      ein="38-4351623"
      incorporationDate="08 April 2025"
      registeredAgent="Harvard Business Services, Inc."
      address="16192 Coastal Highway, Lewes, DE 19958, USA"
    />
    
    <ComplianceStatement />
  </section>
  
  {/* Section 2: Terms & Disclaimer */}
  <section>
    <h2>📋 Terms of Use & Disclaimer</h2>
    
    <WarningBox />
    
    {sections.map(section => (
      <AccordionSection
        number={section.number}
        icon={section.icon}
        title={section.title}
        content={section.content}
      />
    ))}
  </section>
  
  {/* Contact Section */}
  <ContactBox />
</main>

<FooterPro />
```

**Sections CGU :**
1. ✅ Présentation et Acceptation
2. ✅ Nature du Token XCS
3. ✅ Accès au Site et Services
4. ✅ Sécurité et Responsabilité
5. ✅ Transactions et Échanges
6. ✅ Données Personnelles et Confidentialité
7. ✅ Réglementation et Conformité
8. ✅ Risques et Limitations
9. ✅ Modifications des CGU
10. ✅ Droit Applicable et Juridiction

**Fonctionnalités :**
- ✅ LLC info officielle (verifiable)
- ✅ Lien Delaware registry
- ✅ EIN document PDF
- ✅ 10 sections CGU détaillées
- ✅ Warnings boxes

---

### 7. **whitepaper.jsx** - Whitepaper XCS

**Rôle** : Livre blanc XCS (présentation projet).

**Structure :**
```jsx
<main>
  {/* Header */}
  <h1>📘 Livre Blanc Officiel - XCANNES (XCS)</h1>
  
  {/* Table of Contents */}
  <nav>
    <ul>
      <li><a href="#section1">1. XCANNES, une monnaie numérique dédiée</a></li>
      <li><a href="#section2">2. Pourquoi le XRP Ledger (XRPL) ?</a></li>
      <li><a href="#section3">3. Un jeton pour l'économie locale</a></li>
      <li><a href="#section4">4. Économie du jeton</a></li>
      <li><a href="#section5">5. Où acheter et stocker XCS</a></li>
      <li><a href="#section6">6. Sécurité et conformité</a></li>
      <li><a href="#section7">7. Feuille de route</a></li>
      <li><a href="#section8">8. Conclusion</a></li>
    </ul>
  </nav>
  
  {/* Sections */}
  <section id="section1">...</section>
  <section id="section2">...</section>
  {/* ... */}
  
  {/* Scroll to Top */}
  <button onClick={scrollToTop}>⬆️ Haut de page</button>
</main>
```

**Fonctionnalités :**
- ✅ 8 sections complètes
- ✅ Table of contents avec anchors
- ✅ Scroll to top button
- ✅ Navigation buttons (Home, DEX)

**Highlights :**
- Supply total : 2 006 400 XCS
- Blockchain : XRPL
- Issuer : rBxQY3dc4mJtcDA5UgmLvtKsdc7vmCGgxx
- Use case : Économie locale Cannes

---

### 8. **success.js** - Payment Success

**Rôle** : Page callback après paiement Stripe réussi.

**Layout :**
```jsx
<Header />

<main>
  {/* Success Icon */}
  <div className="icon-success">✅</div>
  <h1>{t("success_title")}</h1>
  
  {/* Transaction Status */}
  <StatusCard
    icon="✅"
    title={t("success_payment_title")}
    text={t("success_payment_text")}
  />
  
  {/* Wallet Connection */}
  {!isConnected && (
    <WalletRequiredCard>
      <XummConnectButton />
    </WalletRequiredCard>
  )}
  
  {isConnected && (
    <WalletConnectedCard wallet={wallet} />
  )}
  
  {/* Trustline Info */}
  <TrustlineCard>
    <button>Add Trustline</button>
  </TrustlineCard>
  
  {/* Next Steps */}
  <NextStepsCard steps={4} />
  
  {/* Action Buttons */}
  <div>
    <Link href="/">Home</Link>
    <Link href="/dex">Go to DEX</Link>
  </div>
</main>

<FooterPro />
```

**Fonctionnalités :**
- ✅ Confirmation paiement
- ✅ Check wallet connexion
- ✅ Bouton connect si non connecté
- ✅ Info trustline XCS
- ✅ Next steps (4 étapes)
- ✅ Navigation buttons

---

### 9. **cancel.js** - Payment Cancelled

**Rôle** : Page callback après paiement annulé.

**Layout :**
```jsx
<main>
  <div className="icon-warning">⚠️</div>
  <h1>Payment Cancelled</h1>
  
  <p>Your payment was cancelled. No charges were made.</p>
  
  {/* Info Box */}
  <InfoBox>
    <p>Want to try again?</p>
    <p>We accept Visa, Mastercard, Apple Pay.</p>
  </InfoBox>
  
  {/* Actions */}
  <Link href="/dex">Try Again</Link>
  <Link href="/">Return Home</Link>
  
  {/* Support */}
  <p>Questions? <a href="mailto:support@xcannes.com">Contact Support</a></p>
</main>
```

**Fonctionnalités :**
- ✅ Message annulation
- ✅ Aucun charge
- ✅ Retry button
- ✅ Support email

---

## 🔌 API Routes

### **pages/api/contact.js**

**Rôle** : Handler formulaire contact (email backend).

**Code :**
```jsx
export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const { name, email, message, captchaToken } = req.body;

  // Verify reCAPTCHA
  const captchaRes = await fetch(
    `https://www.google.com/recaptcha/api/siteverify`,
    {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: `secret=${process.env.RECAPTCHA_SECRET_KEY}&response=${captchaToken}`,
    }
  );

  const captchaData = await captchaRes.json();

  if (!captchaData.success) {
    return res.status(400).json({ error: "reCAPTCHA failed" });
  }

  // Send email (Nodemailer - OVH SMTP)
  await transporter.sendMail({
    from: '"XCannes Contact" <contact@xcannes.com>',
    to: "contact@xcannes.com",
    subject: `Nouveau message de ${name}`,
    text: `Nom: ${name}\nEmail: ${email}\n\nMessage:\n${message}`,
  });

  return res.status(200).json({ success: true });
}
```

**Fonctionnalités :**
- ✅ Verify reCAPTCHA
- ✅ Send email via Nodemailer (OVH SMTP)
- ✅ Error handling

**Config Nodemailer :**
```js
const transporter = nodemailer.createTransport({
  host: "ssl0.ovh.net",
  port: 587,
  secure: false,
  auth: {
    user: "contact@xcannes.com",
    pass: process.env.OVH_EMAIL_PASSWORD,
  },
});
```

---

### **pages/api/create-checkout-session.js**

**Rôle** : Créer session Stripe Checkout (fiat → XCS).

**Code :**
```jsx
import Stripe from "stripe";

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const { amount, wallet } = req.body;

  const session = await stripe.checkout.sessions.create({
    payment_method_types: ["card"],
    line_items: [
      {
        price_data: {
          currency: "usd",
          product_data: { name: "XCS Tokens" },
          unit_amount: amount * 100, // cents
        },
        quantity: 1,
      },
    ],
    mode: "payment",
    success_url: `${req.headers.origin}/success?wallet=${wallet}`,
    cancel_url: `${req.headers.origin}/cancel`,
    metadata: { wallet },
  });

  res.status(200).json({ sessionId: session.id });
}
```

**Fonctionnalités :**
- ✅ Create Stripe session
- ✅ Metadata wallet
- ✅ Success/cancel URLs

---

### **pages/api/stripe/** + **pages/api/xumm/**

**Rôle** : Webhooks Stripe et XUMM (à implémenter).

---

## 🌍 i18next - Traductions

**Langues supportées :** 20+ (en, fr, es, de, ar, ja, zh, ru...)

**Usage :**
```jsx
import { useTranslation } from "next-i18next";

const { t } = useTranslation("common");

<h1>{t("hero_title")}</h1>
<p>{t("hero_description_line1")}</p>
```

**SSG :**
```jsx
export async function getStaticProps({ locale }) {
  return {
    props: {
      ...(await serverSideTranslations(locale, ["common"])),
    },
  };
}
```

**Config :**
```js
// next-i18next.config.js
module.exports = {
  i18n: {
    defaultLocale: "en",
    locales: ["en", "fr", "es", "de", "ar", "ja", "zh", "ru", ...],
  },
};
```

---

## 🔗 Navigation Flow

```
/ (Homepage)
├── /dex (Trading)
│   ├── TradingPanel → useTrade hook
│   ├── XrplCandleChartRaw → WebSocket
│   └── SetupPanel → Trustline + Fiat
│
├── /contact (Form)
│   └── POST /api/contact
│
├── /disclaimer (Legal)
│   └── LLC info + CGU
│
├── /whitepaper (Docs)
│   └── 8 sections XCS
│
└── /success | /cancel (Stripe callbacks)
    └── Wallet connection check
```

---

## ⚙️ Optimisations

### ✅ SSG (Static Site Generation)

**Toutes les pages** utilisent `getStaticProps` :
```jsx
export async function getStaticProps({ locale }) {
  return {
    props: {
      ...(await serverSideTranslations(locale, ["common"])),
    },
  };
}
```

**Avantages :**
- Build time rendering (ultra rapide)
- SEO optimisé
- CDN caching

---

### ✅ Dynamic Import (Chart)

**Problem :** Chart libraries (TradingView, Lightweight Charts) ne supportent pas SSR.

**Solution :**
```jsx
const XrplCandleChartRaw = dynamic(
  () => import("../components/XrplCandleChartRaw"),
  { ssr: false }
);
```

**Résultat :** Chart chargé uniquement côté client.

---

### ✅ Memoization (Paires)

**Problem :** `availablePairs` re-render fréquemment.

**Solution :**
```jsx
const pairs = useMemo(() => availablePairs, [availablePairs]);
```

**Résultat :** Évite re-renders inutiles dans `PriceTicker`.

---

## ⚠️ Points d'attention

### ✅ À FAIRE

**SEO :**
- Utiliser `<SEOHead>` sur chaque page
- Canonical URL unique
- Meta description < 160 chars

**i18next :**
- Vérifier clés traduction existent
- Fallback `en` si manquant
- SSG avec `serverSideTranslations`

**Stripe :**
- Gérer webhooks (payment success → transfer XCS)
- Metadata wallet pour tracking

**XUMM :**
- Check `isConnected` avant afficher trading
- Redirect `/dex` si non connecté

---

### ❌ À ÉVITER

- Hardcoder textes (utiliser i18next)
- Oublier `getStaticProps` (SSR fail)
- Chart SSR (crash build)
- API keys frontend (Stripe public key OK, secret NON)

---

## 💡 Améliorations possibles

1. **Middleware** : Auth routes (/admin, /dashboard)
2. **ISR** : Incremental Static Regeneration (revalidate: 60)
3. **API Routes** : Move business logic vers backend
4. **Error Pages** : Custom 404, 500
5. **Loading States** : Suspense boundaries
6. **Prefetch** : `<Link prefetch>` pour routes critiques

---

## 📚 Ressources

- **Next.js Docs** : https://nextjs.org/docs
- **i18next** : https://react.i18next.com/
- **Stripe** : https://stripe.com/docs/payments/checkout
- **Components** : [components.md](components.md)
- **Contexts** : [contexts.md](contexts.md)

---

_[Dernière mise à jour : 22 novembre 2025]_
