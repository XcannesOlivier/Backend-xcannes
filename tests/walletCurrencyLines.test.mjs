import test from "node:test";
import assert from "node:assert/strict";

const {
  currencyCodeToHex40,
  extractRlusdBalanceFromAccountLines,
  computeCurrencyLineSummary,
} = await import("../services/walletCurrencyLines.js");

test("currencyCodeToHex40 encode RLUSD", () => {
  assert.equal(
    currencyCodeToHex40("RLUSD"),
    "524C555344000000000000000000000000000000"
  );
});

test("extractRlusdBalanceFromAccountLines matches issuer + hex currency", () => {
  const issuer = "rIssuerExample";
  const lines = [
    { account: issuer, currency: "524C555344000000000000000000000000000000", balance: "123.45" },
  ];
  const balance = extractRlusdBalanceFromAccountLines(lines, { issuer, currencyCode: "RLUSD" });
  assert.equal(balance, 123.45);
});

test("computeCurrencyLineSummary computes unallocated and invariant", () => {
  const summary = computeCurrencyLineSummary({
    rlusdOnChain: 1000,
    currencyLines: [{ allocatedRlusd: 200 }, { allocatedRlusd: 300 }],
  });

  assert.equal(summary.totalAllocatedRlusd, 500);
  assert.equal(summary.unallocatedRlusd, 500);
  assert.equal(summary.invariantOk, true);
  assert.equal(summary.excessAllocatedRlusd, 0);
});

test("computeCurrencyLineSummary reports excess allocations", () => {
  const summary = computeCurrencyLineSummary({
    rlusdOnChain: 1000,
    currencyLines: [{ allocatedRlusd: 900 }, { allocatedRlusd: 200 }],
  });

  assert.equal(summary.totalAllocatedRlusd, 1100);
  assert.equal(summary.unallocatedRlusd, 0);
  assert.equal(summary.invariantOk, false);
  assert.equal(summary.excessAllocatedRlusd, 100);
});
