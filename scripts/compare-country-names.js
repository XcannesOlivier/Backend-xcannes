#!/usr/bin/env node

const fs = require('fs');
const path = require('path');

// Lire LanguageSwitcher.jsx
const switcherPath = path.join(__dirname, '../Xcannes-/components/LanguageSwitcher.jsx');
const switcherContent = fs.readFileSync(switcherPath, 'utf8');

// Extraire tous les pays du LanguageSwitcher
const countryMatches = switcherContent.matchAll(/country: "([^"]+)"/g);
const switcherCountries = new Set();
for (const match of countryMatches) {
  switcherCountries.add(match[1]);
}

// Pays dans MongoDB (copié depuis la requête)
const mongoCountries = new Set([
  'Afghanistan', 'Albania', 'Algeria', 'Andorra', 'Angola', 'Antigua and Barbuda', 
  'Argentina', 'Armenia', 'Australia', 'Austria', 'Azerbaijan', 'Bahamas', 'Bahrain', 
  'Bangladesh', 'Barbados', 'Belarus', 'Belgium', 'Belize', 'Benin', 'Bhutan', 'Bolivia', 
  'Bosnia and Herzegovina', 'Botswana', 'Brunei', 'Bulgaria', 'Burkina Faso', 'Burundi', 
  'Cambodia', 'Cameroon', 'Cape Verde', 'Central African Republic', 'Chad', 'China', 
  'Colombia', 'Comoros', 'Congo', 'Costa Rica', 'Croatia', 'Cuba', 'Cyprus', 
  'Czech Republic', "Côte d'Ivoire", 'Democratic Republic of the Congo', 'Denmark', 
  'Djibouti', 'Dominica', 'Dominican Republic', 'Ecuador', 'El Salvador', 
  'Equatorial Guinea', 'Eritrea', 'Estonia', 'Ethiopia', 'Fiji', 'Finland', 'France', 
  'Gabon', 'Gambia', 'Georgia', 'Germany', 'Ghana', 'Greece', 'Grenada', 'Guatemala', 
  'Guinea', 'Guinea-Bissau', 'Guyana', 'Haiti', 'Honduras', 'Hungary', 'Iceland', 'India', 
  'Indonesia', 'Iran', 'Iraq', 'Ireland', 'Israel', 'Italy', 'Jamaica', 'Japan', 'Jordan', 
  'Kazakhstan', 'Kenya', 'Kiribati', 'Kosovo', 'Kyrgyzstan', 'Laos', 'Latvia', 'Lebanon', 
  'Lesotho', 'Liberia', 'Libya', 'Lithuania', 'Luxembourg', 'Madagascar', 'Malawi', 
  'Malaysia', 'Maldives', 'Mali', 'Malta', 'Marshall Islands', 'Mauritania', 'Mauritius', 
  'Mexico', 'Micronesia', 'Moldova', 'Monaco', 'Mongolia', 'Montenegro', 'Morocco', 
  'Mozambique', 'Myanmar', 'Namibia', 'Nauru', 'Nepal', 'Netherlands', 'New Zealand', 
  'Nicaragua', 'Niger', 'North Korea', 'North Macedonia', 'Norway', 'Oman', 'Pakistan', 
  'Palau', 'Panama', 'Papua New Guinea', 'Paraguay', 'Peru', 'Philippines', 'Poland', 
  'Portugal', 'Qatar', 'Romania', 'Russia', 'Rwanda', 'Saint Kitts and Nevis', 
  'Saint Lucia', 'Saint Vincent and the Grenadines', 'Samoa', 'San Marino', 'Saudi Arabia', 
  'Senegal', 'Serbia', 'Sierra Leone', 'Singapore', 'Slovakia', 'Slovenia', 
  'Solomon Islands', 'Somalia', 'South Africa', 'South Korea', 'South Sudan', 'Spain', 
  'Sri Lanka', 'Sudan', 'Suriname', 'Sweden', 'Switzerland', 'Syria', 'São Tomé and Príncipe', 
  'Tajikistan', 'Tanzania', 'Thailand', 'Timor-Leste', 'Togo', 'Tonga', 
  'Trinidad and Tobago', 'Tunisia', 'Turkey', 'Turkmenistan', 'Uganda', 'Ukraine', 
  'United Arab Emirates', 'United Kingdom', 'United States', 'Uruguay', 'Uzbekistan', 
  'Vanuatu', 'Vatican City', 'Venezuela', 'Vietnam', 'Yemen', 'Zambia', 'Zimbabwe'
]);

console.log('\n📊 COMPARAISON DES NOMS DE PAYS\n');
console.log(`LanguageSwitcher: ${switcherCountries.size} pays`);
console.log(`MongoDB: ${mongoCountries.size} pays\n`);

// Pays dans Switcher qui ne correspondent pas exactement à MongoDB
console.log('❌ PAYS DANS SWITCHER QUI NE MATCHENT PAS MONGODB:');
const mismatches = [];
for (const country of switcherCountries) {
  if (!mongoCountries.has(country)) {
    const similar = Array.from(mongoCountries).find(m => 
      m.toLowerCase().includes(country.toLowerCase()) || 
      country.toLowerCase().includes(m.toLowerCase())
    );
    mismatches.push({ switcher: country, mongo: similar || 'NON TROUVÉ' });
    console.log(`  "${country}" → devrait être "${similar || 'NON TROUVÉ'}"`);
  }
}

console.log(`\nTotal: ${mismatches.length} différences trouvées\n`);

// Pays dans MongoDB qui n'ont pas de bouton dans Switcher
const missingInSwitcher = Array.from(mongoCountries).filter(m => !switcherCountries.has(m));
console.log(`⚠️  PAYS DANS MONGODB SANS BOUTON DANS SWITCHER: ${missingInSwitcher.length}`);
console.log(missingInSwitcher.slice(0, 10).join(', ') + (missingInSwitcher.length > 10 ? '...' : ''));
