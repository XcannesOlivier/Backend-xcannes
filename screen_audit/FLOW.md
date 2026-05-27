# Screen Audit Flow

> **Statut** : note (audit UI/UX). Point d’entrée : `../INDEX.md`.

Ce document fixe un flux canonique pour les captures de `screen_audit` afin de rendre le parcours lisible "avant/apres" sans devoir deviner la séquence.

## Principe de rangement

Structure recommandée :

- `01_onboarding/`
- `02_legal/`
- `03_security/`
- `04_wallet_setup/`
- `05_home/`
- `06_send/`
- `07_receive/`
- `08_convert/`
- `09_funds/`
- `10_history/`
- `11_settings/`
- `12_transaction_details/`
- `90_native_ios/`
- `99_raw_unclassified/`

Convention de nommage :

- `01_splash.png`
- `02_value_proposition.png`
- `03_terms_unchecked.png`
- `04_terms_checked.png`

Pour les variantes d'etat :

- `01_empty.png`
- `02_dropdown_open.png`
- `03_picker_open.png`
- `04_filled.png`
- `05_error_insufficient_balance.png`
- `06_pending.png`
- `07_success.png`

## Flux principal

Flux principal estime :

1. `onboarding`
2. `legal`
3. `security`
4. `wallet_setup`
5. `home`
6. `send | receive | convert | funds`
7. `history`
8. `transaction_details`
9. `settings`

## Branches metier

### A. Premier lancement

1. splash
2. presentation / proposition de valeur
3. conditions d'utilisation
4. creation PIN
5. confirmation PIN
6. proposition Face ID / Touch ID
7. auth native iOS
8. choix creer ou importer un compte

### B. Creation d'un wallet

1. afficher les 12 mots
2. verification des 12 mots
3. erreur de verification si besoin
4. ecran de verrouillage / securisation
5. auth native iOS
6. arrivee sur home

### C. Import d'un wallet

1. formulaire 12 mots vide
2. formulaire 12 mots rempli
3. securisation / verrouillage
4. auth native iOS
5. confirmation import reussi
6. arrivee sur home

### D. Envoi

1. ouverture modale send vide
2. ouverture liste des destinataires
3. ouverture menu d'import scan/fichier/photo
4. remplissage montant et devise
5. envoi en cours
6. envoi succes
7. detail paiement envoye dans historique

### E. Reception

1. creation d'une demande
2. generation QR
3. detail paiement recu dans historique

### F. Conversion

1. ecran de conversion vide
2. saisie montant / choix devise cible
3. erreur si solde insuffisant
4. conversion validee
5. detail conversion dans historique
6. carte partage conversion

### G. Fonds / retrait

1. entree fonds
2. ajout ou retrait
3. review before sell
4. confirmation retrait

### H. Historique

1. historique global
2. historique d'une devise
3. filtres all / credits / debits / conversions
4. ouverture d'un detail transaction

### I. Parametres

1. gestion des comptes
2. activite reseau XRPL
3. devise principale
4. support / securite / conditions

## Mapping des captures actuelles

Le mapping ci-dessous donne :

- `fichier actuel`
- `flux`
- `position logique`
- `nom recommande`

### 01 Onboarding

| Fichier actuel | Flux | Position | Nom recommande |
| --- | --- | --- | --- |
| `1.  Animation entrée application.png` | onboarding | 01 | `01_onboarding/01_splash.png` |
| `2.  Présentation application.jpeg` | onboarding | 02 | `01_onboarding/02_value_proposition.jpeg` |

### 02 Legal

| Fichier actuel | Flux | Position | Nom recommande |
| --- | --- | --- | --- |
| `3.  validation Conditions d'utilisation.png` | legal | 01 | `02_legal/01_terms_unchecked.png` |
| `3.1  Validation Conditions d'utilisation aprés validation.png` | legal | 02 | `02_legal/02_terms_checked.png` |

### 03 Security

| Fichier actuel | Flux | Position | Nom recommande |
| --- | --- | --- | --- |
| `4.  Création code pin.jpeg` | security | 01 | `03_security/01_create_pin.jpeg` |
| `4.1  Confirmation  de Création code pin  (remplissage en cours).jpeg` | security | 02 | `03_security/02_confirm_pin_typing.jpeg` |
| `4.2  Activation du face id  de sécuristaion du code pin du compte.jpeg` | security | 03 | `03_security/03_faceid_offer.jpeg` |
| `4.3  Modale natif ios d'enregistrement face id du code pin du compte.png` | security | 04 | `90_native_ios/01_faceid_enrollment.png` |
| `4.4  Connection face id aprés enregistrement face id du code pin du compte.jpeg` | security | 05 | `90_native_ios/02_faceid_unlock.jpeg` |

### 04 Wallet Setup

#### Choix creer ou importer

| Fichier actuel | Flux | Position | Nom recommande |
| --- | --- | --- | --- |
| `5.  Choix entre créer ou importer un compte (wallet).jpeg` | wallet_setup | 01 | `04_wallet_setup/01_choose_create_or_import.jpeg` |

#### Creation wallet

| Fichier actuel | Flux | Position | Nom recommande |
| --- | --- | --- | --- |
| `5.1  Création d'un compte (wallet) avec 12 mots.png` | wallet_create | 02 | `04_wallet_setup/02_create_wallet_seed_words.png` |
| `5.1.1  Vérification des 12 mots de création d'un compte .jpeg` | wallet_create | 03 | `04_wallet_setup/03_verify_seed_words.jpeg` |
| `5.1.1.1  Vérification des 12 mots de création d'un compte avec exemple d'erreur de mot.jpeg` | wallet_create | 04 | `04_wallet_setup/04_verify_seed_words_error.jpeg` |
| `5.1.2  Modale de sécurisation code ou Face id  du nouveau compte.jpeg` | wallet_create | 05 | `04_wallet_setup/05_new_wallet_unlock_gate.jpeg` |
| `5.1.3  Modale natif d'ios d'identification de connexion du nouveau compte.jpeg` | wallet_create | 06 | `90_native_ios/03_new_wallet_biometric_auth.jpeg` |

#### Import wallet

| Fichier actuel | Flux | Position | Nom recommande |
| --- | --- | --- | --- |
| `5.2  Cas d'importation d'un compte (wallet) existant .png` | wallet_import | 02 | `04_wallet_setup/10_import_wallet_empty.png` |
| `5.2.1  Cas d'importation d'un compte (wallet) existant avec exemple.png` | wallet_import | 03 | `04_wallet_setup/11_import_wallet_filled.png` |
| `5.2.2  Modale de sécurisation code ou Face id du compte importer.jpeg` | wallet_import | 04 | `04_wallet_setup/12_import_wallet_unlock_gate.jpeg` |
| `5.2.3  Modale natif d'ios d'identification de connexion du compte importer.jpeg` | wallet_import | 05 | `90_native_ios/04_import_wallet_biometric_auth.jpeg` |
| `5.2.4  Modale de confirmation d'importation du compte.jpeg` | wallet_import | 06 | `04_wallet_setup/13_import_wallet_success.jpeg` |

### 05 Home

| Fichier actuel | Flux | Position | Nom recommande |
| --- | --- | --- | --- |
| `6.  Premiére page de présentation du compte (wallet)page principale.png` | home | 01 | `05_home/01_wallet_home.png` |

Notes :

- `6.  C3EF3E17-3A46-4E23-BAF9-04887FE12379.png` semble etre une variante ou un doublon a reclasser apres tri.

### 06 Send

| Fichier actuel | Flux | Position | Nom recommande |
| --- | --- | --- | --- |
| `6.1  Page d'entrée du modale Send.png` | send | 01 | `06_send/01_send_empty.png` |
| `6.1.1 Page d'entrée du modale send avec le dropdown du sélecteur de compte (wallet) déployé.png` | send | 02 | `06_send/02_send_recipient_dropdown_open.png` |
| `6.1.2 Page d'entrée du modale send avec dropdown natif ios de choix d'importations.png` | send | 03 | `06_send/03_send_import_menu_open.png` |
| `6.1.5  BF1B53BB-54E8-4AB0-9A8B-91E9335199CE.png` | send | 05 | `06_send/05_send_pending.png` |
| `6.1.6  E4B11A0D-39DB-43B2-BCA9-6AB31D610264.png` | send | 06 | `06_send/06_send_success.png` |
| `E96E2674-923C-4FCE-AA58-8F7894B29741.png` | send_detail | 07 | `12_transaction_details/02_sent_payment_detail.png` |

Notes :

- `6.1.1  FE9BFDAB-7F72-4D44-B7FD-8D0A30640334.png` n'est pas le dropdown send. C'est un etat `send_pending` vers `Olivier`. A reclasser comme variante de pending : `06_send/05b_send_pending_alt.png`.
- `6.1  563DD3C8-4F79-40DA-BF50-68C67FD33827.png`
- `6.1  B00A3E06-822A-4C0D-BF6D-5E0C6A28A298.png`
- `6.1  D99B6E22-BB53-4501-8FA4-2F7C3E0F033F.jpeg`
- `6.1 866841B8-3197-4317-B7B3-9719FDCBFB9D.png`
- `6.1.2 A64CA579-8E5A-4FF5-80EF-49569A6E3E54.png`

Ces captures semblent etre des variantes du meme flux send. A repartir en `99_raw_unclassified/` ou renommer apres inspection finale.

### 07 Receive

| Fichier actuel | Flux | Position | Nom recommande |
| --- | --- | --- | --- |
| `6.2  C9F1F262-174F-41D1-8C79-94F20FE15A15.png` | receive | 01 | `07_receive/01_request_payment_qr_generated.png` |
| `A092AB06-5A25-4929-B906-F302D89ABD9E.png` | receive_detail | 02 | `12_transaction_details/01_received_payment_detail.png` |

Note :

- il manque probablement la variante juste avant generation QR. Si vous l'avez, nom attendu : `07_receive/00_request_payment_form.png`.

### 08 Convert

| Fichier actuel | Flux | Position | Nom recommande |
| --- | --- | --- | --- |
| `6.3  1B11221E-2380-4265-BF2D-650A4F8B3132.png` | convert | 01 | `08_convert/01_convert_error_insufficient_balance.png` |
| `6.3  C14A5719-143F-44CB-8E2B-50F5A22E25B5.png` | convert | 02 | `08_convert/02_convert_valid_new_currency.png` |
| `A9D5002C-9EA7-4133-8525-4270BAF8BF6C.png` | convert_detail | 03 | `12_transaction_details/03_conversion_detail_full.png` |
| `E349DBDD-1DEC-4226-B5A0-2CE26243FD01.png` | convert_detail | 04 | `12_transaction_details/04_conversion_detail_simple.png` |
| `8711B37F-B5F8-489A-B746-3BD715C925F0.png` | convert_detail | 05 | `12_transaction_details/05_conversion_detail_shared.png` |
| `453A9ED5-88C6-4723-B484-DABCCF0756DE.png` | convert_share | 06 | `08_convert/06_conversion_share_card.png` |

Notes :

- `6.3  416F4156-D04F-495F-AD18-2EFB0F66AA50.png`
- `6.3  A67534F0-F142-4CE6-9EEB-871D686CF610.png`
- `6.3  FDB1F7A4-4AE7-4C58-AF43-970D792FB190.png`

Ces captures sont probablement des variantes intermediaires du meme ecran de conversion. A renommer apres verification finale.

### 09 Funds

| Fichier actuel | Flux | Position | Nom recommande |
| --- | --- | --- | --- |
| `6.4  FFBA1DEE-FB4C-4275-9A46-1DC98DAB8C93.png` | funds | 01 | `09_funds/01_sell_review.png` |
| `6.5  D7287447-C4BA-497E-9C2D-E000F484F8EF.png` | funds | 02 | `09_funds/02_withdraw_empty.png` |

Notes :

- Le groupe `6.4` contient beaucoup de variantes du flux `funds/sell/withdraw`.
- Le groupe `6.5` contient aussi des variantes ou etapes du meme flux.
- A ce stade, je recommande de les ranger par lot avant renommage fin :
  - `09_funds/raw_sell_review/`
  - `09_funds/raw_withdraw/`

Fichiers a inspecter dans ce lot :

- `6.4  005B5D64-C68D-405F-8F53-DEF95BB80ADA.png`
- `6.4  116989BD-3F8F-4F4B-979D-67B2D57525EC.png`
- `6.4  204C12EA-C25E-4ED3-8428-ABE9AB171A66.png`
- `6.4  206FB6F5-3E5F-4B60-BF7C-E333B2DDE38B.png`
- `6.4  2FB877F5-E214-44DD-847C-DA8D74C65C00.png`
- `6.4  5601E653-6012-4ECF-8246-69C6F66268BE.png`
- `6.4  77968356-060F-495F-9F80-996152C50481.png`
- `6.4  873DA6CE-7D9B-468A-9385-9B24A3FF6385.png`
- `6.4  A8E011CE-177C-47FF-B418-7D40E9A863CC.png`
- `6.4  BEBB4670-F1A0-4B9F-8E4B-BC2044942A18.png`
- `6.4  C2C89BDE-7EBB-443C-8C90-9B624C233EF1.png`
- `6.4  D46C2D88-6541-419A-B26A-4F4B1A9640AF.png`
- `6.4  D6B53D81-FC25-46DD-9B2D-1B6BBAABEB4F.png`
- `6.4  F6888954-4905-4674-8AF1-B5D68AC17440.png`
- `6.4  F8B87906-6CC7-4EC3-A728-FF05C530C3CF.png`
- `6.4 8D837A89-71A2-4728-B9F2-36A07DC31000.png`
- `6.5  1674D182-504D-4FFC-ACA3-CADDAFCE3626.png`
- `6.5  56CEAE25-9978-4ED4-A685-7AA988C7814A.png`
- `6.5  5E73EEA9-37DD-4FBC-95A0-184B2F1DFD52.png`
- `6.5  6023304E-5FFE-4987-B7C7-D7587F51BD78.png`
- `6.5  77360ED5-4D30-457C-AED5-B0B5D13A20E7.png`
- `6.5  839215F9-2276-4D2F-94D3-73EE9E6E1555.png`
- `6.5  B03607E1-7C21-43C5-8671-71D8531BC75D.png`
- `6.5 B4492597-7349-429D-8E5A-F1A746EA1137.png`

### 10 History

| Fichier actuel | Flux | Position | Nom recommande |
| --- | --- | --- | --- |
| `6.6  0DDB8E88-CE30-43A7-B755-B5D90CF488D3.png` | history_currency | 01 | `10_history/01_currency_history_all.png` |
| `6.6  DE0EB6B9-0E55-427A-85F3-0DEA07BB7EF9.png` | history_global | 02 | `10_history/02_global_history_recent.png` |
| `6.6  6C87B34B-4336-4B97-BBFA-7C1F32FA9BB3.png` | history_currency | 03 | `10_history/03_currency_history_filtered.png` |

### 11 Settings

| Fichier actuel | Flux | Position | Nom recommande |
| --- | --- | --- | --- |
| `6.7  8F5B21FF-7820-410B-9F33-0CEE02F0EB42.png` | settings | 01 | `11_settings/01_account_settings.png` |
| `6.  C3EF3E17-3A46-4E23-BAF9-04887FE12379.png` | legal_detail | 02 | `11_settings/02_terms_detail.png` |

### 12 Transaction Details

| Fichier actuel | Flux | Position | Nom recommande |
| --- | --- | --- | --- |
| `A092AB06-5A25-4929-B906-F302D89ABD9E.png` | detail | 01 | `12_transaction_details/01_received_payment_detail.png` |
| `E96E2674-923C-4FCE-AA58-8F7894B29741.png` | detail | 02 | `12_transaction_details/02_sent_payment_detail.png` |
| `A9D5002C-9EA7-4133-8525-4270BAF8BF6C.png` | detail | 03 | `12_transaction_details/03_conversion_detail_full.png` |
| `E349DBDD-1DEC-4226-B5A0-2CE26243FD01.png` | detail | 04 | `12_transaction_details/04_conversion_detail_simple.png` |
| `8711B37F-B5F8-489A-B746-3BD715C925F0.png` | detail | 05 | `12_transaction_details/05_conversion_detail_shared.png` |
| `A799EDDD-0B62-4E16-BB30-37A545AFD283.png` | detail | 06 | `12_transaction_details/06_sent_payment_detail_aed.png` |

### 99 Raw / Unclassified

Ces fichiers n'ont pas encore de place certaine dans le flux ou semblent etre des doublons / variantes :

- `6.1.4  troisiéme page de présentation création code pin de confirmation.jpeg`
- `6.1  563DD3C8-4F79-40DA-BF50-68C67FD33827.png`
- `6.1  B00A3E06-822A-4C0D-BF6D-5E0C6A28A298.png`
- `6.1  D99B6E22-BB53-4501-8FA4-2F7C3E0F033F.jpeg`
- `6.1 866841B8-3197-4317-B7B3-9719FDCBFB9D.png`
- `6.1.1  FE9BFDAB-7F72-4D44-B7FD-8D0A30640334.png`
- `6.1.2 A64CA579-8E5A-4FF5-80EF-49569A6E3E54.png`
- `6.3  416F4156-D04F-495F-AD18-2EFB0F66AA50.png`
- `6.3  A67534F0-F142-4CE6-9EEB-871D686CF610.png`
- `6.3  FDB1F7A4-4AE7-4C58-AF43-970D792FB190.png`
- tout le lot `6.4 *`
- tout le lot `6.5 *` sauf `D7287447-C4BA-497E-9C2D-E000F484F8EF.png`

## Logique minimale pour les prochains exports

Quand vous ajoutez un nouvel ecran, choisissez d'abord :

1. `dans quel flux il se trouve`
2. `quelle etape numerique il represente`
3. `s'il s'agit d'un etat principal ou d'une variante`

Exemples :

- `06_send/04_send_filled.png`
- `06_send/04b_send_error_invalid_address.png`
- `08_convert/02_convert_filled.png`
- `08_convert/02b_convert_error_insufficient_balance.png`
- `10_history/03_transaction_detail_modal.png`

## Recommandation pratique

Pour ne rien casser maintenant :

1. garder les fichiers existants dans `screen_audit/`
2. utiliser ce document comme reference
3. faire un second tri progressif vers les nouveaux dossiers
4. ne renommer les UUID qu'une fois leur role confirme

Si vous voulez, je peux faire l'etape suivante et vous generer automatiquement une arborescence cible vide plus un fichier CSV de renommage pour faciliter le tri. 
