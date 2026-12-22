import { planCards, planCode, planPrice } from '@/payments/planCards';
import { TERMS_URL } from '@/components/LegalWebView';
import { market } from '@/components/MarketDesign';
import { router, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useRef, useState, type MutableRefObject, type ReactNode } from 'react';
import { Keyboard, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { checkoutMode, confirmPlanPayment, type Checkout } from '@/payments/onboardingPlan';
import { API_ENABLED, type PlanName, useCreateMolliePaymentMutation, useGetMolliePaymentMutation, useSaveSubscriptionMutation, useGetAppOptionsQuery, useGetPlansQuery, useGetVendorOnboardingQuery, useSaveVendorOnboardingMutation } from '@/api';
import { rowsOf } from '@/api/mappers';
import { VendorDishes } from '@/flow2/components/VendorDishes';
import { dishNameError, enabledItems, hasFood, isEnabled, menuRecord, menuSnapshot, saveMenu, offeringRequest, readDishGroups, resumePage, toggleSection, wizardPages, type DishGroup, type WizardPage } from '@/flow2/data/vendorDishes';
import { Button } from '@/flow2/components/Button';
import { addressCoordinates } from '@/flow2/data/googlePlaces';
import { AddressAutocomplete } from '@/flow2/components/AddressAutocomplete';
import { Card } from '@/flow2/components/Card';
import { offeringOptions, validateCustomCuisine } from '@/flow2/data/customCuisines';
import { ChipGroup } from '@/flow2/components/Chip';
import { Header } from '@/flow2/components/Header';
import { Icon } from '@/flow2/components/Icon';
import { Input } from '@/flow2/components/Input';
import { Notice } from '@/flow2/components/Notice';
import { ProgressSteps } from '@/flow2/components/ProgressSteps';
import { Screen } from '@/flow2/components/Screen';
import { SectionTitle } from '@/flow2/components/SectionTitle';
import { Stepper } from '@/flow2/components/Stepper';
import { palette } from '@/flow2/constants/theme';
import { useAppOptions, type AppChoice } from '@/flow2/data/appOptions';
import { labelOf } from '@/flow2/data/options';
import { useApp } from '@/flow2/state/app';
import { leading, useType } from '@/hooks/use-type';
import { useApp as useSessionApp } from '@/state/store';
import { formatPhoneForCountry } from '@/data/format';

const FIELD_ORDER = [
  'full_name', 'email', 'phone', 'profile_name', 'business_name', 'kvk', 'street', 'postcode', 'city', 'offerings',
  'cuisine_regions', 'cuisines', 'custom_cuisines', 'drink_offerings', 'service_offerings', 'rental_items',
  'dish_groups', 'delivery', 'pickup', 'onsite', 'radius_km', 'lead_days',
  'min_delivery', 'max_delivery', 'min_pickup', 'max_pickup', 'min_onsite', 'max_onsite',
  'description', 'from_price', 'trial_consent', 'terms',
];

function errorsOf(value: unknown) {
  if (!value || typeof value !== 'object') return {};
  const errors: Record<string, string> = {};
  const pending: unknown[] = [value];
  const visited = new Set<object>();
  while (pending.length) {
    const current = pending.pop();
    if (!current || typeof current !== 'object' || Array.isArray(current) || visited.has(current)) continue;
    visited.add(current);
    const record = current as Record<string, unknown>;
    for (const key of ['errors', 'validation_errors', 'field_errors']) {
      const source = record[key];
      if (!source || typeof source !== 'object' || Array.isArray(source)) continue;
      for (const [field, item] of Object.entries(source)) {
        const text = Array.isArray(item) ? item.find((entry) => typeof entry === 'string' && entry.trim()) : item;
        if (typeof text === 'string' && text.trim()) {
          const normalizedKey = ['email_address', 'email_required', 'emailaddress'].includes(field.toLocaleLowerCase()) ? 'email' : field;
          const fieldKey = /^(vendor_)?offerings?(?:\.|\[|$)/i.test(normalizedKey) ? 'offerings' : normalizedKey;
          errors[fieldKey === 'house_number' ? 'street' : fieldKey] = text.trim();
        }
      }
    }
    pending.push(record.data, record.response);
  }
  return errors;
}

function stringList(value: unknown) {
  if (!Array.isArray(value)) return undefined;
  return value.filter((item): item is string => typeof item === 'string' && item.trim() !== '').map((item) => item.trim());
}

function numberList(value: unknown) {
  if (!Array.isArray(value)) return [];
  return value.map((item) => Number(item)).filter((item) => Number.isFinite(item));
}

function savedRecord(reply: Record<string, unknown>) {
  const source = reply.onboarding ?? reply.vendor_onboarding;
  const nested = source && typeof source === 'object' && !Array.isArray(source) ? source as Record<string, unknown> : undefined;
  return nested ?? reply;
}

function textField(record: Record<string, unknown>, key: string) {
  const value = record[key];
  return typeof value === 'string' ? value : undefined;
}

function isPlaceholderEmail(value: string | undefined) {
  return Boolean(value && /@dummy\.com$/i.test(value.trim()));
}

function draftFromSaved(reply: Record<string, unknown>) {
  const saved = savedRecord(reply);
  const cuisines = stringList(saved.cuisines);
  const customCuisines = stringList(saved.custom_cuisines);
  const cuisineStyles = stringList(saved.cuisine_styles);
  const capabilities = stringList(saved.capabilities);
  const snacks = stringList(saved.snacks);
  const savedEmail = textField(saved, 'email');
  return {
    ...(textField(saved, 'full_name') !== undefined ? { name: textField(saved, 'full_name') } : {}),
    ...(!isPlaceholderEmail(savedEmail) && savedEmail !== undefined ? { email: savedEmail } : {}),
    emailRequired: true,
    ...(savedEmail && !isPlaceholderEmail(savedEmail) ? { emailVerified: true } : {}),
    ...(textField(saved, 'profile_name') !== undefined ? { profileName: textField(saved, 'profile_name') } : {}),
    ...(textField(saved, 'business_name') !== undefined ? { company: textField(saved, 'business_name') } : {}),
    ...(textField(saved, 'kvk') !== undefined ? { kvk: textField(saved, 'kvk') } : {}),
    coordinates: addressCoordinates(saved.lat, saved.lng),
    ...(textField(saved, 'street') !== undefined ? { street: textField(saved, 'street') } : {}),
    ...(textField(saved, 'house_number') !== undefined ? { house: textField(saved, 'house_number') } : {}),
    ...(textField(saved, 'postcode') !== undefined ? { postal: textField(saved, 'postcode') } : {}),
    ...(textField(saved, 'city') !== undefined ? { city: textField(saved, 'city') } : {}),
    ...(cuisines ? { cuisines } : {}),
    ...(customCuisines ? { customCuisines } : {}),
    ...(stringList(saved.cuisine_regions) ? { cuisineRegions: stringList(saved.cuisine_regions) } : {}),
    ...(stringList(saved.drink_offerings) ? { drinkOfferings: stringList(saved.drink_offerings) } : {}),
    ...(stringList(saved.service_offerings) ? { serviceOfferings: stringList(saved.service_offerings) } : {}),
    ...(stringList(saved.rental_items) ? { rentalItems: stringList(saved.rental_items) } : {}),
    ...(cuisineStyles ? { cuisineStyles } : {}),
    ...(capabilities ? { capabilities } : {}),
    ...(snacks ? { snacks } : {}),
  };
}

function apiMessage(error: unknown, fallback: string) {
  if (error && typeof error === 'object' && 'message' in error && typeof error.message === 'string' && error.message.trim()) return error.message;
  if (error && typeof error === 'object' && 'data' in error) {
    const data = error.data;
    if (data && typeof data === 'object' && 'message' in data && typeof data.message === 'string') return data.message;
  }
  return fallback;
}

export default function VendorOnboardingScreen() {
  const { fresh } = useLocalSearchParams<{ fresh?: string }>();
  const freshStart = fresh === '1';
  const { onboarding, patchOnboarding, submitOnboarding, lang, t } = useApp();
  const tx = (en: string) => t({ en, nl: en });
  const tl = (en: string, nl: string) => t({ en, nl });
  const { hydrate, session } = useSessionApp();
  const type = useType();
  const [requestedPage, setStep] = useState<WizardPage>(0);
  const [fullName, setFullName] = useState('');
  const [profileName, setProfileName] = useState('');
  const [selectedDish, setSelectedDish] = useState('');
  const nextInFlight = useRef(false);
  const [menuComplete, setMenuComplete] = useState(false);
  const [dishGroups, setDishGroups] = useState<DishGroup[]>([]);
  const [addressLabel, setAddressLabel] = useState('');
  const [addressPending, setAddressPending] = useState(false);
  const [addressFocused, setAddressFocused] = useState(false);
  const [sections, setSections] = useState<string[]>([]);
  const [cuisineModalOpen, setCuisineModalOpen] = useState(false);
  const [customCuisineName, setCustomCuisineName] = useState('');
  const [customCuisineError, setCustomCuisineError] = useState('');
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [scrollTarget, setScrollTarget] = useState<{ key: string; at: number } | null>(null);
  const scrollRequest = useRef(0);
  const scrollRef = useRef<ScrollView>(null);
  const anchors = useRef<Record<string, View | null>>({});
  const lists = useAppOptions();
  const setupQuery = useGetAppOptionsQuery(lang, { skip: !API_ENABLED, refetchOnMountOrArgChange: true });
  const dishTypes = lists.dishTypes;
  const withDishes = sections.includes('foods_drinks');
  const step = requestedPage === 'dishes' && !withDishes ? 2 : requestedPage;
  const pages = wizardPages(withDishes);
  const position = pages.indexOf(step);
  const [saveVendorOnboarding, { isLoading: saving }] = useSaveVendorOnboardingMutation();
  const plansQuery = useGetPlansQuery(undefined, { skip: !API_ENABLED });
  const [selectedPlan, setSelectedPlan] = useState<PlanName>('free');
  const [saveSubscription] = useSaveSubscriptionMutation();
  const [createPayment] = useCreateMolliePaymentMutation();
  const [verifyPayment] = useGetMolliePaymentMutation();
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const [profileSaved, setProfileSaved] = useState(false);
  const pendingCheckout = useRef<Checkout | null>(null);
  const mode = checkoutMode(plansQuery.data);
  const onboardingPlans = planCards(plansQuery.data, tx);
  const chosen = onboardingPlans.find((plan) => plan.code === selectedPlan)!;
  const paid = selectedPlan !== 'free';
  const submitLabel = paid && mode === 'checkout'
    ? (profileSaved ? tl('Check payment', 'Betaling controleren') : tl('Continue to payment', 'Verder naar betaling'))
    : tx('Confirm & submit');
  const savedOnboarding = useGetVendorOnboardingQuery(undefined, { skip: freshStart || !session.signedIn || session.mode !== 'provider', refetchOnMountOrArgChange: true });
  const seededName = useRef(false);
  const restoredWizard = useRef(false);

  useEffect(() => {
    const frame = requestAnimationFrame(() => scrollRef.current?.scrollTo({ y: 0, animated: false }));
    return () => cancelAnimationFrame(frame);
  }, [step]);

  useEffect(() => {
    if (!session.signedIn || session.mode !== 'provider') return;
    const writtenName = /[A-Za-z]/.test(session.name) ? session.name.trim() : '';
    patchOnboarding({
      email: '',
      emailRequired: true,
      phone: session.phone.startsWith('+31') ? formatPhoneForCountry(session.phone, '31') : session.phone,
      accountCreated: true,
      emailVerified: false,
      phoneVerified: Boolean(session.phone),
      ...(freshStart || seededName.current ? {} : { name: writtenName }),
    });
    seededName.current = true;
  }, [freshStart, session.signedIn, session.mode, session.name, session.email, session.phone, patchOnboarding]);

  useEffect(() => {
    if (freshStart || restoredWizard.current || savedOnboarding.isFetching || savedOnboarding.isError || !savedOnboarding.data) return;
    const saved = savedRecord(savedOnboarding.data);
    if (!saved) return;
    restoredWizard.current = true;
    const draft = draftFromSaved(saved);
    patchOnboarding(draft);
    const savedFood = hasFood(draft.cuisines ?? [], draft.customCuisines ?? []);
    setSections([
      ...(savedFood ? ['foods_drinks'] : []),
      ...(draft.drinkOfferings?.length ? ['drinks'] : []),
      ...(draft.serviceOfferings?.length ? ['service'] : []),
      ...(draft.rentalItems?.length ? ['rentals'] : []),
    ]);
    setDishGroups(savedFood ? readDishGroups(saved.dish_groups) : []);
    setMenuComplete(savedFood && isEnabled(saved.dishes_completed));
    const done = numberList(saved.completed_steps);
    const resume = resumePage(done, savedFood, saved.dishes_completed);
    // Plan selection is local until checkout. A resumed vendor must see the choices again.
    setStep(resume === 4 ? 3 : resume);
  }, [freshStart, savedOnboarding.data, savedOnboarding.isFetching, savedOnboarding.isError, patchOnboarding]);

  const optionLabel = (items: AppChoice[], code: string) => labelOf(items, code, lang);
  const titles = [tx('Personal'), tx('Cuisine'), tx('Delivery'), tx('Profile'), tx('Review')];
  const steps = pages.map((page) => page === 'dishes' ? tl('Menu', 'Menu') : titles[page]);
  const subtitles = [
    tx('Your name, business, and private address.'),
    tx('Cuisines and what you can offer.'),
    tx('How you deliver, and the guest limits for each option.'),
    tx('A short description and your starting price.'),
    tx('Check everything, then confirm.'),
  ];

  const body = (apiStep: number) => {
    if (apiStep === 1) return {
      step: 1,
      email: onboarding.email.trim().toLowerCase(),
      full_name: fullName.trim(),
      profile_name: profileName.trim(),
      provider_type: 'business' as const,
      business_name: onboarding.company.trim(),
      ...(onboarding.kvk.trim() ? { kvk: onboarding.kvk.trim() } : {}),
      street: onboarding.street.trim(),
      ...(onboarding.house.trim() ? { house_number: onboarding.house.trim() } : {}),
      postcode: onboarding.postal.trim().toUpperCase(),
      city: onboarding.city.trim(),
      ...onboarding.coordinates,
    };
    if (apiStep === 2) return offeringRequest(onboarding, selectedCuisineRegions);
    if (apiStep === 3) return {
      step: 3,
      delivery: onboarding.delivery,
      pickup: onboarding.pickup,
      onsite: onboarding.onsite,
      radius_km: onboarding.radius,
      min_delivery: onboarding.minDelivery,
      max_delivery: onboarding.maxDelivery,
      min_pickup: onboarding.minPickup,
      max_pickup: onboarding.maxPickup,
      min_onsite: onboarding.minOnsite,
      max_onsite: onboarding.maxOnsite,
      lead_days: onboarding.leadDays,
    };
    if (apiStep === 4) return {
      step: 4,
      description: onboarding.description.trim(),
      from_price: onboarding.fromPrice.trim(),
    };
    return { step: 5, terms: onboarding.terms, trial_consent: onboarding.trialConsent };
  };

  const stepNumber = (value: unknown) => {
    if (typeof value === 'number' && Number.isFinite(value)) return value;
    if (typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value))) return Number(value);
    return null;
  };

  const scrollToField = (key: string) => {
    scrollRequest.current += 1;
    setScrollTarget({ key, at: scrollRequest.current });
  };

  const showIssues = (message: string, errors: Record<string, string>) => {
    const mappedErrors = { ...errors };
    if (step === 0 && !mappedErrors.email && /email|e-mail/i.test(message)) mappedErrors.email = message;
    const dishPrerequisite = mappedErrors.dish_groups && /save at least one cuisine or custom cuisine first/i.test(mappedErrors.dish_groups);
    // A generic offering error on a menu submission should not bounce a valid draft
    // back to Cuisine. Specific field errors and missing prerequisites still do.
    if (step === 'dishes' && mappedErrors.offerings && !mappedErrors.dish_groups &&
        hasFood(onboarding.cuisines, onboarding.customCuisines)) {
      mappedErrors.dish_groups = mappedErrors.offerings;
      delete mappedErrors.offerings;
    }
    if (dishPrerequisite) {
      mappedErrors.offerings = mappedErrors.dish_groups;
      delete mappedErrors.dish_groups;
    }
    setFieldErrors(mappedErrors);
    const keys = Object.keys(mappedErrors);
    const hasOfferingIssue = keys.some((key) => key === 'offerings' || key.startsWith('cuisines') || key.startsWith('cuisine_regions') || key.startsWith('custom_cuisines') || key.startsWith('drink_offerings') || key.startsWith('service_offerings') || key.startsWith('rental_items'));
    const hasDeliveryIssue = keys.some((key) => ['delivery', 'pickup', 'onsite', 'radius_km', 'lead_days', 'min_delivery', 'max_delivery', 'min_pickup', 'max_pickup', 'min_onsite', 'max_onsite'].some((field) => key === field || key.startsWith(`${field}.`)));
    const hasProfileIssue = keys.some((key) => key === 'description' || key === 'from_price');
    if (dishPrerequisite || hasOfferingIssue) {
      setStep(1);
    } else if (hasDeliveryIssue) setStep(2);
    else if (hasProfileIssue) setStep(3);
    const fieldMessages = Object.values(mappedErrors);
    // Keep the server validation visible in the page notice as well as beside its field.
    setError(message || fieldMessages[0] || '');
    const first = FIELD_ORDER.find((key) => Object.keys(mappedErrors).some((errorKey) => errorKey === key || errorKey.startsWith(`${key}.`)));
    if (first) {
      Keyboard.dismiss();
      scrollToField(first);
    }
  };

  useEffect(() => {
    if (!scrollTarget) return;
    const timer = setTimeout(() => {
      const node = anchors.current[scrollTarget.key];
      const scroll = scrollRef.current;
      if (!node || !scroll) return;
      node.measureLayout(
        scroll as unknown as View,
        (_x, y) => scroll.scrollTo({ y: Math.max(0, y - 16), animated: true }),
        () => {},
      );
    }, 180);
    return () => clearTimeout(timer);
  }, [scrollTarget]);

  const advance = (reply: Record<string, unknown>, apiStep: number) => {
    const completed = stepNumber(reply.step_completed);
    if (completed === apiStep) {
      setFieldErrors({});
      setError('');
      // Step replies can contain an older menu. Only restore data on explicit resume.
      if (apiStep === 1) patchOnboarding({ name: fullName.trim(), profileName: profileName.trim() });
      setStep(apiStep === 2 && withDishes ? 'dishes' : Math.min(4, apiStep));
      return true;
    }
    const nextStep = stepNumber(reply.next_step);
    if (nextStep != null && nextStep >= 1 && nextStep <= 5) setStep(nextStep - 1);
    showIssues(typeof reply.message === 'string' ? reply.message.trim() : '', errorsOf(reply));
    return false;
  };

  const persistMenu = async (groups: DishGroup[]) => {
    setError('');
    setFieldErrors({});
    try {
      const offerings = offeringRequest(onboarding, selectedCuisineRegions);
      const snapshot = menuSnapshot(groups);
      const reply = await saveMenu(snapshot, lang, offerings, (request) => saveVendorOnboarding(request).unwrap());
      const saved = menuRecord(reply);
      const savedGroups = saved.dish_groups != null ? readDishGroups(saved.dish_groups) : [];
      setDishGroups(savedGroups.length || !snapshot.length ? savedGroups : snapshot);
      setMenuComplete(true);
      return true;
    } catch (failure) {
      const errors = errorsOf(failure);
      showIssues(Object.values(errors)[0] || apiMessage(failure, tx('Could not save. Try again.')), errors);
      return false;
    }
  };

  const next = async () => {
    if (nextInFlight.current) return;
    nextInFlight.current = true;
    try {
      await saveCurrentStep();
    } finally {
      nextInFlight.current = false;
    }
  };

  const saveCurrentStep = async () => {
    setError('');
    if (step === 0) {
      if (!profileName.trim()) {
        showIssues('', { profile_name: tl('Enter a public profile name.', 'Vul een openbare profielnaam in.') });
        return;
      }
      const cleanEmail = onboarding.email.trim();
      const emailError = !cleanEmail
        ? t({ en: 'Email is required.', nl: 'E-mailadres is verplicht.' })
        : !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)
          ? t({ en: 'Enter a valid email address.', nl: 'Vul een geldig e-mailadres in.' })
          : undefined;
      if (emailError) {
        setFieldErrors((current) => ({ ...current, email: emailError }));
        Keyboard.dismiss();
        scrollToField('email');
        return;
      }
    }
    if (step === 1 && withDishes && !hasFood(onboarding.cuisines, onboarding.customCuisines)) {
      showIssues('', { cuisines: tx('Choose a cuisine or deselect Foods & Drinks.') });
      return;
    }
    if (step === 1 && !withDishes && !onboarding.drinkOfferings.length &&
        !onboarding.serviceOfferings.length && !onboarding.rentalItems.length) {
      showIssues('', { offerings: tx('Select at least one offering within a category.') });
      return;
    }
    if (step === 'dishes') {
      if (menuComplete) {
        setStep(2);
        return;
      }
      for (const [index, group] of dishGroups.entries()) {
        const items = group.items.length ? group.items : [{ name: '', enabled: true }];
        const invalid = items.findIndex((_, i) => dishNameError(items, i));
        if (invalid < 0) continue;
        const message = tx(dishNameError(items, invalid));
        setFieldErrors({ [`dish_groups.${index}.items.${invalid}.name`]: message });
        setError(message);
        setSelectedDish(group.type_code);
        Keyboard.dismiss();
        return;
      }
      if (await persistMenu(menuSnapshot(dishGroups))) setStep(2);
      return;
    }
    const apiStep = step + 1;
    try {
      const reply = await saveVendorOnboarding(body(apiStep)).unwrap();
      advance(reply, apiStep);
    } catch (failure) {
      showIssues(apiMessage(failure, ''), errorsOf(failure));
    }
  };

  const back = () => {
    setError('');
    setFieldErrors({});
    setStep(pages[Math.max(0, position - 1)]);
  };

  const clearField = (key: string) => {
    const removedMessages = Object.entries(fieldErrors)
      .filter(([errorKey]) => errorKey === key || errorKey.startsWith(`${key}.`))
      .map(([, message]) => message);
    if (removedMessages.includes(error)) setError('');
    setFieldErrors((current) => {
      if (!Object.keys(current).some((errorKey) => errorKey === key || errorKey.startsWith(`${key}.`))) return current;
      const next = { ...current };
      for (const errorKey of Object.keys(next)) {
        if (errorKey === key || errorKey.startsWith(`${key}.`)) delete next[errorKey];
      }
      return next;
    });
  };

  const offerings = offeringOptions(
    lists.onboardingSections.map(({ value }) => ({ code: value, label: optionLabel(lists.onboardingSections, value) })),
    onboarding.customCuisines,
  );
  const selectedCuisineRegions = onboarding.cuisineRegions.length
    ? onboarding.cuisineRegions
    : lists.cuisineRegions.filter((region) => region.cuisines.some((item) => onboarding.cuisines.includes(item.value))).map((region) => region.value);

  const fieldError = (key: string) => Object.entries(fieldErrors)
    .filter(([errorKey]) => errorKey === key || errorKey.startsWith(`${key}.`))
    .map(([, message]) => message)
    .filter((message, index, all) => all.indexOf(message) === index)
    .join('\n');

  const toggleOfferingSection = (code: string) => {
    if (saving) return;
    if (code.startsWith('custom:')) {
      patchOnboarding({ customCuisines: onboarding.customCuisines.filter((name) => `custom:${name.toLowerCase()}` !== code) });
      clearField('custom_cuisines');
      return;
    }
    setSections(toggleSection(sections, code));
    if (!sections.includes(code)) return;
    if (code === 'foods_drinks') {
      patchOnboarding({ cuisineRegions: [], cuisines: [], customCuisines: [] });
      setDishGroups([]);
      setSelectedDish('');
      setMenuComplete(false);
      setCustomCuisineName('');
      ['cuisine_regions', 'cuisines', 'custom_cuisines', 'dish_groups'].forEach(clearField);
    } else if (code === 'drinks') {
      patchOnboarding({ drinkOfferings: [] });
      clearField('drink_offerings');
    } else if (code === 'service') {
      patchOnboarding({ serviceOfferings: [] });
      clearField('service_offerings');
    } else if (code === 'rentals') {
      patchOnboarding({ rentalItems: [] });
      clearField('rental_items');
    }
  };

  const toggleCuisineRegion = (regionCode: string) => {
    const region = lists.cuisineRegions.find((item) => item.value === regionCode);
    if (!region) return;
    const current = selectedCuisineRegions;
    const removing = current.includes(regionCode);
    clearField('cuisine_regions');
    clearField('cuisines');
    patchOnboarding({
      cuisineRegions: removing ? current.filter((item) => item !== regionCode) : [...current, regionCode],
      ...(removing ? { cuisines: onboarding.cuisines.filter((item) => !region.cuisines.some((cuisine) => cuisine.value === item)) } : {}),
    });
  };

  const toggleCuisine = (cuisineCode: string) => {
    clearField('cuisines');
    const cuisines = onboarding.cuisines.includes(cuisineCode)
      ? onboarding.cuisines.filter((item) => item !== cuisineCode)
      : [...onboarding.cuisines, cuisineCode];
    patchOnboarding({ cuisines });
    if (cuisines.length || onboarding.customCuisines.length || onboarding.drinkOfferings.length || onboarding.serviceOfferings.length || onboarding.rentalItems.length) clearField('offerings');
  };

  const addCustomCuisine = () => {
    const name = customCuisineName.trim();
    const issue = validateCustomCuisine(name, [...offerings.values()], lists.cuisineRegions);
    if (issue) {
      setCustomCuisineError(tx(issue));
      return;
    }
    patchOnboarding({ customCuisines: [...onboarding.customCuisines, name] });
    clearField('custom_cuisines');
    clearField('offerings');
    clearField('cuisines');
    setCustomCuisineName('');
    setCustomCuisineError('');
    setCuisineModalOpen(false);
  };

  const toggleOffer = (field: 'drinkOfferings' | 'serviceOfferings' | 'rentalItems', errorKey: string, value: string) => {
    clearField(errorKey);
    const current = field === 'drinkOfferings' ? onboarding.drinkOfferings : field === 'serviceOfferings' ? onboarding.serviceOfferings : onboarding.rentalItems;
    const next = current.includes(value) ? current.filter((item) => item !== value) : [...current, value];
    if (field === 'drinkOfferings') patchOnboarding({ drinkOfferings: next });
    else if (field === 'serviceOfferings') patchOnboarding({ serviceOfferings: next });
    else patchOnboarding({ rentalItems: next });
    if (next.length || onboarding.cuisines.length || onboarding.customCuisines.length || (field !== 'drinkOfferings' && onboarding.drinkOfferings.length) || (field !== 'serviceOfferings' && onboarding.serviceOfferings.length) || (field !== 'rentalItems' && onboarding.rentalItems.length)) clearField('offerings');
  };

  const finish = (confirmed: boolean) => {
    if (confirmed) patchOnboarding({ plan: selectedPlan });
    hydrate({ session: { hasProviderProfile: true, vendorProfileComplete: 1 } });
    submitOnboarding();
    router.replace('/vendor' as never);
  };

  const submit = async () => {
    if (submittingRef.current) return;
    if (!profileSaved && (!onboarding.trialConsent || !onboarding.terms)) {
      const errors: Record<string, string> = {};
      if (!onboarding.trialConsent) errors.trial_consent = tl('Confirm your plan choice.', 'Bevestig je abonnementskeuze.');
      if (!onboarding.terms) errors.terms = tl('Accept the terms to continue.', 'Accepteer de voorwaarden om door te gaan.');
      showIssues('', errors);
      return;
    }
    submittingRef.current = true;
    setSubmitting(true);
    setError('');
    try {
      if (paid && !pendingCheckout.current) {
        const latest = await plansQuery.refetch().unwrap();
        const latestPrice = planPrice(rowsOf(latest).find((row) => planCode(row) === selectedPlan));
        if (checkoutMode(latest) !== mode || mode === 'unavailable' || !chosen.price || latestPrice !== chosen.centsValue) {
          setError(tl('Check the plan and price before continuing.', 'Controleer het abonnement en de prijs voordat je doorgaat.'));
          return;
        }
      }
      if (!profileSaved) {
        const saved = await saveVendorOnboarding(body(5)).unwrap();
        if (stepNumber(saved.step_completed) !== 5 && Number(saved.vendor_profile_complete) !== 1) {
          showIssues(typeof saved.message === 'string' ? saved.message.trim() : '', errorsOf(saved));
          return;
        }
        const email = typeof saved.email === 'string' && !isPlaceholderEmail(saved.email) ? saved.email : undefined;
        if (email) {
          patchOnboarding({ email, emailRequired: false });
          hydrate({ session: { email } });
        }
        setProfileSaved(true);
      }
      if (selectedPlan === 'free' || (mode === 'preview' && !pendingCheckout.current)) {
        await saveSubscription(selectedPlan).unwrap();
      } else {
        const result = await confirmPlanPayment(selectedPlan, pendingCheckout,
          (payload) => createPayment(payload).unwrap(),
          (payload) => verifyPayment(payload).unwrap());
        if (result !== 'confirmed') {
          setError(result === 'pending' || result === 'open'
            ? tx('Payment is still pending. The plan updates when Mollie confirms it.')
            : result === 'invalid' ? tx('The server did not return a Mollie checkout link.')
            : tx('Mollie did not complete this payment.'));
          return;
        }
      }
      finish(true);
    } catch (failure) {
      showIssues(apiMessage(failure, tl('Could not confirm your plan. Please try again.', 'Het abonnement kon niet worden bevestigd. Probeer opnieuw.')), errorsOf(failure));
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  const openTerms = async () => {
    console.info('[Terms link] Pressed; opening browser:', TERMS_URL);
    try {
      let browserPackage: string | undefined;
      if (Platform.OS === 'android') {
        const browsers = await WebBrowser.getCustomTabsSupportingBrowsersAsync();
        browserPackage = browsers.preferredBrowserPackage ?? browsers.defaultBrowserPackage ?? browsers.browserPackages[0];
        console.info('[Terms link] Android browser packages:', browsers.browserPackages, 'selected:', browserPackage ?? 'system default');
      }
      const result = await WebBrowser.openBrowserAsync(TERMS_URL, browserPackage ? { browserPackage } : undefined);
      console.info('[Terms link] Browser result:', result.type);
      setError('');
    } catch (cause) {
      const detail = cause instanceof Error ? cause.message : String(cause);
      console.error('[Terms link] Failed to open browser:', detail);
      setError(`${tx('Could not open the terms link.')}${detail ? ` ${detail}` : ''}`);
    }
  };

  return (
    <Screen
      scrollRef={scrollRef}
      liftFooter={false}
      keyboardScrollExtra={addressFocused ? 280 : 0}
      header={<Header title={tx('Provider onboarding')} subtitle={tl(`Step ${position + 1} of ${pages.length}`, `Stap ${position + 1} van ${pages.length}`)} prominent />}
      footer={
        <View style={styles.footerRow}>
          {position > 0 && !profileSaved ? <Button disabled={saving || submitting} label={tx('Back')} variant="secondary" onPress={back} style={market.backAction} /> : null}
          {step !== 4 ? (
            <Button label={tx('Next')} disabled={addressPending || (step === 'dishes' && !dishTypes.length)} loading={saving || savedOnboarding.isLoading || (step === 1 && withDishes && setupQuery.isFetching)} onPress={() => void next()} style={styles.footerBtn} />
          ) : (
            <Button label={submitLabel} onPress={() => void submit()} loading={saving || submitting} style={styles.footerBtn} />
          )}
        </View>
      }>
      <ProgressSteps
        steps={steps}
        current={position}
        onPress={(index) => { if (!saving && !submitting && !profileSaved && index < position) { setError(''); setFieldErrors({}); setStep(pages[index]); } }}
        title={step === 'dishes' ? tx('Dishes & Drinks') : steps[position]}
        subtitle={step === 'dishes' ? tx('Choose a category and set up the items you offer.') : subtitles[step]}
        action={step === 1 && withDishes ? (
          <Pressable
            accessibilityRole="button"
            disabled={saving}
            accessibilityLabel={tx('Add a cuisine')}
            onPress={() => {
              setCustomCuisineError(''); setCuisineModalOpen(true);
            }}
            style={styles.cuisineAddButton}>
            <Icon name="plus" size={19} color={palette.white} />
          </Pressable>
        ) : null}
        showCount={false}
      />
      {error ? <Notice tone="error" body={error} /> : null}

      {step === 0 ? (
        <View style={styles.page}>
          <Card>
            <SectionTitle title={tx('Personal details')} subtitle={tx('This is who we contact. Customers do not see your private address.')} />
            <FieldAnchor name="full_name" anchors={anchors}>
              <Input label={tx('Full name')} required value={fullName} error={fieldErrors.full_name} onChangeText={(value) => { clearField('full_name'); setFullName(value); }} placeholder={tx('Your name')} autoCapitalize="words" />
            </FieldAnchor>
            <FieldAnchor name="email" anchors={anchors}>
              <Input label={tx('Email')} required={onboarding.emailRequired} optionalLabel={!onboarding.emailRequired ? t({ en: 'Optional', nl: 'Optioneel' }) : undefined} value={onboarding.email} error={fieldErrors.email} onChangeText={(value) => { clearField('email'); patchOnboarding({ email: value, emailVerified: false }); }} placeholder="you@example.com" keyboardType="email-address" autoCapitalize="none" />
            </FieldAnchor>
            {!freshStart ? (
              <FieldAnchor name="phone" anchors={anchors}>
                <Row label={tx('Phone')} value={onboarding.phone || '—'} error={fieldErrors.phone} />
              </FieldAnchor>
            ) : null}
          </Card>
          <Card>
            <SectionTitle title={tx('Business')} subtitle={tx('The name customers see on your profile.')} />
            <FieldAnchor name="profile_name" anchors={anchors}>
              <Input label={tx('Public profile name')} required value={profileName} error={fieldErrors.profile_name} onChangeText={(value) => { clearField('profile_name'); setProfileName(value); }} autoCapitalize="words" />
            </FieldAnchor>
            <FieldAnchor name="business_name" anchors={anchors}>
              <Input label={tx('Business name')} optionalLabel={t({ en: 'Optional', nl: 'Optioneel' })} value={onboarding.company} error={fieldErrors.business_name} onChangeText={(value) => { clearField('business_name'); patchOnboarding({ company: value }); }} autoCapitalize="words" />
            </FieldAnchor>
            <FieldAnchor name="kvk" anchors={anchors}>
              <Input label={tx('KvK number')} optionalLabel={t({ en: 'Optional', nl: 'Optioneel' })} value={onboarding.kvk} error={fieldErrors.kvk} onChangeText={(value) => { clearField('kvk'); patchOnboarding({ kvk: value }); }} autoCapitalize="none" />
            </FieldAnchor>
          </Card>
          <Card>
            <SectionTitle title={tx('Private address')} subtitle={tx('Used for your service area. Not shown publicly.')} />
            <FieldAnchor name="street" anchors={anchors} style={styles.addressField}>
              <AddressAutocomplete
                label={tx('Address')}
                fullAddress
                onSelectingChange={setAddressPending}
                optionalLabel={t({ en: 'Optional', nl: 'Optioneel' })}
                onFocusChange={setAddressFocused}
                value={addressLabel || [onboarding.street, onboarding.house].filter(Boolean).join(' ')}
                language={lang}
                error={fieldErrors.street}
                onChangeText={(value) => { setAddressLabel(''); clearField('street'); patchOnboarding({ street: value, house: '', coordinates: undefined }); }}
                onSelect={(address, description) => {
                  setAddressLabel(description);
                  clearField('street');
                  clearField('postcode');
                  clearField('city');
                  patchOnboarding({ street: address.street, house: address.houseNumber, postal: address.postcode, city: address.city, coordinates: address.coordinates });
                }}
              />
            </FieldAnchor>
            <FieldAnchor name="postcode" anchors={anchors}>
              <Input label={tx('Postcode')} required value={onboarding.postal} error={fieldErrors.postcode} onChangeText={(value) => { setAddressLabel(''); clearField('postcode'); patchOnboarding({ postal: value, coordinates: undefined }); }} autoCapitalize="characters" />
            </FieldAnchor>
            <FieldAnchor name="city" anchors={anchors}>
              <Input label={tx('City')} required value={onboarding.city} error={fieldErrors.city} onChangeText={(value) => { setAddressLabel(''); clearField('city'); patchOnboarding({ city: value, coordinates: undefined }); }} autoCapitalize="words" />
            </FieldAnchor>
          </Card>
        </View>
      ) : null}

      {step === 1 ? (
        <View pointerEvents={saving ? 'none' : 'auto'} style={styles.page}>
          <FieldAnchor name="offerings" anchors={anchors}>
            <Card>
              <SectionTitle title={tl('Select what you offer', 'Kies wat je aanbiedt')} required subtitle={tl('Choose an option to see its details.', 'Kies een optie om de details te bekijken.')} />
              <ChipGroup
                options={Array.from(offerings.keys())}
                selected={[...sections, ...onboarding.customCuisines.map((name) => `custom:${name.toLowerCase()}`)]}
                onToggle={toggleOfferingSection}
                labelOf={(value) => offerings.get(value) ?? value}
              />
              <FieldAnchor name="custom_cuisines" anchors={anchors}>
                <FieldNote message={fieldError('custom_cuisines')} />
              </FieldAnchor>
              <FieldNote message={fieldError('offerings') || fieldErrors.offerings} />
            </Card>
          </FieldAnchor>

          {sections.includes('foods_drinks') ? (
            <>
              <Card>
                <SectionTitle title={tl('Cuisine regions', 'Keukenregio’s')} subtitle={tl('Choose every region you cook from.', 'Kies alle regio’s waarvan je keukens aanbiedt.')} />
                <FieldAnchor name="cuisine_regions" anchors={anchors}>
                  <ChipGroup
                    options={lists.cuisineRegions.map((item) => item.value)}
                    selected={selectedCuisineRegions}
                    onToggle={toggleCuisineRegion}
                    labelOf={(value) => optionLabel(lists.cuisineRegions, value)}
                  />
                  <FieldNote message={fieldError('cuisine_regions') || fieldErrors.cuisines} />
                </FieldAnchor>
              </Card>
              <FieldAnchor name="cuisines" anchors={anchors}>
                <View style={styles.optionCards}>
                  {lists.cuisineRegions.filter((region) => selectedCuisineRegions.includes(region.value)).map((region) => (
                    <Card key={region.value}>
                      <SectionTitle title={optionLabel(lists.cuisineRegions, region.value)} subtitle={tl('Choose the cuisines you offer.', 'Kies de keukens die je aanbiedt.')} />
                      <ChipGroup
                        options={region.cuisines.map((item) => item.value)}
                        selected={onboarding.cuisines.filter((code) => region.cuisines.some((item) => item.value === code))}
                        onToggle={toggleCuisine}
                        labelOf={(value) => optionLabel(region.cuisines, value)}
                      />
                    </Card>
                  ))}
                  <FieldNote message={fieldErrors.cuisines} />
                </View>
              </FieldAnchor>
            </>
          ) : null}

          {sections.includes('drinks') ? (
            <Card>
              <SectionTitle title={optionLabel(lists.onboardingSections, 'drinks')} subtitle={tl('Choose the drinks you offer.', 'Kies de dranken die je aanbiedt.')} />
              <FieldAnchor name="drink_offerings" anchors={anchors}>
                <ChipGroup options={lists.drinkOfferings.map((item) => item.value)} selected={onboarding.drinkOfferings} onToggle={(value) => toggleOffer('drinkOfferings', 'drink_offerings', value)} labelOf={(value) => optionLabel(lists.drinkOfferings, value)} />
                <FieldNote message={fieldError('drink_offerings')} />
              </FieldAnchor>
            </Card>
          ) : null}

          {sections.includes('service') ? (
            <Card>
              <SectionTitle title={optionLabel(lists.onboardingSections, 'service')} subtitle={tl('Choose the services you offer.', 'Kies de diensten die je aanbiedt.')} />
              <FieldAnchor name="service_offerings" anchors={anchors}>
                <ChipGroup options={lists.serviceOfferings.map((item) => item.value)} selected={onboarding.serviceOfferings} onToggle={(value) => toggleOffer('serviceOfferings', 'service_offerings', value)} labelOf={(value) => optionLabel(lists.serviceOfferings, value)} />
                <FieldNote message={fieldError('service_offerings')} />
              </FieldAnchor>
            </Card>
          ) : null}

          {sections.includes('rentals') ? (
            <Card>
              <SectionTitle title={optionLabel(lists.onboardingSections, 'rentals')} subtitle={tl('Choose the items you rent out.', 'Kies de artikelen die je verhuurt.')} />
              <FieldAnchor name="rental_items" anchors={anchors}>
                <ChipGroup options={lists.rentalItems.map((item) => item.value)} selected={onboarding.rentalItems} onToggle={(value) => toggleOffer('rentalItems', 'rental_items', value)} labelOf={(value) => optionLabel(lists.rentalItems, value)} />
                <FieldNote message={fieldError('rental_items')} />
              </FieldAnchor>
            </Card>
          ) : null}
        </View>
      ) : null}

      {step === 'dishes' ? (
        <FieldAnchor name="dish_groups" anchors={anchors}>
          <View style={styles.page}>
            {dishTypes.length ? (
              <VendorDishes selectedCode={selectedDish} setSelectedCode={setSelectedDish} types={dishTypes} groups={dishGroups} saving={saving} preview={!API_ENABLED}
                errors={fieldErrors}
                scrollRef={scrollRef}
                onChange={(groups) => { setDishGroups(groups); setMenuComplete(false); clearField('dish_groups'); }} />
            ) : (
              <Card>
                <Notice tone="warning" body={tx('Dish types are unavailable. Please try again.')} />
                <Button label={tx('Try again')} loading={setupQuery.isFetching} onPress={() => void setupQuery.refetch()} />
              </Card>
            )}
          </View>
        </FieldAnchor>
      ) : null}

      {step === 2 ? (
        <View style={styles.page}>
          <Card>
            <SectionTitle title={tx('How do you fulfil orders?')} required subtitle={tx('Choose at least one: delivery, pickup, or on-site service.')} />
            <FieldAnchor name="delivery" anchors={anchors}>
              <FieldNote message={[fieldErrors.delivery, fieldErrors.pickup, fieldErrors.onsite].filter(Boolean).join('\n')} />
            </FieldAnchor>
            <FieldAnchor name="radius_km" anchors={anchors}>
              <Stepper label={tx('Service area: radius in km')} value={onboarding.radius} onChange={(value) => { clearField('radius_km'); patchOnboarding({ radius: value }); }} min={1} max={120} />
              <FieldNote message={fieldErrors.radius_km} />
            </FieldAnchor>
            <FieldAnchor name="lead_days" anchors={anchors}>
              <Stepper label={tx('Minimum preparation time (days)')} value={onboarding.leadDays} onChange={(value) => { clearField('lead_days'); patchOnboarding({ leadDays: value }); }} min={0} max={30} />
              <FieldNote message={fieldErrors.lead_days} />
            </FieldAnchor>
          </Card>
          <Card>
            <View style={styles.fulfilmentHeader}>
              <View style={styles.fulfilmentHeadingText}>
                <Text style={[styles.fulfilmentQuestion, { fontSize: type.cardTitle }]}>{t({ en: 'Do you deliver the food?', nl: 'Bezorgen jullie het eten?' })}</Text>
                <Text style={[styles.fulfilmentSubtitle, { fontSize: type.secondary, lineHeight: leading(type.secondary, 5) }]}>{t({ en: 'Minimum and maximum guests for delivery.', nl: 'Minimum- en maximumaantal gasten voor bezorging.' })}</Text>
              </View>
              <Switch
                accessibilityLabel={t({ en: 'Enable food delivery', nl: 'Bezorging inschakelen' })}
                value={onboarding.delivery}
                onValueChange={(value) => { clearField('delivery'); patchOnboarding({ delivery: value }); }}
                trackColor={{ false: palette.line, true: palette.mintDark }}
                thumbColor={palette.surface}
              />
            </View>
            <FieldAnchor name="min_delivery" anchors={anchors}>
              <Stepper label={t({ en: 'Minimum guests', nl: 'Minimum aantal gasten' })} value={onboarding.minDelivery} onChange={(value) => { clearField('min_delivery'); patchOnboarding({ minDelivery: value }); }} min={1} max={500} />
              <FieldNote message={fieldErrors.min_delivery} />
            </FieldAnchor>
            <FieldAnchor name="max_delivery" anchors={anchors}>
              <Stepper label={t({ en: 'Maximum guests', nl: 'Maximum aantal gasten' })} value={onboarding.maxDelivery} onChange={(value) => { clearField('max_delivery'); patchOnboarding({ maxDelivery: value }); }} min={1} max={1000} />
              <FieldNote message={fieldErrors.max_delivery} />
            </FieldAnchor>
          </Card>
          <Card>
            <View style={styles.fulfilmentHeader}>
              <View style={styles.fulfilmentHeadingText}>
                <Text style={[styles.fulfilmentQuestion, { fontSize: type.cardTitle }]}>{t({ en: 'Can customers pick up the food?', nl: 'Kunnen klanten het eten ophalen?' })}</Text>
                <Text style={[styles.fulfilmentSubtitle, { fontSize: type.secondary, lineHeight: leading(type.secondary, 5) }]}>{t({ en: 'Minimum and maximum guests for pickup.', nl: 'Minimum- en maximumaantal gasten voor afhalen.' })}</Text>
              </View>
              <Switch
                accessibilityLabel={t({ en: 'Enable customer pickup', nl: 'Afhalen door klanten inschakelen' })}
                value={onboarding.pickup}
                onValueChange={(value) => { clearField('pickup'); patchOnboarding({ pickup: value }); }}
                trackColor={{ false: palette.line, true: palette.mintDark }}
                thumbColor={palette.surface}
              />
            </View>
            <FieldAnchor name="min_pickup" anchors={anchors}>
              <Stepper label={t({ en: 'Minimum guests', nl: 'Minimum aantal gasten' })} value={onboarding.minPickup} onChange={(value) => { clearField('min_pickup'); patchOnboarding({ minPickup: value }); }} min={1} max={500} />
              <FieldNote message={fieldErrors.min_pickup} />
            </FieldAnchor>
            <FieldAnchor name="max_pickup" anchors={anchors}>
              <Stepper label={t({ en: 'Maximum guests', nl: 'Maximum aantal gasten' })} value={onboarding.maxPickup} onChange={(value) => { clearField('max_pickup'); patchOnboarding({ maxPickup: value }); }} min={1} max={1000} />
              <FieldNote message={fieldErrors.max_pickup} />
            </FieldAnchor>
          </Card>
          <Card>
            <View style={styles.fulfilmentHeader}>
              <View style={styles.fulfilmentHeadingText}>
                <Text style={[styles.fulfilmentQuestion, { fontSize: type.cardTitle }]}>{t({ en: 'Do you serve food at the venue?', nl: 'Serveren jullie het eten op locatie?' })}</Text>
                <Text style={[styles.fulfilmentSubtitle, { fontSize: type.secondary, lineHeight: leading(type.secondary, 5) }]}>{t({ en: 'Minimum and maximum guests for on-site service.', nl: 'Minimum- en maximumaantal gasten voor service op locatie.' })}</Text>
              </View>
              <Switch
                accessibilityLabel={t({ en: 'Enable on-site service', nl: 'Service op locatie inschakelen' })}
                value={onboarding.onsite}
                onValueChange={(value) => { clearField('onsite'); patchOnboarding({ onsite: value }); }}
                trackColor={{ false: palette.line, true: palette.mintDark }}
                thumbColor={palette.surface}
              />
            </View>
            <FieldAnchor name="min_onsite" anchors={anchors}>
              <Stepper label={t({ en: 'Minimum guests', nl: 'Minimum aantal gasten' })} value={onboarding.minOnsite} onChange={(value) => { clearField('min_onsite'); patchOnboarding({ minOnsite: value }); }} min={1} max={500} />
              <FieldNote message={fieldErrors.min_onsite} />
            </FieldAnchor>
            <FieldAnchor name="max_onsite" anchors={anchors}>
              <Stepper label={t({ en: 'Maximum guests', nl: 'Maximum aantal gasten' })} value={onboarding.maxOnsite} onChange={(value) => { clearField('max_onsite'); patchOnboarding({ maxOnsite: value }); }} min={1} max={1000} />
              <FieldNote message={fieldErrors.max_onsite} />
            </FieldAnchor>
          </Card>
        </View>
      ) : null}

      {step === 3 ? (
        <View style={styles.page}>
          <Card>
            <SectionTitle title={tx('Public profile')} subtitle={tx('Customers read this before they send a request.')} />
            <FieldAnchor name="description" anchors={anchors}>
              <Input label={tx('Profile description')} required value={onboarding.description} error={fieldErrors.description} onChangeText={(value) => { clearField('description'); patchOnboarding({ description: value }); }} multiline hint={fieldErrors.description ? undefined : tx('At least 20 characters.')} />
            </FieldAnchor>
            <FieldAnchor name="from_price" anchors={anchors}>
              <Input label={tx('Starting price per guest (€ incl. VAT)')} optionalLabel={t({ en: 'Optional', nl: 'Optioneel' })} value={onboarding.fromPrice} error={fieldErrors.from_price} onChangeText={(value) => { clearField('from_price'); patchOnboarding({ fromPrice: value }); }} keyboardType="numeric" />
            </FieldAnchor>
          </Card>
          <Card>
            <SectionTitle title={tx('Subscription plans')} subtitle={tl('Choose a plan to review before submitting.', 'Kies een abonnement en controleer je keuze voor het indienen.')} />
            {onboardingPlans.map((plan) => {
              const selected = selectedPlan === plan.code;
              return (
                <Pressable key={plan.code} accessibilityRole="radio" accessibilityState={{ checked: selected }}
                  onPress={() => setSelectedPlan(plan.code)}
                  style={[styles.planCard, selected && styles.defaultPlanCard]}>
                  <View style={styles.planHeading}>
                    <View style={styles.planNameRow}>
                      <View style={[styles.radio, selected && styles.radioSelected]}>
                        {selected ? <Icon name="check" size={14} color={palette.white} /> : null}
                      </View>
                      <Text style={[styles.planName, { fontSize: type.cardTitle }]}>{plan.name}</Text>
                    </View>
                    {plan.code === 'platinum' ? <Text style={[styles.planBadge, { fontSize: type.caption }]}>{tl('Recommended', 'Aanbevolen')}</Text> : null}
                  </View>
                  {plan.price ? <Text style={[styles.planPrice, { fontSize: type.secondary }]}>{plan.price}</Text> : null}
                  {plan.summary ? <Text style={[styles.paragraph, { fontSize: type.secondary }]}>{plan.summary}</Text> : null}
                  {plan.features.map((feature, index) => <Text key={index} style={[styles.planFeature, { fontSize: type.small }]}>• {feature}</Text>)}
                </Pressable>
              );
            })}
          </Card>
        </View>
      ) : null}

      {step === 4 ? (
        <View style={styles.page}>
          <Card>
            <SectionTitle title={tx('Summary')} subtitle={tx('Go back if something needs a change.')} />
            <Row label={tx('Full name')} value={fullName || '—'} />
            <Row label={tx('Profile name')} value={profileName.trim() || onboarding.profileName || '—'} />
            <Row label={tx('Business name')} value={onboarding.company || '—'} />
            <Row label={tx('City')} value={onboarding.city || '—'} />
            <Row label={tx('Service area')} value={`${onboarding.radius} km`} />
            <Row label={tx('Cuisines')} value={String(onboarding.cuisines.length + onboarding.customCuisines.length)} />
            {withDishes && <Row label={tx('Dishes & Drinks')} value={String(dishGroups.reduce((total, group) => total + enabledItems(group).length, 0))} />}
            <Row label={tx('Offerings')} value={String(onboarding.drinkOfferings.length + onboarding.serviceOfferings.length + onboarding.rentalItems.length)} />
            <Row label={tx('Fulfilment')} value={[onboarding.delivery && tx('Delivery'), onboarding.pickup && tx('Pickup'), onboarding.onsite && tx('On-site')].filter(Boolean).join(', ') || '—'} />
            <Row label={tx('Starting price')} value={onboarding.fromPrice ? `€ ${onboarding.fromPrice}` : '—'} />
          </Card>
          <Card>
            <SectionTitle title={tx('Subscription plan')} />
            <Row label={chosen.name} value={chosen.price || '—'} />
            {paid ? <Text style={[styles.paragraph, { fontSize: type.secondary }]}>
              {mode === 'checkout' ? tl('Continue to Mollie to pay for this plan.', 'Ga door naar Mollie om dit abonnement te betalen.')
                : mode === 'preview' ? tl('Preview mode. No payment will be taken.', 'Voorbeeldmodus. Er wordt niets in rekening gebracht.')
                : tl('Checkout is unavailable. Retry or choose Free.', 'Betalen is niet beschikbaar. Probeer opnieuw of kies Free.')}
            </Text> : null}
            {!profileSaved ? <FieldAnchor name="trial_consent" anchors={anchors}>
              <CheckRow required checked={onboarding.trialConsent} onPress={() => { clearField('trial_consent'); patchOnboarding({ trialConsent: !onboarding.trialConsent }); }} label={tl('I understand the trial terms and my subscription choice.', 'Ik begrijp de proefvoorwaarden en mijn abonnementskeuze.')} />
              <FieldNote message={fieldErrors.trial_consent} />
            </FieldAnchor> : null}
          </Card>
          {!profileSaved ? <FieldAnchor name="terms" anchors={anchors}>
            <CheckRow
              required
              checked={onboarding.terms}
              onPress={() => { clearField('terms'); patchOnboarding({ terms: !onboarding.terms }); }}
              label={t({ en: 'I confirm my details are accurate and accept the ', nl: 'Ik bevestig dat mijn gegevens kloppen en accepteer de ' })}
              linkLabel={t({ en: 'terms', nl: 'voorwaarden' })}
              onLinkPress={openTerms}
            />
            <FieldNote message={fieldErrors.terms} />
          </FieldAnchor> : null}
          {profileSaved && !submitting ? (
            <Button variant="secondary" label={tl('Choose a plan later', 'Kies later een abonnement')} onPress={() => finish(false)} />
          ) : null}
        </View>
      ) : null}
      <Modal
        visible={cuisineModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => { Keyboard.dismiss(); setCuisineModalOpen(false); }}>
        <KeyboardAvoidingView style={styles.modalKeyboard} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <View style={styles.modalBackdrop}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={tx('Close')}
            onPress={() => { Keyboard.dismiss(); setCuisineModalOpen(false); }}
            style={styles.modalBackdropPress}
          />
          <ScrollView
            style={styles.modalScroll}
            contentContainerStyle={styles.modalScrollContent}
            keyboardShouldPersistTaps="always"
            showsVerticalScrollIndicator={false}>
            <Card style={[styles.customCuisineModal, market.dialog]}>
              <SectionTitle title={tx('Add a cuisine')} subtitle={tx('Enter a cuisine name to add it to your food list.')} />
              <Input
                label={tx('Cuisine name')}
                required
                value={customCuisineName}
                onChangeText={(value) => { setCustomCuisineName(value); setCustomCuisineError(''); }}
                placeholder={tx('e.g. Indonesian')}
                hint={tx('Maximum 80 characters.')}
                autoCapitalize="words"
                error={customCuisineError}
              />
              <View style={styles.modalActions}>
                <Button label={tx('Cancel')} variant="secondary" onPress={() => { Keyboard.dismiss(); setCuisineModalOpen(false); }} style={styles.modalAction} />
                <Button label={tx('Add cuisine')} onPress={() => { Keyboard.dismiss(); addCustomCuisine(); }} disabled={!customCuisineName.trim()} style={styles.modalAction} />
              </View>
            </Card>
          </ScrollView>
        </View>
        </KeyboardAvoidingView>
      </Modal>
    </Screen>
  );
}

function FieldAnchor({ name, anchors, children, style }: { name: string; anchors: MutableRefObject<Record<string, View | null>>; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View ref={(node) => { anchors.current[name] = node; }} collapsable={false} style={style}>{children}</View>;
}

function FieldNote({ message }: { message?: string }) {
  const { t } = useApp();
  const type = useType();
  if (!message) return null;
  return <Text style={[styles.fieldError, { fontSize: type.helper, lineHeight: leading(type.helper, 4) }]}>{t(message)}</Text>;
}

function Row({ label, value, error }: { label: string; value: string; error?: string }) {
  const type = useType();
  return (
    <View style={styles.rowWrap}>
      <View style={styles.row}>
        <Text style={[styles.rowLabel, { fontSize: type.secondary }]}>{label}</Text>
        <Text style={[styles.rowValue, { fontSize: type.secondary }]}>{value}</Text>
      </View>
      <FieldNote message={error} />
    </View>
  );
}

function CheckRow({ checked, onPress, label, required = false, linkLabel, onLinkPress }: { checked: boolean; onPress: () => void; label: string; required?: boolean; linkLabel?: string; onLinkPress?: () => void }) {
  const type = useType();
  const checkbox = <View style={[styles.checkbox, checked && styles.checkboxOn]}>{checked ? <Text style={[styles.checkmark, { fontSize: type.body, lineHeight: leading(type.body, 3) }]}>✓</Text> : null}</View>;
  const labelText = linkLabel ? (
    <View style={styles.termsCopy}>
      <Text style={[styles.termsCopyText, { fontSize: type.secondary, lineHeight: leading(type.secondary, 6) }]}>{label}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={linkLabel} hitSlop={8} onPress={onLinkPress}>
        <Text style={[styles.termsLink, { fontSize: type.secondary, lineHeight: leading(type.secondary, 6) }]}>{linkLabel}</Text>
      </Pressable>
      {required ? <Text style={[styles.requiredMark, { fontSize: type.secondary }]}> *</Text> : null}
    </View>
  ) : (
    <Text style={[styles.checkText, { fontSize: type.secondary, lineHeight: leading(type.secondary, 6) }]}>
      {label}
      {required ? <Text style={styles.requiredMark}> *</Text> : null}
    </Text>
  );
  if (!linkLabel) {
    return (
      <Pressable accessibilityRole="checkbox" accessibilityLabel={label.trim()} accessibilityState={{ checked }} onPress={onPress} style={styles.checkRow}>
        {checkbox}
        {labelText}
      </Pressable>
    );
  }
  return (
    <View style={styles.checkRow}>
      <Pressable accessibilityRole="checkbox" accessibilityLabel={label.trim()} accessibilityState={{ checked }} onPress={onPress} style={styles.checkboxTouch}>
        {checkbox}
      </Pressable>
      {labelText}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { gap: 16 },
  addressField: { zIndex: 10, elevation: 10 },
  fulfilmentHeader: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  fulfilmentHeadingText: { flex: 1, gap: 4 },
  fulfilmentQuestion: { color: palette.ink, fontWeight: '700' },
  fulfilmentSubtitle: { color: palette.muted },
  optionCards: { gap: 16 },
  cuisineAddButton: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#0D9F84', alignItems: 'center', justifyContent: 'center' },
  modalKeyboard: { flex: 1 },
  modalBackdrop: { flex: 1, backgroundColor: palette.overlay },
  modalBackdropPress: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
  modalScroll: { flex: 1 },
  modalScrollContent: { flexGrow: 1, justifyContent: 'center', padding: 24 },
  customCuisineModal: { width: '100%', maxWidth: 420, gap: 16 },
  modalActions: { flexDirection: 'row', gap: 10 },
  modalAction: { flex: 1 },
  planCard: { gap: 6, padding: 12, borderRadius: 14, borderWidth: 1, borderColor: palette.line, backgroundColor: palette.surface },
  defaultPlanCard: { borderColor: palette.accent, backgroundColor: palette.accentSoft },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 1, borderColor: palette.muted, alignItems: 'center', justifyContent: 'center' },
  radioSelected: { backgroundColor: palette.accent, borderColor: palette.accent },
  planHeading: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  planNameRow: { flexDirection: 'row', gap: 8, alignItems: 'center', flexShrink: 1 },
  planName: { color: palette.ink, fontWeight: '800' },
  planBadge: { color: palette.ink, backgroundColor: palette.saffron, fontWeight: '800', overflow: 'hidden', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 4 },
  planPrice: { color: palette.accentDark, fontWeight: '700' },
  planFeature: { color: palette.inkSecondary },
  footerRow: { flexDirection: 'row', gap: 10 },
  footerBtn: { flex: 1 },
  paragraph: { color: palette.ink },
  requiredMark: { color: palette.danger, fontWeight: '800' },
  fieldError: { color: palette.danger, fontWeight: '600' },
  rowWrap: { gap: 4 },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 6 },
  rowLabel: { flex: 1, color: palette.muted },
  rowValue: { flex: 1, fontWeight: '700', color: palette.ink, textAlign: 'right' },
  checkRow: { flexDirection: 'row', gap: 10, alignItems: 'flex-start', paddingVertical: 4 },
  checkboxTouch: { paddingTop: 1 },
  checkbox: { width: 24, height: 24, borderRadius: 7, borderWidth: 1.5, borderColor: palette.line, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.surface },
  checkboxOn: { backgroundColor: palette.accent, borderColor: palette.accent },
  checkmark: { color: '#fff', fontWeight: '800' },
  checkText: { flex: 1, color: palette.ink },
  termsCopy: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline' },
  termsCopyText: { color: palette.ink },
  termsLink: { color: palette.info, textDecorationLine: 'underline', fontWeight: '700' },
});
