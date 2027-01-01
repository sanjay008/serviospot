import { isPackageRequest, requestRows } from '@/requests/packageRequests';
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
  DeleteVendorImageBody,
  UploadVendorImagesBody,
  UploadVendorImagesReply,
  VendorImagesReply,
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
  tableware?: boolean;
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
  offering_id?: Id;
  number_of_guests?: number | null;
  capabilities?: string[];
  diet?: string[];
  fulfillment?: string[] | string | null;
  fulfilment?: string[] | string | null;
  currency?: string;
  id: string | number;
  title?: string | null;
  category?: string | null;
  description?: string | null;
  dishes?: string[] | string | null;
  image?: string | null;
  photo?: string | null;
  price_cents?: number | string | null;
  price_type?: string | null;
  price_unit?: string | null;
  unit?: string | null;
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
    addCatalogOption: build.mutation<ApiRecord, { group: 'drink_offerings' | 'service_offerings' | 'rental_items'; name: string; lang: string }>({
      query: (body) => ({ path: 'api/serviospot/addCatalogOption', body: { ...body, company_login: COMPANY_LOGIN }, authMode: 'body' }),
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
      invalidatesTags: ['Subscription', 'Me', 'Dashboard', 'Lead', 'VendorProfile', 'VendorImages', 'VendorOnboarding', 'VendorOffering', 'Review'],
    }),
    createMolliePayment: build.mutation<ApiRecord, MollieCheckoutBody>({
      query: (body) => ({ path: 'serviospot/createMolliePayment', body }),
    }),
    getMolliePayment: build.mutation<ApiRecord, { payment_id: Id }>({
      query: (body) => ({ path: 'serviospot/getMolliePayment', body }),
      invalidatesTags: ['Subscription', 'Me', 'Dashboard', 'Lead', 'VendorProfile', 'VendorImages', 'VendorOnboarding', 'VendorOffering', 'Review'],
    }),
    getInvoices: build.query<ApiRecord, void>({
      query: () => ({ path: 'serviospot/getInvoices' }),
      providesTags: ['Subscription'],
    }),
    changeSubscription: build.mutation<ApiRecord, { plan: string; redirect_url?: string; preview?: 0 | 1 }>({
      query: (body) => ({
        path: 'api/serviospot/changeSubscription',
        authMode: 'body',
        body: { company_login: COMPANY_LOGIN, plan: body.plan, redirect_url: body.redirect_url ?? 'serviospot://payment/mollie', ...(body.preview ? { preview: 1 } : {}) },
      }),
      invalidatesTags: (_result, _error, body) => body.preview ? [] : ['Subscription', 'Me', 'Dashboard', 'Lead', 'VendorProfile', 'VendorImages', 'VendorOnboarding', 'VendorOffering', 'Review'],
    }),
    cancelSubscription: build.mutation<ApiRecord, void>({
      query: () => ({ path: 'api/serviospot/cancelSubscription', authMode: 'body', body: { company_login: COMPANY_LOGIN } }),
      invalidatesTags: ['Subscription', 'Me', 'Dashboard', 'VendorProfile'],
    }),
    resumeSubscription: build.mutation<ApiRecord, void>({
      query: () => ({ path: 'api/serviospot/resumeSubscription', authMode: 'body', body: { company_login: COMPANY_LOGIN, redirect_url: 'serviospot://payment/mollie' } }),
      invalidatesTags: ['Subscription', 'Me', 'Dashboard', 'VendorProfile'],
    }),
    updateProfileVisibility: build.mutation<ApiRecord, { profile_hidden: 0 | 1; offers_while_hidden: 0 | 1 }>({
      query: (body) => ({ path: 'api/serviospot/updateProfileVisibility', authMode: 'body', body: { ...body, company_login: COMPANY_LOGIN } }),
      invalidatesTags: ['VendorProfile', 'Preferences'],
    }),
    saveVendorServices: build.mutation<ApiRecord, string[]>({
      query: (services) => ({ path: 'serviospot/saveVendorServices', body: { services } }),
      invalidatesTags: ['VendorProfile'],
    }),
    getVendorDashboard: build.query<ApiRecord, void>({
      query: () => ({ path: 'serviospot/getVendorDashboard', authMode: 'body', body: { company_login: COMPANY_LOGIN } }),
      providesTags: ['Dashboard'],
    }),
    getLeads: build.query<ApiList, 'all' | 'new' | 'sent' | 'prices_sent' | 'proposal_submitted' | 'picked' | void>({
      query: (filter) => ({ path: 'serviospot/getLeads', authMode: 'body', body: filter ? { filter } : {} }),
      transformResponse: (data: ApiList | ApiRecord, _meta, filter) => {
        const rows = requestRows(data, 'leads');
        return filter === 'sent' || filter === 'prices_sent' || filter === 'proposal_submitted'
          ? rows.filter(row => !isPackageRequest(row)) : rows;
      },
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
      async queryFn(_arg, _api, _extra, fetchWithBQ) {
        const result = await fetchWithBQ({ path: 'api/serviospot/getVendorOfferings', authMode: 'body', body: { company_login: COMPANY_LOGIN } });
        if (result.error) {
          const message = result.error.message || '';
          if (/not found|no packages|no offerings|geen pakket/i.test(message)) return { data: { offerings: [] } };
          return { error: result.error };
        }
        return { data: (result.data ?? { offerings: [] }) as VendorOfferingsReply };
      },
      providesTags: ['VendorOffering'],
    }),
    saveOffering: build.mutation<ApiRecord, OfferingBody>({
      query: (body) => ({ path: 'api/serviospot/saveOffering', authMode: 'body', body: { ...body, company_login: COMPANY_LOGIN } }),
      invalidatesTags: ['VendorOffering'],
    }),
    updateOffering: build.mutation<ApiRecord, Partial<OfferingBody> & { offering_id: Id }>({
      query: (body) => ({ path: 'api/serviospot/updateOffering', authMode: 'body', body: { ...body, company_login: COMPANY_LOGIN } }),
      invalidatesTags: ['VendorOffering'],
    }),
    setOfferingActive: build.mutation<ApiRecord, { offering_id: Id; is_active: boolean }>({
      query: (body) => ({ path: 'api/serviospot/setOfferingActive', authMode: 'body', body: { ...body, company_login: COMPANY_LOGIN } }),
      invalidatesTags: ['VendorOffering'],
    }),
    getVendorProfile: build.query<ApiRecord, void>({
      query: () => ({ path: 'api/serviospot/getVendorProfile', authMode: 'body', body: { company_login: COMPANY_LOGIN } }),
      providesTags: ['VendorProfile'],
    }),
    updateVendorProfile: build.mutation<ApiRecord, VendorProfileBody>({
      query: (body) => ({ path: 'serviospot/updateVendorProfile', body }),
      invalidatesTags: ['VendorProfile', 'VendorOnboarding', 'VendorImages'],
    }),
    getVendorImages: build.query<VendorImagesReply, void>({
      query: () => ({ path: 'api/serviospot/getVendorImages', authMode: 'body', body: { company_login: COMPANY_LOGIN } }),
      providesTags: ['VendorImages'],
    }),
    uploadVendorImages: build.mutation<UploadVendorImagesReply, UploadVendorImagesBody>({
      query: (body) => ({ path: 'api/serviospot/uploadVendorImages', authMode: 'body', body: { ...body, company_login: COMPANY_LOGIN } }),
      async onQueryStarted(_, { dispatch, queryFulfilled }) {
        const result = await queryFulfilled.catch(() => null);
        if (result) dispatch(syncVendorImages(result.data));
      },
      invalidatesTags: ['VendorImages', 'VendorProfile'],
    }),
    deleteVendorImage: build.mutation<VendorImagesReply, DeleteVendorImageBody>({
      query: (body) => ({ path: 'api/serviospot/deleteVendorImage', authMode: 'body', body: { ...body, company_login: COMPANY_LOGIN } }),
      async onQueryStarted(_, { dispatch, queryFulfilled }) {
        const result = await queryFulfilled.catch(() => null);
        if (result) dispatch(syncVendorImages(result.data));
      },
      invalidatesTags: ['VendorImages', 'VendorProfile'],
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
    getVendorReviews: build.query<ApiRecord, void>({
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
  useChangeSubscriptionMutation,
  useCancelSubscriptionMutation,
  useResumeSubscriptionMutation,
  useUpdateProfileVisibilityMutation,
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
  useGetVendorImagesQuery,
  useUploadVendorImagesMutation,
  useDeleteVendorImageMutation,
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
  useAddCatalogOptionMutation,
} = vendorApi;

function syncVendorImages(images: VendorImagesReply) {
  return vendorApi.util.updateQueryData('getVendorImages', undefined, draft => {
    const { logo, header_image, gallery, count, remaining, max_images } = images;
    if (logo !== undefined) draft.logo = draft.photo = logo;
    if (header_image !== undefined) draft.header_image = header_image;
    if (gallery) Object.assign(draft, { gallery, count, remaining, max_images });
  });
}
