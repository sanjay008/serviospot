import type { DishGroup } from '@/flow2/data/vendorDishes';
import { api } from '@/api/baseApi';
import { COMPANY_LOGIN } from '@/api/client';
import type {
  ApiList,
  ApiRecord,
  AvailabilityBody,
  CalendarBody,
  Id,
  OfferingBody,
  MollieCheckoutBody,
  PlanName,
  PreferencesBody,
  ProposalBody,
  TemplateBody,
  VendorProfileBody,
  VerificationBody,
} from '@/api/types';

export type OnboardingOption = { code: string; label_nl: string; label_en: string };
export type VendorOnboardingOptions = {
  provider_types: OnboardingOption[];
  fulfilments: OnboardingOption[];
  cuisines: OnboardingOption[];
  cuisine_styles: OnboardingOption[];
  capabilities: OnboardingOption[];
};
export type VendorOnboardingBody = ApiRecord & {
  step?: number;
  email?: string;
  full_name?: string;
  profile_name?: string;
  provider_type?: 'private' | 'business';
  business_name?: string;
  kvk?: string;
  street?: string;
  house_number?: string;
  postcode?: string;
  lat?: number;
  lng?: number;
  city?: string;
  delivery?: boolean;
  pickup?: boolean;
  onsite?: boolean;
  radius_km?: number;
  cuisines?: string[];
  cuisine_regions?: string[];
  drink_offerings?: string[];
  service_offerings?: string[];
  rental_items?: string[];
  cuisine_styles?: string[];
  capabilities?: string[];
  snacks?: string[];
  custom_cuisines?: string[];
  section?: 'dishes_drinks';
  lang?: string;
  dish_groups?: DishGroup[];
  custom_offers?: string[];
  custom_snacks?: string[];
  min_delivery?: number | null;
  max_delivery?: number | null;
  min_pickup?: number | null;
  max_pickup?: number | null;
  min_onsite?: number | null;
  max_onsite?: number | null;
  lead_days?: number;
  description?: string;
  from_price?: string;
  trial_consent?: boolean;
  terms?: boolean;
};
export type VendorOffering = {
  id: string | number;
  title?: string | null;
  category?: string | null;
  description?: string | null;
  dishes?: string[] | string | null;
  image?: string | null;
  price_cents?: number | string | null;
  is_active?: boolean | null;
};
export type VendorOfferingsReply = { offerings?: VendorOffering[]; limit?: number } & ApiRecord;
export type VendorContactRelease = ApiRecord & { id?: string | number; request_id?: string | number; reference?: string; contact_release_id?: string | number };

export const vendorApi = api.injectEndpoints({
  endpoints: (build) => ({
    getOnboardingOptions: build.mutation<VendorOnboardingOptions, { company_login: string }>({
      query: (body) => ({ path: 'api/serviospot/getOnboardingOptions', body, authMode: 'bearer' }),
    }),
    saveVendorOnboarding: build.mutation<ApiRecord, VendorOnboardingBody>({
      query: (body) => ({ path: 'api/serviospot/saveVendorOnboarding', body: { ...body, company_login: COMPANY_LOGIN }, authMode: 'body' }),
      invalidatesTags: ['VendorProfile', 'Dashboard', 'VendorOnboarding'],
    }),
    getVendorOnboarding: build.query<ApiRecord, void>({
      query: () => ({ path: 'api/serviospot/getVendorOnboarding', body: { company_login: COMPANY_LOGIN }, authMode: 'body' }),
      providesTags: ['VendorOnboarding'],
    }),
    getSubscription: build.query<ApiRecord, void>({
      query: () => ({ path: 'serviospot/getSubscription' }),
      providesTags: ['Subscription'],
    }),
    saveSubscription: build.mutation<ApiRecord, PlanName>({
      query: (plan) => ({ path: 'serviospot/saveSubscription', body: { plan } }),
      invalidatesTags: ['Subscription', 'Me', 'Dashboard', 'Lead'],
    }),
    createMolliePayment: build.mutation<ApiRecord, MollieCheckoutBody>({
      query: (body) => ({ path: 'serviospot/createMolliePayment', body }),
    }),
    getMolliePayment: build.mutation<ApiRecord, { payment_id: Id }>({
      query: (body) => ({ path: 'serviospot/getMolliePayment', body }),
      invalidatesTags: ['Subscription', 'Me', 'Dashboard', 'Lead'],
    }),
    getInvoices: build.query<ApiList, void>({
      query: () => ({ path: 'serviospot/getInvoices' }),
      providesTags: ['Subscription'],
    }),
    saveVendorServices: build.mutation<ApiRecord, string[]>({
      query: (services) => ({ path: 'serviospot/saveVendorServices', body: { services } }),
      invalidatesTags: ['VendorProfile'],
    }),
    getVendorDashboard: build.query<ApiRecord, void>({
      query: () => ({ path: 'serviospot/getVendorDashboard' }),
      providesTags: ['Dashboard'],
    }),
    getLeads: build.query<ApiList, 'new' | 'sent' | 'picked' | void>({
      query: (filter) => ({ path: 'serviospot/getLeads', body: filter ? { filter } : {} }),
      providesTags: ['Lead'],
    }),
    getLead: build.query<ApiRecord, Id>({
      query: (lead_id) => ({ path: 'serviospot/getLead', body: { lead_id } }),
      providesTags: ['Lead'],
    }),
    saveAvailability: build.mutation<ApiRecord, AvailabilityBody>({
      query: (body) => ({ path: 'serviospot/saveAvailability', body }),
      invalidatesTags: ['Lead', 'Dashboard'],
    }),
    saveProposal: build.mutation<ApiRecord, ProposalBody>({
      query: (body) => ({ path: 'serviospot/saveProposal', body }),
      invalidatesTags: ['Lead', 'Dashboard'],
    }),
    withdrawProposal: build.mutation<ApiRecord, Id>({
      query: (proposal_id) => ({ path: 'serviospot/withdrawProposal', body: { proposal_id } }),
      invalidatesTags: ['Lead', 'Dashboard'],
    }),
    getContactReleases: build.query<ApiList, void>({
      query: () => ({ path: 'serviospot/getContactReleases' }),
      providesTags: ['Contact'],
    }),
    getContactRelease: build.mutation<ApiRecord, { contact_release_id?: Id; request_id?: Id }>({
      query: (body) => ({ path: 'serviospot/getContactRelease', body }),
      invalidatesTags: ['Contact'],
    }),
    getVendorOfferings: build.query<VendorOfferingsReply, void>({
      query: () => ({ path: 'api/serviospot/getVendorOfferings' }),
      providesTags: ['VendorOffering'],
    }),
    saveOffering: build.mutation<ApiRecord, OfferingBody>({
      query: (body) => ({ path: 'serviospot/saveOffering', body }),
      invalidatesTags: ['VendorOffering'],
    }),
    updateOffering: build.mutation<ApiRecord, Partial<OfferingBody> & { offering_id: Id }>({
      query: (body) => ({ path: 'serviospot/updateOffering', body }),
      invalidatesTags: ['VendorOffering'],
    }),
    setOfferingActive: build.mutation<ApiRecord, { offering_id: Id; is_active: boolean }>({
      query: (body) => ({ path: 'serviospot/setOfferingActive', body }),
      invalidatesTags: ['VendorOffering'],
    }),
    getVendorProfile: build.query<ApiRecord, void>({
      query: () => ({ path: 'serviospot/getVendorProfile' }),
      providesTags: ['VendorProfile'],
    }),
    updateVendorProfile: build.mutation<ApiRecord, VendorProfileBody>({
      query: (body) => ({ path: 'serviospot/updateVendorProfile', body }),
      invalidatesTags: ['VendorProfile', 'VendorOnboarding'],
    }),
    saveVerification: build.mutation<ApiRecord, VerificationBody>({
      query: (body) => ({ path: 'serviospot/saveVerification', body }),
      invalidatesTags: ['VendorProfile'],
    }),
    getPreferences: build.query<PreferencesBody, void>({
      query: () => ({ path: 'serviospot/getPreferences' }),
      providesTags: ['Preferences'],
    }),
    savePreferences: build.mutation<ApiRecord, PreferencesBody>({
      query: (body) => ({ path: 'serviospot/savePreferences', body }),
      invalidatesTags: ['Preferences', 'Lead'],
    }),
    getCalendar: build.query<ApiList, void>({
      query: () => ({ path: 'serviospot/getCalendar' }),
      providesTags: ['Calendar'],
    }),
    saveCalendar: build.mutation<ApiRecord, CalendarBody>({
      query: (body) => ({ path: 'serviospot/saveCalendar', body }),
      invalidatesTags: ['Calendar'],
    }),
    getTemplates: build.query<ApiList, void>({
      query: () => ({ path: 'serviospot/getTemplates' }),
      providesTags: ['Template'],
    }),
    saveTemplate: build.mutation<ApiRecord, TemplateBody>({
      query: (body) => ({ path: 'serviospot/saveTemplate', body }),
      invalidatesTags: ['Template'],
    }),
    deleteTemplate: build.mutation<ApiRecord, Id>({
      query: (template_id) => ({ path: 'serviospot/deleteTemplate', body: { template_id } }),
      invalidatesTags: ['Template'],
    }),
    getAnalytics: build.query<ApiRecord, void>({
      query: () => ({ path: 'serviospot/getAnalytics' }),
      providesTags: ['Dashboard'],
    }),
    getVendorReviews: build.query<ApiList, void>({
      query: () => ({ path: 'serviospot/getVendorReviews' }),
      providesTags: ['Review'],
    }),
    saveReviewResponse: build.mutation<ApiRecord, { review_id: Id; response: string }>({
      query: (body) => ({ path: 'serviospot/saveReviewResponse', body }),
      invalidatesTags: ['Review'],
    }),
  }),
});

export const {
  useGetOnboardingOptionsMutation,
  useSaveVendorOnboardingMutation,
  useGetVendorOnboardingQuery,
  useLazyGetVendorOnboardingQuery,
  useGetSubscriptionQuery,
  useSaveSubscriptionMutation,
  useCreateMolliePaymentMutation,
  useGetMolliePaymentMutation,
  useGetInvoicesQuery,
  useSaveVendorServicesMutation,
  useGetVendorDashboardQuery,
  useGetLeadsQuery,
  useGetLeadQuery,
  useSaveAvailabilityMutation,
  useSaveProposalMutation,
  useWithdrawProposalMutation,
  useGetContactReleasesQuery,
  useGetContactReleaseMutation,
  useGetVendorOfferingsQuery,
  useSaveOfferingMutation,
  useUpdateOfferingMutation,
  useSetOfferingActiveMutation,
  useGetVendorProfileQuery,
  useUpdateVendorProfileMutation,
  useSaveVerificationMutation,
  useGetPreferencesQuery,
  useSavePreferencesMutation,
  useGetCalendarQuery,
  useSaveCalendarMutation,
  useGetTemplatesQuery,
  useSaveTemplateMutation,
  useDeleteTemplateMutation,
  useGetAnalyticsQuery,
  useGetVendorReviewsQuery,
  useSaveReviewResponseMutation,
} = vendorApi;
