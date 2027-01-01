import { currentLanguage, DEFAULT_LANGUAGE } from '@/localization/i18n';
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

function listFrom(data: unknown, keys: string[]): ApiList {
  if (Array.isArray(data)) return data.filter((row): row is ApiRecord => !!row && typeof row === 'object');
  if (!data || typeof data !== 'object') return [];
  const record = data as Record<string, unknown>;
  for (const key of keys) {
    const value = record[key];
    if (Array.isArray(value)) return value.filter((row): row is ApiRecord => !!row && typeof row === 'object');
  }
  return [];
}

function mergeById(lists: ApiList[], keys: string[]) {
  const seen = new Set<string>();
  const rows: ApiList = [];
  for (const list of lists) {
    for (const row of list) {
      const id = keys.map((key) => row[key]).find((value) => value != null && String(value).trim());
      const token = id == null ? '' : String(id);
      if (!token || seen.has(token)) continue;
      seen.add(token);
      rows.push(row);
    }
  }
  return rows;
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
      query: () => ({ path: 'serviospot/getPlans', body: { lang: currentLanguage() } }),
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
    searchProvidersAny: build.query<ApiList, ProviderFilters[]>({
      async queryFn(bodies, _api, _extra, fetchWithBQ) {
        const lists: ApiList[] = [];
        for (const filters of bodies.length ? bodies : [{}]) {
          const result = await fetchWithBQ({
            path: 'api/serviospot/searchProviders',
            body: { company_login: COMPANY_LOGIN, ...providerFilterBody(filters) },
          });
          if (result.error) return { error: result.error };
          lists.push(listFrom(result.data, ['providers']));
        }
        return { data: mergeById(lists, ['id', 'provider_id']) };
      },
    }),
    getPackages: build.query<ApiList, void>({
      async queryFn(_arg, _api, _extra, fetchWithBQ) {
        const result = await fetchWithBQ({ path: 'api/serviospot/getPackages', body: { company_login: COMPANY_LOGIN } });
        if (result.error) {
          const message = result.error.message || '';
          if (/not found|no packages|no offerings|geen pakket/i.test(message)) return { data: [] };
          return { error: result.error };
        }
        const data = result.data as { packages?: ApiList; offerings?: ApiList } | ApiList | undefined;
        return { data: Array.isArray(data) ? data : (data?.packages ?? data?.offerings ?? []) };
      },
    }),
    searchPackages: build.query<ApiList, ProviderFilters>({
      query: (filters) => ({
        path: 'api/serviospot/searchPackages',
        body: { company_login: COMPANY_LOGIN, ...providerFilterBody(filters) },
      }),
      transformResponse: (data: { packages?: ApiList; offerings?: ApiList } | ApiList) => Array.isArray(data) ? data : (data.packages ?? data.offerings ?? []),
    }),
    searchPackagesAny: build.query<ApiList, ProviderFilters[]>({
      async queryFn(bodies, _api, _extra, fetchWithBQ) {
        const lists: ApiList[] = [];
        for (const filters of bodies.length ? bodies : [{}]) {
          const result = await fetchWithBQ({
            path: 'api/serviospot/searchPackages',
            body: { company_login: COMPANY_LOGIN, ...providerFilterBody(filters) },
          });
          if (result.error) return { error: result.error };
          lists.push(listFrom(result.data, ['packages', 'offerings']));
        }
        return { data: mergeById(lists, ['offering_id', 'package_id', 'id']) };
      },
    }),
    getBanners: build.query<ApiRecord, 'home' | 'packages' | void>({
      query: (placement) => ({
        path: 'api/serviospot/getBanners',
        body: { company_login: COMPANY_LOGIN, ...(placement ? { placement } : {}) },
      }),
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
  useSearchProvidersAnyQuery,
  useGetPackagesQuery,
  useSearchPackagesQuery,
  useSearchPackagesAnyQuery,
  useGetBannersQuery,
  useGetProviderDetailsQuery,
  useGetProviderOfferingsQuery,
  useGetProviderReviewsQuery,
  useGetOfferingQuery,
} = publicApi;
