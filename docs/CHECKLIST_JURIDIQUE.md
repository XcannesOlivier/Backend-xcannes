# Checklist juridique avant l’ouverture commerciale

La page `/disclaimer` publie un projet simplifié en attente de validation juridique. Elle présente les mentions de l’exploitant, les conditions d’utilisation, la confidentialité et le stockage local. Les quatre projets bilingues détaillés et l’audit factuel servent de références de travail. La présence d’une traduction dans le catalogue ne vaut ni validation du texte ni autorisation d’ouvrir le service à des opérations commerciales.

Les références de revue comprennent les conditions de l’émetteur du RLUSD, la documentation XRPL sur les réserves et la confirmation des transactions, et les règles d’information sur les traceurs. [Conditions du RLUSD](https://ripple.com/legal/stablecoin/) · [Réserves XRPL](https://xrpl.org/docs/concepts/accounts/reserves) · [Finalité XRPL](https://xrpl.org/docs/concepts/transactions/finality-of-results) · [CNIL, cookies et traceurs](https://www.cnil.fr/fr/cookies-et-autres-traceurs/que-dit-la-loi)

## Points bloquants avant l’ouverture commerciale avec des fonds réels

- [ ] **Validation juridique et réglementaire.** Faire valider les textes, le périmètre réglementaire de XCANNES et le rôle des prestataires dans chaque marché ouvert. Déterminer les obligations d’information, les droits des consommateurs et les règles de réclamation. Confirmer le traitement du RLUSD, des lignes de référence en RLUSD, des frais XCANNES et des opérations XRPL.
- [ ] **Justificatifs d’immatriculation.** Vérifier XCANNES LLC à partir des documents officiels. Confirmer le numéro, l’adresse à publier, l’identité du responsable si requise et les coordonnées de l’hébergeur. Autoriser explicitement les mentions 70 à 72 et les pièces que l’équipe souhaite rendre publiques.
- [ ] **Protection des données et mémos XRPL.** Confirmer les catégories réelles, finalités, bases juridiques, destinataires et transferts. Réexaminer l’inscription de notes de paiement, d’adresses et de libellés dans des mémos publics et durables. Valider l’information présentée aux utilisateurs avant qu’ils inscrivent ces données. Tester le processus d’accès, de rectification et d’effacement des copies locales et serveur.
- [ ] **Conservation des données des prestataires.** Vérifier ce que les intégrations transmettent, reçoivent et stockent. Examiner notamment la conservation des webhooks MoonPay bruts, les journaux et les sauvegardes. Fixer les durées, les règles d’accès et de purge, et le traitement des demandes par prestataire.
- [ ] **Cookies et traceurs.** Inventorier les dépôts et accès sur le site déployé avant et après interaction, notamment via reCAPTCHA et les interfaces de prestataires. Qualifier les exemptions et mettre en place le recueil, le refus et le retrait du consentement là où ils sont requis. Identifier toute mesure d’audience déployée et vérifier les durées.
- [ ] **Restrictions géographiques.** Fixer et vérifier les marchés accessibles, les conditions d’âge et de capacité juridique, les sanctions et les limites par parcours, actif et prestataire. Valider le comportement dans les pays ou régions non pris en charge.
- [ ] **Contrats et rémunérations des prestataires.** Confirmer les entités contractantes, les rôles, les conditions, les responsabilités et le traitement des réclamations pour MoonPay, Topper et SimpleSwap. Valider tout accord d’affiliation ou de partage de revenus avant son activation, ainsi que l’information sur les intérêts commerciaux. Garder la distinction avec la commission de conversion XCANNES de 1 %, minimum 0,01 RLUSD. La clause actuelle reste conditionnelle.
- [ ] **Relecture linguistique juridique.** Valider le français de référence et l’équivalence de l’anglais. Faire relire les textes dans les langues des marchés effectivement ouverts, y compris les clauses sur les pertes, la garde, les frais, les données publiques et les prestataires. Vérifier le RTL et les chiffres. Une couverture structurelle à 100 % ne suffit pas à établir la qualité juridique d’une traduction.

## Améliorations facultatives

- [ ] Étendre la relecture humaine approfondie aux versions destinées à des marchés encore fermés, avant leur éventuelle ouverture.
- [ ] Ajouter un historique éditorial bilingue des versions approuvées et des décisions associées.
- [ ] Évaluer une présentation séparée des documents si la page commune devient difficile à consulter. Les ancres actuelles suffisent à la version simplifiée.

## Maintenance i18n

La page `Xcannes-/src/pages/disclaimer.jsx` utilise les clés `legal_public_*` du namespace `common` pour le titre, les métadonnées, la mention provisoire, les sections et le bloc de risque. Les paragraphes complets sont rendus comme du texte. Les clés partagées de navigation et d’identification restent gérées dans leur contexte existant. Les chemins `/disclaimer#legal-notice`, `/disclaimer#terms-of-use`, `/disclaimer#privacy` et `/disclaimer#cookies` permettent de retrouver les quatre rubriques. Les catalogues `ar-*` utilisent la source régionale commune.

Pour modifier les contenus, mettre à jour le français, valider l’équivalent anglais, puis synchroniser les locales concernées. Consigner le contexte et le motif de chaque nouvelle clé. Exécuter l’audit, le contrôle i18n, les tests et le build avant de proposer une publication. Prioriser la relecture du romanche, du luxembourgeois, du wu, du swahili, du bengali et de l’ourdou sur les paragraphes juridiques.
