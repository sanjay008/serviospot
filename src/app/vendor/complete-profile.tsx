import { OnboardingSheet } from '@/flow2/components/OnboardingSheet';
import { useAppOptions } from '@/flow2/data/appOptions';
import { ProfileOfferings } from '@/flow2/components/ProfileOfferings';
import { goldOfferOf, planCards, planPrice, subscriptionPlan } from '@/payments/planCards';
import { euroLabel } from '@/payments/subscription';
import { isUpgradeRequired, planFeaturesOf } from '@/payments/planFeatures';
import { UpgradePrompt } from '@/flow2/components/UpgradePrompt';
import { GoldPlanOffer } from '@/flow2/components/GoldPlanOffer';
import { SubscriptionCard } from '@/flow2/components/SubscriptionCard';
import { market } from '@/components/MarketDesign';
import { useUiText } from '@/localization/useUiText';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';

import {
  API_ENABLED,
  useDeleteTemplateMutation,
  useGetCalendarQuery,
  useGetInvoicesQuery,
  useGetPlansQuery,
  useGetPreferencesQuery,
  useGetSubscriptionQuery,
  useGetTemplatesQuery,
  useGetVendorDashboardQuery,
  useGetVendorProfileQuery,
  useGetVendorOnboardingQuery,
  useGetVendorReviewsQuery,
  useSaveCalendarMutation,
  useSavePreferencesMutation,
  useUpdateProfileVisibilityMutation,
  useSaveReviewResponseMutation,
  useSaveTemplateMutation,
  useSaveVendorOnboardingMutation,
  useSaveVerificationMutation,
} from '@/api';
import { recordOf, rowsOf, serviceRadiusKm, textOf } from '@/api/mappers';
import { fieldErrorsOf } from '@/api/fieldErrors';
import { profileErrors, validateDelivery, type ProfileErrors } from '@/flow2/data/profileErrors';
import { Stepper } from '@/flow2/components/Stepper';
import { Button } from '@/flow2/components/Button';
import { Card } from '@/flow2/components/Card';
import { Header } from '@/flow2/components/Header';
import { Icon, type IconName } from '@/flow2/components/Icon';
import { Input } from '@/flow2/components/Input';
import { Notice } from '@/flow2/components/Notice';
import { Screen } from '@/flow2/components/Screen';
import { palette, radius, shadowSoft } from '@/flow2/constants/theme';
import { useApp as useFlow2 } from '@/flow2/state/app';
import { useType } from '@/hooks/use-type';
import { clearMollieSuccess, currentMollieSuccess, subscribeMollieSuccess } from '@/payments/mollie';
import { useApp as useSession } from '@/state/store';

const STEP_IDS = ['verification', 'services', 'delivery', 'area', 'availability', 'templates', 'reviews', 'subscription', 'visibility'] as const;
type GuestLimits = {
  min_delivery: string;
  max_delivery: string;
  min_pickup: string;
  max_pickup: string;
  min_onsite: string;
  max_onsite: string;
};

function stringArray(value: unknown) {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string' && !!item.trim()) : undefined;
}

function booleanValue(value: unknown) {
  if (value === true || value === 1 || value === '1') return true;
  if (value === false || value === 0 || value === '0') return false;
  return undefined;
}

type FieldProps = { error?: string; containerRef?: React.Ref<View> };

function SelectionButton({ title, summary, children, error, containerRef }: FieldProps & {
  title: string;
  summary: string;
  children: React.ReactNode;
}) {
  const [visible, setVisible] = useState(false);
  const ui = useUiText();
  const close = () => setVisible(false);
  return (
    <View ref={containerRef} collapsable={false}>
      <Button label={title} variant="secondary" onPress={() => setVisible(true)} />
      {!!summary && <Text style={styles.summary}>{summary}</Text>}
      {!!error && <Text style={styles.fieldError}>{error}</Text>}
      {visible && (
        <OnboardingSheet visible onClose={close} animationType="slide">
          <Text style={styles.stepTitle}>{title}</Text>
          {children}
          <Button label={ui('Done')} onPress={close} />
        </OnboardingSheet>
      )}
    </View>
  );
}

function FulfilmentToggle({ title, hint, value, onChange, disabled }: { disabled?: boolean; title: string; hint?: string; value: boolean; onChange: (value: boolean) => void }) {
  const type = useType();
  return (
    <View style={styles.visibilityBlock}>
      <View style={styles.fulfilmentRow}>
        <Text style={[styles.formSubTitle, { fontSize: type.body }]}>{title}</Text>
        <Switch accessibilityLabel={title} disabled={disabled} value={value} onValueChange={onChange} trackColor={{ false: palette.line, true: palette.mintDark }} thumbColor={palette.surface} />
      </View>
      {hint ? <Text style={[styles.hint, { fontSize: type.small, lineHeight: type.small + 4 }]}>{hint}</Text> : null}
    </View>
  );
}

function flagState(...values: unknown[]) {
  for (const value of values) {
    const parsed = booleanValue(value);
    if (parsed !== undefined) return parsed;
  }
  return undefined;
}

function visibilityFrom(data: unknown) {
  const profile = recordOf(data, 'profile', 'vendor', 'provider');
  const prefs = recordOf(data, 'preferences') ?? profile;
  return {
    hidden: flagState(profile?.profile_hidden, profile?.hide_profile, prefs?.hide_profile, prefs?.profile_hidden),
    offers: flagState(profile?.offers_while_hidden, profile?.receive_offers_while_hidden, prefs?.receive_offers_while_hidden, prefs?.offers_while_hidden),
  };
}

function saveErrorMessage(cause: unknown, fallback: string) {
  return cause && typeof cause === 'object' && 'message' in cause && typeof cause.message === 'string' && cause.message.trim()
    ? cause.message
    : fallback;
}

function GuestLimitInputs({ values, setValues, minKey, maxKey, tx, field, clear }: {
  field: (key: string) => FieldProps;
  clear: (...keys: string[]) => void;
  values: GuestLimits;
  setValues: Dispatch<SetStateAction<GuestLimits>>;
  minKey: keyof GuestLimits;
  maxKey: keyof GuestLimits;
  tx: (value: string) => string;
}) {
  return (
    <View style={styles.limitRow}>
      <View style={styles.limitColumn}>
        <Input label={tx('Minimum guests')} required {...field(minKey)} value={values[minKey] ?? ''} onChangeText={(value) => { clear(minKey); setValues((current) => ({ ...current, [minKey]: value.replace(/\D/g, '') })); }} keyboardType="number-pad" />
      </View>
      <View style={styles.limitColumn}>
        <Input label={tx('Maximum guests')} required {...field(maxKey)} value={values[maxKey] ?? ''} onChangeText={(value) => { clear(maxKey); setValues((current) => ({ ...current, [maxKey]: value.replace(/\D/g, '') })); }} keyboardType="number-pad" />
      </View>
    </View>
  );
}

export default function CompleteProfileScreen() {
  const ui = useUiText();
  const appOptions = useAppOptions();
  const params = useLocalSearchParams<{ step?: string; page?: string }>();
  const requestedParam = STEP_IDS.includes(params.step as typeof STEP_IDS[number]) ? params.step : '';
  const { onboarding, t, lang } = useFlow2();
  const tx = (en: string) => t({ en, nl: en });
  const { session, restored } = useSession();
  const type = useType();
  const enabled = API_ENABLED && restored && session.signedIn && session.mode === 'provider' && session.hasProviderProfile;

  const vendorProfileQuery = useGetVendorProfileQuery(undefined, { skip: !enabled });
  const dashboardQuery = useGetVendorDashboardQuery(undefined, { skip: !enabled });
  const vendorOnboardingQuery = useGetVendorOnboardingQuery(undefined, { skip: !enabled });
  const prefsQuery = useGetPreferencesQuery(undefined, { skip: !enabled });
  const calendarQuery = useGetCalendarQuery(undefined, { skip: !enabled });
  const templatesQuery = useGetTemplatesQuery(undefined, { skip: !enabled });
  const reviewsQuery = useGetVendorReviewsQuery(undefined, { skip: !enabled });
  const subscriptionQuery = useGetSubscriptionQuery(undefined, { skip: !enabled, refetchOnMountOrArgChange: true });
  const invoicesQuery = useGetInvoicesQuery(undefined, { skip: !enabled });
  const plansQuery = useGetPlansQuery(undefined, { skip: !enabled });

  const [saveVerification, verificationState] = useSaveVerificationMutation();
  const [saveVendorOnboarding, onboardingSaveState] = useSaveVendorOnboardingMutation();
  const [savePreferences, preferencesState] = useSavePreferencesMutation();
  const [updateProfileVisibility] = useUpdateProfileVisibilityMutation();
  const [saveCalendar, calendarState] = useSaveCalendarMutation();
  const [saveTemplate, templateState] = useSaveTemplateMutation();
  const [deleteTemplate, deleteTemplateState] = useDeleteTemplateMutation();
  const [saveReviewResponse, reviewResponseState] = useSaveReviewResponseMutation();

  const [kvk, setKvk] = useState('');
  const [vat, setVat] = useState('');
  const [legalName, setLegalName] = useState(onboarding.company || '');
  const [radiusKm, setRadiusKm] = useState(String(onboarding.radius || 25));
  const [delivery, setDelivery] = useState(onboarding.delivery);
  const [pickup, setPickup] = useState(onboarding.pickup);
  const [onsite, setOnsite] = useState(onboarding.onsite);
  const [guestLimits, setGuestLimits] = useState({ min_delivery: '10', max_delivery: '150', min_pickup: '5', max_pickup: '100', min_onsite: '30', max_onsite: '150' });
  const [leadDays, setLeadDays] = useState(onboarding.leadDays);
  const [calendarDate, setCalendarDate] = useState(new Date().toISOString().slice(0, 10));
  const [paidPlan, setPaidPlan] = useState<string | null>(() => currentMollieSuccess());
  const [templateName, setTemplateName] = useState('');
  const [templateMessage, setTemplateMessage] = useState('');
  const [reviewReply, setReviewReply] = useState('');
  const [stepFeedback, setStepFeedback] = useState<{ id: string; tone: 'success' | 'error'; message: string } | null>(null);
  const scrollRef = useRef<ScrollView>(null);
  const stepOffsets = useRef<Record<string, number>>({});

  useEffect(() => {
    const profile = recordOf(vendorProfileQuery.data, 'profile', 'vendor', 'provider');
    const savedLegalName = textOf(profile, 'legal_name', 'registered_name', 'company_legal_name');
    const savedKvk = textOf(profile, 'kvk_number', 'kvk');
    const savedVat = textOf(profile, 'vat_number', 'vat');
    if (savedLegalName) setLegalName(savedLegalName);
    if (savedKvk) setKvk(savedKvk);
    if (savedVat) setVat(savedVat);
    const prefs = recordOf(prefsQuery.data, 'preferences') ?? prefsQuery.data;
    const savedOnboarding = recordOf(vendorOnboardingQuery.data, 'onboarding', 'vendor_onboarding') ?? vendorOnboardingQuery.data;
    const prefsRadius = prefs && typeof prefs === 'object' ? (prefs as { radius_km?: unknown }).radius_km : undefined;
    const onboardingRadius = savedOnboarding && typeof savedOnboarding === 'object' && !Array.isArray(savedOnboarding)
      ? (savedOnboarding as { radius_km?: unknown }).radius_km
      : undefined;
    setRadiusKm(String(serviceRadiusKm(prefsRadius, onboardingRadius, onboarding.radius)));
  }, [onboarding.radius, prefsQuery.data, vendorOnboardingQuery.data, vendorProfileQuery.data]);

  useEffect(() => {
    const data = recordOf(vendorOnboardingQuery.data, 'onboarding', 'vendor_onboarding') ?? vendorOnboardingQuery.data;
    if (!data || typeof data !== 'object' || Array.isArray(data)) return;
    const saved = data as Record<string, unknown>;
    // The server response hydrates editable controls after this screen mounts.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (typeof saved.lead_days === 'number') setLeadDays(saved.lead_days);
    const savedDelivery = booleanValue(saved.delivery);
    const savedPickup = booleanValue(saved.pickup);
    const savedOnsite = booleanValue(saved.onsite);
    if (savedDelivery !== undefined) setDelivery(savedDelivery);
    if (savedPickup !== undefined) setPickup(savedPickup);
    if (savedOnsite !== undefined) setOnsite(savedOnsite);
    const limitText = (value: unknown, fallback: string) => {
      if (value == null || value === '') return fallback;
      const number = Number(value);
      return Number.isFinite(number) ? String(number) : fallback;
    };
    setGuestLimits((current) => ({
      min_delivery: limitText(saved.min_delivery, current.min_delivery),
      max_delivery: limitText(saved.max_delivery, current.max_delivery),
      min_pickup: limitText(saved.min_pickup, current.min_pickup),
      max_pickup: limitText(saved.max_pickup, current.max_pickup),
      min_onsite: limitText(saved.min_onsite, current.min_onsite),
      max_onsite: limitText(saved.max_onsite, current.max_onsite),
    }));
  }, [vendorOnboardingQuery.data]);

  const profile = recordOf(vendorProfileQuery.data, 'profile', 'vendor', 'provider');
  const savedLegalName = textOf(profile, 'legal_name', 'registered_name', 'company_legal_name') || onboarding.company;
  const savedKvk = textOf(profile, 'kvk_number', 'kvk') || onboarding.kvk;
  const prefsRecord = recordOf(prefsQuery.data, 'preferences') ?? recordOf(prefsQuery.data);
  const saved = recordOf(vendorOnboardingQuery.data, 'onboarding', 'vendor_onboarding');
  const savedOnboardingRadius = saved && typeof saved === 'object' ? saved.radius_km : undefined;
  const savedRadius = serviceRadiusKm(prefsRecord?.radius_km, savedOnboardingRadius, onboarding.radius);
  const savedCity = textOf(saved, 'city') || textOf(profile, 'city') || onboarding.city;
  const calendarDays = rowsOf(calendarQuery.data);
  const templateRows = rowsOf(templatesQuery.data);
  const reviewRows = rowsOf(reviewsQuery.data);
  const firstOpenReview = reviewRows.find((row) => !textOf(row, 'vendor_response', 'response'));
  const [calendarDialog, setCalendarDialog] = useState<'upgrade' | 'access' | null>(null);
  const [savingVisibility, setSavingVisibility] = useState(false);
  const visibility = visibilityFrom(vendorProfileQuery.data);
  const prefVisibility = visibilityFrom(prefsQuery.data);
  const hidden = visibility.hidden ?? prefVisibility.hidden ?? false;
  const offers = visibility.offers ?? prefVisibility.offers ?? false;
  const hideKeepOffers = hidden && offers;
  const hideAll = hidden && !offers;
  const planCode = subscriptionPlan(recordOf(subscriptionQuery.data) ?? subscriptionQuery.data);
  const features = planFeaturesOf(vendorProfileQuery.data, dashboardQuery.data, vendorOnboardingQuery.data, subscriptionQuery.data, plansQuery.data);
  const reviewsLocked = (features.present && !features.reviewsEnabled) || isUpgradeRequired(reviewsQuery.data);
  const requested = requestedParam === 'availability' && !features.calendarEnabled ? ''
    : requestedParam === 'templates' && !features.templatesEnabled ? ''
    : requestedParam;
  const planLabel = planCode === 'gold' ? 'Gold' : planCode === 'platinum' ? 'Platinum'
    : planCode === 'free' ? tx('Free') : subscriptionQuery.isFetching ? '…' : ui('Unknown');
  const subscription = recordOf(subscriptionQuery.data, 'subscription');
  const planList = planCards(plansQuery.data, ui);
  const currentPlan = planList.find(item => item.code === planCode);
  const offer = goldOfferOf(plansQuery.data);
  const goldOfferUntil = offer.until;
  const goldOffer = offer.open;
  const goldPrice = offer.priceCents ? `${euroLabel(offer.priceCents, lang)} / ${offer.interval || '4 weeks'}` : offer.gold?.price;
  const monthlyCents = planCode === 'gold' && offer.priceCents
    ? offer.priceCents
    : [subscription, recordOf(subscription?.plan)]
      .map(row => planPrice(row ?? undefined))
      .find(value => Number.isFinite(value) && value >= 0);
  const price = monthlyCents !== undefined && planCode !== 'free'
    ? `${euroLabel(monthlyCents, lang)} / ${textOf(subscription, 'billing_interval') || currentPlan?.billingInterval || '4 weeks'}`
    : currentPlan?.price;
  const paymentStatus = (textOf(subscription, 'payment_status') || textOf(subscriptionQuery.data ?? null, 'payment_status')
    || textOf(subscription, 'status'))?.trim().toLowerCase();
  const statusLabels: Record<string, string> = {
    paid: 'Paid', pending: 'Pending', open: 'Pending', unpaid: 'Unpaid', active: 'Active', authorized: 'Authorized',
  };
  const statusLabel = booleanValue(subscription?.is_paid) === true ? 'Paid'
    : paymentStatus && Object.hasOwn(statusLabels, paymentStatus) ? statusLabels[paymentStatus] : '';
  const isGold = planCode === 'gold';
  const showPrice = !!planCode && planCode !== 'free';
  const confirmed = statusLabel === 'Paid' || statusLabel === 'Active';
  const unpaid = statusLabel === 'Unpaid';
  const statusColor = confirmed ? palette.accentDark : unpaid ? palette.danger : palette.inkSecondary;
  const plansPayload = plansQuery.data && !Array.isArray(plansQuery.data) ? plansQuery.data : null;
  const paymentMode = (textOf(plansPayload, 'payment') || textOf(subscriptionQuery.data ?? null, 'payment') || 'preview').toLowerCase();
  const mollieReady = paymentMode === 'mollie' || paymentMode === 'live';
  const verificationDone = onboarding.status === 'approved' || Boolean(savedLegalName.trim() && savedKvk.trim());
  const initial = {
    cuisine_regions: stringArray(saved?.cuisine_regions) ?? onboarding.cuisineRegions,
    cuisines: stringArray(saved?.cuisines) ?? onboarding.cuisines,
    custom_cuisines: stringArray(saved?.custom_cuisines) ?? onboarding.customCuisines,
    drink_offerings: stringArray(saved?.drink_offerings) ?? onboarding.drinkOfferings,
    service_offerings: stringArray(saved?.service_offerings) ?? onboarding.serviceOfferings,
    rental_items: stringArray(saved?.rental_items) ?? onboarding.rentalItems,
  };
  const servicesDone = Object.entries(initial).some(([key, values]) => key !== 'cuisine_regions' && values.length > 0);
  const steps = [
    { id: 'verification', title: tx('Business verification'), detail: tx('Legal name and registration.'), icon: 'verified' as const, done: verificationDone },
    { id: 'services', title: tx('Cuisine & offerings'), detail: tx('What do you provide?'), icon: 'food' as const, done: servicesDone },
    { id: 'delivery', title: tx('Delivery options'), detail: [pickup && tx('Pickup'), delivery && tx('Delivery'), onsite && tx('On-site')].filter(Boolean).join(', '), icon: 'check' as const, done: delivery || pickup || onsite },
    { id: 'area', title: tx('Service area'), detail: `${savedRadius} km`, icon: 'pin' as const, done: savedRadius >= 1 },
    ...(features.calendarEnabled ? [{ id: 'availability', title: tx('Availability'), detail: tx('Dates you can take bookings.'), icon: 'calendar' as const, done: calendarDays.length > 0 }] : []),
    ...(features.templatesEnabled ? [{ id: 'templates', title: tx('Quote reply templates'), detail: tx('Reusable replies for requests.'), icon: 'doc' as const, done: templateRows.length > 0 }] : []),
    { id: 'reviews', title: tx('Customer reviews'), detail: reviewsLocked ? tx('Upgrade to reply to reviews.') : firstOpenReview ? tx('A review is waiting for your reply.') : tx('Reply when a customer leaves a review.'), icon: 'star' as const, done: reviewsLocked || !firstOpenReview },
    { id: 'subscription', title: tx('Subscription plan'), detail: mollieReady ? tx('Gold and Platinum open Mollie checkout.') : tx('Choose a subscription plan.'), icon: 'card' as const, done: planCode === 'free' || planCode === 'gold' || planCode === 'platinum' },
  ];

  const active = steps.find((step) => step.id === requested);
  const visibilityOnly = requested === 'visibility';
  const overview = !requested;
  const screenTitle = visibilityOnly ? tx('Profile visibility') : active?.title ?? tx('Complete profile');

  useEffect(() => subscribeMollieSuccess(() => setPaidPlan(currentMollieSuccess())), []);

  const [errors, setErrors] = useState<ProfileErrors>({});
  const firstInvalid = useRef<View>(null);
  const [target, setTarget] = useState<{ key: string; id: string } | null>(null);
  const field = (key: string): FieldProps => ({
    error: errors[key] ? ui(errors[key]) : undefined,
    containerRef: target?.key === key ? firstInvalid : undefined,
  });
  const clear = (...keys: string[]) => {
    setErrors((current) => {
      if (!keys.some((key) => current[key])) return current;
      const next = { ...current };
      for (const key of keys) delete next[key];
      return next;
    });
  };
  const input = (key: string, update: (text: string) => void) => ({
    ...field(key),
    onChangeText: (text: string) => { clear(key); update(text); },
  });

  useEffect(() => {
    if (!target) return;
    const timer = setTimeout(() => {
      const scroll = scrollRef.current;
      if (!scroll) return;
      const fallback = () => scroll.scrollTo({ y: Math.max(0, (stepOffsets.current[target.id] ?? 0) - 8), animated: true });
      if (!firstInvalid.current) return fallback();
      firstInvalid.current.measureLayout(scroll as unknown as View,
        (_x, y) => scroll.scrollTo({ y: Math.max(0, y - 24), animated: true }), fallback);
    }, 150);
    return () => clearTimeout(timer);
  }, [target]);

  const showErrors = (id: string, issues: ProfileErrors, message: string) => {
    const fields = profileErrors(issues, [], []);
    const key = Object.keys(fields)[0];
    setErrors(fields);
    setTarget({ key, id });
    setStepFeedback({ id, tone: 'error', message });
  };

  const run = async (id: string, action: () => Promise<unknown>, success: string) => {
    if (!enabled) return;
    setStepFeedback(null);
    setErrors({});
    setTarget(null);
    try {
      const result = await action();
      const issues = fieldErrorsOf(result);
      if (Object.keys(issues).length) return showErrors(id, issues, '');
      if (success) setStepFeedback({ id, tone: 'success', message: success });
      void Promise.all([
        vendorProfileQuery.refetch(),
        vendorOnboardingQuery.refetch(),
        prefsQuery.refetch(),
        calendarQuery.refetch(),
        templatesQuery.refetch(),
        reviewsQuery.refetch(),
        subscriptionQuery.refetch(),
        invoicesQuery.refetch(),
      ]);
    } catch (cause) {
      const message = cause && typeof cause === 'object' && 'message' in cause && typeof cause.message === 'string' && cause.message.trim()
        ? cause.message
        : ui('Could not save. Try again.');
      if ((id === 'reviews' || id === 'availability') && isUpgradeRequired(cause)) {
        showErrors(id, {}, ui('Upgrade your plan to use this feature.'));
        return;
      }
      if (id === 'availability' && /gold.*platinum|busy.day calendar/i.test(message)) {
        const refreshed = await subscriptionQuery.refetch();
        const current = subscriptionPlan(recordOf(refreshed.data) ?? refreshed.data);
        setCalendarDialog(!refreshed.error && current === 'free' ? 'upgrade' : 'access');
        return;
      }
      showErrors(id, fieldErrorsOf(cause), message);
    }
  };

  const changeVisibility = async (hide: boolean, receive: boolean) => {
    setSavingVisibility(true);
    setStepFeedback(null);
    try {
      const reply = await updateProfileVisibility({
        profile_hidden: hide ? 1 : 0,
        offers_while_hidden: hide ? (receive ? 1 : 0) : 1,
      }).unwrap();
      const refreshed = await vendorProfileQuery.refetch();
      if (refreshed.error) throw refreshed.error;
      const saved = visibilityFrom(refreshed.data);
      const fromReply = visibilityFrom(reply);
      const hiddenNow = saved.hidden ?? fromReply.hidden;
      const offersNow = saved.offers ?? fromReply.offers;
      if (hiddenNow !== hide || (hide && offersNow !== receive)) {
        throw new Error(ui('Could not confirm profile visibility. Try again.'));
      }
    } catch (cause) {
      setStepFeedback({ id: 'visibility', tone: 'error', message: saveErrorMessage(cause, ui('Could not confirm profile visibility. Try again.')) });
    } finally {
      setSavingVisibility(false);
    }
  };

  const markDay = (status: 'available' | 'unavailable') => {
    void run('availability', () => saveCalendar({ date: calendarDate.trim(), status }).unwrap(), tx('Calendar day saved.'));
  };

  const issue = (key: string) => errors[key] ? (
    <View ref={field(key).containerRef} collapsable={false}>
      <Text accessibilityRole="alert" style={styles.fieldError}>{ui(errors[key])}</Text>
    </View>
  ) : null;
  const notice = (id: string) => {
    if (stepFeedback?.id !== id) return null;
    if (stepFeedback.tone === 'error' && target?.key) {
      const messages = [...new Set(Object.values(errors))];
      return messages.length ? <Notice tone="error" body={messages.join('\n')} /> : null;
    }
    return <Notice tone={stepFeedback.tone} body={stepFeedback.message} />;
  };

  if (requested === 'services') {
    if (!restored || vendorOnboardingQuery.isLoading || (vendorOnboardingQuery.isError && !vendorOnboardingQuery.data) || !enabled) {
      return (
        <Screen header={<Header title={tx('Cuisine & offerings')} back />} loading={!restored || vendorOnboardingQuery.isLoading}>
          <Notice tone="error" body={t({ en: 'Could not load your selections.', nl: 'Je keuzes konden niet worden geladen.' })} />
          {enabled && <Button label={t({ en: 'Try again', nl: 'Opnieuw proberen' })} onPress={() => void vendorOnboardingQuery.refetch()} />}
        </Screen>
      );
    }
    return <ProfileOfferings initial={initial} focus={Array.isArray(params.page) ? params.page[0] : params.page} />;
  }

  return (
    <Screen
      scrollRef={scrollRef}
      header={<Header title={screenTitle} back />}>
      {(overview || requested === 'subscription') && (
        <SubscriptionCard
          sources={[subscriptionQuery.data, vendorProfileQuery.data, dashboardQuery.data, invoicesQuery.data]}
          onReload={() => { void Promise.all([subscriptionQuery.refetch(), vendorProfileQuery.refetch(), dashboardQuery.refetch()]); }}
        />
      )}
      {active?.id === 'subscription' && (
        <Card style={styles.subscriptionCard}>
          <View accessible={false} style={[styles.planSeal, isGold && styles.goldSeal]}>
            <View style={[styles.sealRing, isGold && styles.goldRing]}>
              <Icon name={isGold ? 'star' : planCode === 'platinum' ? 'spark' : 'card'}
                color={isGold ? palette.gold : palette.accentDark} size={22} />
            </View>
          </View>
          <View style={styles.planDetails}>
            <Text style={[styles.stepTitle, { fontSize: type.cardTitle }]}>{planLabel}</Text>
            {planCode === 'gold' && goldOffer ? (
              <GoldPlanOffer until={goldOfferUntil} label={offer.label} price={goldPrice} lang={lang} />
            ) : showPrice ? (
              <Text style={[styles.planPrice, { fontSize: type.small }]}>
                {price || (plansQuery.isFetching ? '…' : ui('Price unavailable'))}
              </Text>
            ) : null}
            {planCode !== 'gold' && goldOffer ? (
              <GoldPlanOffer name="Gold" until={goldOfferUntil} label={offer.label} price={goldPrice} lang={lang} />
            ) : null}
          </View>
          {showPrice && !!statusLabel && (
            <View style={[styles.subscriptionStatus, { backgroundColor: confirmed ? palette.accentSoft : unpaid ? palette.dangerSoft : palette.well }]}>
              <Icon name={confirmed ? 'check' : unpaid ? 'warning' : 'clock'} size={15} color={statusColor} />
              <Text style={[styles.statusText, { fontSize: type.small, color: statusColor }]}>{ui(statusLabel)}</Text>
            </View>
          )}
        </Card>
      )}
      {steps.map((step, index) => requested && requested !== step.id ? null : (
        <ProfileStep
          key={step.id}
          number={String(index + 1)}
          title={step.title}
          subtitle={step.detail}
          icon={step.icon}
          done={step.done}
          expanded={!!active}
          onLayout={(y) => { stepOffsets.current[step.id] = y; }}
          onPress={() => router.push({ pathname: '/vendor/complete-profile', params: { step: step.id } })}
          type={type}>
          {step.id === 'verification' ? (
            <>
              {notice('verification')}
              <Text style={[styles.hint, { fontSize: type.small }]}>{tx('These details help us verify your business. Your registered name should match your official documents.')}</Text>
              <Input label={tx('Registered business name')} value={legalName} {...input('legal_name', setLegalName)} autoCapitalize="words" hint={tx('The legal name shown on your registration.')} />
              <Input label={tx('Chamber of Commerce number (KVK)')} value={kvk} {...input('kvk_number', setKvk)} autoCapitalize="characters" />
              <Input label={tx('VAT / tax number (optional)')} value={vat} {...input('vat_number', setVat)} autoCapitalize="characters" />
              <Button label={tx('Save verification')} loading={verificationState.isLoading} onPress={() => void run('verification', () => saveVerification({ kvk_number: kvk.trim(), vat_number: vat.trim() || undefined, legal_name: legalName.trim() }).unwrap(), tx('Verification details submitted.'))} />
            </>
          ) : null}
          {step.id === 'delivery' ? (
            <>
              {notice('delivery')}
              <View style={styles.fulfilmentBlock}>
                <FulfilmentToggle title={tx('Can customers pick up the food?')} value={pickup} onChange={(value) => {
                  clear('pickup', 'min_pickup', 'max_pickup', 'fulfilment');
                  setPickup(value);
                }} />
                {issue('pickup')}
                {pickup ? <GuestLimitInputs field={field} clear={clear} values={guestLimits} setValues={setGuestLimits} minKey="min_pickup" maxKey="max_pickup" tx={tx} /> : null}
              </View>
              <View style={styles.fulfilmentBlock}>
                <FulfilmentToggle title={tx('Do you deliver the food?')} value={delivery} onChange={(value) => {
                  clear('delivery', 'min_delivery', 'max_delivery', 'fulfilment');
                  setDelivery(value);
                }} />
                {issue('delivery')}
                {delivery ? <GuestLimitInputs field={field} clear={clear} values={guestLimits} setValues={setGuestLimits} minKey="min_delivery" maxKey="max_delivery" tx={tx} /> : null}
              </View>
              <View style={styles.fulfilmentBlock}>
                <FulfilmentToggle title={tx('Do you serve food at the venue?')} value={onsite} onChange={(value) => {
                  clear('onsite', 'min_onsite', 'max_onsite', 'fulfilment');
                  setOnsite(value);
                }} />
                {issue('onsite')}
                {onsite ? <GuestLimitInputs field={field} clear={clear} values={guestLimits} setValues={setGuestLimits} minKey="min_onsite" maxKey="max_onsite" tx={tx} /> : null}
                <Stepper label={tx('Minimum preparation time (days)')} value={leadDays} min={0} max={30}
                  onChange={(value) => { clear('lead_days'); setLeadDays(value); }} />
                {issue('lead_days')}
              </View>
              {issue('fulfilment')}
                <Button label={tx('Save delivery options')} loading={onboardingSaveState.isLoading} variant="secondary" onPress={() => {
                  const issues = validateDelivery({ delivery, pickup, onsite }, guestLimits, radiusKm, tx);
                  if (Object.keys(issues).length) return showErrors('delivery', issues, '');
                  void run('delivery', () => saveVendorOnboarding({
                    step: 3,
                    delivery,
                    pickup,
                    onsite,
                    radius_km: Number(radiusKm),
                    lead_days: leadDays,
                    min_delivery: delivery ? Number(guestLimits.min_delivery) : null,
                    max_delivery: delivery ? Number(guestLimits.max_delivery) : null,
                    min_pickup: pickup ? Number(guestLimits.min_pickup) : null,
                    max_pickup: pickup ? Number(guestLimits.max_pickup) : null,
                    min_onsite: onsite ? Number(guestLimits.min_onsite) : null,
                    max_onsite: onsite ? Number(guestLimits.max_onsite) : null,
                  }).unwrap(), tx('Delivery options saved.'));
                }} />
              {errors.radius_km && <Button label={tx('Service area')} onPress={() => router.push('/vendor/complete-profile?step=area')} />}
            </>
          ) : null}
          {step.id === 'area' ? (
            <>
              {notice('area')}
                <Input label={tx('Maximum travel distance (km)')} value={radiusKm} {...input('radius_km', setRadiusKm)} keyboardType="number-pad" />
                <Button label={tx('Save preferences')} loading={preferencesState.isLoading} variant="secondary" onPress={() => {
                  if (!Number.isFinite(Number(radiusKm)) || Number(radiusKm) < 1) {
                    return showErrors('area', { radius_km: tx('Enter a travel distance of at least 1 km.') }, '');
                  }
                  void run('area', () => savePreferences({ city: savedCity || undefined, radius_km: Number(radiusKm) }).unwrap(), tx('Preferences saved.'));
                }} />
            </>
          ) : null}
          {step.id === 'availability' ? (
            <>
              {notice('availability')}
              <Input label={tx('Date (year-month-day)')} value={calendarDate} {...input('date', setCalendarDate)} autoCapitalize="none" hint={tx('Example: 2026-12-25')} />
              <Button label={tx('Mark available')} disabled={subscriptionQuery.isFetching} loading={calendarState.isLoading} onPress={() => markDay('available')} />
              <Button label={tx('Mark unavailable')} variant="secondary" disabled={subscriptionQuery.isFetching} loading={calendarState.isLoading} onPress={() => markDay('unavailable')} />
            </>
          ) : null}
          {step.id === 'templates' ? (
            <>
              {notice('templates')}
              <Input label={tx('Template name (only you can see this)')} value={templateName} {...input('name', setTemplateName)} />
              <Input label={tx('Message customers will receive')} value={templateMessage} {...input('body', setTemplateMessage)} multiline />
              <Button label={tx('Save template')} loading={templateState.isLoading} onPress={() => void run('templates', () => saveTemplate({ name: templateName.trim(), body: { message: templateMessage.trim() } }).unwrap(), tx('Template saved.'))} />
              {templateRows.length > 0 && (
                <SelectionButton title={tx('Saved templates')} summary={`${templateRows.length} ${tx('saved')}`}>
                  {templateRows.map((row) => {
                    const id = String(row.id ?? row.template_id ?? '');
                    if (!id) return null;
                    return <Button key={id} label={`${tx('Delete')} ${textOf(row, 'name') || id}`} variant="danger" loading={deleteTemplateState.isLoading} onPress={() => void run('templates', () => deleteTemplate(id).unwrap(), tx('Template deleted.'))} />;
                  })}
                </SelectionButton>
              )}
            </>
          ) : null}
          {step.id === 'reviews' ? (
            <>
              {notice('reviews')}
              {reviewsLocked ? <UpgradePrompt title={tx('Reviews')} body={tx('Upgrade your plan to reply to customer reviews.')} source={reviewsQuery.data} /> : firstOpenReview ? (
                <>
                  <Text style={[styles.hint, { fontSize: type.secondary }]}>{textOf(firstOpenReview, 'body', 'comment') || tx('Customer review')}</Text>
                  <Input label={tx('Your response')} value={reviewReply} {...input('response', setReviewReply)} multiline />
                  <Button label={tx('Send review response')} loading={reviewResponseState.isLoading} onPress={() => void run('reviews', () => saveReviewResponse({ review_id: String(firstOpenReview.id ?? firstOpenReview.review_id ?? ''), response: reviewReply.trim() }).unwrap(), tx('Review response saved.'))} />
                </>
              ) : (
                <Text style={[styles.hint, { fontSize: type.secondary }]}>{reviewRows.length ? tx('All loaded reviews already have a response.') : tx('No vendor reviews returned yet.')}</Text>
              )}
            </>
          ) : null}
          {step.id === 'subscription' ? (
            <>
              {notice('subscription')}
              <Button label={tx('Change plan')} onPress={() => router.push('/vendor/plans')} />
            </>
          ) : null}
        </ProfileStep>
      ))}
      {(overview || visibilityOnly) && (
        <Card>
          {overview && <Text style={[styles.stepTitle, { fontSize: type.cardTitle }]}>{tx('Profile visibility')}</Text>}
          <FulfilmentToggle
            title={ui('Hide profile, keep offers visible')}
            hint={ui('Customers cannot open your profile. Your packages and offerings stay visible.')}
            value={hideKeepOffers}
            disabled={!vendorProfileQuery.data || savingVisibility || vendorProfileQuery.isFetching}
            onChange={(value) => void changeVisibility(value, true)} />
          <FulfilmentToggle
            title={ui('Hide profile and offers from customers')}
            hint={ui('Customers cannot see your profile or your packages.')}
            value={hideAll}
            disabled={!vendorProfileQuery.data || savingVisibility || vendorProfileQuery.isFetching}
            onChange={(value) => void changeVisibility(value, false)} />
          {notice('visibility')}
          {vendorProfileQuery.isError && <Button label={tx('Try again')} onPress={() => void vendorProfileQuery.refetch()} />}
        </Card>
      )}
      <Modal visible={!!calendarDialog} transparent animationType="fade" onRequestClose={() => setCalendarDialog(null)}>
        <View style={styles.popupBackdrop}>
          <View style={[styles.popupCard, market.dialog]}>
            <Icon name="calendar" color={palette.accentDark} size={34} />
            <Text style={[styles.popupTitle, { fontSize: type.sectionTitle }]}>
              {calendarDialog === 'upgrade' ? ui('Unlock your calendar') : ui('Calendar access unavailable')}
            </Text>
            <Text style={styles.summary}>{calendarDialog === 'upgrade'
              ? ui('Choose Gold or Platinum to manage booking dates and block busy days.')
              : ui('We could not confirm calendar access for {plan}. Refresh your subscription and try again.', { plan: planLabel })}</Text>
            <Button style={styles.popupButton} label={calendarDialog === 'upgrade' ? ui('Upgrade') : ui('Refresh subscription')} onPress={() => {
              setCalendarDialog(null);
              if (calendarDialog === 'upgrade') router.push('/vendor/plans');
              else void subscriptionQuery.refetch();
            }} />
            <Button style={styles.popupButton} variant="secondary" label={tx('Close')} onPress={() => setCalendarDialog(null)} />
          </View>
        </View>
      </Modal>
      <Modal visible={!!paidPlan} transparent animationType="fade" onRequestClose={() => clearMollieSuccess()}>
        <View style={styles.popupBackdrop}>
          <View style={[styles.popupCard, market.dialog]}>
            <View style={styles.checkWrap}><Icon name="check" color={palette.mintDark} size={34} /></View>
            <Text style={[styles.popupTitle, { fontSize: type.screenTitle }]}>{tx('Payment successful')}</Text>
            <Text style={[styles.popupPlan, { fontSize: type.sectionTitle }]}>{paidPlan}</Text>
            <Button label={tx('Close')} onPress={() => { clearMollieSuccess(); setPaidPlan(null); }} style={styles.popupButton} />
          </View>
        </View>
      </Modal>
    </Screen>
  );
}

function ProfileStep({
  number, title, subtitle, icon, done, expanded, onPress, onLayout, type, children,
}: {
  number: string;
  title: string;
  subtitle: string;
  icon: IconName;
  done: boolean;
  expanded: boolean;
  onPress: () => void;
  onLayout?: (y: number) => void;
  type: ReturnType<typeof useType>;
  children: React.ReactNode;
}) {
  const ui = useUiText();
  return (
    <View onLayout={(event) => onLayout?.(event.nativeEvent.layout.y)}>
      <Card style={[styles.stepCard, expanded && styles.stepCardExpanded]}>
        <Pressable accessibilityRole="button" disabled={expanded} onPress={onPress} style={styles.stepHeader}>
          <View style={[styles.stepIcon, done && styles.stepIconDone]}>
            <Icon name={icon} color={done ? palette.accentDark : palette.accent} size={16} />
            <Text style={[styles.stepIndex, { fontSize: type.micro }]}>{number}</Text>
          </View>
          <View style={styles.stepCopy}>
            <Text style={[styles.stepTitle, { fontSize: type.secondary }]} numberOfLines={1}>{title}</Text>
            <Text style={[styles.stepSubtitle, { fontSize: type.small, lineHeight: type.small + 4 }]} numberOfLines={2}>{subtitle}</Text>
          </View>
          <Text style={[styles.status, { fontSize: type.micro }, done ? styles.statusDone : styles.statusPending]}>{done ? ui('Done') : ui('Pending')}</Text>
        </Pressable>
        {expanded ? <View style={styles.stepBody}>{children}</View> : null}
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  summary: { color: palette.muted, textAlign: 'center', marginTop: 6 },
  hint: { color: palette.muted, lineHeight: 20 },
  formSubTitle: { color: palette.ink, fontWeight: '700', flex: 1 },
  fieldError: { color: palette.danger, fontWeight: '600', paddingHorizontal: 10, paddingVertical: 6 },
  fulfilmentBlock: {
    marginHorizontal: -6, paddingHorizontal: 10, paddingTop: 4, paddingBottom: 12, gap: 8,
    borderRadius: radius.lg, borderWidth: 1, borderColor: palette.lineStrong, backgroundColor: palette.surface,
  },
  fulfilmentRow: { minHeight: 46, flexDirection: 'row', alignItems: 'center', gap: 10 },
  visibilityBlock: { gap: 4 },
  limitRow: { flexDirection: 'row', gap: 10 },
  limitColumn: { flex: 1 },
  subscriptionCard: { ...market.profileRow, flexWrap: 'wrap', padding: 14 },
  planSeal: { width: 46, height: 46, borderRadius: radius.full, padding: 4, backgroundColor: palette.accentSoft },
  goldSeal: { backgroundColor: palette.goldSoft },
  sealRing: { flex: 1, borderRadius: radius.xl, borderWidth: 1, borderColor: palette.accentMid, alignItems: 'center', justifyContent: 'center' },
  goldRing: { borderColor: palette.saffron },
  planDetails: { flexGrow: 1, flexBasis: 104, gap: 2 },
  planPrice: { color: palette.muted, fontWeight: '500', fontVariant: ['tabular-nums'] },
  subscriptionStatus: { marginStart: 'auto', maxWidth: '100%', flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: radius.full, paddingHorizontal: 10, paddingVertical: 6 },
  statusText: { flexShrink: 1, fontWeight: '700' },
  stepCard: { padding: 0, overflow: 'hidden', gap: 0 },
  stepCardExpanded: { borderColor: palette.accentMid, borderWidth: 1.5 },
  stepHeader: { minHeight: 72, paddingHorizontal: 12, paddingVertical: 12, flexDirection: 'row', alignItems: 'center', gap: 10 },
  stepIcon: { width: 40, alignItems: 'center', gap: 2, paddingVertical: 6, borderRadius: radius.md, backgroundColor: palette.well },
  stepIconDone: { backgroundColor: palette.accentSoft },
  stepIndex: { color: palette.accentDark, fontWeight: '800' },
  stepCopy: { flex: 1, gap: 2 },
  stepTitle: { color: palette.ink, fontWeight: '800' },
  stepSubtitle: { color: palette.muted },
  status: { overflow: 'hidden', paddingHorizontal: 8, paddingVertical: 4, borderRadius: radius.full, fontWeight: '800' },
  statusDone: { backgroundColor: palette.accentSoft, color: palette.accentDark },
  statusPending: { backgroundColor: palette.well, color: palette.muted },
  stepBody: { paddingHorizontal: 14, paddingTop: 12, paddingBottom: 14, borderTopWidth: 1, borderTopColor: palette.line, gap: 12 },
  popupBackdrop: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: palette.overlay },
  popupCard: { width: '100%', maxWidth: 420, alignItems: 'center', gap: 12, paddingHorizontal: 22, paddingVertical: 28, borderRadius: radius.xxl, backgroundColor: palette.surface, ...shadowSoft },
  checkWrap: { width: 84, height: 84, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.mint, marginBottom: 4 },
  popupTitle: { color: palette.ink, fontWeight: '800', textAlign: 'center' },
  popupPlan: { color: palette.accentDark, fontWeight: '800', textAlign: 'center' },
  popupButton: { alignSelf: 'stretch' },
});
