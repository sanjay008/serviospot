import { recoveryFailure } from './accountRecovery';
import { fieldErrorsOf } from './fieldErrors';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

export type ApiMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
export type ApiAuthMode = 'body' | 'bearer' | 'none';

/** Set these in a local .env file or the matching EAS environment. Calls stay off by default. */
export const API_URL = (process.env.EXPO_PUBLIC_API_URL ?? '').trim().replace(/\/+$/, '');
export const API_ENABLED = process.env.EXPO_PUBLIC_API_ENABLED === 'true';
export const API_AUTH_MODE = (process.env.EXPO_PUBLIC_API_AUTH_MODE ?? 'body') as ApiAuthMode;
export const COMPANY_LOGIN = (process.env.EXPO_PUBLIC_COMPANY_LOGIN ?? 'catering').trim() || 'catering';

const TOKEN_KEY = 'authToken';
/** Routes documented in the ServioSpot API contract. */
const ACTIVE_API_PATHS = new Set([
  'api/company_login',
  'api/login_new', 'api/login_new2', 'login_new2',
  'api/verify_otp_new',
  'api/resend_otp',
  'company_login',
  'login_new',
  'verify_otp_new',
  'resend_otp',
  'api/serviospot/getAppOptions',
  'api/serviospot/getOnboardingOptions',
  'api/serviospot/saveVendorOnboarding',
  'api/serviospot/getVendorOfferings',
  'serviospot/getAppOptions',
  'serviospot/getVendorDashboard',
  'serviospot/getOnboardingOptions',
  'serviospot/saveVendorOnboarding',
  'api/serviospot/getVendorOnboarding',
  'serviospot/getVendorOnboarding',
  'serviospot/getVendorOfferings',
  ...[
    'register', 'login', 'logout', 'switchRole', 'me', 'updateMe', 'verifyEmail', 'verifyPhone', 'savePushToken',
    'getNotifications', 'getUnreadCount', 'markNotificationRead', 'markAllNotificationsRead',
    'getNotificationSettings', 'updateNotificationSettings', 'getLegal', 'saveReport',
    'exportAccount', 'deleteAccount', 'contactAdmin', 'getConversations', 'getMessages', 'sendMessage',
    'getCategories', 'getPlans', 'getProviders', 'searchProviders', 'getPackages', 'searchPackages', 'getProviderDetails', 'getBanners',
    'getProviderOfferings', 'getProviderReviews', 'getOffering', 'getFavorites', 'saveFavorite',
    'deleteFavorite', 'saveRequestDraft', 'submitRequest', 'collectDeal', 'markPackageRequestViewed', 'startConversation', 'getRequests', 'getRequestDetails',
    'cancelRequest', 'updateRequest', 'duplicateRequest', 'closeRequest', 'getProposals',
    'getProposal', 'getRequestProposalComparison', 'setProposalResponse', 'continueWithProvider',
    'getReleasedContacts', 'saveOutcome', 'saveReview', 'getVendorDashboard', 'getLeads',
    'getLead', 'saveAvailability', 'saveProposal', 'withdrawProposal', 'getContactReleases',
    'getContactRelease', 'getVendorProfile', 'updateVendorProfile', 'saveVerification',
    'saveVendorServices', 'saveOffering', 'updateOffering', 'setOfferingActive',
    'getSubscription', 'saveSubscription', 'createMolliePayment', 'getMolliePayment', 'getInvoices', 'getPreferences', 'savePreferences',
    'changeSubscription', 'cancelSubscription', 'resumeSubscription', 'updateProfileVisibility',
    'getCalendar', 'saveCalendar', 'getTemplates', 'saveTemplate', 'deleteTemplate',
    'getAnalytics', 'getVendorReviews', 'saveReviewResponse',
    'getVendorImages', 'uploadVendorImages', 'deleteVendorImage', 'addCatalogOption',
  ].flatMap((route) => [`serviospot/${route}`, `api/serviospot/${route}`]),
]);
const canUseStorage = () => Platform.OS !== 'web' || typeof window !== 'undefined';

let authToken: string | null = null;

export function getAuthToken() {
  return authToken;
}

export async function setAuthToken(token: string | null) {
  authToken = token;
  if (!canUseStorage()) return;
  if (token) await AsyncStorage.setItem(TOKEN_KEY, token);
  else await AsyncStorage.removeItem(TOKEN_KEY);
}

export async function restoreAuthToken() {
  if (!canUseStorage()) return null;
  authToken = await AsyncStorage.getItem(TOKEN_KEY);
  return authToken;
}

let onAuthExpired: (() => void) | null = null;

/** Store clears the saved login when the server rejects the token. */
export function setAuthExpiredHandler(handler: (() => void) | null) {
  onAuthExpired = handler;
}

export function isExpiredAuth(status: number, message: string) {
  if (status === 401 || status === 419) return true;
  return /token[\s\S]{0,24}(expir|invalid)|session[\s\S]{0,24}(expir|invalid)|unauthori[sz]ed|not authenticated/i.test(message);
}

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly errors: Record<string, string> = {},
    readonly upgradeRequired = false,
    readonly payload: unknown = null,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

function upgradeRequiredOf(reply: unknown, depth = 0): boolean {
  if (depth > 4 || !reply || typeof reply !== 'object') return false;
  const record = reply as Record<string, unknown>;
  const flag = record.upgrade_required ?? record.upgradeRequired;
  if (flag === true || flag === 1 || flag === '1' || flag === 'true') return true;
  return upgradeRequiredOf(record.data, depth + 1);
}

const loggedEndpoints = new Set([
  'savePushToken', 'getAppOptions', 'getLead',
  'saveRequestDraft', 'submitRequest', 'getRequests', 'getRequestDetails',
  'updateRequest', 'duplicateRequest', 'cancelRequest', 'closeRequest',
  'getVendorOnboarding', 'saveVendorOnboarding',
  'me', 'updateMe', 'getVendorProfile', 'updateVendorProfile', 'updateProfileVisibility',
]);

const LOG_LIMIT = 500000;
let logCount = 0;

function preview(value: unknown, maskContacts = false) {
  const text = typeof value === 'string' ? value : JSON.stringify(value, (key, item) => {
    if (/^(verify_token|expo_token|token)$/i.test(key)) return '[redacted]';
    if (maskContacts && item && /phone|email|whatsapp|full_name|customer_name|^name$|address|street|postcode|^lat$|^lng$|photo/i.test(key) && typeof item !== 'boolean') return '[redacted]';
    return item;
  }, 2);
  if (text === undefined) return 'undefined';
  return text.length > LOG_LIMIT ? `${text.slice(0, LOG_LIMIT)}… (+${text.length - LOG_LIMIT} chars)` : text;
}

type ReplyLogger = (status: number | string, reply: unknown, failed?: boolean) => void;

/** Development-only request and response trace. Shows the payload sent to the backend. */
export function startApiLog(method: ApiMethod, url: string, body: unknown): ReplyLogger {
  if (!__DEV__) return () => {};
  const endpoint = url.split(/[?#]/, 1)[0].split('/').pop();
  if (!endpoint || !loggedEndpoints.has(endpoint)) return () => {};
  const id = ++logCount;
  const started = Date.now();
  console.log(`[API #${id}] → ${method} ${url}\nSEND ${preview(body)}`);
  return (status, reply, failed = false) => {
    const replyText = preview(reply, endpoint === 'getLead');
    console.log(`[API #${id}] ${failed ? '✗ FAIL' : '← OK'} ${status} ${url} (${Date.now() - started} ms)\nREPLY ${replyText}`);
  };
}

function responseMessage(reply: unknown, fallback: string) {
  if (reply && typeof reply === 'object') {
    const record = reply as Record<string, unknown>;
    if (typeof record.message === 'string' && record.message.trim()) return record.message;
    if (typeof record.error === 'string' && record.error.trim()) return record.error;
  }
  return fallback;
}

/** Shared REST transport. Endpoint files own paths/types; this function owns HTTP and auth behavior. */
export async function apiRequest<T>(
  path: string,
  body: Record<string, unknown> = {},
  options: {
    method?: ApiMethod;
    authMode?: ApiAuthMode;
    params?: Record<string, string | number | boolean | null | undefined>;
    headers?: Record<string, string>;
    signal?: AbortSignal;
    /** Skip the saved session token for public authentication requests. */
    auth?: boolean;
  } = {},
): Promise<T> {
  if (!API_ENABLED) throw new ApiError('API calls are disabled. Set EXPO_PUBLIC_API_ENABLED=true when the backend is ready.', 0);
  if (!API_URL) throw new ApiError('API URL is missing. Set EXPO_PUBLIC_API_URL before enabling API calls.', 0);
  if (options.auth !== false && !authToken) await restoreAuthToken();
  const authMode = options.authMode ?? API_AUTH_MODE;
  if (!['body', 'bearer', 'none'].includes(authMode)) throw new ApiError('Invalid EXPO_PUBLIC_API_AUTH_MODE. Use body, bearer, or none.', 0);

  const method = options.method ?? 'POST';
  let normalizedPath = path.replace(/^\/+/, '');
  // Auth routes include `/api` for a host-only base URL. Existing app
  // configuration may already include that segment, so keep it only once.
  if (/\/api$/i.test(API_URL) && /^api\//i.test(normalizedPath)) normalizedPath = normalizedPath.slice(4);
  if (!ACTIVE_API_PATHS.has(normalizedPath)) {
    throw new ApiError(`This endpoint is outside the active API scope: ${normalizedPath}`, 0);
  }
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(options.params ?? {})) {
    if (value !== undefined && value !== null) query.set(key, String(value));
  }
  const queryString = query.toString();
  const url = `${API_URL}/${normalizedPath}${queryString ? `?${queryString}` : ''}`;
  const payload: Record<string, unknown> = { ...body };
  const headers: Record<string, string> = { Accept: 'application/json', ...options.headers };

  if (method !== 'GET' && method !== 'DELETE') headers['Content-Type'] = headers['Content-Type'] ?? 'application/json';
  if (options.auth !== false) {
    if (authMode === 'body' && authToken) payload.token = authToken;
    if (authMode === 'body' && COMPANY_LOGIN && payload.company_login == null) payload.company_login = COMPANY_LOGIN;
    if (authMode === 'bearer' && authToken) headers.Authorization = `Bearer ${authToken}`;
  }

  const logReply = startApiLog(method, url, method === 'GET' || method === 'DELETE' ? undefined : payload);
  let response: Response;
  try {
    response = await fetch(url, {
      method,
      headers,
      ...(method === 'GET' || method === 'DELETE' ? {} : { body: JSON.stringify(payload) }),
      signal: options.signal,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not reach the server.';
    logReply('NETWORK', message, true);
    throw new ApiError(message, 0);
  }

  const text = await response.text();
  let reply: unknown = undefined;
  if (text) {
    try {
      reply = JSON.parse(text) as unknown;
    } catch {
      logReply(response.status, text, true);
      throw new ApiError('The server sent a reply the app could not read.', response.status);
    }
  }

  const record = reply && typeof reply === 'object' ? reply as Record<string, unknown> : null;
  const failure = recoveryFailure(normalizedPath, response.status, record);
  if (failure) {
    const message = response.ok && record?.status === true ? failure.message : responseMessage(reply, failure.message);
    throw new ApiError(message, failure.status, fieldErrorsOf(reply), upgradeRequiredOf(reply), reply);
  }
  const statusRejected = record?.status === false;
  if (!response.ok || statusRejected) {
    const message = responseMessage(reply, `Request failed (${response.status}).`);
    const status = typeof record?.status_code === 'number' ? record.status_code : response.status;
    logReply(status, reply, true);
    if (options.auth !== false && authToken && isExpiredAuth(status, message)) onAuthExpired?.();
    throw new ApiError(message, status, fieldErrorsOf(reply), upgradeRequiredOf(reply), reply);
  }

  logReply(response.status, reply);
  return (record && Object.prototype.hasOwnProperty.call(record, 'data') ? record.data : reply) as T;
}

/** Backward-compatible POST helper for existing action code. */
export function apiPost<T>(path: string, body: Record<string, unknown> = {}) {
  return apiRequest<T>(path, body, { method: 'POST' });
}
