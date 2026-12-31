import { googlePlacesKey as bundledPlacesKey } from './googlePlacesKey';

export type AddressPrediction = { placeId: string; description: string; mainText?: string };
export type AddressCoordinates = { lat: number; lng: number };

export function addressCoordinates(latitude: unknown, longitude: unknown): AddressCoordinates | undefined {
  const numberOf = (value: unknown) =>
    typeof value === 'number' || (typeof value === 'string' && value.trim()) ? Number(value) : NaN;
  const lat = numberOf(latitude);
  const lng = numberOf(longitude);
  if (!(Math.abs(lat) <= 90 && Math.abs(lng) <= 180)) return undefined;
  return { lat, lng };
}

export type PlaceAddress = { coordinates?: AddressCoordinates; street: string; houseNumber: string; postcode: string; city: string; formattedAddress?: string };

const API_KEY = (bundledPlacesKey || process.env.EXPO_PUBLIC_GOOGLE_PLACES_KEY || '').trim();
const API_ROOT = 'https://places.googleapis.com/v1';
const LEGACY_ROOT = 'https://maps.googleapis.com/maps/api/place';

export const isGooglePlacesConfigured = () => Boolean(API_KEY);

function languageCode(language: string) {
  return language === 'ar' ? 'ar' : language === 'nl' ? 'nl' : 'en';
}

function isPlusCode(value: string): boolean {
  return /^[A-Z0-9]{4,}\+[A-Z0-9]{2,}$/i.test(value.trim());
}

function isAbortError(reason: unknown) {
  return reason instanceof Error && reason.name === 'AbortError';
}

export async function findAddressPredictions(input: string, language: string, signal: AbortSignal): Promise<AddressPrediction[]> {
  if (!API_KEY || !input.trim()) return [];
  try {
    const response = await fetch(`${API_ROOT}/places:autocomplete`, {
      method: 'POST',
      signal,
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': API_KEY,
        'X-Goog-FieldMask': 'suggestions.placePrediction.placeId,suggestions.placePrediction.text.text,suggestions.placePrediction.structuredFormat.mainText.text',
      },
      body: JSON.stringify({
        input: input.trim(),
        includedRegionCodes: ['nl', 'in'],
        languageCode: languageCode(language),
        regionCode: 'nl',
      }),
    });
    if (response.ok) {
      const payload = await response.json() as {
        suggestions?: { placePrediction?: { placeId?: string; text?: { text?: string }; structuredFormat?: { mainText?: { text?: string } } } }[];
      };
      return (payload.suggestions ?? []).flatMap(({ placePrediction }) =>
        placePrediction?.placeId && placePrediction.text?.text
          ? [{ placeId: placePrediction.placeId, description: placePrediction.text.text, mainText: placePrediction.structuredFormat?.mainText?.text }]
          : [],
      );
    }
  } catch (reason) {
    if (isAbortError(reason)) throw reason;
  }
  return findLegacyAddressPredictions(input, language, signal);
}

async function findLegacyAddressPredictions(input: string, language: string, signal: AbortSignal): Promise<AddressPrediction[]> {
  const params = new URLSearchParams({
    input: input.trim(),
    key: API_KEY,
    language: languageCode(language),
    components: 'country:nl|country:in',
  });
  const response = await fetch(`${LEGACY_ROOT}/autocomplete/json?${params.toString()}`, { signal });
  const payload = await response.json() as {
    status?: string;
    error_message?: string;
    predictions?: { place_id?: string; description?: string; structured_formatting?: { main_text?: string } }[];
  };
  if (!response.ok || (payload.status && payload.status !== 'OK' && payload.status !== 'ZERO_RESULTS')) {
    throw new Error(`Places autocomplete failed (${payload.status || response.status})`);
  }
  return (payload.predictions ?? []).flatMap((prediction) =>
    prediction.place_id && prediction.description
      ? [{ placeId: prediction.place_id, description: prediction.description, mainText: prediction.structured_formatting?.main_text }]
      : [],
  );
}

export function parseAddressText(value: string): Pick<PlaceAddress, 'street' | 'houseNumber'> {
  const firstPart = value.split(',').map((item) => item.trim()).find(Boolean) ?? '';
  const trailingNumber = firstPart.match(/^(.+?)[,\s]+(?:no\.?\s*)?(\d+[A-Za-z]?(?:[-/]\d+[A-Za-z]?)?(?:\s+(?:bis|[A-Za-z]))?)$/i);
  if (trailingNumber) return { street: trailingNumber[1].trim(), houseNumber: trailingNumber[2].trim() };
  const leadingNumber = firstPart.match(/^(\d+[A-Za-z]?(?:[-/]\d+[A-Za-z]?)?(?:\s+(?:bis|[A-Za-z]))?)\s+(.+)$/i);
  if (leadingNumber) return { street: leadingNumber[2].trim(), houseNumber: leadingNumber[1].trim() };
  return { street: firstPart, houseNumber: '' };
}

export function parseAddressFallback(value: string): PlaceAddress {
  const parts = value.split(',').map((part) => part.trim()).filter(Boolean);
  const { street, houseNumber } = parseAddressText(parts[0] ?? '');
  const postcodeMatch = value.match(/\b\d{4}\s?[A-Z]{2}\b|\b\d{6}\b/i);
  const postcode = postcodeMatch?.[0] ?? '';
  const postcodeIndex = postcode ? parts.findIndex((part) => part.toLocaleLowerCase().includes(postcode.toLocaleLowerCase())) : -1;
  const postcodePart = postcodeIndex >= 0 ? parts[postcodeIndex] : '';
  const cityInPostcodePart = postcodePart
    .replace(new RegExp(postcode.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'), '')
    .replace(/[\d,]/g, ' ')
    .trim();
  const city = /^\d{6}$/.test(postcode) && postcodeIndex > 0
    ? parts[postcodeIndex - 1]
    : cityInPostcodePart || (postcodeIndex > 0 ? parts[postcodeIndex - 1] : '');
  return { street, houseNumber, postcode, city };
}

function placeAddressFromComponents(
  components: { type: string; longText: string }[],
  formattedAddress: string,
  location?: { latitude?: number; longitude?: number },
): PlaceAddress {
  const component = (type: string) => components.find((item) => item.type === type)?.longText ?? '';
  const parsed = parseAddressText(formattedAddress);
  const rawStreet = component('route') || component('premise');
  const parsedStreet = parseAddressText(rawStreet);
  const componentNumber = component('street_number');
  // Google normally provides route + street_number separately. Some results
  // include the number in route/premise, so normalize it before filling fields.
  const streetCandidate = (parsedStreet.houseNumber ? parsedStreet.street : rawStreet) || parsed.street;
  // Place results can expose an Open Location Code as `route` or as the
  // first part of the formatted address. It is a map coordinate, not a street.
  const street = isPlusCode(streetCandidate) ? '' : streetCandidate;
  const houseNumber = componentNumber || parsedStreet.houseNumber || parsed.houseNumber;
  const postcode = component('postal_code') || formattedAddress.match(/\b\d{4}\s?[A-Z]{2}\b|\b\d{6}\b/i)?.[0] || '';
  const postcodeSegment = formattedAddress.split(',').map((part) => part.trim()).find((part) => postcode && part.toLocaleLowerCase().includes(postcode.toLocaleLowerCase())) ?? '';
  const cityFromPostcode = postcodeSegment
    .replace(new RegExp(postcode.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'), '')
    .replace(/[\d,]/g, ' ')
    .trim();
  return {
    coordinates: addressCoordinates(location?.latitude, location?.longitude),
    street: street.trim(),
    houseNumber: houseNumber.trim(),
    postcode,
    city: component('locality')
      || component('postal_town')
      || component('sublocality_level_1')
      || component('sublocality')
      || component('administrative_area_level_3')
      || component('administrative_area_level_2')
      || cityFromPostcode,
    formattedAddress: formattedAddress.trim() || undefined,
  };
}

function geocodeResultScore(result: { types?: string[]; address_components?: { types?: string[] }[] }) {
  const types = result.types ?? [];
  const componentTypes = new Set((result.address_components ?? []).flatMap((item) => item.types ?? []));
  let score = 0;
  if (types.includes('street_address')) score += 8;
  if (types.includes('premise')) score += 6;
  if (types.includes('subpremise')) score += 4;
  if (componentTypes.has('route')) score += 4;
  if (componentTypes.has('street_number')) score += 3;
  if (componentTypes.has('postal_code')) score += 2;
  if (componentTypes.has('locality') || componentTypes.has('postal_town')) score += 2;
  if (types.includes('plus_code') || componentTypes.has('plus_code')) score -= 6;
  return score;
}

export async function getPlaceAddress(placeId: string, language: string): Promise<PlaceAddress> {
  if (!API_KEY) throw new Error('Google Places API key is not configured');
  try {
    const response = await fetch(`${API_ROOT}/places/${encodeURIComponent(placeId)}?languageCode=${languageCode(language)}&regionCode=nl`, {
      headers: {
        'X-Goog-Api-Key': API_KEY,
        'X-Goog-FieldMask': 'addressComponents,formattedAddress,location',
      },
    });
    if (response.ok) {
      const payload = await response.json() as {
        addressComponents?: { longText?: string; shortText?: string; types?: string[] }[];
        formattedAddress?: string;
        location?: { latitude?: number; longitude?: number };
      };
      return placeAddressFromComponents(
        (payload.addressComponents ?? []).flatMap((item) =>
          (item.types ?? []).map((type) => ({ type, longText: item.longText ?? '' })),
        ),
        payload.formattedAddress ?? '',
        payload.location,
      );
    }
  } catch (reason) {
    if (isAbortError(reason)) throw reason;
  }
  return getLegacyPlaceAddress(placeId, language);
}

async function getLegacyPlaceAddress(placeId: string, language: string): Promise<PlaceAddress> {
  const params = new URLSearchParams({
    place_id: placeId,
    key: API_KEY,
    language: languageCode(language),
    fields: 'address_component,formatted_address,geometry',
  });
  const response = await fetch(`${LEGACY_ROOT}/details/json?${params.toString()}`);
  const payload = await response.json() as {
    status?: string;
    result?: {
      address_components?: { long_name?: string; types?: string[] }[];
      formatted_address?: string;
      geometry?: { location?: { lat?: number; lng?: number } };
    };
  };
  if (!response.ok || payload.status !== 'OK' || !payload.result) {
    throw new Error(`Place details failed (${payload.status || response.status})`);
  }
  return placeAddressFromComponents(
    (payload.result.address_components ?? []).flatMap((item) =>
      (item.types ?? []).map((type) => ({ type, longText: item.long_name ?? '' })),
    ),
    payload.result.formatted_address ?? '',
    {
      latitude: payload.result.geometry?.location?.lat,
      longitude: payload.result.geometry?.location?.lng,
    },
  );
}

export async function reverseGeocodeCoordinates(latitude: number, longitude: number, language: string): Promise<PlaceAddress | null> {
  if (!API_KEY) return null;
  const params = new URLSearchParams({
    latlng: `${latitude},${longitude}`,
    key: API_KEY,
    language: languageCode(language),
  });
  const response = await fetch(`https://maps.googleapis.com/maps/api/geocode/json?${params.toString()}`);
  const payload = await response.json() as {
    status?: string;
    results?: {
      types?: string[];
      address_components?: { long_name?: string; types?: string[] }[];
      formatted_address?: string;
      geometry?: { location?: { lat?: number; lng?: number } };
    }[];
  };
  const results = payload.results ?? [];
  const result = [...results].sort((left, right) => geocodeResultScore(right) - geocodeResultScore(left))[0];
  if (!response.ok || payload.status !== 'OK' || !result) return null;
  return placeAddressFromComponents(
    (result.address_components ?? []).flatMap((item) =>
      (item.types ?? []).map((type) => ({ type, longText: item.long_name ?? '' })),
    ),
    result.formatted_address ?? '',
    {
      latitude: result.geometry?.location?.lat ?? latitude,
      longitude: result.geometry?.location?.lng ?? longitude,
    },
  );
}

export function mergePlaceAddress(primary: PlaceAddress | null, fallback: PlaceAddress | null): PlaceAddress | null {
  if (!primary && !fallback) return null;
  const street = primary?.street || fallback?.street || '';
  const houseNumber = primary?.houseNumber || fallback?.houseNumber || '';
  const formattedAddress = primary?.formattedAddress || fallback?.formattedAddress;
  const parsed = parseAddressText(formattedAddress?.split(',')[0] ?? '');
  return {
    coordinates: primary?.coordinates ?? fallback?.coordinates,
    street: street || (isPlusCode(parsed.street) ? '' : parsed.street),
    houseNumber: houseNumber || parsed.houseNumber,
    postcode: primary?.postcode || fallback?.postcode || '',
    city: primary?.city || fallback?.city || '',
    formattedAddress,
  };
}

export function streetAddressLine(place: PlaceAddress) {
  const line = [place.street, place.houseNumber].filter(Boolean).join(' ').trim();
  if (line) return line;
  const first = place.formattedAddress?.split(',')[0]?.trim() ?? '';
  return first && !isPlusCode(first) ? first : '';
}
