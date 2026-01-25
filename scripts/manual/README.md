# Manual scripts

These scripts are meant to be run by hand. Run them from the repo root so `.env`
is picked up.

## Local stack
- `scripts/manual/run-local-stack.sh`: Start Redis + Mongo, run Node services, then smoke tests.

## Monitoring
- `scripts/manual/monitoring/checkApiHealth.js`: Health checks for API 3001 and Market Data 3003.
- `scripts/manual/monitoring/checkWebsocketStatus.js`: Check WebSocket status endpoint.
- `scripts/manual/monitoring/checkDataFeeds.js`: Check Pyth (EUR_USD) and Fawaz FX.
- `scripts/manual/monitoring/checkLedgerPairsRLUSDXCS.js`: Verify RLUSD/XCS issuers on XRPL ledger.

## Data backfills
- `scripts/manual/data/backfillCandleTimeDate.js`: Add timeDate to candle collections (TTL fix).
- `scripts/manual/data/backfillFawazHistory.js`: Backfill FX history from Fawaz API.
- `scripts/manual/data/backfillXrplTrades.js`: Backfill XRPL trades via XRPScan.
- `scripts/manual/data/backfillPythHistory.js`: Backfill Pyth benchmarks into Mongo.
- `scripts/manual/data/testBackfillXrpUsd.js`: Backfill XRP/USD (Pyth) into XRPL candle collections.
