# Couverture MoonPay vs devises XCannes (Fawaz)

> **Status:** ACTIVE  
> **Last Reviewed:** 2026-01-01

Ce document résume, pour XCannes, **quelles monnaies fiduciaires peuvent être utilisées pour acheter de la crypto via MoonPay** et surtout **quelles monnaies ne le peuvent pas**, en se basant sur :

- la couverture Forex EOD de XCannes via Fawaz (`RAPPORT_DEVISES_INACTIVES.md`, ~172 devises USD/XXX) ;
- la liste publique des devises fiat acceptées par MoonPay pour l’achat (capture / article MoonPay).

> Important : une devise ≠ un seul pays (ex. `EUR` couvre plusieurs pays). Ici on raisonne par **code monnaie** (ISO 4217 ou équivalent Fawaz), pas par pays exact.

---

## 1. Devises supportées par MoonPay (buy)

Liste des codes MoonPay (achat) telle qu’observée dans la table de l’article MoonPay :

`AUD, BRL, CAD, CHF, COP, CZK, DKK, DOP, EGP, EUR, GBP, HKD, IDR, ILS, JOD, KES, KWD, LKR, MXN, NGN, NOK, NZD, OMR, PEN, PLN, RON, SEK, THB, TRY, TWD, USD, VND, ZAR`

Tous ces codes sont **présents dans la couverture Fawaz/XCannes**, donc :

- il n’existe **aucune devise MoonPay qui manquerait dans XCannes** ;
- le problème n’est pas la compatibilité de XCannes, mais **les devises supplémentaires** gérées par Fawaz/XCannes et **non supportées** par MoonPay.

---

## 2. Devises Fawaz/XCannes non supportées par MoonPay (clé produit)

Toutes les devises ci‑dessous existent dans XCannes via Fawaz, mais **ne peuvent pas être utilisées comme monnaie d’achat direct via MoonPay**.

Pour ces monnaies, il faudra :

- soit faire acheter en `USD`, `EUR` ou une autre devise MoonPay, puis convertir dans XCannes (via RLUSD/XCS, etc.) ;
- soit intégrer un second on‑ramp (Transak, Ramp, Onramper, …) qui couvre ces fiat.

### 2.1. Europe – devises non supportées MoonPay

**Devises “actuelles” ou récentes :**

- `HUF` – Forint hongrois  
- `BGN` – Lev bulgare  
- `HRK` – Kuna croate  
- `ISK` – Couronne islandaise  
- `RUB` – Rouble russe  
- `UAH` – Hryvnia ukrainienne  
- `BYN` – Rouble biélorusse  
- `MDL` – Leu moldave  
- `GEL` – Lari géorgien  
- `AMD` – Dram arménien  
- `AZN` – Manat azéri  

**Devises historiques (toujours dans la base Fawaz, peu pertinentes pour l’on‑ramp) :**

- `BEF`, `FRF`, `IEP`, `LUF`, `ITL`, `GIP`, `CYP`, `MTL`, `PTE`, `SKK`, `SIT`, `VAL`  
- et autres codes historiques listés plus bas (section 2.5).

### 2.2. Amériques – devises non supportées MoonPay

Toutes ces monnaies latino/américaines sont dans Fawaz mais pas dans la liste MoonPay :

- `ARS` – Peso argentin  
- `CLP` – Peso chilien  
- `BZD` – Dollar bélizien  
- `GTQ` – Quetzal guatémaltèque  
- `HNL` – Lempira hondurien  
- `CRC` – Colón costaricien  
- `PAB` – Balboa panaméen  
- `NIO` – Córdoba nicaraguayen  
- `SVC` – Colón salvadorien  
- `BBD` – Dollar barbadien  
- `BMD` – Dollar bermudien  
- `BSD` – Dollar bahaméen  
- `CUC` – Peso convertible cubain  
- `CUP` – Peso cubain  
- `HTG` – Gourde haïtienne  
- `JMD` – Dollar jamaïcain  
- `KYD` – Dollar des îles Caïmans  
- `TTD` – Dollar de Trinité‑et‑Tobago  
- `XCD` – Dollar des Caraïbes orientales  
- `FKP` – Livre des îles Falkland  
- `GYD` – Dollar guyanien  
- `SRD` – Dollar surinamais  
- `UYU` – Peso uruguayen  
- `PYG` – Guaraní paraguayen  

### 2.3. Asie / Pacifique – devises non supportées MoonPay

Fawaz couvre un grand nombre de devises en Asie-Pacifique. Parmi elles, **non présentes** dans la liste MoonPay :

- `JPY` – Yen japonais  
- `CNY` – Yuan chinois  
- `CNH` – Yuan offshore  
- `KRW` – Won sud‑coréen  
- `INR` – Roupie indienne  
- `SGD` – Dollar de Singapour  
- `PHP` – Peso philippin  
- `MYR` – Ringgit malaisien  
- `PKR` – Roupie pakistanaise  
- `BDT` – Taka bangladais  
- `NPR` – Roupie népalaise  
- `AFN` – Afghani  
- `AED` – Dirham des EAU  
- `BHD` – Dinar bahreïni  
- `IQD` – Dinar irakien  
- `IRR` – Rial iranien  
- `QAR` – Riyal qatarien  
- `SAR` – Riyal saoudien  
- `SYP` – Livre syrienne  
- `YER` – Rial yéménite  
- `KHR` – Riel cambodgien  
- `LAK` – Kip laotien  
- `MMK` – Kyat birman  
- `BND` – Dollar de Brunei  
- `FJD` – Dollar fidjien  
- `KPW` – Won nord‑coréen  
- `MOP` – Pataca de Macao  
- `MVR` – Rufiyaa maldivienne  
- `BTN` – Ngultrum bhoutanais  

(Les devises `AUD`, `NZD`, `HKD`, `IDR`, `ILS`, `JOD`, `KWD`, `LKR`, `OMR`, `THB`, `TWD`, `VND` sont, elles, supportées par MoonPay.)

### 2.4. Moyen‑Orient & Afrique – devises non supportées MoonPay

En plus de certaines déjà listées en Asie (AED, QAR, SAR…), Fawaz couvre en Afrique et MENA de nombreuses devises **sans support MoonPay** :

- `MAD` – Dirham marocain  
- `GHS` – Cedi ghanéen  
- `DZD` – Dinar algérien  
- `TND` – Dinar tunisien  
- `LYD` – Dinar libyen  
- `SDG` – Livre soudanaise  
- `AOA` – Kwanza angolais  
- `BWP` – Pula botswanais  
- `MUR` – Roupie mauricienne  
- `MWK` – Kwacha malawite  
- `MZN` – Metical mozambicain  
- `NAD` – Dollar namibien  
- `SCR` – Roupie seychelloise  
- `SZL` – Lilangeni eswatinien  
- `ZMW` – Kwacha zambien  
- `ETB` – Birr éthiopien  
- `TZS` – Shilling tanzanien  
- `UGX` – Shilling ougandais  
- `RWF` – Franc rwandais  
- `BIF` – Franc burundais  
- `DJF` – Franc djiboutien  
- `ERN` – Nakfa érythréen  
- `KMF` – Franc comorien  
- `SOS` – Shilling somalien  
- `SSP` – Livre sud‑soudanaise  
- `CDF` – Franc congolais  
- `GMD` – Dalasi gambien  
- `GNF` – Franc guinéen  
- `LRD` – Dollar libérien  
- `SHP` – Livre de Sainte‑Hélène  
- `SLE` / `SLL` – Leone sierra‑léonais (nouveau / ancien)  
- `CVE` – Escudo capverdien  
- `STN` – Dobra santoméen  

Les seules devises Afrique/Moyen‑Orient **compatibles MoonPay** sont :  
`EGP`, `KES`, `NGN`, `ZAR` (et certaines déjà citées en Asie comme `AED`, `SAR`, `KWD` qui restent pourtant absentes de la table MoonPay consultée – à vérifier régulièrement dans la doc MoonPay, car les listes peuvent évoluer).

### 2.5. Devises historiques (peu pertinentes pour MoonPay)

Fawaz conserve également un certain nombre de devises historiques, qui n’ont pas vocation à être utilisées directement pour l’on‑ramp :

- `BEF`, `FRF`, `IEP`, `LUF`, `ITL`, `CYP`, `MTL`, `PTE`, `SKK`, `SIT`, `VAL`, `AZM`, `BYR`, `GHC`, `MGA`, `MGF`, `MRO`, `MZM`, `ROL`, `SDD`, `STD`, `TMM`, `ZMK`, `ZWD`

Pour ces codes, l’enjeu MoonPay est essentiellement théorique (les utilisateurs sont déjà passés à l’euro ou à une nouvelle monnaie).

---

## 3. Synthèse opérationnelle pour XCannes

- **MoonPay ⊂ Fawaz/XCannes**  
  Toutes les devises MoonPay sont supportées dans XCannes, mais l’inverse est loin d’être vrai.

- **Pays où l’utilisateur NE PEUT PAS acheter dans sa monnaie locale via MoonPay**  
  → Tous les codes listés en 2.1 à 2.4.  
  Pour ces pays, l’UX devrait proposer :
  - achat en devise “pont” (`USD`, `EUR`, `GBP`, `BRL`, etc.) via MoonPay,  
  - puis conversion sur XCannes (par ex. via `RLUSD` ou `XCS`) ;
  - ou bien rediriger vers un **second on‑ramp** plus large.

- **Intégration facile côté front**  
  - Exposer la liste Fawaz via `/api/v1/fx/currencies` (déjà fait).  
  - Ajouter une constante `MOONPAY_FIATS` côté front.  
  - Pour chaque devise (ou pour la devise de l’utilisateur détectée) :
    - si `code ∈ MOONPAY_FIATS` → bouton **“Acheter avec MoonPay”** ;  
    - sinon → chemin alternatif (autre fiat, autre prestataire, ou message d’info).

Ce fichier peut servir de référence produit / design pour décider où afficher MoonPay et où prévoir un flux d’on‑ramp alternatif dans XCannes. 
