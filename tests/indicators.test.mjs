import test from "node:test";
import assert from "node:assert/strict";

const {
  calculateSMA,
  calculateEMA,
  calculateRSI,
  calculateMACD,
  calculateVWAP,
  calculateBollingerBands,
} = await import("../Xcannes-/src/components/dex/XrplCandleChart/indicators.js");

const sample = [
  { time: 1, close: 1, high: 1, low: 1, open: 1, volume: 10 },
  { time: 2, close: 2, high: 2, low: 2, open: 2, volume: 20 },
  { time: 3, close: 3, high: 3, low: 3, open: 3, volume: 30 },
  { time: 4, close: 4, high: 4, low: 4, open: 4, volume: 40 },
  { time: 5, close: 5, high: 5, low: 5, open: 5, volume: 50 },
];

test("calculateSMA basic average", () => {
  const sma = calculateSMA(sample, 3);
  assert.equal(sma.length, 3);
  assert.equal(sma[0].value, 2);
  assert.equal(sma[2].value, 4);
});

test("calculateEMA length matches input after seed", () => {
  const ema = calculateEMA(sample, 3);
  assert.equal(ema.length, 3);
});

test("calculateRSI returns empty when insufficient data", () => {
  const rsi = calculateRSI(sample, 10);
  assert.equal(rsi.length, 0);
});

test("calculateMACD provides histogram values", () => {
  const macd = calculateMACD(sample);
  assert.ok(Array.isArray(macd.histogram));
});

test("calculateVWAP computes cumulative volumes", () => {
  const vwap = calculateVWAP(sample);
  assert.equal(vwap.length, sample.length);
  assert.ok(vwap[0].value > 0);
});

test("calculateBollingerBands shape", () => {
  const bands = calculateBollingerBands(sample, 3, 2);
  assert.equal(bands.upper.length, 3);
  assert.equal(bands.middle.length, 3);
  assert.equal(bands.lower.length, 3);
});
