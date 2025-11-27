#!/bin/bash

# 🚀 Script de vérification complète de la pipeline Pyth Network
# Exécute les 5 scripts de monitoring en séquence

# Couleurs
GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
CYAN='\033[0;36m'
NC='\033[0m' # No Color

# Compteurs
TESTS_TOTAL=0
TESTS_REUSSIS=0
TESTS_ECHOUES=0

echo -e "${CYAN}╔════════════════════════════════════════════════════════════╗${NC}"
echo -e "${CYAN}║     VÉRIFICATION COMPLÈTE PIPELINE PYTH NETWORK            ║${NC}"
echo -e "${CYAN}╚════════════════════════════════════════════════════════════╝${NC}"
echo ""

# Fonction pour exécuter un script
run_script() {
    local script_num=$1
    local script_path=$2
    local script_name=$3
    local emoji=$4
    
    echo -e "${BLUE}═══════════════════════════════════════════════════════════${NC}"
    echo -e "${BLUE}${emoji} ÉTAPE ${script_num}/5 : ${script_name}${NC}"
    echo -e "${BLUE}═══════════════════════════════════════════════════════════${NC}"
    echo ""
    
    # Exécuter le script et capturer le code de sortie
    if node "$script_path"; then
        echo ""
        echo -e "${GREEN}✅ Script ${script_num} : SUCCÈS${NC}"
        ((TESTS_REUSSIS++))
    else
        echo ""
        echo -e "${RED}❌ Script ${script_num} : ÉCHEC${NC}"
        ((TESTS_ECHOUES++))
        
        # Demander si on continue
        read -p "⚠️  Continuer malgré l'erreur ? (O/n) " -n 1 -r
        echo
        if [[ ! $REPLY =~ ^[Oo]$ ]] && [[ ! $REPLY =~ ^$ ]]; then
            echo -e "${YELLOW}⛔ Tests interrompus${NC}"
            exit 1
        fi
    fi
    
    ((TESTS_TOTAL++))
    echo ""
}

# Se placer dans le répertoire racine
cd /root/xcannes-dex || {
    echo -e "${RED}❌ Erreur : Impossible d'accéder à /root/xcannes-dex${NC}"
    exit 1
}

# Script 1 : Hermes API
run_script 1 \
    "scripts/monitoring/1-verifier-entree-donnees-pyth.js" \
    "Réception données Pyth Network (Hermes API)" \
    "📡"

# Script 2 : Redis
run_script 2 \
    "scripts/monitoring/2-verifier-stockage-redis.js" \
    "Stockage Redis (cache)" \
    "💾"

# Script 3 : MongoDB
run_script 3 \
    "scripts/monitoring/3-verifier-stockage-mongodb.js" \
    "Stockage MongoDB (historique + candles)" \
    "📊"

# Script 4 : API REST
run_script 4 \
    "scripts/monitoring/4-verifier-api-rest.js" \
    "API REST Backend (289 endpoints)" \
    "🌐"

# Script 5 : Frontend (changer de répertoire)
cd Xcannes- || {
    echo -e "${RED}❌ Erreur : Impossible d'accéder à Xcannes-/${NC}"
    exit 1
}

run_script 5 \
    "scripts/5-verifier-frontend.js" \
    "Frontend Hook (useExternalPrice)" \
    "🖥️"

# Retour au répertoire racine
cd /root/xcannes-dex

# Résumé final
echo ""
echo -e "${CYAN}╔════════════════════════════════════════════════════════════╗${NC}"
echo -e "${CYAN}║                     RÉSUMÉ GLOBAL                          ║${NC}"
echo -e "${CYAN}╚════════════════════════════════════════════════════════════╝${NC}"
echo ""

POURCENTAGE=$((TESTS_REUSSIS * 100 / TESTS_TOTAL))

echo -e "📊 Scripts exécutés    : ${TESTS_TOTAL}/5"

if [ $TESTS_REUSSIS -eq $TESTS_TOTAL ]; then
    echo -e "✅ Scripts réussis     : ${GREEN}${TESTS_REUSSIS}/${TESTS_TOTAL}${NC}"
else
    echo -e "✅ Scripts réussis     : ${YELLOW}${TESTS_REUSSIS}/${TESTS_TOTAL}${NC}"
fi

if [ $TESTS_ECHOUES -eq 0 ]; then
    echo -e "❌ Scripts échoués     : ${GREEN}${TESTS_ECHOUES}/${TESTS_TOTAL}${NC}"
else
    echo -e "❌ Scripts échoués     : ${RED}${TESTS_ECHOUES}/${TESTS_TOTAL}${NC}"
fi

echo -e "📈 Taux de réussite    : ${POURCENTAGE}%"

echo ""
echo -e "${CYAN}════════════════════════════════════════════════════════════${NC}"

# Message final
if [ $TESTS_ECHOUES -eq 0 ]; then
    echo -e "${GREEN}🎉 FÉLICITATIONS : Toute la pipeline Pyth est opérationnelle !${NC}"
    echo -e "${GREEN}   Les données circulent correctement de Hermes jusqu'au frontend.${NC}"
    exit 0
else
    echo -e "${YELLOW}⚠️  ATTENTION : ${TESTS_ECHOUES} script(s) ont échoué.${NC}"
    echo -e "${YELLOW}   Consultez les logs ci-dessus pour plus de détails.${NC}"
    exit 1
fi
