const EXCLUDED_FAWAZ_CURRENCY_CODES = [
  'CUC', // Cuban Convertible Peso (retired)
  'HRK', // Croatian Kuna (retired)
  'LUF', // Luxembourg Franc (retired)
  'MGF', // Malagasy Franc (retired)
  'MRO', // Mauritanian Ouguiya (retired)
  'SLL', // Sierra Leonean Leone (retired)
  'ZMK', // Zambian Kwacha (retired)
  'SOL'  // Solana (crypto - excluded from fiat FX)
];

const EXCLUDED_FAWAZ_CURRENCY_SET = new Set(EXCLUDED_FAWAZ_CURRENCY_CODES);
const EXCLUDED_FAWAZ_CURRENCY_SET_LOWER = new Set(
  EXCLUDED_FAWAZ_CURRENCY_CODES.map((code) => code.toLowerCase())
);

module.exports = {
  EXCLUDED_FAWAZ_CURRENCY_CODES,
  EXCLUDED_FAWAZ_CURRENCY_SET,
  EXCLUDED_FAWAZ_CURRENCY_SET_LOWER
};
