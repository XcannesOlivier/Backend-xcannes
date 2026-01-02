import test from "node:test";
import assert from "node:assert/strict";
import { buildCurrencyStatement } from "../services/walletStatement.js";

test("buildCurrencyStatement computes deltas and running balances", () => {
  const currencyCode = "EUR";
  const currentBalanceRlusd = 40;
  const movements = [
    {
      kind: "CONVERT",
      fromCurrencyCode: "EUR",
      toCurrencyCode: "USD",
      amountRlusd: 10,
      createdAt: "2026-01-01T12:00:00.000Z",
    },
    {
      kind: "ALLOCATE",
      fromCurrencyCode: "RLUSD",
      toCurrencyCode: "EUR",
      amountRlusd: 50,
      createdAt: "2026-01-01T11:00:00.000Z",
    },
  ];

  const statement = buildCurrencyStatement({
    currencyCode,
    currentBalanceRlusd,
    movements,
  });

  assert.equal(statement.currencyCode, "EUR");
  assert.equal(statement.currentBalanceRlusd, 40);
  assert.equal(statement.movements.length, 2);

  assert.equal(statement.movements[0].deltaRlusd, -10);
  assert.equal(statement.movements[0].balanceAfterRlusd, 40);
  assert.equal(statement.movements[0].balanceBeforeRlusd, 50);

  assert.equal(statement.movements[1].deltaRlusd, 50);
  assert.equal(statement.movements[1].balanceAfterRlusd, 50);
  assert.equal(statement.movements[1].balanceBeforeRlusd, 0);

  assert.equal(statement.transactions.length, 2);
  assert.equal(statement.transactions[0].type, "debit");
  assert.equal(statement.transactions[0].amount, 10);
  assert.equal(statement.transactions[0].runningBalance, 40);
  assert.equal(statement.transactions[1].type, "credit");
  assert.equal(statement.transactions[1].amount, 50);
  assert.equal(statement.transactions[1].runningBalance, 50);
});

