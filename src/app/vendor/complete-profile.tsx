import { useUiText } from '@/localization/useUiText';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';

import {
  API_ENABLED,
  useCreateMolliePaymentMutation,
  useDeleteTemplateMutation,
  useGetCalendarQuery,
  useGetInvoicesQuery,
  useGetMolliePaymentMutation,
  useGetPlansQuery,
  useGetPreferencesQuery,
  useGetSubscriptionQuery,
  useGetTemplatesQuery,
  useGetVendorProfileQuery,
  useGetVendorOnboardingQuery,
  useGetVendorReviewsQuery,
  useSaveCalendarMutation,
  useSavePreferencesMutation,
  useSaveReviewResponseMutation,
  useSaveSubscriptionMutation,
  useSaveTemplateMutation,
  useSaveVendorServicesMutation,
  useSaveVendorOnboardingMutation,
  useSaveVerificationMutation,
  type PlanName,
} from '@/api';
import { recordOf, rowsOf, textOf } from '@/api/mappers';
import { fieldErrorsOf } from '@/api/fieldErrors';
import { profileErrors, validateDelivery, type ProfileErrors } from '@/flow2/data/profileErrors';
import { Stepper } from '@/flow2/components/Stepper';
import { Button } from '@/flow2/components/Button';
import { Card } from '@/flow2/components/Card';
import { validateCustomCuisine } from '@/flow2/data/customCuisines';
import { ChipGroup } from '@/flow2/components/Chip';
import { Header } from '@/flow2/components/Header';
import { Icon, type IconName } from '@/flow2/components/Icon';
import { Input } from '@/flow2/components/Input';
import { Notice } from '@/flow2/components/Notice';
import { Screen } from '@/flow2/components/Screen';
import { control, palette, radius, shadowSoft, spacing } from '@/flow2/constants/theme';
import { useAppOptions, type AppChoice } from '@/flow2/data/appOptions';
import { useApp as useFlow2 } from '@/flow2/state/app';
import { useType } from '@/hooks/use-type';
import { checkoutUrlOf, clearMollieSuccess, currentMollieSuccess, mollieReturnUrl, openMollieCheckout, paymentIdOf, paymentPlanOf, paymentStatusOf, publishMollieSuccess, rememberMollieCheckout, subscribeMollieSuccess } from '@/payments/mollie';
import { useApp as useSession } from '@/state/store';

const STEP_IDS = ['verification', 'services', 'availability', 'templates', 'reviews', 'subscription'] as const;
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

function ProfileDropdown({ title, summary, placeholder, children, error, containerRef, reveal }: FieldProps & {
  reveal?: boolean;
  title: string;
  summary?: string;
  placeholder?: string;
  children: React.ReactNode;
}) {
  const invalid = Boolean(reveal || error);
  const [expanded, setOpen] = useState(invalid);
  const [wasInvalid, setWasInvalid] = useState(invalid);
  if (invalid !== wasInvalid) {
    setWasInvalid(invalid);
    if (invalid) setOpen(true);
  }
  const { t } = useFlow2();
  const type = useType();
  const display = summary || placeholder || t({ en: 'Select options', nl: 'Selecteer opties' });
  return (
    <View ref={containerRef} collapsable={!containerRef} style={styles.dropdownField}>
      <Text style={[styles.dropdownLabel, { fontSize: type.label }]}>{title}</Text>
      <View style={[styles.dropdown, expanded && styles.dropdownOpen, error && styles.invalid]}>
        <Pressable
          style={styles.dropdownHeader}
          accessibilityRole="button"
          accessibilityLabel={title}
          accessibilityValue={{ text: display }}
          accessibilityState={{ expanded }}
          onPress={() => setOpen(!expanded)}>
          <Text numberOfLines={1} style={[styles.dropdownValue, { fontSize: type.secondary }, !summary && styles.placeholder]}>
            {display}
          </Text>
          <View style={[styles.dropdownArrow, expanded && styles.dropdownArrowOpen]}>
            <Icon name="chevron" size={16} color={palette.accentDark} />
          </View>
        </Pressable>
        {error ? <Text accessibilityRole="alert" style={styles.fieldError}>{error}</Text> : null}
        {expanded ? <View style={styles.dropdownBody}>{children}</View> : null}
      </View>
    </View>
  );
}

function ChoiceDropdown({ title, choices, selected, onToggle, ...field }: FieldProps & {
  title: string;
  choices: AppChoice[];
  selected: string[];
  onToggle: (code: string) => void;
}) {
  const { t } = useFlow2();
  const type = useType();
  const names = choices.filter(({ value }) => selected.includes(value)).map(({ label }) => t(label));
  return (
    <ProfileDropdown {...field} title={title} summary={names.join(', ')}>
      <ScrollView nestedScrollEnabled style={styles.choiceList} keyboardShouldPersistTaps="handled">
        {choices.length === 0 && <Text style={styles.hint}>{t({ en: 'No options available', nl: 'Geen opties beschikbaar' })}</Text>}
        {choices.map(({ value, label }) => {
          const checked = selected.includes(value);
          return (
            <Pressable key={value} accessibilityRole="checkbox" accessibilityState={{ checked }}
              style={[styles.choiceRow, checked && styles.checkedRow]} onPress={() => onToggle(value)}>
              <Text style={[styles.formSubTitle, { fontSize: type.secondary }]}>{t(label)}</Text>
              <View style={[styles.checkbox, checked && styles.checkboxSelected]}>
                {checked && <Icon name="check" color={palette.white} size={14} />}
              </View>
            </Pressable>
          );
        })}
      </ScrollView>
    </ProfileDropdown>
  );
}

function FulfilmentToggle({ title, value, onChange }: { title: string; value: boolean; onChange: (value: boolean) => void }) {
  const type = useType();
  return (
    <View style={styles.fulfilmentRow}>
      <Text style={[styles.formSubTitle, { fontSize: type.body }]}>{title}</Text>
      <Switch value={value} onValueChange={onChange} trackColor={{ false: palette.line, true: palette.mintDark }} thumbColor={palette.surface} />
    </View>
  );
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
        <Input label={tx('Minimum guests')} {...field(minKey)} value={values[minKey] ?? ''} onChangeText={(value) => { clear(minKey); setValues((current) => ({ ...current, [minKey]: value.replace(/\D/g, '') })); }} keyboardType="number-pad" />
      </View>
      <View style={styles.limitColumn}>
        <Input label={tx('Maximum guests')} {...field(maxKey)} value={values[maxKey] ?? ''} onChangeText={(value) => { clear(maxKey); setValues((current) => ({ ...current, [maxKey]: value.replace(/\D/g, '') })); }} keyboardType="number-pad" />
      </View>
    </View>
  );
}

export default function CompleteProfileScreen() {
  const ui = useUiText();
  const params = useLocalSearchParams<{ step?: string }>();
  const requested = STEP_IDS.includes(params.step as typeof STEP_IDS[number]) ? params.step : '';
  const { onboarding, t } = useFlow2();
  const appOptions = useAppOptions();
  const tx = (en: string) => t({ en, nl: en });
  const { session, restored } = useSession();
  const type = useType();
  const enabled = API_ENABLED && restored && session.signedIn && session.mode === 'provider' && session.hasProviderProfile;

  const vendorProfileQuery = useGetVendorProfileQuery(undefined, { skip: !enabled });
  const vendorOnboardingQuery = useGetVendorOnboardingQuery(undefined, { skip: !enabled });
  const prefsQuery = useGetPreferencesQuery(undefined, { skip: !enabled });
  const calendarQuery = useGetCalendarQuery(undefined, { skip: !enabled });
  const templatesQuery = useGetTemplatesQuery(undefined, { skip: !enabled });
  const reviewsQuery = useGetVendorReviewsQuery(undefined, { skip: !enabled });
  const subscriptionQuery = useGetSubscriptionQuery(undefined, { skip: !enabled });
  const invoicesQuery = useGetInvoicesQuery(undefined, { skip: !enabled });
  const plansQuery = useGetPlansQuery(undefined, { skip: !enabled });

  const [saveVerification, verificationState] = useSaveVerificationMutation();
  const [saveVendorServices, servicesState] = useSaveVendorServicesMutation();
  const [saveVendorOnboarding, onboardingSaveState] = useSaveVendorOnboardingMutation();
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
  const [servicesText, setServicesText] = useState('');
  const [radiusKm, setRadiusKm] = useState(String(onboarding.radius || 25));
  const [cuisineRegions, setCuisineRegions] = useState<string[]>(onboarding.cuisineRegions);
  const [customCuisines, setCustomCuisines] = useState<string[]>(onboarding.customCuisines);
  const [customName, setCustomName] = useState('');
  const [customError, setCustomError] = useState('');
  const [cuisines, setCuisines] = useState<string[]>(onboarding.cuisines);
  const [drinkOfferings, setDrinkOfferings] = useState<string[]>(onboarding.drinkOfferings);
  const [serviceOfferings, setServiceOfferings] = useState<string[]>(onboarding.serviceOfferings);
  const [rentalItems, setRentalItems] = useState<string[]>(onboarding.rentalItems);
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
  const [openStep, setOpenStep] = useState(requested || '');
  const scrollRef = useRef<ScrollView>(null);
  const stepOffsets = useRef<Record<string, number>>({});
  const scrolled = useRef(false);

  useEffect(() => {
    const profile = recordOf(vendorProfileQuery.data, 'profile', 'vendor', 'provider');
    const savedLegalName = textOf(profile, 'legal_name', 'registered_name', 'company_legal_name');
    const savedKvk = textOf(profile, 'kvk_number', 'kvk');
    const savedVat = textOf(profile, 'vat_number', 'vat');
    if (savedLegalName) setLegalName(savedLegalName);
    if (savedKvk) setKvk(savedKvk);
    if (savedVat) setVat(savedVat);
    const prefs = recordOf(prefsQuery.data, 'preferences') ?? prefsQuery.data;
    if (prefs && typeof prefs === 'object') {
      const radius = (prefs as { radius_km?: unknown }).radius_km;
      if (typeof radius === 'number') setRadiusKm(String(radius));
      const services = Array.isArray((prefs as { services?: unknown }).services)
        ? ((prefs as { services: unknown[] }).services).map(String).filter(Boolean)
        : [];
      if (services.length) setServicesText(services.join(', '));
    }
  }, [prefsQuery.data, vendorProfileQuery.data]);

  useEffect(() => {
    const data = recordOf(vendorOnboardingQuery.data, 'onboarding', 'vendor_onboarding') ?? vendorOnboardingQuery.data;
    if (!data || typeof data !== 'object' || Array.isArray(data)) return;
    const saved = data as Record<string, unknown>;
    const regions = stringArray(saved.cuisine_regions);
    const savedCuisines = stringArray(saved.cuisines);
    const drinks = stringArray(saved.drink_offerings);
    const services = stringArray(saved.service_offerings);
    const rentals = stringArray(saved.rental_items);
    // The server response hydrates editable controls after this screen mounts.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (regions) setCuisineRegions(regions);
    const custom = stringArray(saved.custom_cuisines);
    if (custom) setCustomCuisines(custom.map((name) => name.trim()));
    if (savedCuisines) setCuisines(savedCuisines);
    if (drinks) setDrinkOfferings(drinks);
    if (services) setServiceOfferings(services);
    if (rentals) setRentalItems(rentals);
    if (typeof saved.lead_days === 'number') setLeadDays(saved.lead_days);
    const savedDelivery = booleanValue(saved.delivery);
    const savedPickup = booleanValue(saved.pickup);
    const savedOnsite = booleanValue(saved.onsite);
    if (savedDelivery !== undefined) setDelivery(savedDelivery);
    if (savedPickup !== undefined) setPickup(savedPickup);
    if (savedOnsite !== undefined) setOnsite(savedOnsite);
    setGuestLimits((current) => ({
      min_delivery: String(saved.min_delivery ?? current.min_delivery),
      max_delivery: String(saved.max_delivery ?? current.max_delivery),
      min_pickup: String(saved.min_pickup ?? current.min_pickup),
      max_pickup: String(saved.max_pickup ?? current.max_pickup),
      min_onsite: String(saved.min_onsite ?? current.min_onsite),
      max_onsite: String(saved.max_onsite ?? current.max_onsite),
    }));
  }, [vendorOnboardingQuery.data]);

  const profile = recordOf(vendorProfileQuery.data, 'profile', 'vendor', 'provider');
  const savedLegalName = textOf(profile, 'legal_name', 'registered_name', 'company_legal_name') || onboarding.company;
  const savedKvk = textOf(profile, 'kvk_number', 'kvk') || onboarding.kvk;
  const profileCategories = Array.isArray(profile?.categories) ? profile.categories.map(String).filter(Boolean) : [];
  const prefsRecord = recordOf(prefsQuery.data, 'preferences');
  const savedServices = Array.isArray(prefsRecord?.services) ? prefsRecord.services.map(String).filter(Boolean) : [];
  const savedRadius = typeof prefsRecord?.radius_km === 'number' ? prefsRecord.radius_km : undefined;
  const calendarDays = rowsOf(calendarQuery.data);
  const templateRows = rowsOf(templatesQuery.data);
  const reviewRows = rowsOf(reviewsQuery.data);
  const firstOpenReview = reviewRows.find((row) => !textOf(row, 'vendor_response', 'response'));
  const planCode = subscriptionPlan(subscriptionQuery.data) || 'free';
  const plansPayload = plansQuery.data && !Array.isArray(plansQuery.data) ? plansQuery.data : null;
  const paymentMode = (textOf(plansPayload, 'payment') || textOf(subscriptionQuery.data ?? null, 'payment') || 'preview').toLowerCase();
  const mollieReady = paymentMode === 'mollie' || paymentMode === 'live';
  const planOptions = rowsOf(plansQuery.data)
    .map((row) => String(row.code ?? row.plan ?? row.id ?? ''))
    .filter((code): code is PlanName => code === 'free' || code === 'gold' || code === 'platinum');
  const verificationDone = onboarding.status === 'approved' || Boolean(savedLegalName.trim() && savedKvk.trim());
  const servicesDone = (savedServices.length > 0 || profileCategories.length > 0 || cuisines.length > 0 || customCuisines.length > 0 || onboarding.capabilities.length > 0) && (savedRadius !== undefined || Boolean(onboarding.city.trim()));
  const steps = [
    { id: 'verification', title: tx('Business verification'), detail: tx('Legal name and registration.'), icon: 'verified' as const, done: verificationDone },
    { id: 'services', title: tx('Services & coverage'), detail: tx('What you offer and how far you travel.'), icon: 'pin' as const, done: servicesDone },
    { id: 'availability', title: tx('Availability'), detail: tx('Dates you can take bookings.'), icon: 'calendar' as const, done: calendarDays.length > 0 },
    { id: 'templates', title: tx('Quote reply templates'), detail: tx('Reusable replies for requests.'), icon: 'doc' as const, done: templateRows.length > 0 },
    { id: 'reviews', title: tx('Customer reviews'), detail: firstOpenReview ? tx('A review is waiting for your reply.') : tx('Reply when a customer leaves a review.'), icon: 'star' as const, done: !firstOpenReview },
    { id: 'subscription', title: tx('Subscription plan'), detail: mollieReady ? tx('Gold and Platinum open Mollie checkout.') : tx('Choose a subscription plan.'), icon: 'card' as const, done: planCode === 'free' || planCode === 'gold' || planCode === 'platinum' },
  ];
  const focusId = requested || steps.find((step) => !step.done)?.id || steps[0].id;

  useEffect(() => {
    if (!openStep) setOpenStep(focusId);
  }, [focusId, openStep]);

  useEffect(() => subscribeMollieSuccess(() => setPaidPlan(currentMollieSuccess())), []);

  const scrollTo = (id: string) => {
    const y = stepOffsets.current[id];
    if (y == null) return false;
    scrollRef.current?.scrollTo({ y: Math.max(0, y - 8), animated: true });
    return true;
  };

  useEffect(() => {
    if (scrolled.current || !focusId) return;
    if (scrollTo(focusId)) scrolled.current = true;
  });

  const selectedRegions = appOptions.cuisineRegions.filter((region) => cuisineRegions.includes(region.value));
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
    const fields = profileErrors(issues, cuisines, selectedRegions);
    const key = Object.keys(fields)[0];
    setErrors(fields);
    setOpenStep(id);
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
      showErrors(id, fieldErrorsOf(cause), message);
    }
  };

  const deliveryError = Object.keys(errors).some((key) =>
    ['delivery', 'pickup', 'onsite', 'fulfilment', 'lead_days', 'services', 'radius_km'].includes(key) || key in guestLimits);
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

  return (
    <Screen
      scrollRef={scrollRef}
      header={<Header title={tx('Complete profile')} subtitle={tx('Update any step. The first unfinished step is open.')} back />}>
      {steps.map((step, index) => (
        <ProfileStep
          key={step.id}
          number={String(index + 1)}
          title={step.title}
          subtitle={step.detail}
          icon={step.icon}
          done={step.done}
          expanded={openStep === step.id}
          onLayout={(y) => { stepOffsets.current[step.id] = y; }}
          onPress={() => setOpenStep(openStep === step.id ? '' : step.id)}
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
          {step.id === 'services' ? (
            <>
              {notice('services')}
              <Text style={[styles.hint, { fontSize: type.small }]}>{tx('Customers use this information to find vendors who can serve their event.')}</Text>
              <Text style={[styles.formSectionTitle, { fontSize: type.cardTitle }]}>{tx('Cuisine')}</Text>
              <Text style={[styles.hint, { fontSize: type.small }]}>{tx('Choose your cuisine regions and the cuisines you offer.')}</Text>
              <ChoiceDropdown
                {...field('cuisine_regions')}
                title={tx('Cuisine regions')}
                choices={appOptions.cuisineRegions}
                selected={cuisineRegions}
                onToggle={(region) => {
                  clear('cuisine_regions', 'cuisines', `cuisines.${region}`, 'offerings');
                  const removing = cuisineRegions.includes(region);
                  setCuisineRegions(removing ? cuisineRegions.filter((item) => item !== region) : [...cuisineRegions, region]);
                  if (removing) {
                    const removed = appOptions.cuisineRegions.find((item) => item.value === region)?.cuisines.map((item) => item.value) ?? [];
                    setCuisines(cuisines.filter((item) => !removed.includes(item)));
                  }
                }}
              />
              {selectedRegions.map((region) => (
                <ChoiceDropdown
                  key={region.value}
                  {...field(`cuisines.${region.value}`)}
                  title={t(region.label)}
                  choices={region.cuisines}
                  selected={cuisines}
                  onToggle={(code) => { clear('cuisines', `cuisines.${region.value}`, 'offerings'); setCuisines(cuisines.includes(code) ? cuisines.filter((item) => item !== code) : [...cuisines, code]); }}
                />
              ))}
              {issue('cuisines')}
              <ProfileDropdown {...field('custom_cuisines')} title={tx('Custom cuisines')} placeholder={tx('Add a cuisine')} summary={customCuisines.join(', ')}>
                <Input label={tx('Cuisine name')} value={customName} error={customError}
                  placeholder={tx('e.g. Indonesian')} hint={tx('Maximum 80 characters.')}
                  onChangeText={(value) => { setCustomName(value); setCustomError(''); }} />
                <Button label={tx('Add cuisine')} variant="secondary" disabled={!customName.trim()} onPress={() => {
                  const issue = validateCustomCuisine(customName, customCuisines, appOptions.cuisineRegions);
                  if (issue) return setCustomError(tx(issue));
                  clear('custom_cuisines', 'offerings');
                  setCustomCuisines([...customCuisines, customName.trim()]);
                  setCustomName('');
                  setCustomError('');
                }} />
                {customCuisines.length > 0 && (
                  <>
                    <Text style={[styles.hint, { fontSize: type.small }]}>{tx('Cuisines you added. Tap one to remove it.')}</Text>
                    <ChipGroup options={customCuisines} selected={customCuisines}
                      onToggle={(name) => {
                        clear('custom_cuisines', 'offerings');
                        setCustomCuisines(customCuisines.filter((item) => item !== name));
                        setCustomError('');
                      }} />
                  </>
                )}
              </ProfileDropdown>
              {([
                { key: 'drink_offerings', title: tx('Drinks'), choices: appOptions.drinkOfferings, selected: drinkOfferings, update: setDrinkOfferings },
                { key: 'service_offerings', title: tx('Services'), choices: appOptions.serviceOfferings, selected: serviceOfferings, update: setServiceOfferings },
                { key: 'rental_items', title: tx('Rentals'), choices: appOptions.rentalItems, selected: rentalItems, update: setRentalItems },
              ] as const).map((group) => (
                <ChoiceDropdown
                  key={group.key}
                  {...field(group.key)}
                  title={group.title}
                  choices={group.choices}
                  selected={group.selected}
                  onToggle={(code) => { clear(group.key, 'offerings'); group.update(group.selected.includes(code) ? group.selected.filter((item) => item !== code) : [...group.selected, code]); }}
                />
              ))}
              {issue('offerings')}
              <Button label={tx('Save cuisine & offerings')} loading={onboardingSaveState.isLoading} onPress={() => void run('services', () => saveVendorOnboarding({ step: 2, cuisine_regions: cuisineRegions, cuisines, custom_cuisines: customCuisines, drink_offerings: drinkOfferings, service_offerings: serviceOfferings, rental_items: rentalItems }).unwrap(), tx('Cuisine and offerings saved.'))} />
              <ProfileDropdown reveal={deliveryError} title={tx('Delivery options')} summary={[delivery && tx('Delivery'), pickup && tx('Pickup'), onsite && tx('On-site')].filter(Boolean).join(', ')}>
                <FulfilmentToggle title={tx('Do you deliver the food?')} value={delivery} onChange={(value) => {
                  clear('delivery', 'min_delivery', 'max_delivery', 'fulfilment');
                  setDelivery(value);
                }} />
                {issue('delivery')}
                {delivery ? <GuestLimitInputs field={field} clear={clear} values={guestLimits} setValues={setGuestLimits} minKey="min_delivery" maxKey="max_delivery" tx={tx} /> : null}
                <FulfilmentToggle title={tx('Can customers pick up the food?')} value={pickup} onChange={(value) => {
                  clear('pickup', 'min_pickup', 'max_pickup', 'fulfilment');
                  setPickup(value);
                }} />
                {issue('pickup')}
                {pickup ? <GuestLimitInputs field={field} clear={clear} values={guestLimits} setValues={setGuestLimits} minKey="min_pickup" maxKey="max_pickup" tx={tx} /> : null}
                <FulfilmentToggle title={tx('Do you serve food at the venue?')} value={onsite} onChange={(value) => {
                  clear('onsite', 'min_onsite', 'max_onsite', 'fulfilment');
                  setOnsite(value);
                }} />
                {issue('onsite')}
                {onsite ? <GuestLimitInputs field={field} clear={clear} values={guestLimits} setValues={setGuestLimits} minKey="min_onsite" maxKey="max_onsite" tx={tx} /> : null}
                {issue('fulfilment')}
                <Stepper label={tx('Minimum preparation time (days)')} value={leadDays} min={0} max={30}
                  onChange={(value) => { clear('lead_days'); setLeadDays(value); }} />
                {issue('lead_days')}
                <Input label={tx('What do you provide?')} value={servicesText} {...input('services', setServicesText)} placeholder={tx('Food, drinks, staff')} hint={tx('Separate each service with a comma.')} />
                <Input label={tx('Maximum travel distance (km)')} value={radiusKm} {...input('radius_km', setRadiusKm)} keyboardType="number-pad" />
                <Button label={tx('Save delivery options')} loading={onboardingSaveState.isLoading} variant="secondary" onPress={() => {
                  const issues = validateDelivery({ delivery, pickup, onsite }, guestLimits, radiusKm, tx);
                  if (Object.keys(issues).length) return showErrors('services', issues, '');
                  void run('services', () => saveVendorOnboarding({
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
                <Button label={tx('Save services')} loading={servicesState.isLoading} onPress={() => void run('services', () => saveVendorServices(servicesText.split(',').map((item) => item.trim()).filter(Boolean)).unwrap(), tx('Services saved.'))} />
                <Button label={tx('Save preferences')} loading={preferencesState.isLoading} variant="secondary" onPress={() => void run('services', () => savePreferences({ city: onboarding.city || undefined, radius_km: Number(radiusKm) || undefined, cuisines: cuisines.length ? cuisines : undefined }).unwrap(), tx('Preferences saved.'))} />
              </ProfileDropdown>
            </>
          ) : null}
          {step.id === 'availability' ? (
            <>
              {notice('availability')}
              <Input label={tx('Date (year-month-day)')} value={calendarDate} {...input('date', setCalendarDate)} autoCapitalize="none" hint={tx('Example: 2026-12-25')} />
              <Button label={tx('Mark available')} loading={calendarState.isLoading} onPress={() => void run('availability', () => saveCalendar({ date: calendarDate.trim(), status: 'available' }).unwrap(), tx('Calendar day saved.'))} />
              <Button label={tx('Mark unavailable')} variant="secondary" loading={calendarState.isLoading} onPress={() => void run('availability', () => saveCalendar({ date: calendarDate.trim(), status: 'unavailable' }).unwrap(), tx('Calendar day saved.'))} />
            </>
          ) : null}
          {step.id === 'templates' ? (
            <>
              {notice('templates')}
              <Input label={tx('Template name (only you can see this)')} value={templateName} {...input('name', setTemplateName)} />
              <Input label={tx('Message customers will receive')} value={templateMessage} {...input('body', setTemplateMessage)} multiline />
              <Button label={tx('Save template')} loading={templateState.isLoading} onPress={() => void run('templates', () => saveTemplate({ name: templateName.trim(), body: { message: templateMessage.trim() } }).unwrap(), tx('Template saved.'))} />
              {templateRows.length > 0 && (
                <ProfileDropdown title={tx('Saved templates')} summary={`${templateRows.length} ${tx('saved')}`}>
                  {templateRows.map((row) => {
                    const id = String(row.id ?? row.template_id ?? '');
                    if (!id) return null;
                    return <Button key={id} label={`${tx('Delete')} ${textOf(row, 'name') || id}`} variant="danger" loading={deleteTemplateState.isLoading} onPress={() => void run('templates', () => deleteTemplate(id).unwrap(), tx('Template deleted.'))} />;
                  })}
                </ProfileDropdown>
              )}
            </>
          ) : null}
          {step.id === 'reviews' ? (
            <>
              {notice('reviews')}
              {firstOpenReview ? (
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
              <ProfileDropdown {...field('plan')} title={tx('Plans')} summary={planCode === 'free' ? tx('Free') : planCode}>
                {(planOptions.length ? planOptions : appOptions.plans.map((item) => item.value).filter((code): code is PlanName => code === 'free' || code === 'gold' || code === 'platinum')).map((plan) => {
                  const planRow = rowsOf(plansQuery.data).find((row) => String(row.code ?? row.plan ?? '') === plan);
                  const cents = typeof planRow?.price_cents === 'number' ? planRow.price_cents : null;
                  const priceLabel = cents != null && cents > 0 ? ` · €${(cents / 100).toFixed(2)}` : '';
                  return (
                    <Button
                      key={plan}
                      label={plan === 'free' ? tx('Switch to free') : mollieReady ? `${ui('Pay for')} ${plan}${priceLabel}` : `${ui('Switch to')} ${plan}${priceLabel}`}
                      variant={plan === planCode ? 'primary' : 'secondary'}
                      loading={subscriptionState.isLoading || mollieCreateState.isLoading || mollieStatusState.isLoading}
                      onPress={() => void run('subscription', async () => {
                        if (!mollieReady || plan === 'free') {
                          await saveSubscription(plan).unwrap();
                          void subscriptionQuery.refetch();
                          return;
                        }
                        const created = await createMolliePayment({ plan, redirect_url: mollieReturnUrl() }).unwrap();
                        const checkoutUrl = checkoutUrlOf(created);
                        const paymentId = paymentIdOf(created);
                        if (!checkoutUrl || !paymentId) throw new Error(ui('The server did not return a Mollie checkout link.'));
                        rememberMollieCheckout(paymentId, plan);
                        await openMollieCheckout(checkoutUrl);
                        const statusReply = await getMolliePayment({ payment_id: paymentId }).unwrap();
                        const status = paymentStatusOf(statusReply);
                        if (status !== 'paid' && status !== 'authorized') {
                          throw new Error(status === 'canceled' || status === 'cancelled' || status === 'expired' || status === 'failed'
                            ? ui('Mollie did not complete this payment.')
                            : ui('Payment is still pending. The plan updates when Mollie confirms it.'));
                        }
                        publishMollieSuccess(paymentPlanOf(statusReply) || plan);
                        void subscriptionQuery.refetch();
                        void invoicesQuery.refetch();
                      }, mollieReady && plan !== 'free' ? '' : ui('Plan set to {plan}.', { plan: plan === 'free' ? tx('Free') : plan }))}
                    />
                  );
                })}
              </ProfileDropdown>
            </>
          ) : null}
        </ProfileStep>
      ))}
      <Modal visible={!!paidPlan} transparent animationType="fade" onRequestClose={() => clearMollieSuccess()}>
        <View style={styles.popupBackdrop}>
          <View style={styles.popupCard}>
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

function subscriptionPlan(data: unknown) {
  if (typeof data === 'string') return knownPlan(data);
  const record = data && typeof data === 'object' && !Array.isArray(data) ? data as Record<string, unknown> : null;
  const direct = knownPlan(textOf(record, 'code', 'plan'));
  if (direct) return direct;
  return knownPlan(textOf(recordOf(data, 'subscription'), 'code', 'plan'));
}

function knownPlan(value?: string) {
  const code = value?.trim().toLowerCase();
  return code === 'free' || code === 'gold' || code === 'platinum' ? code : '';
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
        <Pressable accessibilityRole="button" accessibilityState={{ expanded }} onPress={onPress} style={styles.stepHeader}>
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
  hint: { color: palette.muted, lineHeight: 20 },
  formSectionTitle: { color: palette.ink, fontWeight: '800', marginTop: 4 },
  formSubTitle: { color: palette.ink, fontWeight: '700', flex: 1 },
  invalid: { borderColor: palette.danger },
  fieldError: { color: palette.danger, fontWeight: '600', paddingHorizontal: 10, paddingVertical: 6 },
  dropdownField: { gap: spacing.xs },
  dropdownLabel: { color: palette.muted, fontWeight: '600' },
  dropdown: { borderRadius: radius.md, borderWidth: 1.5, borderColor: palette.line, backgroundColor: palette.surface },
  dropdownOpen: { borderColor: palette.accent },
  dropdownHeader: { minHeight: control.height, paddingLeft: spacing.lg, paddingRight: spacing.sm, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  dropdownValue: { flex: 1, color: palette.ink, fontWeight: '500', paddingVertical: 12 },
  placeholder: { color: palette.mutedSoft },
  dropdownArrow: { width: 34, height: 34, borderRadius: radius.sm + 2, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.well, borderWidth: 1, borderColor: palette.line, transform: [{ rotate: '90deg' }] },
  dropdownArrowOpen: { transform: [{ rotate: '-90deg' }], backgroundColor: palette.accentSoft },
  dropdownBody: { gap: 10, padding: spacing.sm, borderTopWidth: 1, borderTopColor: palette.line },
  checkbox: { width: 20, height: 20, borderRadius: 5, borderWidth: 1.5, borderColor: palette.mutedSoft, alignItems: 'center', justifyContent: 'center' },
  checkboxSelected: { backgroundColor: palette.accentDark, borderColor: palette.accentDark },
  choiceList: { maxHeight: 240 },
  choiceRow: { minHeight: 46, padding: 10, flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 8 },
  checkedRow: { backgroundColor: palette.accentSoft },
  fulfilmentRow: { minHeight: 46, flexDirection: 'row', alignItems: 'center', gap: 10 },
  limitRow: { flexDirection: 'row', gap: 10 },
  limitColumn: { flex: 1 },
  stepCard: { padding: 0, overflow: 'hidden', gap: 0 },
  stepCardExpanded: { borderColor: palette.accentMid, borderWidth: 1.5 },
  stepHeader: { minHeight: 72, paddingHorizontal: 12, paddingVertical: 12, flexDirection: 'row', alignItems: 'center', gap: 10 },
  stepIcon: { width: 40, alignItems: 'center', gap: 2, paddingVertical: 6, borderRadius: 12, backgroundColor: palette.well },
  stepIconDone: { backgroundColor: palette.accentSoft },
  stepIndex: { color: palette.accentDark, fontWeight: '800' },
  stepCopy: { flex: 1, gap: 2 },
  stepTitle: { color: palette.ink, fontWeight: '800' },
  stepSubtitle: { color: palette.muted },
  status: { overflow: 'hidden', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 999, fontWeight: '800' },
  statusDone: { backgroundColor: palette.accentSoft, color: palette.accentDark },
  statusPending: { backgroundColor: palette.well, color: palette.muted },
  stepBody: { paddingHorizontal: 14, paddingTop: 12, paddingBottom: 14, borderTopWidth: 1, borderTopColor: palette.line, gap: 12 },
  popupBackdrop: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: palette.overlay },
  popupCard: { width: '100%', maxWidth: 420, alignItems: 'center', gap: 12, paddingHorizontal: 22, paddingVertical: 28, borderRadius: 24, backgroundColor: palette.surface, ...shadowSoft },
  checkWrap: { width: 84, height: 84, borderRadius: 42, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.mint, marginBottom: 4 },
  popupTitle: { color: palette.ink, fontWeight: '800', textAlign: 'center' },
  popupPlan: { color: palette.accentDark, fontWeight: '800', textAlign: 'center' },
  popupButton: { alignSelf: 'stretch' },
});
