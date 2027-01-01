// Request bodies match the Postman collection. Replies are kept loose until the backend shares sample responses.
export type ApiRecord = Record<string, unknown>;
export type ApiList = ApiRecord[];
export type Id = number | string;

export type Role = 'customer' | 'vendor';
export type PlanName = 'free' | 'gold' | 'platinum';

export type AuthReply = ApiRecord & { token: string };

export type RegisterBody = {
  role: Role;
  full_name: string;
  email: string;
  password: string;
  country_code: string;
  phone: string;
  city?: string;
};

export type LoginBody = { email: string; password: string; role: Role };

export type ProviderFilters = {
  q?: string;
  city?: string;
  postcode?: string;
  /** UI/legacy alias — mapped to `guest_count` on the wire. */
  guests?: number;
  guest_count?: number;
  category?: string;
  cuisine?: string;
  cuisine_region?: string;
  diet?: string;
  dietary?: string[];
  drinks?: string[];
  services?: string[];
  rentals?: string[];
  price_min?: number;
  price_max?: number;
  max_price_per_person?: number;
  lat?: number;
  lng?: number;
  radius_km?: number;
  plans?: string[];
  membership?: string[];
  min_rating?: number;
  rating?: number;
};

export type NotificationSettingsBody = {
  push: boolean;
  email: boolean;
  request: boolean;
  message: boolean;
  proposal: boolean;
  review: boolean;
};

export type ReportBody = { target_type: string; target_id: Id; reason: string; details?: string };

export type RequestBody = {
  event_name?: string;
  event_type: string;
  event_date: string;
  address?: string;
  start_time?: string;
  end_time?: string;
  flexible_date?: boolean;
  city: string;
  postcode?: string;
  lat?: number;
  lng?: number;
  location?: string;
  indoor_outdoor?: 'indoor' | 'outdoor' | 'both';
  guest_count: number;
  needs: string[];
  cuisines?: string[];
  dietary?: string[];
  services?: string[];
  budget_total_cents?: number;
  budget_per_person_cents?: number;
  description?: string;
  /** Structured answers from the request wizard. The top-level fields stay filled for the current API. */
  details?: Record<string, unknown>;
};

export type ProposalResponseBody = { proposal_id: Id; response: 'interested' | 'rejected'; note?: string };

export type OutcomeBody = { request_id: Id; outcome: string; provider_id?: Id };

export type ReviewBody = {
  request_id: Id;
  provider_id: Id;
  overall: number;
  food: number;
  communication: number;
  reliability: number;
  value: number;
  service: number;
  body: string;
};

export type AvailabilityBody = { lead_id: Id; status: 'available' | 'partial' | 'maybe' | 'unavailable'; note?: string };

export type ProposalBody = {
  lead_id: Id;
  message: string;
  guest_count: number;
  food_cents: number;
  drinks_cents: number;
  staff_cents: number;
  delivery_cents: number;
  equipment_cents: number;
  other_cents: number;
  discount_cents: number;
  included?: string;
  excluded?: string;
  assumptions?: string;
  expires_at?: string;
  details?: Record<string, unknown>;
};

export type OfferingBody = {
  number_of_guests?: number;
  dishes?: string[];
  title: string;
  category: string;
  description?: string;
  price_cents: number;
  price_type?: string;
  cuisine?: string;
  capabilities?: string[];
  diet?: string[];
  fulfillment?: string[];
  photo?: string;
  image?: string;
  is_active?: boolean;
};

export type UpdateMeBody = {
  id?: Id;
  name?: string;
  full_name?: string;
  email?: string;
  phone?: string;
  country_code?: string;
  photo?: string;
};

/** `logo` / `photo` are data URIs (`data:image/jpeg;base64,…`) for a new image, or '' to remove it. */
export type VendorProfileBody = {
  name?: string;
  city?: string;
  story?: string;
  photo?: string;
  logo?: string;
  header_image?: string;
  business_name?: string;
  from_price?: string | number;
  from_price_cents?: number;
};

export type VendorImageSpec = {
  max_images?: number;
  aspect_ratio?: string;
  orientation?: string;
  tolerance?: number;
  message?: string;
};

export type VendorGalleryImage = {
  id: number;
  url: string;
  width?: number;
  height?: number;
  sort_order?: number;
};

export type VendorImagesReply = {
  logo?: string | null;
  photo?: string | null;
  header_image?: string | null;
  gallery?: VendorGalleryImage[];
  count?: number;
  max_images?: number;
  remaining?: number;
  spec?: VendorImageSpec;
};

export type VendorImageReject = {
  index?: number;
  name?: string;
  status?: string;
  code?: 'invalid_aspect_ratio' | 'max_images_exceeded' | string;
  width?: number;
  height?: number;
  reason?: string;
};

export type UploadVendorImagesBody = {
  logo?: string;
  photo?: string;
  header_image?: string;
  header?: string;
  images?: string[];
  replace_image_id?: number;
};

export type UploadVendorImagesReply = VendorImagesReply & {
  accepted?: VendorGalleryImage[];
  rejected?: VendorImageReject[];
};

export type DeleteVendorImageBody = { image_id: number } | { type: 'logo' | 'header_image' };

export type VerificationBody = { kvk_number: string; vat_number?: string; legal_name: string };

export type PreferencesBody = { hide_profile?: boolean; receive_offers_while_hidden?: boolean; city?: string; min_guests?: number; max_guests?: number; cuisines?: string[]; radius_km?: number };

export type CalendarBody = { date: string; status: 'available' | 'limited' | 'unavailable' };

export type TemplateBody = { name: string; body: ApiRecord };

/** Paid plans start a Mollie checkout. The app never sends a price or a Mollie key. */
export type MollieCheckoutBody = { plan: Exclude<PlanName, 'free'>; redirect_url: string };
