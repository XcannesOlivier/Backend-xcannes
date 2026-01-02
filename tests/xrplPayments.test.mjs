import test from "node:test";
import assert from "node:assert/strict";
import {
  normalizeXrplCurrency,
  xrplDateToJsDate,
  parsePaymentForAddress,
  shouldTrackPayment,
} from "../services/xrplPayments.js";

test("normalizeXrplCurrency decodes 40-hex currency codes", () => {
  assert.equal(
    normalizeXrplCurrency("524C555344000000000000000000000000000000"),
    "RLUSD"
  );
});

test("xrplDateToJsDate converts XRPL epoch seconds", () => {
  const date = xrplDateToJsDate(0);
  assert.ok(date instanceof Date);
  assert.equal(date.toISOString(), "2000-01-01T00:00:00.000Z");
});

test("parsePaymentForAddress extracts send payment fields", () => {
  const entry = {
    validated: true,
    tx: {
      TransactionType: "Payment",
      Account: "rSender",
      Destination: "rDest",
      Amount: "1000000", // 1 XRP
      Fee: "10",
      date: 0,
      ledger_index: 123,
      hash: "ABC",
    },
    meta: { TransactionResult: "tesSUCCESS", delivered_amount: "1000000" },
  };

  const parsed = parsePaymentForAddress(entry, "rSender");
  assert.ok(parsed);
  assert.equal(parsed.direction, "send");
  assert.equal(parsed.counterparty, "rDest");
  assert.equal(parsed.currencyCode, "XRP");
  assert.equal(parsed.value, 1);
  assert.equal(parsed.txHash, "ABC");
  assert.equal(parsed.ledgerIndex, 123);
});

test("shouldTrackPayment filters to XRP/RLUSD/XCS", () => {
  const base = {
    currencyCode: "RLUSD",
    issuer: "rIssuer",
    value: 1,
  };
  assert.equal(shouldTrackPayment(base, { rlusdIssuer: "rIssuer" }), true);
  assert.equal(shouldTrackPayment(base, { rlusdIssuer: "wrong" }), false);
  assert.equal(shouldTrackPayment({ currencyCode: "EUR" }), false);
});

