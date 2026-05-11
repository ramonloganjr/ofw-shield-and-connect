// Country-aware emergency numbers for the OFW destination countries we actively support.
// Falls back to 112 (GSM standard, widely accepted) when country is unknown.
//
// Reference: https://en.wikipedia.org/wiki/List_of_emergency_telephone_numbers

interface EmergencyContact {
  label: string;
  tel: string;
}

const EMERGENCY_NUMBERS: Record<string, EmergencyContact> = {
  PH: { label: 'Emergency (911)', tel: '911' },
  US: { label: 'Emergency (911)', tel: '911' },
  CA: { label: 'Emergency (911)', tel: '911' },
  SG: { label: 'Police (999)', tel: '999' },
  GB: { label: 'Emergency (999)', tel: '999' },
  HK: { label: 'Emergency (999)', tel: '999' },
  AE: { label: 'Police (999)', tel: '999' },
  SA: { label: 'Police (999)', tel: '999' },
  KW: { label: 'Emergency (112)', tel: '112' },
  QA: { label: 'Emergency (999)', tel: '999' },
  BH: { label: 'Emergency (999)', tel: '999' },
  OM: { label: 'Emergency (9999)', tel: '9999' },
  JO: { label: 'Emergency (911)', tel: '911' },
  IL: { label: 'Police (100)', tel: '100' },
  JP: { label: 'Police (110)', tel: '110' },
  KR: { label: 'Emergency (112)', tel: '112' },
  TW: { label: 'Police (110)', tel: '110' },
  MY: { label: 'Emergency (999)', tel: '999' },
  AU: { label: 'Emergency (000)', tel: '000' },
  NZ: { label: 'Emergency (111)', tel: '111' },
  IT: { label: 'Emergency (112)', tel: '112' },
  ES: { label: 'Emergency (112)', tel: '112' },
  DE: { label: 'Emergency (112)', tel: '112' },
  FR: { label: 'Emergency (112)', tel: '112' },
};

const FALLBACK: EmergencyContact = { label: 'Emergency (112)', tel: '112' };

let cachedCountry: string | null | undefined = undefined;

function detectCountry(): string | null {
  if (cachedCountry !== undefined) return cachedCountry;

  if (typeof window !== 'undefined') {
    const stored = window.localStorage?.getItem('ofw.country');
    if (stored && /^[A-Z]{2}$/.test(stored)) {
      cachedCountry = stored;
      return cachedCountry;
    }
  }

  if (typeof navigator !== 'undefined') {
    const lang = navigator.language || (navigator.languages && navigator.languages[0]);
    if (lang) {
      const match = lang.match(/[-_]([A-Z]{2})/);
      if (match) {
        cachedCountry = match[1];
        return cachedCountry;
      }
    }
  }

  cachedCountry = null;
  return null;
}

export function setEmergencyCountry(countryCode: string | null): void {
  if (countryCode && /^[A-Z]{2}$/.test(countryCode)) {
    cachedCountry = countryCode;
    if (typeof window !== 'undefined') {
      window.localStorage?.setItem('ofw.country', countryCode);
    }
  } else {
    cachedCountry = null;
    if (typeof window !== 'undefined') {
      window.localStorage?.removeItem('ofw.country');
    }
  }
}

export function getEmergencyContact(): EmergencyContact {
  const country = detectCountry();
  if (country && EMERGENCY_NUMBERS[country]) return EMERGENCY_NUMBERS[country];
  return FALLBACK;
}
