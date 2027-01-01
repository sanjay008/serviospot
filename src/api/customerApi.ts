import { requestRows, type PackageRequest, type ViewAck, type ViewRequest } from '@/requests/packageRequests';
import { api } from '@/api/baseApi';
import type { ApiList, ApiRecord, Id, OutcomeBody, ProposalResponseBody, ReviewBody } from '@/api/types';

export const customerApi = api.injectEndpoints({
  endpoints: (build) => ({
    getFavorites: build.query<ApiList, void>({
      query: () => ({ path: 'serviospot/getFavorites' }),
      providesTags: ['Favorite'],
    }),
    saveFavorite: build.mutation<ApiRecord, { type: 'provider' | 'offering'; id: Id }>({
      query: (body) => ({ path: 'serviospot/saveFavorite', body }),
      invalidatesTags: ['Favorite'],
    }),
    deleteFavorite: build.mutation<ApiRecord, Id>({
      query: (favorite_id) => ({ path: 'serviospot/deleteFavorite', body: { favorite_id } }),
      invalidatesTags: ['Favorite'],
    }),
    saveRequestDraft: build.mutation<ApiRecord, Record<string, unknown>>({
      query: (body) => ({ path: 'serviospot/saveRequestDraft', body }),
    }),
    submitRequest: build.mutation<ApiRecord, Record<string, unknown> & { consent: true; draft_id?: Id }>({
      query: (body) => ({ path: 'serviospot/submitRequest', body }),
      invalidatesTags: ['Request'],
    }),
    collectDeal: build.mutation<PackageRequest, { offering_id: Id; provider_id: Id; event_date: string; city: string }>({
      query: (body) => ({ path: 'serviospot/collectDeal', authMode: 'body', body }),
      invalidatesTags: ['Conversation'],
    }),
    markPackageRequestViewed: build.mutation<ViewAck, ViewRequest>({
      query: (body) => ({ path: 'serviospot/markPackageRequestViewed', authMode: 'body', body }),
    }),
    startConversation: build.mutation<ApiRecord, { provider_id: Id; offering_id?: Id }>({
      query: (body) => ({ path: 'serviospot/startConversation', body }),
      invalidatesTags: ['Conversation'],
    }),
    getRequests: build.query<ApiList, void>({
      query: () => ({ path: 'serviospot/getRequests', authMode: 'body' }),
      transformResponse: (data: ApiList | ApiRecord) => requestRows(data, 'requests'),
      providesTags: ['Request'],
    }),
    getRequestDetails: build.query<ApiRecord, Id>({
      query: (request_id) => ({ path: 'serviospot/getRequestDetails', body: { request_id } }),
      providesTags: ['Request'],
    }),
    cancelRequest: build.mutation<ApiRecord, { request_id: Id; reason: string }>({
      query: (body) => ({ path: 'serviospot/cancelRequest', body }),
      invalidatesTags: ['Request'],
    }),
    updateRequest: build.mutation<ApiRecord, Record<string, unknown> & { request_id: Id }>({
      query: (body) => ({ path: 'serviospot/updateRequest', body }),
      invalidatesTags: ['Request', 'Proposal'],
    }),
    duplicateRequest: build.mutation<ApiRecord, Id>({
      query: (request_id) => ({ path: 'serviospot/duplicateRequest', body: { request_id } }),
      invalidatesTags: ['Request'],
    }),
    closeRequest: build.mutation<ApiRecord, Id>({
      query: (request_id) => ({ path: 'serviospot/closeRequest', body: { request_id } }),
      invalidatesTags: ['Request'],
    }),
    getProposals: build.query<ApiList, Id>({
      query: (request_id) => ({ path: 'serviospot/getProposals', body: { request_id } }),
      providesTags: ['Proposal'],
    }),
    getRequestProposalComparison: build.query<ApiRecord, Id>({
      query: (request_id) => ({ path: 'serviospot/getRequestProposalComparison', body: { request_id } }),
      providesTags: ['Proposal'],
    }),
    setProposalResponse: build.mutation<ApiRecord, ProposalResponseBody>({
      query: (body) => ({ path: 'serviospot/setProposalResponse', body }),
      invalidatesTags: ['Proposal', 'Request'],
    }),
    getProposal: build.query<ApiRecord, Id>({
      query: (proposal_id) => ({ path: 'serviospot/getProposal', body: { proposal_id } }),
      providesTags: ['Proposal'],
    }),
    continueWithProvider: build.mutation<ApiRecord, Id>({
      query: (proposal_id) => ({ path: 'serviospot/continueWithProvider', body: { proposal_id } }),
      invalidatesTags: ['Proposal', 'Request', 'Contact'],
    }),
    getReleasedContacts: build.query<ApiList, Id>({
      query: (request_id) => ({ path: 'serviospot/getReleasedContacts', body: { request_id } }),
      providesTags: ['Contact'],
    }),
    saveOutcome: build.mutation<ApiRecord, OutcomeBody>({
      query: (body) => ({ path: 'serviospot/saveOutcome', body }),
      invalidatesTags: ['Request'],
    }),
    saveReview: build.mutation<ApiRecord, ReviewBody>({
      query: (body) => ({ path: 'serviospot/saveReview', body }),
      invalidatesTags: ['Review'],
    }),
  }),
});

export const {
  useGetFavoritesQuery,
  useSaveFavoriteMutation,
  useDeleteFavoriteMutation,
  useSaveRequestDraftMutation,
  useSubmitRequestMutation,
  useCollectDealMutation,
  useMarkPackageRequestViewedMutation,
  useStartConversationMutation,
  useGetRequestsQuery,
  useGetRequestDetailsQuery,
  useCancelRequestMutation,
  useUpdateRequestMutation,
  useDuplicateRequestMutation,
  useCloseRequestMutation,
  useGetProposalsQuery,
  useGetRequestProposalComparisonQuery,
  useSetProposalResponseMutation,
  useGetProposalQuery,
  useContinueWithProviderMutation,
  useGetReleasedContactsQuery,
  useSaveOutcomeMutation,
  useSaveReviewMutation,
} = customerApi;
