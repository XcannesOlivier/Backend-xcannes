#!/bin/bash
# check-cert-pins.sh — Vérifie que les pins SPKI du certificat actuel
# correspondent à ceux configurés dans les fichiers de certificate pinning.
#
# Usage: ./scripts/check-cert-pins.sh
# Retourne exit code 0 si OK, 1 si divergence détectée.
#
# Conseil: ajouter en cron hebdomadaire:
#   0 9 * * 1 /root/xcannes-dex/scripts/check-cert-pins.sh || echo "CERT PIN MISMATCH" | mail -s "ALERTE PIN" admin@xcannes.com

set -euo pipefail

DOMAIN="api.xcannes.com"
SECURITY_DIR="$(cd "$(dirname "$0")/../xcannes-wallet-native/security" && pwd)"
ANDROID_CONFIG="$SECURITY_DIR/android/network_security_config.xml"
IOS_CONFIG="$SECURITY_DIR/ios/CertPinning.plist"

# --- Extraire le pin SPKI SHA-256 du certificat live (leaf) ---
LIVE_PIN=$(echo | openssl s_client -connect "$DOMAIN:443" -servername "$DOMAIN" 2>/dev/null \
  | openssl x509 -pubkey -noout 2>/dev/null \
  | openssl pkey -pubin -outform DER 2>/dev/null \
  | openssl dgst -sha256 -binary \
  | openssl base64 -A)

if [[ -z "$LIVE_PIN" ]]; then
  echo "❌ Impossible de récupérer le pin du certificat live pour $DOMAIN"
  exit 1
fi

echo "🔑 Pin SPKI live ($DOMAIN): $LIVE_PIN"

# --- Extraire les pins configurés (Android) ---
ANDROID_PINS=$(grep -oP '(?<=>)[A-Za-z0-9+/=]+(?=</pin>)' "$ANDROID_CONFIG" 2>/dev/null || true)

# --- Extraire les pins configurés (iOS) ---
IOS_PINS=$(grep -A1 'SPKI-SHA256-BASE64' "$IOS_CONFIG" 2>/dev/null | grep '<string>' | sed 's/.*<string>//;s/<\/string>.*//' || true)

# --- Combiner et dédupliquer ---
ALL_PINS=$(echo -e "$ANDROID_PINS\n$IOS_PINS" | sort -u | grep -v '^$')

echo ""
echo "📌 Pins configurés:"
echo "$ALL_PINS" | while read -r pin; do
  if [[ "$pin" == "$LIVE_PIN" ]]; then
    echo "  ✅ $pin (MATCH — leaf)"
  else
    echo "  📎 $pin (CA ou backup)"
  fi
done

# --- Vérifier que le pin live est dans la liste ---
MATCH=false
while IFS= read -r pin; do
  if [[ "$pin" == "$LIVE_PIN" ]]; then
    MATCH=true
    break
  fi
done <<< "$ALL_PINS"

echo ""
if $MATCH; then
  echo "✅ Le certificat live correspond à un pin configuré."

  # --- Vérifier la date d'expiration du pinning Android ---
  ANDROID_EXPIRY=$(grep -oP 'expiration="\K[^"]+' "$ANDROID_CONFIG" 2>/dev/null || true)
  if [[ -n "$ANDROID_EXPIRY" ]]; then
    EXPIRY_TS=$(date -d "$ANDROID_EXPIRY" +%s 2>/dev/null || true)
    NOW_TS=$(date +%s)
    if [[ -n "$EXPIRY_TS" ]]; then
      DAYS_LEFT=$(( (EXPIRY_TS - NOW_TS) / 86400 ))
      if [[ $DAYS_LEFT -lt 90 ]]; then
        echo "⚠️  Pinning Android expire dans $DAYS_LEFT jours ($ANDROID_EXPIRY) — renouveler bientôt !"
      else
        echo "📅 Pinning Android expire le $ANDROID_EXPIRY ($DAYS_LEFT jours restants)"
      fi
    fi
  fi

  exit 0
else
  echo "🔴 ALERTE : Le pin du certificat live ne correspond à AUCUN pin configuré !"
  echo "   Live: $LIVE_PIN"
  echo "   Configurés: $(echo "$ALL_PINS" | tr '\n' ' ')"
  echo ""
  echo "   → Mettre à jour les fichiers de pinning AVANT la prochaine release mobile."
  exit 1
fi
