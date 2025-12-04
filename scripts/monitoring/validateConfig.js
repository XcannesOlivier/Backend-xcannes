#!/usr/bin/env node
/**
 * Valide tous les fichiers JSON présents dans le dossier ./config.
 * Échoue (code 1) si un fichier n'est pas un JSON valide.
 */

const fs = require('fs');
const path = require('path');

const CONFIG_DIR = path.resolve(__dirname, '../../config');

function isJsonFile(file) {
  return file.toLowerCase().endsWith('.json');
}

function validateFile(filePath) {
  const content = fs.readFileSync(filePath, 'utf8');
  JSON.parse(content); // Lève si invalide
}

function main() {
  if (!fs.existsSync(CONFIG_DIR)) {
    console.error(`❌ Dossier de configuration introuvable: ${CONFIG_DIR}`);
    process.exit(1);
  }

  const files = fs.readdirSync(CONFIG_DIR).filter(isJsonFile);
  if (!files.length) {
    console.warn('⚠️ Aucun fichier JSON trouvé dans ./config');
    return;
  }

  let hasError = false;

  for (const file of files) {
    const fullPath = path.join(CONFIG_DIR, file);
    try {
      validateFile(fullPath);
      console.log(`✅ ${file} valide`);
    } catch (error) {
      hasError = true;
      console.error(`❌ ${file} invalide: ${error.message}`);
    }
  }

  if (hasError) {
    process.exit(1);
  } else {
    console.log('🎉 Toutes les configurations JSON sont valides.');
  }
}

main();
