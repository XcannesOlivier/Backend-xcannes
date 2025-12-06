#!/bin/bash

# Script de monitoring du chargement des news RSS
# Affiche en temps réel l'évolution de l'import des articles

echo "🚀 Démarrage du monitoring du chargement RSS..."
echo "================================================"
echo ""

# Couleurs
GREEN='\033[0;32m'
BLUE='\033[0;34m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m' # No Color

# Compteur
iteration=0
previous_count=0

# Fonction pour afficher les stats
show_stats() {
    local current_count=$1
    local countries=$2
    local languages=$3
    local new_articles=$((current_count - previous_count))
    
    echo -e "${BLUE}[$(date '+%H:%M:%S')]${NC} Articles: ${GREEN}${current_count}${NC} | Pays: ${YELLOW}${countries}${NC} | Langues: ${YELLOW}${languages}${NC} | Δ: ${GREEN}+${new_articles}${NC}"
    
    previous_count=$current_count
}

echo "Attente du démarrage du service RSS..."
echo ""

# Boucle de monitoring
while true; do
    iteration=$((iteration + 1))
    
    # Récupérer les stats depuis MongoDB
    stats=$(mongosh xcannes_dex --quiet --eval "
        print(db.news_articles.countDocuments({}));
        print(db.news_articles.distinct('country').length);
        print(db.news_articles.distinct('language').length);
    " 2>/dev/null | grep -v "^$")
    
    if [ -n "$stats" ]; then
        count=$(echo "$stats" | sed -n '1p')
        countries=$(echo "$stats" | sed -n '2p')
        languages=$(echo "$stats" | sed -n '3p')
        
        # Afficher les stats
        show_stats "$count" "$countries" "$languages"
        
        # Toutes les 10 itérations (30 secondes), afficher un résumé détaillé
        if [ $((iteration % 10)) -eq 0 ]; then
            echo ""
            echo -e "${YELLOW}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
            echo -e "${YELLOW}        RÉSUMÉ (après $((iteration * 3)) secondes)${NC}"
            echo -e "${YELLOW}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
            
            # Top 10 pays
            echo -e "\n${BLUE}📊 Top 10 pays:${NC}"
            mongosh xcannes_dex --quiet --eval "
                db.news_articles.aggregate([
                    {$group: {_id: '\$country', count: {\$sum: 1}}},
                    {$sort: {count: -1}},
                    {$limit: 10}
                ]).forEach(function(doc) {
                    print('   ' + doc._id + ': ' + doc.count);
                });
            " 2>/dev/null | grep -v "^$"
            
            # Top 10 langues
            echo -e "\n${BLUE}🗣️  Top 10 langues:${NC}"
            mongosh xcannes_dex --quiet --eval "
                db.news_articles.aggregate([
                    {$group: {_id: '\$language', count: {\$sum: 1}}},
                    {$sort: {count: -1}},
                    {$limit: 10}
                ]).forEach(function(doc) {
                    print('   ' + doc._id + ': ' + doc.count);
                });
            " 2>/dev/null | grep -v "^$"
            
            echo -e "${YELLOW}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
            echo ""
        fi
    else
        echo -e "${RED}[$(date '+%H:%M:%S')] Erreur de connexion à MongoDB${NC}"
    fi
    
    # Attendre 3 secondes
    sleep 3
done
