import { DEFAULT_LANGUAGE } from '@/localization/i18n';
import { api } from '@/api/baseApi';
import { COMPANY_LOGIN } from '@/api/client';
import type { ApiList, ApiRecord, Id, ProviderFilters } from '@/api/types';

/** Postman/PHP contract uses `guest_count`; keep accepting `guests` from UI filters. */
function providerFilterBody(filters?: ProviderFilters | Pick<ProviderFilters, 'city' | 'guests' | 'guest_count'> | void | null) {
  if (!filters) return {};
  const { guests, guest_count, ...rest } = filters;
  const count = guest_count ?? guests;
  return { ...rest, ...(count != null ? { guest_count: count } : {}) };
}

export const publicApi = api.injectEndpoints({
  endpoints: (build) => ({
    getAppOptions: build.query<ApiRecord, string | void>({
      query: (lang) => ({
        path: 'api/serviospot/getAppOptions',
        body: { company_login: COMPANY_LOGIN, lang: lang || DEFAULT_LANGUAGE },
        auth: false,
      }),
    }),
    getCategories: build.query<ApiList, void>({
      query: () => ({ path: 'api/serviospot/getCategories', auth: false, body: { company_login: COMPANY_LOGIN } }),
      transformResponse: (data: { categories: ApiList } | ApiList) => Array.isArray(data) ? data : data.categories,
    }),
    getPlans: build.query<ApiList, void>({
      query: () => ({ path: 'serviospot/getPlans' }),
      providesTags: ['Subscription'],
    }),
    getLegal: build.query<ApiRecord, 'terms' | 'privacy'>({
      query: (doc) => ({ path: 'serviospot/getLegal', body: { doc } }),
    }),
    getProviders: build.query<ApiList, Pick<ProviderFilters, 'city' | 'postcode' | 'guests' | 'guest_count'> | void>({
      query: (filters) => ({ path: 'serviospot/getProviders', body: providerFilterBody(filters ?? undefined) }),
    }),
    searchProviders: build.query<ApiList, ProviderFilters>({
      query: (filters) => ({
        path: 'api/serviospot/searchProviders',
        body: { company_login: COMPANY_LOGIN, ...providerFilterBody(filters) },
      }),
      transformResponse: (data: { providers?: ApiList } | ApiList) => Array.isArray(data) ? data : (data.providers ?? []),
    }),
    getPackages: build.query<ApiList, void>({
      query: () => ({ path: 'api/serviospot/getPackages', body: { company_login: COMPANY_LOGIN } }),
      transformResponse: (data: { packages?: ApiList; offerings?: ApiList } | ApiList) => Array.isArray(data) ? data : (data.packages ?? data.offerings ?? []),
    }),
    searchPackages: build.query<ApiList, ProviderFilters>({
      query: (filters) => ({
        path: 'api/serviospot/searchPackages',
        body: { company_login: COMPANY_LOGIN, ...providerFilterBody(filters) },
      }),
      transformResponse: (data: { packages?: ApiList; offerings?: ApiList } | ApiList) => Array.isArray(data) ? data : (data.packages ?? data.offerings ?? []),
    }),
    getProviderDetails: build.query<ApiRecord, Id>({
      query: (provider_id) => ({ path: 'api/serviospot/getProviderDetails', auth: false, body: { company_login: COMPANY_LOGIN, provider_id } }),
      providesTags: ['VendorImages'],
    }),
    getProviderOfferings: build.query<ApiList, Id>({
      query: (provider_id) => ({ path: 'api/serviospot/getProviderOfferings', auth: false, body: { company_login: COMPANY_LOGIN, provider_id } }),
      transformResponse: (data: { offerings: ApiList } | ApiList) => (Array.isArray(data) ? data : data.offerings).filter(row => row.is_active !== false),
      providesTags: ['VendorOffering'],
    }),
    getProviderReviews: build.query<ApiList, Id>({
      query: (provider_id) => ({ path: 'serviospot/getProviderReviews', body: { provider_id } }),
    }),
    getOffering: build.query<ApiRecord, Id>({
      query: (offering_id) => ({ path: 'api/serviospot/getOffering', auth: false, body: { company_login: COMPANY_LOGIN, offering_id } }),
      providesTags: ['VendorOffering'],
    }),
  }),
});

export const {
  useGetAppOptionsQuery,
  useGetCategoriesQuery,
  useGetPlansQuery,
  useGetLegalQuery,
  useGetProvidersQuery,
  useSearchProvidersQuery,
  useGetPackagesQuery,
  useSearchPackagesQuery,
  useGetProviderDetailsQuery,
  useGetProviderOfferingsQuery,
  useGetProviderReviewsQuery,
  useGetOfferingQuery,
} = publicApi;
