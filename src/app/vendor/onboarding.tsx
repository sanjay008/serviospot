import { phrase } from '@/localization/phrase';
import { planCards, planCode, planPrice } from '@/payments/planCards';
import { TERMS_URL } from '@/components/LegalWebView';
import { market } from '@/components/MarketDesign';
import { router, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useRef, useState, type MutableRefObject, type ReactNode } from 'react';
import { Keyboard, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { checkoutMode, type Checkout } from '@/payments/onboardingPlan';
import { API_ENABLED, api, type PlanName, useAddCatalogOptionMutation, useChangeSubscriptionMutation, useGetMolliePaymentMutation, useGetAppOptionsQuery, useGetPlansQuery, useGetVendorOnboardingQuery, useLazyGetVendorOnboardingQuery, useSaveVendorOnboardingMutation } from '@/api';
import { store } from '@/store';
import { openMollieCheckout } from '@/payments/mollie';
import { runOnboardingCheckout } from '@/payments/onboardingReturn';
import { applyPlanChange, previewPlanChange } from '@/payments/changePlan';
import { changeConfirmMessage } from '@/payments/subscription';
import { isUpgradeRequired, planFeaturesOf, serviceGroupsOf } from '@/payments/planFeatures';
import { rowsOf } from '@/api/mappers';
import { VendorDishes } from '@/flow2/components/VendorDishes';
import { VendorOfferings } from '@/flow2/components/VendorOfferings';
import { dishNameError, enabledItems, foodCategories, hasFood, isDrinkDishType, menuRecord, menuSnapshot, saveMenu, verifyMenuSave, offeringRequest, wizardPages, type DishGroup, type WizardPage } from '@/flow2/data/vendorDishes';
import { Button } from '@/flow2/components/Button';
import { AddressAutocomplete } from '@/flow2/components/AddressAutocomplete';
import { Card } from '@/flow2/components/Card';
import { planTones } from '@/flow2/components/PlanOfferCard';
import { PlanCarousel } from '@/flow2/components/PlanCarousel';
import { Chip, ChipGroup } from '@/flow2/components/Chip';
import { OnboardingSheet } from '@/flow2/components/OnboardingSheet';
import { Icon } from '@/flow2/components/Icon';
import { PlusButton } from '@/flow2/components/PlusButton';
import { Header } from '@/flow2/components/Header';
import { Input } from '@/flow2/components/Input';
import { Notice } from '@/flow2/components/Notice';
import { ProgressSteps } from '@/flow2/components/ProgressSteps';
import { Screen } from '@/flow2/components/Screen';
import { SectionTitle } from '@/flow2/components/SectionTitle';
import { Stepper } from '@/flow2/components/Stepper';
import { palette, radius } from '@/flow2/constants/theme';
import { mergeAppOptions, useAppOptions, type AppChoice } from '@/flow2/data/appOptions';
import { catalogChoices, catalogErrorOf, catalogGroupOf, catalogLang, catalogNameIssue, catalogOptionOf, type CatalogGroup } from '@/flow2/data/catalogOption';
import { CatalogAddDialog } from '@/flow2/components/CatalogAddDialog';
import { labelOf } from '@/flow2/data/options';
import { useApp } from '@/flow2/state/app';
import { leading, useType } from '@/hooks/use-type';
import { useApp as useSessionApp } from '@/state/store';
import { initialOnboarding } from '@/flow2/data/seed';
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
          errors[['house_number', 'address'].includes(fieldKey) ? 'street' : fieldKey] = text.trim();
        }
      }
    }
    pending.push(record.data, record.response);
  }
  return errors;
}

function isPlaceholderEmail(value: string | undefined) {
  return Boolean(value && /@dummy\.com$/i.test(value.trim()));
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
  const { submitOnboarding, lang, t } = useApp();
  const { hydrate, session } = useSessionApp();
  const loginEmail = session.signedIn && !isPlaceholderEmail(session.email) ? session.email.trim() : '';
  // Keep unfinished entries out of the persisted vendor profile.
  const [draft, setOnboarding] = useState<Partial<typeof initialOnboarding>>(() => ({
    emailRequired: true,
    delivery: false,
    pickup: false,
    onsite: false,
  }));
  const onboarding = { ...initialOnboarding, email: loginEmail, ...draft };
  const patchOnboarding = (patch: Partial<typeof initialOnboarding>) =>
    setOnboarding((current) => ({ ...current, ...patch }));
  const tx = (en: string) => t({ en, nl: en });
  const tl = (en: string, nl: string) => t({ en, nl });
  const type = useType();
  const [requestedPage, setStep] = useState<WizardPage>(0);
  const [fullName, setFullName] = useState('');
  const [profileName, setProfileName] = useState('');
  const [foodOpen, setFoodOpen] = useState(false);
  const [selectedDish, setSelectedDish] = useState('');
  const nextInFlight = useRef(false);
  const [menuComplete, setMenuComplete] = useState(false);
  const [dishGroups, setDishGroups] = useState<DishGroup[]>([]);
  const [addressLabel, setAddressLabel] = useState('');
  const [addressPending, setAddressPending] = useState(false);
  const [addressFocused, setAddressFocused] = useState(false);
  const [addingOffering, setAddingOffering] = useState(false);
  const [sections, setSections] = useState<string[]>([]);
  const [menuPopup, setMenuPopup] = useState<'drinks' | 'services' | 'rentals' | null>(null);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [scrollTarget, setScrollTarget] = useState<{ key: string; at: number } | null>(null);
  const scrollRequest = useRef(0);
  const scrollRef = useRef<ScrollView>(null);
  const anchors = useRef<Record<string, View | null>>({});
  const lists = useAppOptions();
  const setupQuery = useGetAppOptionsQuery(lang, { skip: !API_ENABLED, refetchOnMountOrArgChange: true });
  const dishTypes = foodCategories(lists.dishTypes);
  const foodDishGroups = dishGroups.filter((group) => !isDrinkDishType(group.type_code));
  const withDishes = sections.includes('foods_drinks');
  const withMenu = withDishes || sections.includes('drinks') || sections.includes('service') || sections.includes('rentals');
  const step = requestedPage === 'dishes' && !withMenu ? 2 : requestedPage;
  const pages = wizardPages(withMenu);
  const position = pages.indexOf(step);
  const [loadSavedMenu] = useLazyGetVendorOnboardingQuery();
  const onboardingQuery = useGetVendorOnboardingQuery(undefined, { skip: !API_ENABLED, refetchOnMountOrArgChange: true });
  const maxServices = planFeaturesOf(onboardingQuery.data).maxServices;
  const savedGroups = serviceGroupsOf(onboardingQuery.data);
  const extraServices = savedGroups.hasVisible && savedGroups.services.length > savedGroups.visibleServices.length;
  const [saveVendorOnboarding, { isLoading: saving }] = useSaveVendorOnboardingMutation();
  const [addCatalogOption, addCatalogState] = useAddCatalogOptionMutation();
  const [addCatalogGroup, setAddCatalogGroup] = useState<CatalogGroup | null>(null);
  const [addCatalogName, setAddCatalogName] = useState('');
  const [addCatalogError, setAddCatalogError] = useState('');
  const plansQuery = useGetPlansQuery(undefined, { skip: !API_ENABLED });
  const [selectedPlan, setSelectedPlan] = useState<PlanName>('gold');
  const [changeSubscription] = useChangeSubscriptionMutation();
  const [planConfirm, setPlanConfirm] = useState('');
  const [planNotice, setPlanNotice] = useState('');
  const [verifyPayment] = useGetMolliePaymentMutation();
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const [profileSaved, setProfileSaved] = useState(false);
  const pendingCheckout = useRef<Checkout | null>(null);
  const mode = checkoutMode(plansQuery.data);
  const onboardingPlans = planCards(plansQuery.data, tx);
  const chosen = onboardingPlans.find((plan) => plan.code === selectedPlan)!;
  const trialDate = (plan: (typeof onboardingPlans)[number]) => {
    const date = plan.trialUntil || plan.change.trialUntil || '';
    if (!date) return '';
    const parsed = new Date(date);
    return Number.isNaN(parsed.getTime()) ? date : parsed.toLocaleDateString(
      lang === 'nl' ? 'nl-NL' : lang === 'ar' ? 'ar' : 'en-US',
      { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' },
    );
  };
  const planTrial = (plan: (typeof onboardingPlans)[number]) => {
    const until = trialDate(plan);
    if (until) return `${tl('Free until', 'Gratis tot')} ${until}`;
    return plan.trialLabel;
  };
  const startDate = trialDate(chosen);
  const planTerms = selectedPlan === 'gold'
    ? phrase({
        en: `Your subscription will start automatically on ${startDate} and can be cancelled on a monthly basis.`,
        nl: `Uw abonnement start automatisch op ${startDate} en is maandelijks opzegbaar.`,
        ar: `يبدأ اشتراكك تلقائيًا في ${startDate} ويمكنك إلغاؤه شهريًا.`,
      }, lang)
    : selectedPlan === 'platinum'
      ? phrase({
          en: 'Payment is collected by automatic direct debit. You can cancel each month.',
          nl: 'U betaalt via automatische incasso en kunt elke maand opzeggen.',
          ar: 'يتم الدفع بالخصم المباشر التلقائي. يمكنك إلغاء الاشتراك كل شهر.',
        }, lang)
      : '';
  const planTone = planTones[selectedPlan];
  const trialText = planTrial(chosen);
  const paid = selectedPlan !== 'free';
  const submitLabel = planConfirm ? tx('Confirm') : paid && mode === 'checkout'
    ? (profileSaved ? tl('Check payment', 'Betaling controleren') : tl('Continue to payment', 'Verder naar betaling'))
    : tx('Confirm & submit');
  useEffect(() => {
    const frame = requestAnimationFrame(() => scrollRef.current?.scrollTo({ y: 0, animated: false }));
    return () => cancelAnimationFrame(frame);
  }, [step]);

  const accountPhone = session.phone.startsWith('+31') ? formatPhoneForCountry(session.phone, '31') : session.phone;

  const optionLabel = (items: AppChoice[], code: string) => labelOf(items, code, lang);
  const titles = [tx('Personal'), tx('Cuisine'), tx('Delivery'), tx('Profile'), tx('Review')];
  const steps = pages.map((page) => page === 'dishes' ? tx('Menu') : titles[page]);
  const hasDrinks = sections.includes('drinks');
  const hasServices = sections.includes('service');
  const hasRentals = sections.includes('rentals');
  const menuHeading = withDishes && hasDrinks
    ? tx('Dishes & Drinks')
    : withDishes
      ? tx('Dishes')
      : hasDrinks && !hasServices && !hasRentals
        ? tx('Drinks')
        : hasServices && !hasDrinks && !hasRentals
          ? tx('Services')
          : hasRentals && !hasDrinks && !hasServices
            ? tx('Rentals')
            : tl('What you offer', 'Wat je aanbiedt');
  const menuSubtitle = withDishes && hasDrinks
    ? tl('Add your dishes, then check the drinks you offer.', 'Voeg je gerechten toe en controleer daarna de dranken.')
    : withDishes
      ? tl('Add the dishes customers can order. Expand Food to see categories.', 'Voeg de gerechten toe die klanten kunnen bestellen. Klap Gerechten uit om de categorieën te zien.')
      : hasDrinks && !hasServices && !hasRentals
        ? tl('These are the drinks you offer. Tap + to change them.', 'Dit zijn de dranken die je aanbiedt. Tik op + om ze te wijzigen.')
        : hasServices && !hasDrinks && !hasRentals
          ? tl('These are the services you offer. Tap + to change them.', 'Dit zijn de diensten die je aanbiedt. Tik op + om ze te wijzigen.')
          : hasRentals && !hasDrinks && !hasServices
            ? tl('These are the items you rent out. Tap + to change them.', 'Dit zijn de artikelen die je verhuurt. Tik op + om ze te wijzigen.')
            : tl('Review each category. Tap + to change a selection.', 'Bekijk elke categorie. Tik op + om een keuze te wijzigen.');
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
    if (Object.keys(mappedErrors).some((key) => key.startsWith('dish_groups'))) setFoodOpen(true);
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
      if (apiStep === 1) patchOnboarding({ name: fullName.trim(), profileName: profileName.trim() });
      setStep(apiStep === 2 && withMenu ? 'dishes' : Math.min(4, apiStep));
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
      const verified = await verifyMenuSave(menuRecord(reply), snapshot, async () =>
        menuRecord(await loadSavedMenu(undefined).unwrap()));
      setDishGroups(verified.groups ?? snapshot);
      setMenuComplete(true);
      return true;
    } catch (failure) {
      const errors = errorsOf(failure);
      showIssues(Object.values(errors)[0] || apiMessage(failure, ''), errors);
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
      if (!withDishes) {
        setStep(2);
        return;
      }
      if (menuComplete) {
        setStep(2);
        return;
      }
      for (const [index, group] of foodDishGroups.entries()) {
        const items = group.items.length ? group.items : [{ name: '', enabled: true }];
        const invalid = items.findIndex((_, i) => dishNameError(items, i));
        if (invalid < 0) continue;
        const message = tx(dishNameError(items, invalid));
        setFieldErrors({ [`dish_groups.${index}.items.${invalid}.name`]: message });
        setError(message);
        setFoodOpen(true);
        setSelectedDish(group.type_code);
        Keyboard.dismiss();
        return;
      }
      if (await persistMenu(foodDishGroups)) setStep(2);
      return;
    }
    const apiStep = step + 1;
    try {
      const reply = await saveVendorOnboarding(body(apiStep)).unwrap();
      advance(reply, apiStep);
    } catch (failure) {
      const errors = errorsOf(failure);
      const upgrade = isUpgradeRequired(failure);
      showIssues(upgrade ? (errors.offerings || apiMessage(failure, tx('Upgrade your plan or remove extra services.'))) : apiMessage(failure, ''), errors);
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

  const choicesFor = (items: AppChoice[]) => items.map(({ value }) => ({ code: value, label: optionLabel(items, value) }));
  const selectedCuisineRegions = onboarding.cuisineRegions.length
    ? onboarding.cuisineRegions
    : lists.cuisineRegions.filter((region) => region.cuisines.some((item) => onboarding.cuisines.includes(item.value))).map((region) => region.value);

  const fieldError = (key: string) => Object.entries(fieldErrors)
    .filter(([errorKey]) => errorKey === key || errorKey.startsWith(`${key}.`))
    .map(([, message]) => message)
    .filter((message, index, all) => all.indexOf(message) === index)
    .join('\n');

  const selectedGroupCount = () => {
    const groups = new Set(sections);
    if (hasFood(onboarding.cuisines, onboarding.customCuisines)) groups.add('foods_drinks');
    if (onboarding.drinkOfferings.length) groups.add('drinks');
    if (onboarding.serviceOfferings.length) groups.add('service');
    if (onboarding.rentalItems.length) groups.add('rentals');
    return groups.size;
  };

  const canEnableGroup = (code: string) => {
    if (maxServices == null) return true;
    if (sections.includes(code) || (code === 'foods_drinks' && hasFood(onboarding.cuisines, onboarding.customCuisines))) return true;
    return selectedGroupCount() < maxServices;
  };

  const syncSection = (code: string, active: boolean) => {
    if (active && !canEnableGroup(code)) {
      showIssues('', { offerings: tx('Your plan allows a limited number of services. Upgrade or remove extra services.') });
      return;
    }
    setSections((current) => active
      ? current.includes(code) ? current : [...current, code]
      : current.filter((item) => item !== code));
  };

  const updateFood = (cuisines: string[], customCuisines: string[]) => {
    const active = hasFood(cuisines, customCuisines);
    if (active && !canEnableGroup('foods_drinks')) {
      showIssues('', { offerings: tx('Your plan allows a limited number of services. Upgrade or remove extra services.') });
      return;
    }
    const cuisineRegions = lists.cuisineRegions
      .filter((region) => region.cuisines.some((item) => cuisines.includes(item.value)))
      .map((region) => region.value);
    patchOnboarding({ cuisines, customCuisines, cuisineRegions });
    syncSection('foods_drinks', active);
    ['cuisine_regions', 'cuisines', 'custom_cuisines', 'offerings'].forEach(clearField);
    if (!active) {
      setDishGroups([]);
      setFoodOpen(false);
      setSelectedDish('');
      setMenuComplete(false);
      clearField('dish_groups');
    }
  };

  const closeCatalogAdd = () => {
    if (addCatalogState.isLoading) return;
    setAddCatalogGroup(null);
    setAddCatalogName('');
    setAddCatalogError('');
  };
  const openCatalogAdd = (page?: string) => {
    const group = catalogGroupOf(page);
    if (!group) return;
    setAddCatalogError('');
    setAddCatalogName('');
    setAddCatalogGroup(group);
  };
  const submitCatalogAdd = async () => {
    if (!addCatalogGroup || addCatalogState.isLoading) return;
    const name = addCatalogName.trim();
    const issue = catalogNameIssue(name);
    if (issue === 'short') {
      setAddCatalogError(tl('Enter a name with at least 2 characters.', 'Vul een naam in van minstens 2 tekens.'));
      return;
    }
    if (issue === 'long') {
      setAddCatalogError(tl('Use a name of 80 characters or fewer.', 'Gebruik een naam van maximaal 80 tekens.'));
      return;
    }
    if (issue === 'punctuation') {
      setAddCatalogError(tl('Enter a name with letters or numbers.', 'Vul een naam in met letters of cijfers.'));
      return;
    }
    setAddCatalogError('');
    const optionLang = catalogLang(lang);
    try {
      const reply = await addCatalogOption({ group: addCatalogGroup, name, lang: optionLang }).unwrap();
      const option = catalogOptionOf(reply);
      if (!option) {
        setAddCatalogError(tl('Could not add this option. Try again.', 'Deze optie kon niet worden toegevoegd. Probeer het opnieuw.'));
        return;
      }
      const refreshed = await setupQuery.refetch();
      const found = catalogChoices(mergeAppOptions(refreshed.data), addCatalogGroup).find((choice) => choice.value === option.code);
      const code = found?.value ?? option.code;
      const field = addCatalogGroup === 'drink_offerings' ? 'drinkOfferings' : addCatalogGroup === 'service_offerings' ? 'serviceOfferings' : 'rentalItems';
      const current = field === 'drinkOfferings' ? onboarding.drinkOfferings : field === 'serviceOfferings' ? onboarding.serviceOfferings : onboarding.rentalItems;
      const next = current.includes(code) ? current : [...current, code];
      const nextOnboarding = { ...onboarding, [field]: next };
      patchOnboarding({ [field]: next });
      const section = addCatalogGroup === 'drink_offerings' ? 'drinks' : addCatalogGroup === 'service_offerings' ? 'service' : 'rentals';
      setSections((currentSections) => currentSections.includes(section) ? currentSections : [...currentSections, section]);
      try {
        await saveVendorOnboarding(offeringRequest(nextOnboarding, selectedCuisineRegions)).unwrap();
      } catch (saveCause) {
        showIssues(apiMessage(saveCause, tl('The option was added, but your profile could not be saved. Try again.', 'De optie is toegevoegd, maar je profiel kon niet worden opgeslagen. Probeer het opnieuw.')), errorsOf(saveCause));
      }
      setAddCatalogGroup(null);
      setAddCatalogName('');
      setAddCatalogError('');
    } catch (cause) {
      setAddCatalogError(catalogErrorOf(cause, tl('Could not add this option. Try again.', 'Deze optie kon niet worden toegevoegd. Probeer het opnieuw.')));
    }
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

  const finish = (email: string, plan: PlanName) => {
    hydrate({ session: { hasProviderProfile: true, vendorProfileComplete: 1 } });
    store.dispatch(api.util.invalidateTags(['Dashboard', 'VendorOffering', 'Lead', 'VendorProfile', 'VendorOnboarding', 'Subscription']));
    submitOnboarding({
      ...onboarding,
      email,
      emailRequired: false,
      phone: accountPhone,
      phoneVerified: Boolean(accountPhone),
      accountCreated: true,
      plan,
    });
    router.replace('/vendor/(tabs)' as never);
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
      let profileEmail = onboarding.email;
      if (!profileSaved) {
        const saved = await saveVendorOnboarding(body(5)).unwrap();
        if (stepNumber(saved.step_completed) !== 5 && Number(saved.vendor_profile_complete) !== 1) {
          showIssues(typeof saved.message === 'string' ? saved.message.trim() : '', errorsOf(saved));
          return;
        }
        const email = typeof saved.email === 'string' && !isPlaceholderEmail(saved.email) ? saved.email : undefined;
        if (email) {
          profileEmail = email;
          patchOnboarding({ email, emailRequired: false });
          hydrate({ session: { email } });
        }
        setProfileSaved(true);
      }
      if (!planConfirm) {
        const preview = await previewPlanChange(selectedPlan, (payload) => changeSubscription(payload).unwrap());
        setPlanConfirm(changeConfirmMessage(preview.change.action, preview.change, chosen.name));
        return;
      }
      const result = await runOnboardingCheckout(openMollieCheckout, (launch) =>
        applyPlanChange(
          selectedPlan,
          (payload) => changeSubscription(payload).unwrap(),
          (payload) => verifyPayment(payload).unwrap(),
          launch,
        ),
      );
      if (result.refundedCents > 0) setPlanNotice(tx('The small approval amount has been refunded.'));
      if (result.status === 'failed') {
        setError(tx('Mollie did not complete this payment.'));
        return;
      }
      if (result.status === 'pending') {
        setError(tx('Payment is still pending. The plan updates when Mollie confirms it.'));
        return;
      }
      setPlanConfirm('');
      finish(profileEmail, selectedPlan);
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
            <Button label={tx('Next')} disabled={addressPending || (step === 'dishes' && withDishes && !dishTypes.length)} loading={saving || (step === 1 && withDishes && setupQuery.isFetching)} onPress={() => void next()} style={styles.footerBtn} />
          ) : (
            <Button label={submitLabel} onPress={() => void submit()} loading={saving || submitting} style={styles.footerBtn} />
          )}
        </View>
      }>
      <ProgressSteps
        steps={steps}
        current={position}
        onPress={(index) => { if (!saving && !submitting && !profileSaved && index < position) { setError(''); setFieldErrors({}); setStep(pages[index]); } }}
        title={step === 'dishes' ? menuHeading : steps[position]}
        subtitle={step === 'dishes' ? menuSubtitle : subtitles[step]}
        action={step === 1 ? (
          <PlusButton label={tl('Add an offering', 'Aanbod toevoegen')} disabled={saving} onPress={() => setAddingOffering(true)} />
        ) : undefined}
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
                <Row label={tx('Phone')} value={accountPhone || '—'} error={fieldErrors.phone} />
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
            <SectionTitle title={tx('Private address')} subtitle={tx('Used for internal purposes only. Not shown publicly.')} />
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
          {extraServices ? (
            <Notice tone="warning" body={tx('Some selected services are hidden from customers. Upgrade your plan or remove extra services.')} />
          ) : maxServices != null ? (
            <Notice tone="info" body={`${tx('Your plan allows')} ${maxServices} ${tx('services')}.`} />
          ) : null}
          <FieldAnchor name="offerings" anchors={anchors}>
            <VendorOfferings
              open={addingOffering}
              close={() => setAddingOffering(false)}
              title={tl('Select what you offer', 'Kies wat je aanbiedt')}
              done={tx('Done')}
              foodTitle={tl('Foods', 'Gerechten')}
              regionsTitle={tl('Choose a cuisine region', 'Kies een keukenregio')}
              regions={lists.cuisineRegions.map((region) => ({
                code: region.value, label: optionLabel(lists.cuisineRegions, region.value), choices: choicesFor(region.cuisines),
              }))}
              cuisines={onboarding.cuisines}
              custom={onboarding.customCuisines}
              removeCustom={(name) => updateFood(onboarding.cuisines, onboarding.customCuisines.filter((item) => item !== name))}
              onFood={(code) => updateFood(onboarding.cuisines.includes(code)
                ? onboarding.cuisines.filter((item) => item !== code)
                : [...onboarding.cuisines, code], onboarding.customCuisines)}
              categories={[
                { code: 'drinks', field: 'drinkOfferings', key: 'drink_offerings' },
                { code: 'service', field: 'serviceOfferings', key: 'service_offerings' },
                { code: 'rentals', field: 'rentalItems', key: 'rental_items' },
              ].map(({ code, field, key }) => {
                const name = field as 'drinkOfferings' | 'serviceOfferings' | 'rentalItems';
                const selected = onboarding[name];
                return {
                  code, label: optionLabel(lists.onboardingSections, code),
                  choices: choicesFor(lists[name]), selected,
                  toggle: (value) => {
                    const turningOn = !selected.includes(value);
                    if (turningOn && selected.length === 0 && maxServices != null && selectedGroupCount() >= maxServices && !sections.includes(code)) {
                      setFieldErrors((current) => ({ ...current, offerings: tx('Your plan allows a limited number of services. Upgrade or remove extra services.') }));
                      setError(tx('Your plan allows a limited number of services. Upgrade or remove extra services.'));
                      return;
                    }
                    setSections((current) => {
                      const active = !selected.includes(value) || selected.length > 1;
                      return active ? (current.includes(code) ? current : [...current, code]) : current.filter((item) => item !== code);
                    });
                    toggleOffer(name, key, value);
                  },
                };
              })}
              errors={[...new Set(['offerings', 'custom_cuisines', 'cuisine_regions', 'cuisines', 'drink_offerings', 'service_offerings', 'rental_items']
                .map(fieldError).filter(Boolean))]}
              onAdd={openCatalogAdd}
            />
          </FieldAnchor>
        </View>
      ) : null}

      {step === 'dishes' ? (
        <FieldAnchor name="dish_groups" anchors={anchors}>
          <View style={styles.page}>
            {withDishes ? (
              <Card style={styles.menuSummary}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ expanded: foodOpen }}
                  accessibilityLabel={tl('Food, dish categories', 'Gerechten, gerechtcategorieën')}
                  onPress={() => setFoodOpen((open) => !open)}
                  style={styles.foodHeader}>
                  <View style={styles.menuCardCopy}>
                    <SectionTitle title={tl('Food', 'Gerechten')} />
                  </View>
                  <View style={[styles.foodArrow, foodOpen && styles.foodArrowOpen]}>
                    <Icon name="chevron" size={19} color={palette.accentDark} />
                  </View>
                </Pressable>
                {lists.cuisineRegions.map((region) => {
                  const cuisines = region.cuisines.filter((item) => onboarding.cuisines.includes(item.value));
                  if (!cuisines.length) return null;
                  return (
                    <View key={region.value} style={styles.selectionGroup}>
                      <Text style={[styles.regionTitle, { fontSize: type.secondary }]}>
                        {optionLabel(lists.cuisineRegions, region.value)}
                      </Text>
                      <View style={styles.summaryChips}>
                        {cuisines.map(({ value }) => (
                          <Text key={value} style={[styles.selectionTag, { fontSize: type.secondary }]}>
                            ✓ {optionLabel(region.cuisines, value)}
                          </Text>
                        ))}
                      </View>
                    </View>
                  );
                })}
                <OtherCuisines names={[
                  ...onboarding.customCuisines,
                  ...onboarding.cuisines.filter((code) => !lists.cuisineRegions.some((region) => region.cuisines.some((item) => item.value === code))),
                ]} />
                {foodOpen ? (
                  <View style={styles.selectionGroup}>
                    <Text style={[styles.regionTitle, { fontSize: type.body }]}>{tl('Dish categories', 'Gerechtcategorieën')}</Text>
                    <VendorDishes
                      selectedCode={selectedDish}
                      setSelectedCode={setSelectedDish}
                      types={dishTypes}
                      groups={foodDishGroups}
                      saving={saving}
                      preview={!API_ENABLED}
                      errors={fieldErrors}
                      onChange={(groups) => { setDishGroups(groups.filter((group) => !isDrinkDishType(group.type_code))); setMenuComplete(false); clearField('dish_groups'); }}
                    />
                  </View>
                ) : null}
                {!dishTypes.length ? (
                  <>
                    <Notice tone="warning" body={tx('Dish types are unavailable. Please try again.')} />
                    <Button label={tx('Try again')} loading={setupQuery.isFetching} onPress={() => void setupQuery.refetch()} />
                  </>
                ) : null}
              </Card>
            ) : null}
            {sections.includes('drinks') ? (
              <Card style={styles.menuSummary}>
                <View style={styles.menuCardHeader}>
                  <View style={styles.menuCardCopy}>
                    <SectionTitle title={optionLabel(lists.onboardingSections, 'drinks')} subtitle={tl('Tap + to change these drinks.', 'Tik op + om deze dranken te wijzigen.')} />
                  </View>
                  <PlusButton label={tx('Add')} disabled={saving} onPress={() => setMenuPopup('drinks')} />
                </View>
                <View style={styles.summaryChips}>
                  {onboarding.drinkOfferings.map((code) => <Chip key={code} label={optionLabel(lists.drinkOfferings, code)} selected />)}
                </View>
              </Card>
            ) : null}
            {sections.includes('service') ? (
              <Card style={styles.menuSummary}>
                <View style={styles.menuCardHeader}>
                  <View style={styles.menuCardCopy}>
                    <SectionTitle title={optionLabel(lists.onboardingSections, 'service')} subtitle={tl('Tap + to change these services.', 'Tik op + om deze diensten te wijzigen.')} />
                  </View>
                  <PlusButton label={tx('Add')} disabled={saving} onPress={() => setMenuPopup('services')} />
                </View>
                <View style={styles.summaryChips}>
                  {onboarding.serviceOfferings.map((code) => <Chip key={code} label={optionLabel(lists.serviceOfferings, code)} selected />)}
                </View>
              </Card>
            ) : null}
            {sections.includes('rentals') ? (
              <Card style={styles.menuSummary}>
                <View style={styles.menuCardHeader}>
                  <View style={styles.menuCardCopy}>
                    <SectionTitle title={optionLabel(lists.onboardingSections, 'rentals')} subtitle={tl('Tap + to change these items.', 'Tik op + om deze artikelen te wijzigen.')} />
                  </View>
                  <PlusButton label={tx('Add')} disabled={saving} onPress={() => setMenuPopup('rentals')} />
                </View>
                <View style={styles.summaryChips}>
                  {onboarding.rentalItems.map((code) => <Chip key={code} label={optionLabel(lists.rentalItems, code)} selected />)}
                </View>
              </Card>
            ) : null}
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
            {onboarding.delivery ? (
              <>
                <FieldAnchor name="min_delivery" anchors={anchors}>
                  <Stepper label={t({ en: 'Minimum guests', nl: 'Minimum aantal gasten' })} value={onboarding.minDelivery} onChange={(value) => { clearField('min_delivery'); patchOnboarding({ minDelivery: value }); }} min={1} max={500} />
                  <FieldNote message={fieldErrors.min_delivery} />
                </FieldAnchor>
                <FieldAnchor name="max_delivery" anchors={anchors}>
                  <Stepper label={t({ en: 'Maximum guests', nl: 'Maximum aantal gasten' })} value={onboarding.maxDelivery} onChange={(value) => { clearField('max_delivery'); patchOnboarding({ maxDelivery: value }); }} min={1} max={1000} />
                  <FieldNote message={fieldErrors.max_delivery} />
                </FieldAnchor>
              </>
            ) : null}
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
            {onboarding.pickup ? (
              <>
                <FieldAnchor name="min_pickup" anchors={anchors}>
                  <Stepper label={t({ en: 'Minimum guests', nl: 'Minimum aantal gasten' })} value={onboarding.minPickup} onChange={(value) => { clearField('min_pickup'); patchOnboarding({ minPickup: value }); }} min={1} max={500} />
                  <FieldNote message={fieldErrors.min_pickup} />
                </FieldAnchor>
                <FieldAnchor name="max_pickup" anchors={anchors}>
                  <Stepper label={t({ en: 'Maximum guests', nl: 'Maximum aantal gasten' })} value={onboarding.maxPickup} onChange={(value) => { clearField('max_pickup'); patchOnboarding({ maxPickup: value }); }} min={1} max={1000} />
                  <FieldNote message={fieldErrors.max_pickup} />
                </FieldAnchor>
              </>
            ) : null}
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
            {onboarding.onsite ? (
              <>
                <FieldAnchor name="min_onsite" anchors={anchors}>
                  <Stepper label={t({ en: 'Minimum guests', nl: 'Minimum aantal gasten' })} value={onboarding.minOnsite} onChange={(value) => { clearField('min_onsite'); patchOnboarding({ minOnsite: value }); }} min={1} max={500} />
                  <FieldNote message={fieldErrors.min_onsite} />
                </FieldAnchor>
                <FieldAnchor name="max_onsite" anchors={anchors}>
                  <Stepper label={t({ en: 'Maximum guests', nl: 'Maximum aantal gasten' })} value={onboarding.maxOnsite} onChange={(value) => { clearField('max_onsite'); patchOnboarding({ maxOnsite: value }); }} min={1} max={1000} />
                  <FieldNote message={fieldErrors.max_onsite} />
                </FieldAnchor>
              </>
            ) : null}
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
          <PlanCarousel
            plans={onboardingPlans.map((plan) => ({ ...plan, features: plan.features, trial: planTrial(plan) }))}
            terms={planTerms}
            selected={selectedPlan}
            title={tx('Subscription plans')}
            subtitle={tl('Choose a plan to review before submitting.', 'Kies een abonnement en controleer je keuze voor het indienen.')}
            hint={tl('Swipe left or right to compare plans.', 'Veeg naar links of rechts om abonnementen te vergelijken.')}
            selectLabel={tl('Select', 'Kies')}
            selectedLabel={tl('Selected', 'Geselecteerd')}
            onSelect={setSelectedPlan}
          />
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
            {withDishes && <Row label={tx('Dishes')} value={String(foodDishGroups.reduce((total, group) => total + enabledItems(group).length, 0))} />}
            <Row label={tx('Offerings')} value={String(onboarding.drinkOfferings.length + onboarding.serviceOfferings.length + onboarding.rentalItems.length)} />
            <Row label={tx('Fulfilment')} value={[onboarding.delivery && tx('Delivery'), onboarding.pickup && tx('Pickup'), onboarding.onsite && tx('On-site')].filter(Boolean).join(', ') || '—'} />
            <Row label={tx('Starting price')} value={onboarding.fromPrice ? `€ ${onboarding.fromPrice}` : '—'} />
          </Card>
          <Card style={[styles.planReview, { backgroundColor: planTone.tint, borderColor: planTone.header }]}>
            <SectionTitle title={tx('Subscription plan')} />
            <View style={styles.planRow}>
              <View style={[styles.planBadge, { backgroundColor: planTone.button }]}>
                <Icon name="check" size={15} color={palette.white} />
                <Text style={[styles.planName, { fontSize: type.secondary }]}>{chosen.name}</Text>
              </View>
              <Text style={[styles.planPrice, { fontSize: type.body }]}>{chosen.price || '—'}</Text>
            </View>
            {trialText ? (
              <Text style={[styles.trialHighlight, { fontSize: type.body, lineHeight: leading(type.body, 5) }]}>
                {trialText}
              </Text>
            ) : null}
            {planConfirm ? <Notice tone="info" body={planConfirm} /> : null}
            {planNotice ? <Notice tone="success" body={planNotice} /> : null}
            {paid ? <Text style={[styles.paragraph, { fontSize: type.secondary }]}>
              {mode === 'checkout' ? tl('Continue to Mollie to start this subscription.', 'Ga door naar Mollie om dit abonnement te starten.')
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
            <Button variant="secondary" label={tl('Choose a plan later', 'Kies later een abonnement')} onPress={() => finish(onboarding.email, onboarding.plan)} />
          ) : null}
        </View>
      ) : null}
      <OnboardingSheet visible={menuPopup === 'drinks'} onClose={() => setMenuPopup(null)} onBack={() => setMenuPopup(null)}>
        <SectionTitle title={optionLabel(lists.onboardingSections, 'drinks')} subtitle={tl('Choose the drinks you offer.', 'Kies de dranken die je aanbiedt.')} />
        <ChipGroup options={lists.drinkOfferings.map((item) => item.value)} selected={onboarding.drinkOfferings} onToggle={(value) => toggleOffer('drinkOfferings', 'drink_offerings', value)} labelOf={(value) => optionLabel(lists.drinkOfferings, value)} />
        <Button variant="secondary" label={tl('Add option', 'Optie toevoegen')} onPress={() => openCatalogAdd('drinks')} />
        <Button label={tx('Done')} onPress={() => setMenuPopup(null)} />
      </OnboardingSheet>
      <OnboardingSheet visible={menuPopup === 'services'} onClose={() => setMenuPopup(null)} onBack={() => setMenuPopup(null)}>
        <SectionTitle title={optionLabel(lists.onboardingSections, 'service')} subtitle={tl('Choose the services you offer.', 'Kies de diensten die je aanbiedt.')} />
        <ChipGroup options={lists.serviceOfferings.map((item) => item.value)} selected={onboarding.serviceOfferings} onToggle={(value) => toggleOffer('serviceOfferings', 'service_offerings', value)} labelOf={(value) => optionLabel(lists.serviceOfferings, value)} />
        <Button variant="secondary" label={tl('Add option', 'Optie toevoegen')} onPress={() => openCatalogAdd('services')} />
        <Button label={tx('Done')} onPress={() => setMenuPopup(null)} />
      </OnboardingSheet>
      <OnboardingSheet visible={menuPopup === 'rentals'} onClose={() => setMenuPopup(null)} onBack={() => setMenuPopup(null)}>
        <SectionTitle title={optionLabel(lists.onboardingSections, 'rentals')} subtitle={tl('Choose the items you rent out.', 'Kies de artikelen die je verhuurt.')} />
        <ChipGroup options={lists.rentalItems.map((item) => item.value)} selected={onboarding.rentalItems} onToggle={(value) => toggleOffer('rentalItems', 'rental_items', value)} labelOf={(value) => optionLabel(lists.rentalItems, value)} />
        <Button variant="secondary" label={tl('Add option', 'Optie toevoegen')} onPress={() => openCatalogAdd('rentals')} />
        <Button label={tx('Done')} onPress={() => setMenuPopup(null)} />
      </OnboardingSheet>
      <CatalogAddDialog
        visible={Boolean(addCatalogGroup)}
        title={tl('Add option', 'Optie toevoegen')}
        hint={tl('This option becomes available for everyone. We review new options for duplicates and may rename them.', 'Deze optie wordt voor iedereen beschikbaar. We controleren nieuwe opties op duplicaten en kunnen de naam aanpassen.')}
        nameLabel={tl('Option name', 'Naam van de optie')}
        placeholder={tl('e.g. Mocktails', 'bijv. Mocktails')}
        addLabel={tl('Add', 'Toevoegen')}
        cancelLabel={tl('Cancel', 'Annuleren')}
        name={addCatalogName}
        error={addCatalogError}
        loading={addCatalogState.isLoading || saving}
        onChangeName={(value) => { setAddCatalogName(value); setAddCatalogError(''); }}
        onSubmit={() => void submitCatalogAdd()}
        onClose={closeCatalogAdd}
      />
    </Screen>
  );
}

function OtherCuisines({ names }: { names: string[] }) {
  const { t } = useApp();
  const type = useType();
  if (!names.length) return null;
  return (
    <View style={styles.selectionGroup}>
      <Text style={[styles.regionTitle, { fontSize: type.secondary }]}>{t({ en: 'Other cuisines', nl: 'Overige keukens' })}</Text>
      <View style={styles.summaryChips}>
        {names.map((name) => <Text key={name} style={[styles.selectionTag, { fontSize: type.secondary }]}>✓ {name}</Text>)}
      </View>
    </View>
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
  const labelText = (
    <Text style={[styles.checkText, { fontSize: type.secondary, lineHeight: leading(type.secondary, 6) }]}>
      {label.trimEnd()}
      {linkLabel ? (
        <>
          {'\u00a0'}
          <Text accessibilityRole="link" onPress={onLinkPress} style={styles.termsLink}>{linkLabel}</Text>
        </>
      ) : null}
      {required ? <Text style={styles.requiredMark}>{'\u00a0*'}</Text> : null}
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
  foodHeader: { flexDirection: 'row', alignItems: 'center', minHeight: 44 },
  foodArrow: { width: 34, height: 34, borderRadius: radius.full, backgroundColor: palette.accentSoft, alignItems: 'center', justifyContent: 'center' },
  foodArrowOpen: { transform: [{ rotate: '90deg' }] },
  menuSummary: { gap: 9, paddingVertical: 12, paddingHorizontal: 14 },
  selectionGroup: { gap: 6, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: palette.line, paddingTop: 9 },
  regionTitle: { fontWeight: '700', color: palette.ink },
  selectionTag: { maxWidth: '100%', paddingVertical: 6, paddingHorizontal: 10, borderRadius: radius.lg,
    color: palette.accentDark, backgroundColor: palette.accentSoft, fontWeight: '600' },
  summaryChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  menuCardHeader: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  menuCardCopy: { flex: 1 },
  footerRow: { flexDirection: 'row', gap: 10 },
  footerBtn: { flex: 1 },
  planReview: { borderWidth: 1, gap: 12 },
  planRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  planBadge: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 11, paddingVertical: 6, borderRadius: radius.xl, maxWidth: '100%' },
  planName: { flexShrink: 1, color: palette.white, fontWeight: '700' },
  planPrice: { color: palette.ink, fontWeight: '800', flexShrink: 1 },
  trialHighlight: { alignSelf: 'flex-start', backgroundColor: '#FFE8A3', color: '#5C3B05', fontWeight: '800',
    paddingHorizontal: 10, paddingVertical: 7, borderRadius: radius.sm },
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
  termsLink: { color: palette.info, textDecorationLine: 'underline', fontWeight: '700' },
});
