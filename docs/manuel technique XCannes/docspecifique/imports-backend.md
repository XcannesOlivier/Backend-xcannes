# Imports du projet - Backend

> Genere automatiquement. Liste best-effort des imports/requires detectes dans le code.

## Perimetre
- Racine: /root/xcannes-dex
- Domaine: Backend (tous les fichiers hors Xcannes-/)
- Extensions: .cjs, .js, .jsx, .mjs, .ts, .tsx
- Dossiers ignores: .cache, .git, .history, .idea, .next, .tmp, .turbo, .vscode, build, coverage, dist, logs, node_modules, out, tmp

## Modules detectes (uniques)
- ../../config/settings.json
- ../../utils/mongoClient
- ../Xcannes-/src/components/dex/XrplCandleChart/indicators.js
- ../config/moonpay.config
- ../config/pythFeeds.json
- ../config/settings.json
- ../controllers/buyController
- ../controllers/kycController
- ../controllers/webhookController
- ../models/kycStatus
- ../models/moonpayTransaction
- ../models/webhookLog
- ../services/fawazForexFeed.js
- ../services/marketDataHelpers.js
- ../services/moonpayClient
- ../services/walletCurrencyLines.js
- ../services/walletStatement.js
- ../services/xrplClient
- ../services/xrplPayments.js
- ../utils/cacheClient
- ../utils/candlestickGenerator
- ../utils/currency
- ../utils/errorHandler
- ../utils/logger
- ../utils/mongoClient
- ../utils/technicalIndicators
- ../utils/tradeTracker
- ../utils/xrplHelpers
- ./cacheClient
- ./config/moonpay.config
- ./currency
- ./logger
- ./marketDataHelpers
- ./mongoClient
- ./newsFeedService
- ./pythFeeds
- ./routes/buy.routes
- ./routes/kyc.routes
- ./routes/webhook.routes
- ./utils/errorHandler
- ./utils/logger
- ./walletCurrencyLines
- ./walletStatement
- ./xrplClient
- ./xrplHelpers
- ./xrplPayments
- axios
- body-parser
- cors
- crypto
- dotenv
- express
- express-rate-limit
- fs
- helmet
- http
- https
- mongodb
- mongoose
- node:assert/strict
- node:module
- node:test
- path
- redis
- rss-parser
- url
- winston
- ws
- xrpl
- xumm-sdk

## Imports par fichier
### ecosystem.config.js
```
const path = require("path");
```

### moonpay-service/config/moonpay.config.js
```
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../../.env') });
```

### moonpay-service/controllers/buyController.js
```
const moonpayClient = require('../services/moonpayClient');
const MoonPayTransaction = require('../models/moonpayTransaction');
const KycStatus = require('../models/kycStatus');
const logger = require('../utils/logger');
const { ErrorHandler, asyncHandler } = require('../utils/errorHandler');
```

### moonpay-service/controllers/kycController.js
```
const moonpayClient = require('../services/moonpayClient');
const KycStatus = require('../models/kycStatus');
const logger = require('../utils/logger');
const { ErrorHandler, asyncHandler } = require('../utils/errorHandler');
```

### moonpay-service/controllers/webhookController.js
```
const moonpayClient = require('../services/moonpayClient');
const MoonPayTransaction = require('../models/moonpayTransaction');
const KycStatus = require('../models/kycStatus');
const WebhookLog = require('../models/webhookLog');
const logger = require('../utils/logger');
const { ErrorHandler, asyncHandler } = require('../utils/errorHandler');
```

### moonpay-service/models/kycStatus.js
```
const mongoose = require('mongoose');
```

### moonpay-service/models/moonpayTransaction.js
```
const mongoose = require('mongoose');
```

### moonpay-service/models/webhookLog.js
```
const mongoose = require('mongoose');
```

### moonpay-service/routes/buy.routes.js
```
const express = require('express');
const buyController = require('../controllers/buyController');
```

### moonpay-service/routes/kyc.routes.js
```
const express = require('express');
const kycController = require('../controllers/kycController');
```

### moonpay-service/routes/sell.routes.js
```
const express = require('express');
const moonpayClient = require('../services/moonpayClient');
const logger = require('../utils/logger');
```

### moonpay-service/routes/webhook.routes.js
```
const express = require('express');
const webhookController = require('../controllers/webhookController');
```

### moonpay-service/server.js
```
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const bodyParser = require('body-parser');
const mongoose = require('mongoose');
const config = require('./config/moonpay.config');
const logger = require('./utils/logger');
const { handleError } = require('./utils/errorHandler');
const kycRoutes = require('./routes/kyc.routes');
const buyRoutes = require('./routes/buy.routes');
const webhookRoutes = require('./routes/webhook.routes');
```

### moonpay-service/services/moonpayClient.js
```
const crypto = require('crypto');
const axios = require('axios');
const config = require('../config/moonpay.config');
const logger = require('../utils/logger');
const { ErrorHandler } = require('../utils/errorHandler');
```

### moonpay-service/utils/errorHandler.js
```
const logger = require('./logger');
```

### moonpay-service/utils/logger.js
```
const winston = require('winston');
const path = require('path');
const config = require('../config/moonpay.config');
```

### scripts/checkEnv.js
```
const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');
```

### scripts/data/backfillFawazHistory.js
```
require('dotenv').config({ path: require('path').resolve(__dirname, '../../.env') });
require('dotenv').config({ path: require('path').resolve(__dirname, '../../.env') });
const axios = require('axios');
const { mongoClient } = require('../../utils/mongoClient');
```

### scripts/data/backfillPythHistory.js
```
require('dotenv').config();
const https = require('https');
const { MongoClient } = require('mongodb');
const path = require('path');
const fs = require('fs');
```

### scripts/data/backfillXrplTrades.js
```
require('dotenv').config({ path: require('path').resolve(__dirname, '../../.env') });
require('dotenv').config({ path: require('path').resolve(__dirname, '../../.env') });
const axios = require('axios');
const { mongoClient } = require('../../utils/mongoClient');
const settings = require('../../config/settings.json');
```

### scripts/data/testBackfillXrpUsd.js
```
require('dotenv').config();
const https = require('https');
const { MongoClient } = require('mongodb');
```

### scripts/monitoring/checkApiHealth.js
```
const path = require('path');
const dotenv = require('dotenv');
```

### scripts/monitoring/checkDataFeeds.js
```
const path = require('path');
const dotenv = require('dotenv');
```

### scripts/monitoring/checkLedgerPairsRLUSDXCS.js
```
const path = require('path');
const dotenv = require('dotenv');
```

### scripts/monitoring/checkWebsocketStatus.js
```
const path = require('path');
const dotenv = require('dotenv');
```

### scripts/smokeTests.js
```
const path = require('path');
const dotenv = require('dotenv');
const WebSocket = require('ws');
```

### scripts/validateConfig.js
```
const fs = require('fs');
const path = require('path');
```

### services/apiServer.js
```
require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });
require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });
const express = require('express');
const cors = require('cors');
const { XummSdk } = require('xumm-sdk');
const crypto = require('crypto');
const { ObjectId } = require('mongodb');
const { xrplRequest, xrplRequestOnServer } = require('./xrplClient');
const { getJSON } = require('../utils/cacheClient');
const { mongoClient } = require('../utils/mongoClient');
const { toAmount } = require('../utils/currency');
const { fetchOrderbook } = require('../utils/xrplHelpers');
const { getArticles } = require('./newsFeedService');
const settings = require('../config/settings.json');
} = require('./walletCurrencyLines');
const { buildCurrencyStatement } = require('./walletStatement');
```

### services/fawazForexFeed.js
```
require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });
require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });
const axios = require('axios');
const { mongoClient } = require('../utils/mongoClient');
```

### services/lightweightTickerService.js
```
require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });
require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });
const { connectXRPL, xrplRequest } = require('./xrplClient');
const { setJSON, publish } = require('../utils/cacheClient');
const settings = require('../config/settings.json');
const { mongoClient } = require('../utils/mongoClient');
```

### services/marketDataAPI.js
```
require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });
require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });
const http = require('http');
const url = require('url');
const fs = require('fs');
const path = require('path');
const { connectXRPL, xrplRequest } = require('./xrplClient');
const { parseAmount, calculatePrice } = require('../utils/xrplHelpers');
const { toCurrency } = require('../utils/currency');
const { CandlestickGenerator } = require('../utils/candlestickGenerator'); //  LEGACY - Utilis comme fallback uniquement
const { TechnicalIndicators } = require('../utils/technicalIndicators');
const { tradeTracker } = require('../utils/tradeTracker');
const { mongoClient } = require('../utils/mongoClient');
const { getJSON } = require('../utils/cacheClient');
const settings = require('../config/settings.json');
} = require('./marketDataHelpers');
```

### services/marketDataHelpers.js
```
const settings = require('../config/settings.json');
const { buildPythFeeds } = require('./pythFeeds');
```

### services/newsFeedService.js
```
require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });
require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });
const Parser = require('rss-parser');
const { mongoClient } = require('../utils/mongoClient');
```

### services/orderbookReader.js
```
require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });
require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });
const settings = require('../config/settings.json');
const { mongoClient } = require('../utils/mongoClient');
const { fetchOrderbook } = require('../utils/xrplHelpers');
const { setJSON, publish, getJSON } = require('../utils/cacheClient');
```

### services/pythFeeds.js
```
const rawConfig = require('../config/pythFeeds.json');
```

### services/pythPriceFeed.js
```
require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });
require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });
const axios = require('axios');
const { setJSON, publish } = require('../utils/cacheClient');
const { mongoClient } = require('../utils/mongoClient');
const { buildPythFeeds, logInactiveFeeds } = require('./pythFeeds');
```

### services/tradeHistoryReader.js
```
require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });
require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });
const { connectXRPL } = require('./xrplClient');
const { matchesPair, parseAmount } = require('../utils/xrplHelpers');
const { mongoClient } = require('../utils/mongoClient');
const settings = require('../config/settings.json');
const { publish } = require('../utils/cacheClient');
```

### services/websocketEnhanced.js
```
require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });
require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });
const http = require('http');
const WebSocket = require('ws');
const { connectXRPL, xrplRequest } = require('./xrplClient');
const { parseAmount, calculatePrice } = require('../utils/xrplHelpers');
const { mongoClient } = require('../utils/mongoClient');
const settings = require('../config/settings.json');
const { getJSON, createSubscriber } = require('../utils/cacheClient');
const { buildPythFeeds } = require('./pythFeeds');
```

### services/xrplClient.js
```
require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });
require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });
const { Client } = require('xrpl');
```

### services/xrplPaymentSyncWorker.js
```
require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });
require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });
const { mongoClient } = require('../utils/mongoClient');
const { xrplRequestOnServer } = require('./xrplClient');
} = require('./xrplPayments');
```

### tests/indicators.test.mjs
```
import test from "node:test";
import assert from "node:assert/strict";
} = await import("../Xcannes-/src/components/dex/XrplCandleChart/indicators.js");
```

### tests/services.test.mjs
```
import test, { mock } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const axios = require("axios");
const { formatPairKey, resolveSymbol } = await import("../services/marketDataHelpers.js");
const { fetchCurrencyRates } = await import("../services/fawazForexFeed.js");
```

### tests/walletCurrencyLines.test.mjs
```
import test from "node:test";
import assert from "node:assert/strict";
} = await import("../services/walletCurrencyLines.js");
```

### tests/walletStatement.test.mjs
```
import test from "node:test";
import assert from "node:assert/strict";
import { buildCurrencyStatement } from "../services/walletStatement.js";
```

### tests/xrplPairs.test.mjs
```
import test from "node:test";
import assert from "node:assert/strict";
```

### tests/xrplPayments.test.mjs
```
import test from "node:test";
import assert from "node:assert/strict";
import {
  normalizeXrplCurrency,
  xrplDateToJsDate,
  parsePaymentForAddress,
  shouldTrackPayment,
} from "../services/xrplPayments.js";
```

### utils/cacheClient.js
```
const { createClient } = require('redis');
```

### utils/candlestickGenerator.js
```
const { connectXRPL } = require('../services/xrplClient');
const { parseAmount } = require('./xrplHelpers');
      const { mongoClient } = require('./mongoClient');
```

### utils/mongoClient.js
```
const { MongoClient } = require('mongodb');
```

### utils/tradeTracker.js
```
const { createSubscriber } = require('./cacheClient');
const settings = require('../config/settings.json');
const { mongoClient } = require('./mongoClient');
```

### utils/xrplHelpers.js
```
const { toCurrencyObject } = require('./currency');
const { xrplRequest, xrplRequestOnServer, XRPL_SERVERS } = require('../services/xrplClient');
```
