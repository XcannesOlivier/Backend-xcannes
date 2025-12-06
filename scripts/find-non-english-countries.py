#!/usr/bin/env python3
"""
Script pour identifier les pays NON-anglophones qui ont encore des flux RSS en anglais
"""

import re

# Pays où l'anglais EST une langue officielle (ne pas corriger)
ENGLISH_OFFICIAL_COUNTRIES = {
    'United States', 'United Kingdom', 'Canada', 'Australia', 'New Zealand',
    'Ireland', 'South Africa', 'Singapore', 'Philippines', 'India',
    'Jamaica', 'Trinidad and Tobago', 'Bahamas', 'Barbados', 'Belize',
    'Botswana', 'Cameroon', 'Fiji', 'Gambia', 'Ghana', 'Grenada',
    'Guyana', 'Kenya', 'Lesotho', 'Liberia', 'Malawi', 'Malta',
    'Mauritius', 'Namibia', 'Nigeria', 'Pakistan', 'Papua New Guinea',
    'Rwanda', 'Saint Lucia', 'Saint Vincent and the Grenadines',
    'Samoa', 'Seychelles', 'Sierra Leone', 'Solomon Islands',
    'Swaziland', 'Tanzania', 'Tonga', 'Uganda', 'Vanuatu',
    'Zambia', 'Zimbabwe', 'Hong Kong', 'Antigua and Barbuda',
    'Dominica', 'Kiribati', 'Micronesia', 'Palau', 'Saint Kitts and Nevis',
    'Tuvalu', 'Marshall Islands', 'Nauru', 'Bermuda', 'Gibraltar',
    'Cayman Islands', 'British Virgin Islands', 'Turks and Caicos Islands',
    'Falkland Islands', 'Sudan', 'South Sudan', 'Ethiopia'
}

def extract_countries_with_english(file_path):
    """Extraire tous les pays qui ont des flux en anglais"""
    with open(file_path, 'r', encoding='utf-8') as f:
        content = f.read()
    
    # Pattern pour trouver les flux RSS
    pattern = r"// (🇦-🇿{2}) ([^\n]+)\n.*?language: 'English',\s+country: '([^']+)'"
    matches = re.findall(pattern, content, re.DOTALL)
    
    # Alternative pattern plus simple
    lines = content.split('\n')
    countries_with_english = []
    
    current_country = None
    for i, line in enumerate(lines):
        if line.strip().startswith('// 🇦') or line.strip().startswith('// 🇧') or \
           line.strip().startswith('// 🇨') or line.strip().startswith('// 🇩') or \
           line.strip().startswith('// 🇪') or line.strip().startswith('// 🇫') or \
           line.strip().startswith('// 🇬') or line.strip().startswith('// 🇭') or \
           line.strip().startswith('// 🇮') or line.strip().startswith('// 🇯') or \
           line.strip().startswith('// 🇰') or line.strip().startswith('// 🇱') or \
           line.strip().startswith('// 🇲') or line.strip().startswith('// 🇳') or \
           line.strip().startswith('// 🇴') or line.strip().startswith('// 🇵') or \
           line.strip().startswith('// 🇶') or line.strip().startswith('// 🇷') or \
           line.strip().startswith('// 🇸') or line.strip().startswith('// 🇹') or \
           line.strip().startswith('// 🇺') or line.strip().startswith('// 🇻') or \
           line.strip().startswith('// 🇼') or line.strip().startswith('// 🇽') or \
           line.strip().startswith('// 🇾') or line.strip().startswith('// 🇿'):
            current_country = line.strip()[5:]  # Remove '// 🇦🇧 '
        
        if "language: 'English'," in line and current_country:
            # Extraire le pays de la ligne suivante
            for j in range(i, min(i+10, len(lines))):
                if "country: '" in lines[j]:
                    country_match = re.search(r"country: '([^']+)'", lines[j])
                    if country_match:
                        country = country_match.group(1)
                        if country not in ENGLISH_OFFICIAL_COUNTRIES:
                            countries_with_english.append(country)
                    break
    
    return list(set(countries_with_english))

# Lire le fichier
file_path = '/root/xcannes-dex/services/newsFeedService.js'
non_english_countries = extract_countries_with_english(file_path)

print(f"🌍 Pays NON-anglophones avec flux RSS en anglais: {len(non_english_countries)}\n")
for country in sorted(non_english_countries):
    print(f"  • {country}")
