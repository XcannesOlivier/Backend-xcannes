const { Wallet } = require('xrpl');

const walletCount = 30;

console.log("📦 Génération de 30 wallets XRP (à copier dans ton .env) :\n");

for (let i = 1; i <= walletCount; i++) {
    const wallet = Wallet.generate();
    const seed = wallet.seed;
    const address = wallet.classicAddress;

    console.log(`BOT_SEED_${i}=${seed}`);
    console.log(`BOT_ADDR_${i}=${address}`);
    console.log('--------------------------');
}
