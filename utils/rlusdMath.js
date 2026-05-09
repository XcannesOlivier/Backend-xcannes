const RLUSD_ROUND_FACTOR = 1e6;

function roundRlusd(value) {
  const num = Number.parseFloat(value);
  if (!Number.isFinite(num)) return num;
  return Math.round(num * RLUSD_ROUND_FACTOR) / RLUSD_ROUND_FACTOR;
}

module.exports = {
  roundRlusd,
};
