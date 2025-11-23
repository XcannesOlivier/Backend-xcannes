#!/bin/bash

# 🔍 Script de Vérification des 3 Paires Configurées
# Date: 18 Novembre 2025

echo "=============================================="
echo "🔍 VÉRIFICATION DES PAIRES DE TRADING"
echo "=============================================="
echo ""

# Couleurs
GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Compteur de problèmes
ISSUES=0

echo "📋 1. Configuration Backend (settings.json)"
echo "--------------------------------------------"

# Obtenir le chemin du script
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$(dirname "$SCRIPT_DIR")"

cd "$PROJECT_DIR" || exit 1

SETTINGS_COUNT=$(jq '.pairs | length' config/settings.json)
if [ "$SETTINGS_COUNT" -eq 3 ]; then
    echo -e "${GREEN}✅ 3 paires trouvées${NC}"
    jq -r '.pairs[] | "   - \(.base)/\(.counter)"' config/settings.json
else
    echo -e "${RED}❌ Problème: $SETTINGS_COUNT paires au lieu de 3${NC}"
    ISSUES=$((ISSUES + 1))
fi
echo ""

echo "📋 2. Configuration Frontend (lib/config.js)"
echo "--------------------------------------------"
FRONTEND_PAIRS=$(grep -A 5 "export const TRADING_PAIRS" Xcannes-/lib/config.js | grep -c "'")
if [ "$FRONTEND_PAIRS" -eq 3 ]; then
    echo -e "${GREEN}✅ 3 paires trouvées${NC}"
    grep -A 5 "export const TRADING_PAIRS" Xcannes-/lib/config.js | grep "'" | sed 's/^/   /'
else
    echo -e "${RED}❌ Problème: $FRONTEND_PAIRS paires au lieu de 3${NC}"
    ISSUES=$((ISSUES + 1))
fi
echo ""

echo "📋 4. Vérification des Paires en Dur (HARDCODED)"
echo "--------------------------------------------"
echo "Recherche de paires obsolètes (XCS/USD, XCS/EUR, XCS/BTC)..."

# Rechercher dans les fichiers JS/JSX (hors node_modules)
HARDCODED=$(grep -r "XCS/USD\|XCS/EUR\|XCS/BTC\|XCS/ETH\|XCS/GBP" \
    --include="*.js" --include="*.jsx" \
    --exclude-dir=node_modules \
    --exclude-dir=.next \
    Xcannes-/ 2>/dev/null | wc -l)

if [ "$HARDCODED" -eq 0 ]; then
    echo -e "${GREEN}✅ Aucune paire obsolète trouvée${NC}"
else
    echo -e "${YELLOW}⚠️  $HARDCODED référence(s) à des paires obsolètes trouvée(s)${NC}"
    echo "   Fichiers concernés:"
    grep -r "XCS/USD\|XCS/EUR\|XCS/BTC\|XCS/ETH\|XCS/GBP" \
        --include="*.js" --include="*.jsx" \
        --exclude-dir=node_modules \
        --exclude-dir=.next \
        Xcannes-/ 2>/dev/null | cut -d':' -f1 | sort -u | sed 's/^/   - /'
    echo ""
    echo "   ⚠️  Note: Vérifier si ce sont des commentaires ou du vrai code"
    ISSUES=$((ISSUES + 1))
fi
echo ""

echo "📋 5. Vérification Traductions SEO"
echo "--------------------------------------------"
echo "Recherche de références obsolètes dans les traductions..."

SEO_ISSUES=$(grep -r "XCS/USD\|XCS/EUR" \
    --include="common.json" \
    Xcannes-/public/locales/ 2>/dev/null | wc -l)

if [ "$SEO_ISSUES" -eq 0 ]; then
    echo -e "${GREEN}✅ Toutes les traductions SEO sont à jour${NC}"
else
    echo -e "${YELLOW}⚠️  $SEO_ISSUES traduction(s) à mettre à jour${NC}"
    grep -r "XCS/USD\|XCS/EUR" \
        --include="common.json" \
        Xcannes-/public/locales/ 2>/dev/null | sed 's/^/   /'
    ISSUES=$((ISSUES + 1))
fi
echo ""

echo "=============================================="
echo "📊 RÉSUMÉ"
echo "=============================================="

if [ "$ISSUES" -eq 0 ]; then
    echo -e "${GREEN}✅ Tout est OK ! Les 3 paires sont correctement configurées.${NC}"
    echo ""
    echo "Paires actives:"
    echo "   1. XRP/RLUSD"
    echo "   2. XCS/XRP"
    echo "   3. XCS/RLUSD"
else
    echo -e "${YELLOW}⚠️  $ISSUES problème(s) détecté(s)${NC}"
    echo ""
    echo "Vérifiez les sections ci-dessus pour plus de détails."
fi

echo ""
echo "=============================================="
echo "🚀 Prochaines Étapes (si tout est OK)"
echo "=============================================="
echo ""
echo "1. Redémarrer les services backend:"
echo "   pm2 restart mongoIndexer"
echo "   pm2 restart websocketServer"
echo "   pm2 restart marketDataAPI"
echo ""
echo "2. Rebuild le frontend:"
echo "   cd Xcannes-"
echo "   npm run build"
echo "   pm2 restart nextjs"
echo ""
echo "3. Tester l'API:"
echo "   curl http://localhost:3003/api/v1/markets | jq"
echo ""
echo "4. Ouvrir le DEX:"
echo "   http://localhost:3000/dex"
echo ""

exit $ISSUES
