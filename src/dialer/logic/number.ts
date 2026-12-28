/** Where a phone number is from ("🇮🇳 India · Mobile"), worked out from its digits alone. Pure, unit-tested. */

export type NumberKind = 'mobile' | 'landline' | 'tollfree' | 'service' | 'emergency' | 'international' | 'unknown';
export interface NumberInfo {
  kind: NumberKind;
  flag: string;
  label: string;
}

const COUNTRIES: Record<string, [string, string]> = {
  '1': ['🇺🇸', 'United States / Canada'], '7': ['🇷🇺', 'Russia'], '20': ['🇪🇬', 'Egypt'], '27': ['🇿🇦', 'South Africa'],
  '31': ['🇳🇱', 'Netherlands'], '33': ['🇫🇷', 'France'], '34': ['🇪🇸', 'Spain'], '39': ['🇮🇹', 'Italy'], '41': ['🇨🇭', 'Switzerland'],
  '44': ['🇬🇧', 'United Kingdom'], '46': ['🇸🇪', 'Sweden'], '49': ['🇩🇪', 'Germany'], '60': ['🇲🇾', 'Malaysia'], '61': ['🇦🇺', 'Australia'],
  '62': ['🇮🇩', 'Indonesia'], '63': ['🇵🇭', 'Philippines'], '64': ['🇳🇿', 'New Zealand'], '65': ['🇸🇬', 'Singapore'], '66': ['🇹🇭', 'Thailand'],
  '81': ['🇯🇵', 'Japan'], '82': ['🇰🇷', 'South Korea'], '84': ['🇻🇳', 'Vietnam'], '86': ['🇨🇳', 'China'], '90': ['🇹🇷', 'Turkey'],
  '91': ['🇮🇳', 'India'], '92': ['🇵🇰', 'Pakistan'], '93': ['🇦🇫', 'Afghanistan'], '94': ['🇱🇰', 'Sri Lanka'], '95': ['🇲🇲', 'Myanmar'],
  '98': ['🇮🇷', 'Iran'], '234': ['🇳🇬', 'Nigeria'], '254': ['🇰🇪', 'Kenya'], '353': ['🇮🇪', 'Ireland'], '880': ['🇧🇩', 'Bangladesh'],
  '960': ['🇲🇻', 'Maldives'], '961': ['🇱🇧', 'Lebanon'], '965': ['🇰🇼', 'Kuwait'], '966': ['🇸🇦', 'Saudi Arabia'], '968': ['🇴🇲', 'Oman'],
  '971': ['🇦🇪', 'United Arab Emirates'], '973': ['🇧🇭', 'Bahrain'], '974': ['🇶🇦', 'Qatar'], '975': ['🇧🇹', 'Bhutan'], '977': ['🇳🇵', 'Nepal'],
};

/** Indian STD codes (without the leading 0) of larger cities. */
const STD: Record<string, string> = {
  '11': 'Delhi', '20': 'Pune', '22': 'Mumbai', '33': 'Kolkata', '40': 'Hyderabad', '44': 'Chennai', '79': 'Ahmedabad', '80': 'Bengaluru',
  '120': 'Noida', '124': 'Gurugram', '135': 'Dehradun', '141': 'Jaipur', '161': 'Ludhiana', '172': 'Chandigarh', '261': 'Surat',
  '265': 'Vadodara', '361': 'Guwahati', '422': 'Coimbatore', '452': 'Madurai', '471': 'Thiruvananthapuram', '484': 'Kochi',
  '512': 'Kanpur', '522': 'Lucknow', '542': 'Varanasi', '612': 'Patna', '674': 'Bhubaneswar', '712': 'Nagpur', '731': 'Indore',
  '755': 'Bhopal', '821': 'Mysuru', '824': 'Mangaluru', '832': 'Goa', '861': 'Nellore', '863': 'Guntur', '866': 'Vijayawada',
  '870': 'Warangal', '877': 'Tirupati', '883': 'Rajahmundry', '884': 'Kakinada', '891': 'Visakhapatnam', '8518': 'Kurnool',
  '8682': 'Ongole', '8572': 'Chittoor', '8554': 'Anantapur', '8922': 'Vizianagaram', '8942': 'Srikakulam', '8816': 'Bhimavaram',
};

const EMERGENCY = new Set(['100', '101', '102', '108', '112', '1091', '1098', '181', '1930']);
const INDIA = '🇮🇳';

function indiaLandline(rest: string): NumberInfo {
  for (const len of [4, 3, 2]) {
    const city = STD[rest.slice(0, len)];
    if (city) return {kind: 'landline', flag: INDIA, label: `${city} · Landline`};
  }
  return {kind: 'landline', flag: INDIA, label: 'India · Landline'};
}

/**
 * A 10-digit national number that starts with a known area code and then 2 (how landline numbers start) is a
 * landline even when the area code begins with 6–9 like mobiles do (Guntur 0863 2…, Bengaluru 080 2…).
 */
function landlineCity(national: string): string | null {
  for (const len of [4, 3, 2]) {
    const city = STD[national.slice(0, len)];
    if (city && national.charAt(len) === '2') return city;
  }
  return null;
}

function india(national: string): NumberInfo | null {
  const city = landlineCity(national);
  if (city) return {kind: 'landline', flag: INDIA, label: `${city} · Landline`};
  if (/^[6-9]\d{9}$/.test(national)) return {kind: 'mobile', flag: INDIA, label: 'India · Mobile'};
  if (/^[1-5]\d{9}$/.test(national)) return indiaLandline(national);
  return null;
}

export function describeNumber(raw: string): NumberInfo {
  const plus = raw.trim().startsWith('+');
  const d = raw.replace(/\D/g, '');
  const none: NumberInfo = {kind: 'unknown', flag: '', label: ''};
  if (!d) return none;

  if (!plus) {
    if (EMERGENCY.has(d)) return {kind: 'emergency', flag: '', label: 'Emergency'};
    if (/^1(800|860)\d{6,7}$/.test(d)) return {kind: 'tollfree', flag: INDIA, label: 'Toll-free'};
    if (d.length >= 3 && d.length <= 6) return {kind: 'service', flag: '', label: 'Service number'};
    if (d.length === 10) return india(d) ?? none;
    if (/^0[1-9]\d{9}$/.test(d)) return india(d.slice(1)) ?? none;
    if (/^00\d{7,}$/.test(d)) return describeNumber(`+${d.slice(2)}`);
    if (/^91\d{10}$/.test(d)) return india(d.slice(2)) ?? none;
    return none;
  }

  if (d.startsWith('91')) {
    const rest = d.slice(2);
    if (/^1(800|860)/.test(rest)) return {kind: 'tollfree', flag: INDIA, label: 'Toll-free'};
    return (rest.length === 10 ? india(rest) : null) ?? {kind: 'international', flag: INDIA, label: 'India'};
  }
  for (const len of [3, 2, 1]) {
    const c = COUNTRIES[d.slice(0, len)];
    if (c) return {kind: 'international', flag: c[0], label: c[1]};
  }
  return {kind: 'international', flag: '🌐', label: 'International'};
}
