import { profileDishGroups } from '@/flow2/data/vendorDishes';
import { cuisineOfferSummary, providerOfferOf } from '@/flow2/data/providerOffer';
import { optionText } from '@/flow2/data/options';
import { TablewareOptionsForm } from '@/flow2/components/TablewareOptionsForm';
import { VendorContact } from '@/flow2/components/VendorContact';
import { AppVersionFooter } from '@/components/AppVersionFooter';
import { market } from '@/components/MarketDesign';
import { useUiText } from '@/localization/useUiText';
import { VendorIdentity } from '@/flow2/components/VendorIdentity';
import { useEffect, useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import {
    API_ENABLED,
    useCreateMolliePaymentMutation,
    useDeleteTemplateMutation,
    useGetAnalyticsQuery,
    useGetCalendarQuery,
    useGetInvoicesQuery,
    useGetMolliePaymentMutation,
    useGetPlansQuery,
    useGetPreferencesQuery,
    useGetSubscriptionQuery,
    useGetTemplatesQuery,
    useGetVendorDashboardQuery,
    useGetVendorOfferingsQuery,
    useGetVendorOnboardingQuery,
    useGetVendorImagesQuery,
    useGetVendorProfileQuery,
    useGetVendorReviewsQuery,
    useSaveCalendarMutation,
    useSavePreferencesMutation,
    useSaveReviewResponseMutation,
    useSaveSubscriptionMutation,
    useSaveTemplateMutation,
    useSaveVerificationMutation,
    type PlanName,
} from '@/api';
import { DEFAULT_SERVICE_RADIUS_KM, radiusKmValue, serviceRadiusKm, vendorNames, recordOf, rowsOf, textOf } from '@/api/mappers';
import { parseVendorImages } from '@/api/vendorImages';
import { subscriptionPlan } from '@/payments/planCards';
import { flagTrue, isUpgradeRequired, planFeaturesOf } from '@/payments/planFeatures';
import { RoleSwitch } from '@/components/RoleSwitch';
import { Button } from '@/flow2/components/Button';
import { Card } from '@/flow2/components/Card';
import { Header } from '@/flow2/components/Header';
import { Icon, type IconName } from '@/flow2/components/Icon';
import { Input } from '@/flow2/components/Input';
import { Notice } from '@/flow2/components/Notice';
import { VendorImagesPanel } from '@/flow2/components/VendorImagesPanel';
import { VendorProfileTabs } from '@/flow2/components/VendorProfileTabs';
import { ProfileSettings } from '@/flow2/components/ProfileSettings';
import { Screen } from '@/flow2/components/Screen';
import { palette, radius, shadowSoft } from '@/flow2/constants/theme';
import { useAppOptions } from '@/flow2/data/appOptions';
import { useApp as useFlow2 } from '@/flow2/state/app';
import { checkoutUrlOf, clearMollieSuccess, currentMollieSuccess, mollieReturnUrl, openMollieCheckout, paymentIdOf, paymentPlanOf, paymentStatusOf, publishMollieSuccess, rememberMollieCheckout, subscribeMollieSuccess } from '@/payments/mollie';
import { useApp as useSession } from '@/state/store';
import { router } from 'expo-router';

import { useType } from '@/hooks/use-type';

export default function VendorMoreTab() {
  const ui = useUiText();
  const { onboarding, patchOnboarding, t, lang } = useFlow2();
  const appOptions = useAppOptions();
  const tx = (en: string) => t({ en, nl: en });
  const { signOut, deleteAccount, session, restored } = useSession();
  const type = useType();
  const enabled = API_ENABLED && restored && session.signedIn && session.mode === 'provider' && session.hasProviderProfile;

  // Reload saved vendor profile fields when this tab opens again.
  const vendorProfileQuery = useGetVendorProfileQuery(undefined, { skip: !enabled });
  const dashboardQuery = useGetVendorDashboardQuery(undefined, { skip: !enabled });
  const vendorImagesQuery = useGetVendorImagesQuery(undefined, { skip: !enabled });
  const vendorOnboardingQuery = useGetVendorOnboardingQuery(undefined, { skip: !enabled });
  const prefsQuery = useGetPreferencesQuery(undefined, { skip: !enabled });
  const calendarQuery = useGetCalendarQuery(undefined, { skip: !enabled });
  const templatesQuery = useGetTemplatesQuery(undefined, { skip: !enabled });
  const analyticsQuery = useGetAnalyticsQuery(undefined, { skip: !enabled });
  const reviewsQuery = useGetVendorReviewsQuery(undefined, { skip: !enabled });
  const subscriptionQuery = useGetSubscriptionQuery(undefined, { skip: !enabled });
  const invoicesQuery = useGetInvoicesQuery(undefined, { skip: !enabled });
  const plansQuery = useGetPlansQuery(undefined, { skip: !enabled });
  const offeringsQuery = useGetVendorOfferingsQuery(undefined, { skip: !enabled });

  const [saveVerification, verificationState] = useSaveVerificationMutation();
  const [saveSubscription, subscriptionState] = useSaveSubscriptionMutation();
  const [createMolliePayment, mollieCreateState] = useCreateMolliePaymentMutation();
  const [getMolliePayment, mollieStatusState] = useGetMolliePaymentMutation();
  const [savePreferences, preferencesState] = useSavePreferencesMutation();
  const [saveCalendar, calendarState] = useSaveCalendarMutation();
  const [saveTemplate, templateState] = useSaveTemplateMutation();
  const [deleteTemplate, deleteTemplateState] = useDeleteTemplateMutation();
  const [saveReviewResponse, reviewResponseState] = useSaveReviewResponseMutation();

  const [kvk, setKvk] = useState('');
  const [vat, setVat] = useState('');
  const [legalName, setLegalName] = useState(onboarding.company || '');
  const [calendarDate, setCalendarDate] = useState(new Date().toISOString().slice(0, 10));
  const [paidPlan, setPaidPlan] = useState<string | null>(() => currentMollieSuccess());
  const [templateName, setTemplateName] = useState(ui('Standard quote'));
  const [templateMessage, setTemplateMessage] = useState(ui('Happy to quote for your event.'));
  const [reviewReply, setReviewReply] = useState('');
  const [stepFeedback, setStepFeedback] = useState<{ id: string; tone: 'success' | 'error'; message: string } | null>(null);
  const [openStep, setOpenStep] = useState('verification');
  const scrollRef = useRef<ScrollView>(null);
  const stepOffsets = useRef<Record<string, number>>({});
  const scrollTarget = useRef<string | null>(null);
  const savedDefaultRadius = useRef(false);

  // This effect hydrates local editor state from asynchronously fetched profile data.
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    const profile = recordOf(vendorProfileQuery.data, 'profile', 'vendor', 'provider');
    if (profile) {
      const savedLegalName = textOf(profile, 'legal_name', 'registered_name', 'company_legal_name');
      const savedKvk = textOf(profile, 'kvk_number', 'kvk');
      const savedVat = textOf(profile, 'vat_number', 'vat');
      if (savedLegalName !== undefined) setLegalName(savedLegalName);
      if (savedKvk !== undefined) setKvk(savedKvk);
      if (savedVat !== undefined) setVat(savedVat);
    }

  }, [vendorProfileQuery.data]);
  /* eslint-enable react-hooks/set-state-in-effect */

  const planCode = subscriptionPlan(subscriptionQuery.data) || subscriptionPlan(session.planId) || 'free';
  const features = planFeaturesOf(vendorProfileQuery.data, vendorImagesQuery.data, dashboardQuery.data, subscriptionQuery.data, plansQuery.data);
  const reviewsLocked = (features.present && !features.reviewsEnabled) || isUpgradeRequired(reviewsQuery.data);
  const plansPayload = plansQuery.data && !Array.isArray(plansQuery.data) ? plansQuery.data : null;
  const paymentMode = (textOf(plansPayload, 'payment') || textOf(subscriptionQuery.data ?? null, 'payment') || 'preview').toLowerCase();
  const mollieReady = paymentMode === 'mollie' || paymentMode === 'live';
  const analytics = recordOf(analyticsQuery.data) ?? {};
  const profileViews = Number(analytics.profile_views ?? 0);
  const leadsReceived = Number(analytics.leads_received ?? analytics.leads ?? 0);
  const proposalsSubmitted = Number(analytics.proposals_submitted ?? analytics.proposals ?? 0);
  const invoices = invoiceRows(invoicesQuery.data);
  const invoiceCount = invoices.length;
  const reviewRows = rowsOf(reviewsQuery.data);
  const templateRows = rowsOf(templatesQuery.data);
  const calendarDays = rowsOf(calendarQuery.data);
  const planOptions = rowsOf(plansQuery.data)
    .map((row) => String(row.code ?? row.plan ?? row.id ?? ''))
    .filter((code): code is PlanName => code === 'free' || code === 'gold' || code === 'platinum');
  const firstOpenReview = reviewRows.find((row) => !textOf(row, 'vendor_response', 'response'));
  const profileRecord = recordOf(vendorProfileQuery.data, 'profile', 'vendor', 'provider');
  const profileHidden = flagTrue(profileRecord?.profile_hidden);
  const offersWhileHidden = flagTrue(profileRecord?.offers_while_hidden);
  const visibilityLabel = !profileHidden ? tx('Visible') : offersWhileHidden ? tx('Profile hidden') : tx('Fully hidden');
  const savedOnboarding = recordOf(vendorOnboardingQuery.data, 'onboarding', 'vendor_onboarding') ?? vendorOnboardingQuery.data;
  const selectedValues = (key: string, fallback: string[]) => {
    const value = savedOnboarding && typeof savedOnboarding === 'object' && !Array.isArray(savedOnboarding)
      ? (savedOnboarding as Record<string, unknown>)[key]
      : undefined;
    return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string' && !!item.trim()) : fallback;
  };
  const dishCount = profileDishGroups(vendorOnboardingQuery.data ?? {}).reduce((sum, group) => sum + group.items.length, 0);
  const savedOffer = providerOfferOf((savedOnboarding && typeof savedOnboarding === 'object' && !Array.isArray(savedOnboarding) ? savedOnboarding : {}) as never, appOptions.cuisineRegions);
  const cuisineSummary = cuisineOfferSummary(savedOffer, appOptions.cuisineRegions, (label) => optionText(label, lang))
    || `${selectedValues('cuisines', onboarding.cuisines).length + selectedValues('custom_cuisines', onboarding.customCuisines).length} ${tx('selected')}`;
  const drinkCount = selectedValues('drink_offerings', onboarding.drinkOfferings).length;
  const serviceOfferCount = selectedValues('service_offerings', onboarding.serviceOfferings).length;
  const rentalCount = selectedValues('rental_items', onboarding.rentalItems).length;
  const profileSelectionCount = selectedValues('cuisines', onboarding.cuisines).length
    + selectedValues('custom_cuisines', onboarding.customCuisines).length
    + drinkCount
    + serviceOfferCount
    + rentalCount;
  const savedFulfilment = (key: 'delivery' | 'pickup' | 'onsite', fallback: boolean) => {
    const value = savedOnboarding && typeof savedOnboarding === 'object' && !Array.isArray(savedOnboarding)
      ? (savedOnboarding as Record<string, unknown>)[key]
      : undefined;
    if (value === true || value === 1 || value === '1') return true;
    if (value === false || value === 0 || value === '0') return false;
    return fallback;
  };
  const fulfilments = [
    savedFulfilment('pickup', onboarding.pickup) && tx('Pickup'),
    savedFulfilment('delivery', onboarding.delivery) && tx('Delivery'),
    savedFulfilment('onsite', onboarding.onsite) && tx('On-site'),
  ].filter(Boolean);
  const fulfilmentSummary = fulfilments.join(', ') || tx('Not set');
  const savedLegalName = textOf(profileRecord, 'legal_name', 'registered_name', 'company_legal_name') || onboarding.company;
  const savedKvk = textOf(profileRecord, 'kvk_number', 'kvk') || onboarding.kvk;
  const prefsRecord = recordOf(prefsQuery.data, 'preferences') ?? recordOf(prefsQuery.data);
  const savedCity = textOf(savedOnboarding && typeof savedOnboarding === 'object' && !Array.isArray(savedOnboarding) ? savedOnboarding as Record<string, unknown> : null, 'city')
    || textOf(profileRecord, 'city')
    || onboarding.city;
  const savedRadius = serviceRadiusKm(
    prefsRecord?.radius_km,
    savedOnboarding && typeof savedOnboarding === 'object' && !Array.isArray(savedOnboarding) ? (savedOnboarding as Record<string, unknown>).radius_km : undefined,
    profileRecord?.radius_km,
    onboarding.radius,
  );
  const serviceAreaLabel = [savedCity, `${savedRadius} km`].filter(Boolean).join(' · ');
  const packageCount = rowsOf(offeringsQuery.data).length;
  const verificationDone = onboarding.status === 'approved' || Boolean(savedLegalName.trim() && savedKvk.trim());
  const servicesDone = profileSelectionCount > 0;
  const availabilityDone = calendarDays.length > 0;
  const templatesDone = templateRows.length > 0;
  const reviewsDone = !firstOpenReview;
  const subscriptionDone = planCode === 'free' || planCode === 'gold' || planCode === 'platinum';
  const setupSteps: SetupStep[] = [
    { id: 'verification', title: tx('Business verification'), detail: tx('Legal name and registration.'), icon: 'verified', done: verificationDone },
    { id: 'services', title: tx('Cuisine & offerings'), detail: tx('What do you provide?'), icon: 'food', done: servicesDone },
    { id: 'delivery', title: tx('Delivery options'), detail: fulfilmentSummary, icon: 'check', done: fulfilments.length > 0 },
    { id: 'area', title: tx('Service area'), detail: `${savedRadius} km`, icon: 'pin', done: savedRadius >= 1 },
    ...(features.calendarEnabled ? [{ id: 'availability', title: tx('Availability'), detail: tx('Dates you can take bookings.'), icon: 'calendar' as const, done: availabilityDone }] : []),
    ...(features.templatesEnabled ? [{ id: 'templates', title: tx('Quote reply templates'), detail: tx('Reusable replies for requests.'), icon: 'doc' as const, done: templatesDone }] : []),
    { id: 'reviews', title: tx('Customer reviews'), detail: reviewsLocked ? tx('Upgrade to reply to reviews.') : firstOpenReview ? tx('A review is waiting for your reply.') : tx('Reply when a customer leaves a review.'), icon: 'star', done: reviewsLocked || reviewsDone },
    { id: 'subscription', title: tx('Subscription plan'), detail: mollieReady ? tx('Gold and Platinum open Mollie checkout.') : tx('Choose a subscription plan.'), icon: 'card', done: subscriptionDone },
  ];
  const completedSteps = setupSteps.filter((step) => step.done).length;
  const completion = Math.round((completedSteps / setupSteps.length) * 100);
  const nextStep = setupSteps.find((step) => !step.done);
  const names = vendorNames(vendorProfileQuery.data, vendorOnboardingQuery.data);
  const vendorImages = parseVendorImages(vendorImagesQuery.data, vendorProfileQuery.data);
  const imagesReady = Boolean(vendorImagesQuery.data || vendorProfileQuery.data);
  const logoUri = imagesReady ? (vendorImages.logo || vendorImages.photo || '') : onboarding.profileImageUri;
  const headerUri = vendorImages.header_image;
  const company = names.company || onboarding.company;
  const profileName = names.profileName || onboarding.profileName;
  const verificationLabel = onboarding.status === 'approved' ? tx('Approved') : onboarding.status ? tx(onboarding.status[0].toUpperCase() + onboarding.status.slice(1)) : tx('Incomplete');

  useEffect(() => subscribeMollieSuccess(() => setPaidPlan(currentMollieSuccess())), []);

  useEffect(() => {
    if (!enabled || !prefsQuery.isSuccess || savedDefaultRadius.current) return;
    if (radiusKmValue(prefsRecord?.radius_km) !== undefined) return;
    savedDefaultRadius.current = true;
    void savePreferences({ city: savedCity || undefined, radius_km: savedRadius || DEFAULT_SERVICE_RADIUS_KM });
  }, [enabled, prefsQuery.isSuccess, prefsRecord?.radius_km, savePreferences, savedCity, savedRadius]);

  useEffect(() => {
    if ((logoUri || '') !== (onboarding.profileImageUri || '')) patchOnboarding({ profileImageUri: logoUri || '' });
  }, [logoUri, onboarding.profileImageUri, patchOnboarding]);

  const scrollToStep = (id: string) => {
    if (scrollTarget.current !== id) return;
    const y = stepOffsets.current[id];
    if (y == null) return;
    scrollTarget.current = null;
    scrollRef.current?.scrollTo({ y, animated: true });
  };

  const openAndScroll = (id: string) => {
    scrollTarget.current = id;
    setOpenStep(id);
    setTimeout(() => scrollToStep(id), 80);
  };

  const rememberStep = (id: string, y: number) => {
    stepOffsets.current[id] = y;
    scrollToStep(id);
  };

  const run = async (id: string, action: () => Promise<unknown>, success: string) => {
    if (!enabled) return;
    setStepFeedback(null);
    try {
      await action();
      if (success) setStepFeedback({ id, tone: 'success', message: success });
    } catch (cause) {
      const message = cause && typeof cause === 'object' && 'message' in cause && typeof cause.message === 'string' && cause.message.trim()
        ? cause.message
        : ui('Could not save. Try again.');
      setStepFeedback({ id, tone: 'error', message });
      setOpenStep(id);
    }
  };

  const stepNotice = (id: string) => stepFeedback?.id === id ? <Notice tone={stepFeedback.tone} body={stepFeedback.message} /> : null;

  return (
    <Screen
      canvas={palette.bg}
      style={styles.canvas}
      scrollRef={scrollRef}
      refreshing={vendorImagesQuery.isFetching && !vendorImagesQuery.isLoading}
      onRefresh={enabled ? () => { void vendorProfileQuery.refetch(); void vendorImagesQuery.refetch(); void vendorOnboardingQuery.refetch(); } : undefined}
      header={<Header title={tx('Business profile')} />}>
      <RoleSwitch />
      <VendorIdentity
        header={headerUri}
        logo={logoUri}
        name={profileName}
        company={company}
        city={textOf(profileRecord, 'city') || onboarding.city}
        approved={onboarding.status === 'approved'}
        status={verificationLabel}
        onEdit={() => router.push('/vendor/profile-edit')}
      />

      <VendorContact profile={vendorProfileQuery.data} onboardingData={vendorOnboardingQuery.data} />

      <VendorProfileTabs>
        <>
          <VendorImagesPanel
            enabled={enabled}
            fallback={vendorProfileQuery.data}
            onLogoChange={(uri) => patchOnboarding({ profileImageUri: uri })}
          />

          <Pressable accessibilityRole="button" onPress={() => router.push('/vendor/complete-profile')} style={styles.completion}>
            <View style={styles.completionLine}><Text style={[styles.completionTitle, { fontSize: type.small }]}>{nextStep ? tx('Complete profile') : tx('Profile completion')}</Text><Text style={[styles.percent, { fontSize: type.small }]}>{completion}%</Text></View>
            <View style={styles.track} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: completion }}><View style={[styles.trackFill, { width: `${completion}%` }]} /></View>
            <View style={styles.completionLine}><Text style={[styles.completionInfo, { fontSize: type.small }]}>{completedSteps} {tx('of')} {setupSteps.length} {tx('steps complete')}</Text><Text style={[styles.completionAction, { fontSize: type.caption }]}>{nextStep ? tx('Continue') : tx('Edit')} ›</Text></View>
          </Pressable>

          <View style={market.section}>
            <Text style={[market.sectionTitle, { fontSize: type.caption }]}>{tx('Business management')}</Text>
            <View style={styles.management}>
              <ManagementRow icon="verified" title={tx('Verification')} value={verificationLabel} onPress={() => router.push({ pathname: '/vendor/complete-profile', params: { step: 'verification' } } as never)} />
              <ManagementRow icon="box" title={tx('Packages')} value={String(packageCount)} onPress={() => router.push('/vendor/(tabs)/packages' as never)} />
              <ManagementRow icon="food" title={tx('Cuisine regions')} value={cuisineSummary} onPress={() => router.push({ pathname: '/vendor/complete-profile', params: { step: 'services', page: 'cuisine_regions' } } as never)} />
              <ManagementRow icon="food" title={tx('Dishes')} value={String(dishCount)} onPress={() => router.push('/vendor/dishes' as never)} />
              <ManagementRow icon="food" title={tx('Drinks')} value={String(drinkCount)} onPress={() => router.push({ pathname: '/vendor/complete-profile', params: { step: 'services', page: 'drink_offerings' } } as never)} />
              <ManagementRow icon="check" title={tx('Services')} value={String(serviceOfferCount)} onPress={() => router.push({ pathname: '/vendor/complete-profile', params: { step: 'services', page: 'service_offerings' } } as never)} />
              <ManagementRow icon="box" title={tx('Rentals')} value={String(rentalCount)} onPress={() => router.push({ pathname: '/vendor/complete-profile', params: { step: 'services', page: 'rental_items' } } as never)} />
              <ManagementRow icon="check" title={tx('Delivery options')} value={fulfilmentSummary} onPress={() => router.push({ pathname: '/vendor/complete-profile', params: { step: 'delivery' } } as never)} />
              <ManagementRow icon="pin" title={tx('Service area')} value={serviceAreaLabel} onPress={() => router.push({ pathname: '/vendor/complete-profile', params: { step: 'area' } } as never)} />
              {features.calendarEnabled ? <ManagementRow icon="calendar" title={tx('Availability')} value={calendarDays.length ? `${calendarDays.length} ${tx('dates')}` : tx('Not set')} onPress={() => router.push({ pathname: '/vendor/complete-profile', params: { step: 'availability' } } as never)} /> : null}
              <ManagementRow icon="eye" title={tx('Profile visibility')} value={visibilityLabel} onPress={() => router.push({ pathname: '/vendor/complete-profile', params: { step: 'visibility' } } as never)} />
              <ManagementRow icon="card" title={tx('Subscription plan')} value={`${planCode === 'free' ? tx('Free') : planCode}${invoiceCount ? ` · ${invoiceCount} ${tx('invoices')}` : ''}`} onPress={() => router.push('/vendor/invoices' as never)} last />
            </View>
          </View>
          <TablewareOptionsForm enabled={enabled} />
        </>
        <>
          {features.analyticsEnabled ? (
          <View style={market.section}>
            <Text style={[market.sectionTitle, { fontSize: type.caption }]}>{tx('Performance')}</Text>
            <View style={styles.stats}>
              <Stat value={profileViews} label={tx('Views')} />
              <Stat value={leadsReceived} label={tx('Requests')} />
              <Stat value={proposalsSubmitted} label={tx('Proposals')} last />
            </View>
          </View>
          ) : null}

          <ProfileSettings
            sectionTitle={ui('Profile')}
            onLogout={() => { signOut(); router.replace('/'); }}
            deleteWarning={ui('An active subscription will be stopped immediately.')}
            onDeleteAccount={async () => { const result = await deleteAccount(); if (result.ok) router.replace('/customer/auth?role=vendor'); else return result.reason; }}
          />
        </>
      </VendorProfileTabs>
      <Modal visible={!!paidPlan} transparent animationType="fade" onRequestClose={() => clearMollieSuccess()}>
        <View style={styles.popupBackdrop}>
          <View style={[styles.popupCard, market.dialog]}>
            <View style={styles.checkWrap}>
              <Icon name="check" color={palette.mintDark} size={34} />
            </View>
            <Text style={[styles.popupTitle, { fontSize: type.screenTitle }]}>{tx('Payment successful')}</Text>
            <Text style={[styles.popupPlan, { fontSize: type.sectionTitle }]}>{paidPlan}</Text>
            <Text style={[styles.popupBody, { fontSize: type.secondary, lineHeight: type.secondary + 6 }]}>
              {paidPlan ? ui('Your {plan} plan is now active.', { plan: paidPlan }) : tx('Your plan is now active.')}
            </Text>
            <Button label={tx('Close')} onPress={() => clearMollieSuccess()} style={styles.popupButton} />
          </View>
        </View>
      </Modal>
      <AppVersionFooter />
    </Screen>
  );
}

function priceCents(value: unknown) {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function invoiceRows(data: unknown) {
  if (data && typeof data === 'object' && !Array.isArray(data) && Array.isArray((data as { invoices?: unknown }).invoices)) {
    return rowsOf((data as { invoices: unknown }).invoices);
  }
  return rowsOf(data);
}

type SetupStep = { id: string; title: string; detail: string; icon: IconName; done: boolean };

function ManagementRow({ icon, title, value, onPress, last = false }: { icon: IconName; title: string; value: string; onPress: () => void; last?: boolean }) {
  const type = useType();
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={[styles.managementRow, last && styles.lastManagementRow]}>
      <View style={styles.managementIcon}><Icon name={icon} color={palette.accentDark} size={17} /></View>
      <Text style={[styles.managementTitle, { fontSize: type.secondary }]} numberOfLines={2}>{title}</Text>
      <Text style={[styles.managementValue, { fontSize: type.small }]} numberOfLines={2}>{value}</Text>
      <Icon name="chevron" color={palette.mutedSoft} size={15} />
    </Pressable>
  );
}

function Stat({ value, label, last = false }: { value: number; label: string; last?: boolean }) {
  const type = useType();
  return <View style={[styles.stat, last && styles.lastStat]}><Text style={[styles.statValue, { fontSize: type.secondary }]}>{value}</Text><Text style={[styles.statLabel, { fontSize: type.small }]}>{label}</Text></View>;
}

function ProfileStep({
  number,
  title,
  subtitle,
  icon,
  done,
  expanded,
  onPress,
  onLayout,
  type,
  children,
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
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        onPress={onPress}
        style={styles.stepHeader}>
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
  canvas: { backgroundColor: palette.bg, paddingTop: 8, gap: 14 },
  completion: { ...market.panel, gap: 8, padding: 14 },
  completionInfo: { flex: 1, color: palette.inkSecondary },
  completionLine: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  completionTitle: { flex: 1, color: palette.ink, fontWeight: '700' },
  percent: { color: palette.accentDark, fontWeight: '800' },
  completionAction: { color: palette.accentDark, fontWeight: '700' },
  track: { height: 6, borderRadius: radius.full, backgroundColor: palette.line, overflow: 'hidden' },
  trackFill: { height: 6, borderRadius: radius.full, backgroundColor: palette.accent },
  management: { ...market.panel, paddingHorizontal: 14, paddingVertical: 3 },
  managementRow: { paddingVertical: 9, minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: palette.line },
  lastManagementRow: { borderBottomWidth: 0 },
  managementIcon: { width: 32, height: 32, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.well },
  managementTitle: { flex: 1, color: palette.ink, fontWeight: '600' },
  managementValue: { color: palette.inkSecondary, maxWidth: '39%', textAlign: 'right' },
  stats: { ...market.panel, flexDirection: 'row', paddingVertical: 14 },
  stat: { flex: 1, paddingHorizontal: 5, alignItems: 'center', gap: 3, borderRightWidth: StyleSheet.hairlineWidth, borderRightColor: palette.line },
  lastStat: { borderRightWidth: 0 },
  statValue: { color: palette.ink, fontWeight: '800' },
  statLabel: { textAlign: 'center', color: palette.inkSecondary, fontWeight: '600' },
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
  stepHint: { color: palette.muted, lineHeight: 20 },
  popupBackdrop: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: palette.overlay },
  popupCard: { width: '100%', maxWidth: 420, alignItems: 'center', gap: 12, paddingHorizontal: 22, paddingVertical: 28, borderRadius: radius.xxl, backgroundColor: palette.surface, ...shadowSoft },
  checkWrap: { width: 84, height: 84, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.mint, marginBottom: 4 },
  popupTitle: { color: palette.ink, fontWeight: '800', textAlign: 'center' },
  popupPlan: { color: palette.accentDark, fontWeight: '800', textAlign: 'center' },
  popupBody: { color: palette.inkSecondary, textAlign: 'center', marginBottom: 8 },
  popupButton: { alignSelf: 'stretch' },
});
