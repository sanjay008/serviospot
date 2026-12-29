import { market } from '@/components/MarketDesign';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, type ScrollView, StyleSheet, Text, View } from 'react-native';

import { logRequestSubmitted } from '@/analytics';
import { API_ENABLED, useGetProviderDetailsQuery, useGetRequestDetailsQuery, useSaveRequestDraftMutation, useSubmitRequestMutation, useUpdateRequestMutation } from '@/api';
import { fieldErrorsOf } from '@/api/fieldErrors';
import { recordOf } from '@/api/mappers';
import type { ApiRecord } from '@/api/types';
import { Button } from '@/flow2/components/Button';
import { Card } from '@/flow2/components/Card';
import { addressCoordinates } from '@/flow2/data/googlePlaces';
import { AddressAutocomplete } from '@/flow2/components/AddressAutocomplete';
import { EmptyState } from '@/flow2/components/EmptyState';
import { DateField } from '@/flow2/components/DateField';
import { DishCountTooltip, type TooltipAnchor } from '@/flow2/components/DishCountTooltip';
import { Header } from '@/flow2/components/Header';
import { Input } from '@/flow2/components/Input';
import { Notice } from '@/flow2/components/Notice';
import { ProgressSteps } from '@/flow2/components/ProgressSteps';
import { RequestSummary } from '@/flow2/components/RequestSummary';
import { Screen } from '@/flow2/components/Screen';
import { SectionTitle } from '@/flow2/components/SectionTitle';
import { SelectField } from '@/flow2/components/SelectField';
import { Stepper } from '@/flow2/components/Stepper';
import { TimeField } from '@/flow2/components/TimeField';
import { palette, radius, spacing } from '@/flow2/constants/theme';
import { countTooltipText, useAppOptions } from '@/flow2/data/appOptions';
import { drinkTypesFromOfferings, filterByValues, filterCuisineRegions, offeredChoices, providerOfferOf, tasksForOffer, wareForOffer } from '@/flow2/data/providerOffer';
import { toggleValue } from '@/flow2/data/homeFilters';
import { b, emptyCounts, optionText } from '@/flow2/data/options';
import type { Bilingual, DishCounts, Fulfilment, RequestDraft } from '@/flow2/data/types';
import { useApp } from '@/flow2/state/app';
import { leading, useType } from '@/hooks/use-type';
import { flagTrue } from '@/payments/planFeatures';
import { useApp as useSession } from '@/state/store';

type Option = { value: string; label: Bilingual };

function isValidRequestDate(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const [, year, month, day] = match.map(Number);
  const date = new Date(year, month - 1, day);
  date.setHours(0, 0, 0, 0);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day && date >= today;
}

function ChipGroup({
  title,
  hint,
  required,
  error,
  options,
  selected,
  onToggle,
}: {
  title: string;
  hint?: string;
  required?: boolean;
  error?: string;
  options: { value: string; label: string }[];
  selected: string[];
  onToggle: (value: string) => void;
}) {
  const type = useType();
  return (
    <View style={styles.chipGroup}>
      <Text style={[styles.choiceLabel, { fontSize: type.sectionTitle, lineHeight: leading(type.sectionTitle, 5) }]}>
        {title}
        {required ? <Text style={styles.required}> *</Text> : null}
      </Text>
      {hint ? <Text style={[styles.chipHint, { fontSize: type.caption, lineHeight: leading(type.caption, 3) }]}>{hint}</Text> : null}
      <View style={styles.chipRow}>
        {options.map((option) => {
          const on = selected.includes(option.value);
          return (
            <Pressable
              key={option.value}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              onPress={() => onToggle(option.value)}
              style={[styles.filterChip, on && styles.filterChipOn]}>
              <Text style={[styles.filterChipText, on && styles.filterChipTextOn, { fontSize: type.caption, lineHeight: leading(type.caption, 3) }]}>{option.label}</Text>
            </Pressable>
          );
        })}
      </View>
      {error ? <Text accessibilityRole="alert" style={[styles.fieldError, { fontSize: type.caption, lineHeight: leading(type.caption, 4) }]}>{error}</Text> : null}
    </View>
  );
}

function Choice({
  label,
  options,
  value,
  onChange,
  hint,
  placeholder,
  required,
  error,
}: {
  label: string;
  options: Option[];
  value: string;
  onChange: (value: string) => void;
  hint?: string;
  placeholder?: string;
  required?: boolean;
  error?: string;
}) {
  const { lang, t } = useApp();
  return (
    <SelectField
      label={label}
      value={value}
      hint={hint}
      required={required}
      error={error}
      placeholder={placeholder ?? t(b('Selecteer…', 'Select…'))}
      options={options.map((option) => ({ value: option.value, label: optionText(option.label, lang) }))}
      onChange={onChange}
    />
  );
}

function ChoiceButtons({
  label,
  options,
  value,
  onChange,
  required,
  error,
}: {
  label: string;
  options: Option[];
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
  error?: string;
}) {
  const { lang } = useApp();
  const type = useType();
  const buttons = options.map((option) => {
    const selected = value === option.value;
    return (
      <Pressable
        key={option.value}
        accessibilityRole="button"
        accessibilityState={{ selected }}
        onPress={() => onChange(selected ? '' : option.value)}
        style={({ pressed }) => [
          styles.choiceBtn,
          options.length > 3 && styles.choiceGridItem,
          selected && styles.choiceBtnOn,
          pressed && !selected && styles.choiceBtnPressed,
        ]}>
        <Text
          style={[
            styles.choiceBtnText,
            { fontSize: type.secondary, lineHeight: leading(type.secondary, 4) },
            selected && styles.choiceBtnTextOn,
          ]}>
          {optionText(option.label, lang)}
        </Text>
      </Pressable>
    );
  });
  return (
    <View style={styles.choiceWrap}>
      <Text style={[styles.choiceLabel, { fontSize: type.label, lineHeight: leading(type.label, 4) }]}>
        {label}
        {required ? <Text style={styles.required}> *</Text> : null}
      </Text>
      <View style={styles.choiceRow}>{buttons}</View>
      {error ? <Text accessibilityRole="alert" style={[styles.fieldError, { fontSize: type.caption, lineHeight: leading(type.caption, 4) }]}>{error}</Text> : null}
    </View>
  );
}

export default function RequestWizardScreen() {
  const route = useLocalSearchParams<{ providerId?: string; fresh?: string; requestId?: string }>();
  const routeKey = route.requestId ? `edit-${route.requestId}` : `new-${route.fresh ?? route.providerId ?? 'request'}`;
  return <RequestWizard key={routeKey} />;
}

function RequestWizard() {
  const params = useLocalSearchParams<{ providerId?: string; providerName?: string; fresh?: string; requestId?: string }>();
  const editing = Boolean(params.requestId);
  const { t, lang, draft, patchDraft, patchCount, patchTask, resetDraft, providers } = useApp();
  const lists = useAppOptions();
  const { session } = useSession();
  const [saveRequestDraft, saveState] = useSaveRequestDraftMutation();
  const [submitRequest, submitState] = useSubmitRequestMutation();
  const [updateRequest, updateState] = useUpdateRequestMutation();
  const detailsQuery = useGetRequestDetailsQuery(params.requestId ?? '', { skip: !params.requestId });
  const providerQuery = useGetProviderDetailsQuery(params.providerId ?? '', { skip: !API_ENABLED || !params.providerId });
  const loadedRequestId = useRef('');
  const prefilledProviderId = useRef('');
  const [step, setStep] = useState(0);
  const scrollRef = useRef<ScrollView>(null);
  const [draftId, setDraftId] = useState<string | number | null>(null);
  const [error, setError] = useState('');
  const [showCuisineErrors, setShowCuisineErrors] = useState(false);
  const [guestError, setGuestError] = useState('');
  const [dateError, setDateError] = useState('');
  const [addressFocused, setAddressFocused] = useState(false);
  const [postcodeError, setPostcodeError] = useState('');
  const [eventNameError, setEventNameError] = useState('');
  const [addressError, setAddressError] = useState('');
  const [cityError, setCityError] = useState('');
  const [venueError, setVenueError] = useState('');
  const [settingError, setSettingError] = useState('');
  const [occasionError, setOccasionError] = useState('');
  const [dishTip, setDishTip] = useState<{ body: string; anchor: TooltipAnchor } | null>(null);
  useEffect(() => {
    const frame = requestAnimationFrame(() => scrollRef.current?.scrollTo({ y: 0, animated: false }));
    return () => cancelAnimationFrame(frame);
  }, [step]);

  const provider = providers.find((item) => item.id === params.providerId);
  const providerRecord = recordOf(providerQuery.data, 'provider', 'vendor', 'provider_details', 'details') ?? (providerQuery.data && typeof providerQuery.data === 'object' ? providerQuery.data as ApiRecord : null);
  const providerOffer = useMemo(
    () => (params.providerId && providerRecord ? providerOfferOf(providerRecord, lists.cuisineRegions) : null),
    [params.providerId, providerRecord, lists.cuisineRegions],
  );
  const cuisineRegions = filterCuisineRegions(lists.cuisineRegions, providerOffer);
  const skipCuisine = Boolean(providerOffer && !providerOffer.offersFood);
  const skipStaff = Boolean(providerOffer && !providerOffer.offersStaff);
  const skipWarm = Boolean(providerOffer && !providerOffer.offersWarm);
  const skipTableware = Boolean(providerOffer && !providerOffer.offersTableware);
  const drinksOnly = Boolean(providerOffer && providerOffer.offersDrinks && !providerOffer.offersFood);
  const requestCuisineRegion = cuisineRegions.find((region) => region.value === draft.cuisineRegion);
  const requestCuisines = requestCuisineRegion?.cuisines ?? [];
  const drinkOfferOptions = offeredChoices(lists.drinkOfferings, providerOffer?.drinkOfferings, Boolean(providerOffer));
  const serviceOfferOptions = offeredChoices(lists.serviceOfferings, providerOffer?.serviceOfferings, Boolean(providerOffer));
  const rentalOfferOptions = offeredChoices(lists.rentalItems, providerOffer?.rentalItems, Boolean(providerOffer));
  const showDrinks = !providerOffer || providerOffer.offersDrinks;
  const showServices = !providerOffer || providerOffer.serviceOfferings.length > 0 || providerOffer.offersStaff;
  const showRentals = !providerOffer || providerOffer.rentalItems.length > 0;
  const fulfilmentOptions = filterByValues(lists.fulfilments, providerOffer?.fulfilments.length ? providerOffer.fulfilments : null);
  const wareOptions = wareForOffer(lists.ware, providerOffer);
  const taskOptions = tasksForOffer(lists.tasks, providerOffer, providerOffer?.tasks);

  useEffect(() => {
    if (params.requestId) return;
    resetDraft();
    prefilledProviderId.current = '';
    if (params.providerId) patchDraft({ providerId: params.providerId });
  }, [params.providerId, params.fresh, params.requestId, patchDraft, resetDraft]);

  useEffect(() => {
    const offerKey = providerOffer ? `${params.providerId}:${providerOffer.offersFood}:${providerOffer.defaultRegion}:${providerOffer.defaultCuisine}:${providerOffer.offersDrinks}:${providerOffer.defaultDrinkType}` : '';
    if (!params.providerId || !providerOffer || params.requestId || prefilledProviderId.current === offerKey) return;
    prefilledProviderId.current = offerKey;
    patchDraft({
      providerId: params.providerId,
      ...(providerOffer.defaultRegion ? { cuisineRegion: providerOffer.defaultRegion } : {}),
      ...(providerOffer.defaultCuisine ? { cuisine: providerOffer.defaultCuisine } : {}),
      drinks: providerOffer.offersDrinks ? 'yes' : 'no',
      ...(providerOffer.defaultDrinkType ? { drinkType: providerOffer.defaultDrinkType } : {}),
      ...(providerOffer.drinkOfferings.length === 1 ? { requestedDrinks: providerOffer.drinkOfferings } : {}),
      ...(providerOffer.serviceOfferings.length === 1 ? { requestedServices: providerOffer.serviceOfferings } : {}),
      ...(providerOffer.rentalItems.length === 1 ? { requestedRentals: providerOffer.rentalItems } : {}),
      ...(providerOffer.offersStaff ? {} : { staff: 'no' }),
      ...(providerOffer.offersWarm ? {} : { warm: 'no' }),
      ...(providerOffer.offersTableware ? {} : { ware: 'own', plates: 'no', cutlery: 'no', glasses: 'no' }),
      ...(providerOffer.fulfilments.length === 1 ? { fulfilment: providerOffer.fulfilments[0] } : {}),
    });
  }, [params.providerId, params.requestId, patchDraft, providerOffer]);

  useEffect(() => {
    const record = recordOf(detailsQuery.data, 'request');
    if (!params.requestId || !record || loadedRequestId.current === params.requestId) return;
    loadedRequestId.current = params.requestId;
    resetDraft();
    patchDraft(draftPatchFromRequest(record));
    setStep(0);
  }, [detailsQuery.data, params.requestId, patchDraft, resetDraft]);

  const steps = [t(b('Event', 'Event')), t(b('Cuisine', 'Cuisine')), t(b('Staff', 'Staff')), t(b('Extras', 'Extras')), t(b('Review', 'Review'))];
  const stepTitles = [
    t(b('Evenement', 'Event details')),
    skipCuisine ? t(b('Aanbod', 'Offer')) : t(b('Keuken & gerechten', 'Cuisine & dishes')),
    t(b('Bediening & logistiek', 'Staff & logistics')),
    t(b('Extra wensen', 'Extra wishes')),
    t(b('Controleren', 'Review & submit')),
  ];
  const stepSubtitles = [
    t(b('Vertel waar en wanneer het evenement plaatsvindt.', 'Tell us where and when the event takes place.')),
    skipCuisine ? t(b('Kies de dranken en diensten van deze cateraar.', 'Choose this caterer’s drinks and services.')) : t(b('Kies één keuken, daarna drank, diensten en gerechten.', 'Choose one cuisine, then drinks, services and dishes.')),
    t(b('Geef bediening, tijden en servies door.', 'Share staffing, timing and tableware.')),
    skipCuisine ? t(b('Drank, budget en opmerkingen.', 'Drinks, budget and comments.')) : t(b('Drank, dieetwensen en budget.', 'Drinks, dietary needs and budget.')),
    t(b('Controleer alles voordat je verstuurt.', 'Check everything before you send.')),
  ];

  const filled = (value: string) => value.trim() !== '';
  const requestBody = (apiStep: number) => {
    const services = Object.entries(draft.tasks).filter(([, value]) => value === 'yes').map(([key]) => key);
    const cuisines = [draft.cuisine || (requestCuisines.length ? '' : draft.cuisineRegion)].filter(filled).slice(0, 1);
    const cuisineStyle = draft.cuisine.startsWith('surinamese_')
      ? draft.cuisine.slice('surinamese_'.length)
      : draft.cuisineRegion === 'surinamese' && draft.cuisine === 'surinamese'
        ? draft.cuisineStyle
        : '';
    const dietary = skipCuisine ? [] : [
      filled(draft.vegetarian) ? `vegetarian:${draft.vegetarian}` : '',
      draft.halal === 'yes' ? 'halal' : '',
      draft.vegan === 'yes' ? 'vegan' : '',
      draft.dietNotes,
    ].filter(filled);
    const providerId = params.providerId || draft.providerId;
    const step1 = {
      ...(providerId ? { provider_id: Number(providerId) || providerId } : {}),
      event_name: draft.eventName.trim(),
      guest_count: draft.guests,
      event_date: draft.date,
      address: draft.address.trim(),
      city: draft.city,
      postcode: draft.postcode,
      ...(draft.setting === 'indoor' || draft.setting === 'outdoor' || draft.setting === 'both' ? { indoor_outdoor: draft.setting } : {}),
      details: {
        venue_type: draft.venueType,
        occasion: draft.occasion,
      },
    };
    if (apiStep === 1) return { step: 1, ...step1 };
    const offerDetails = {
      ...(!skipCuisine && filled(draft.cuisineRegion) ? { cuisine_region: draft.cuisineRegion } : {}),
      drink_offerings: draft.requestedDrinks ?? [],
      service_offerings: draft.requestedServices ?? [],
      rental_items: draft.requestedRentals ?? [],
    };
    if (apiStep === 2) {
      return {
        step: 2,
        ...(draftId != null ? { draft_id: draftId } : {}),
        ...(!skipCuisine && cuisines.length ? { cuisines } : {}),
        details: {
          ...offerDetails,
          ...(!skipCuisine && filled(cuisineStyle) ? { cuisine_style: cuisineStyle } : {}),
          ...(!skipCuisine ? { counts: draft.counts } : {}),
        },
      };
    }
    return {
      step: apiStep,
      ...(draftId != null ? { draft_id: draftId } : {}),
      ...step1,
      ...(filled(draft.start) || draft.staff === 'yes' ? { start_time: draft.start || '19:00' } : {}),
      ...(filled(draft.end) || draft.staff === 'yes' ? { end_time: draft.end || '22:00' } : {}),
      ...draft.coordinates,
      ...(draft.venueType === 'venue' && filled(draft.venueName) ? { location: draft.venueName } : {}),
      ...(!skipCuisine && cuisines.length ? { cuisines } : {}),
      ...(dietary.length ? { dietary } : {}),
      ...(services.length ? { services } : {}),
      ...(draft.budget > 0 ? { budget_total_cents: Math.round(draft.budget * 100) } : {}),
      ...([draft.comments, draft.allergies && `Allergies: ${draft.allergies}`, draft.forbidden && `Avoid: ${draft.forbidden}`].filter(Boolean).join('\n')
        ? { description: [draft.comments, draft.allergies && `Allergies: ${draft.allergies}`, draft.forbidden && `Avoid: ${draft.forbidden}`].filter(Boolean).join('\n') }
        : {}),
      details: {
        ...step1.details,
        ...offerDetails,
        ...(filled(draft.eventName) ? { event_name: draft.eventName.trim() } : {}),
        ...(filled(draft.address) ? { address: draft.address.trim() } : {}),
        ...(!skipCuisine && filled(cuisineStyle) ? { cuisine_style: cuisineStyle } : {}),
        ...(!skipCuisine ? { counts: draft.counts } : {}),
        ...(!skipCuisine && filled(draft.format) ? { serving_format: draft.format } : {}),
        ...(filled(draft.staff) ? { staff: draft.staff } : {}),
        ...(filled(draft.warm) ? { warming: draft.warm } : {}),
        ...(filled(draft.fulfilment) ? { fulfilment: draft.fulfilment } : {}),
        ...(filled(draft.handoverTime) ? { handover_time: draft.handoverTime } : {}),
        ...(filled(draft.ware) ? { tableware: draft.ware } : {}),
        ...(filled(draft.plates) ? { plates: draft.plates } : {}),
        ...(filled(draft.cutlery) ? { cutlery: draft.cutlery } : {}),
        ...(filled(draft.glasses) ? { glasses: draft.glasses } : {}),
        ...(filled(draft.endDate) ? { end_date: draft.endDate } : {}),
        ...((draft.requestedDrinks ?? []).length || filled(draft.drinks) || drinksOnly ? { drinks: (draft.requestedDrinks ?? []).length || drinksOnly ? 'yes' : draft.drinks } : {}),
        ...(((draft.requestedDrinks ?? []).length || draft.drinks === 'yes' || drinksOnly) && filled(draft.drinkType) ? { drink_type: draft.drinkType } : {}),
        ...(filled(draft.drinkQuantity) ? { drink_quantity: draft.drinkQuantity } : {}),
        ...(filled(draft.halal) ? { halal: draft.halal } : {}),
        ...(filled(draft.vegan) ? { vegan: draft.vegan } : {}),
        ...(filled(draft.dietNotes) ? { diet_notes: draft.dietNotes } : {}),
      },
    };
  };

  useEffect(() => {
    if (error) scrollRef.current?.scrollTo({ y: 0, animated: true });
  }, [error]);

  const failureMessage = (failure: unknown, fallback: string) => {
    const messages = [...new Set(Object.values(fieldErrorsOf(failure)))];
    if (messages.length) return messages.join('\n');
    if (failure && typeof failure === 'object' && 'status' in failure && failure.status === 422 &&
        'message' in failure && typeof failure.message === 'string' && failure.message.trim()) {
      return failure.message.trim();
    }
    return fallback;
  };

  const guestMessage = t(b('Het aantal personen moet tussen 1 en 9999 liggen.', 'Guest count must be between 1 and 9999.'));
  const invalidGuests = !Number.isInteger(draft.guests) || draft.guests < 1 || draft.guests > 9999;

  const validateCuisine = () => {
    if (skipCuisine) return true;
    const missing = !filled(draft.cuisineRegion) || (requestCuisines.length > 0 && !filled(draft.cuisine));
    setShowCuisineErrors(missing);
    if (missing) {
      setStep(1);
      scrollRef.current?.scrollTo({ y: 0, animated: true });
    }
    return !missing;
  };

  const next = async () => {
    setError('');
    if (step === 0) {
      setGuestError(invalidGuests ? guestMessage : '');
      const missingName = !filled(draft.eventName);
      const missingDate = !isValidRequestDate(draft.date);
      const missingAddress = !filled(draft.address);
      const missingCity = !filled(draft.city);
      const missingPostcode = !filled(draft.postcode);
      const missingVenue = !filled(draft.venueType);
      const missingSetting = !filled(draft.setting);
      const missingOccasion = !filled(draft.occasion);
      setEventNameError(missingName ? t(b('Vul de evenementnaam in.', 'Enter the event name.')) : '');
      setDateError(missingDate ? t(b('Vul de datum van het evenement in.', 'Select an event date.')) : '');
      setAddressError(missingAddress ? t(b('Vul het adres van het evenement in.', 'Enter the event address.')) : '');
      setCityError(missingCity ? t(b('Vul de stad van het evenement in.', 'Enter the event city.')) : '');
      setPostcodeError(missingPostcode ? t(b('Vul de postcode van het evenement in.', 'Enter the event postcode.')) : '');
      setVenueError(missingVenue ? t(b('Kies de evenementlocatie.', 'Choose the event location.')) : '');
      setSettingError(missingSetting ? t(b('Kies binnen, buiten of beide.', 'Choose indoor, outdoor or both.')) : '');
      setOccasionError(missingOccasion ? t(b('Kies een gelegenheid.', 'Choose an occasion.')) : '');
      if (invalidGuests || missingName || missingDate || missingAddress || missingCity || missingPostcode || missingVenue || missingSetting || missingOccasion) {
        scrollRef.current?.scrollTo({ y: 0, animated: true });
        return;
      }
    }
    if (step === 1 && !validateCuisine()) return;
    if (step === 1 && !skipCuisine && draft.cuisine && requestCuisines.length && !requestCuisines.some((item) => item.value === draft.cuisine)) {
      setError(t(b('Deze keuken hoort niet bij de gekozen hoofdcategorie.', 'This cuisine does not belong to the selected main category.')));
      return;
    }
    if (step === 1 && providerOffer && draft.cuisine && providerOffer.cuisines.length && !providerOffer.cuisines.includes(draft.cuisine)) {
      setError(t(b('Deze cateraar biedt deze keuken niet aan.', 'This caterer does not offer this cuisine.')));
      return;
    }
    if (step === 1 && drinksOnly && !(draft.requestedDrinks ?? []).length) {
      setError(t(b('Kies minstens één drank.', 'Choose at least one drink.')));
      return;
    }
    if (step === 1 && providerOffer?.drinkOfferings.length && (draft.requestedDrinks ?? []).some((code) => !providerOffer.drinkOfferings.includes(code))) {
      setError(t(b('Deze cateraar biedt deze drank niet aan.', 'This caterer does not offer this drink.')));
      return;
    }
    if (step === 1 && providerOffer?.serviceOfferings.length && (draft.requestedServices ?? []).some((code) => !providerOffer.serviceOfferings.includes(code))) {
      setError(t(b('Deze cateraar biedt deze dienst niet aan.', 'This caterer does not offer this service.')));
      return;
    }
    if (step === 1 && providerOffer?.rentalItems.length && (draft.requestedRentals ?? []).some((code) => !providerOffer.rentalItems.includes(code))) {
      setError(t(b('Deze cateraar biedt dit verhuurartikel niet aan.', 'This caterer does not offer this rental item.')));
      return;
    }
    if (step === 2 && !filled(draft.fulfilment)) {
      setError(t(b('Kies ophalen, bezorgen of service op locatie.', 'Choose pickup, delivery or service on location.')));
      return;
    }
    if (step === 2 && providerOffer?.fulfilments.length && !providerOffer.fulfilments.includes(draft.fulfilment as 'pickup' | 'delivery' | 'onsite')) {
      setError(t(b('Deze cateraar biedt deze bezorgvorm niet aan.', 'This caterer does not offer this fulfilment option.')));
      return;
    }
    if (step === 2 && (!filled(draft.staff || (skipStaff ? 'no' : '')) || !filled(draft.warm || (skipWarm ? 'no' : '')))) {
      setError(t(b('Kies bediening en warmhoudbakken.', 'Choose staffed service and warming trays.')));
      return;
    }
    if (!API_ENABLED || !session.signedIn || session.mode !== 'customer') {
      setError(t(b('Log in as a customer and connect to the API before continuing.', 'Log in as a customer and connect to the API before continuing.')));
      return;
    }
    const apiStep = step + 1;
    if (editing) {
      setStep(Math.min(steps.length - 1, apiStep));
      return;
    }
    try {
      const reply = await saveRequestDraft(requestBody(apiStep)).unwrap();
      const nextDraftId = reply.draft_id ?? (reply.draft && typeof reply.draft === 'object' ? (reply.draft as ApiRecord).draft_id ?? (reply.draft as ApiRecord).id : null);
      if (nextDraftId != null && (typeof nextDraftId === 'string' || typeof nextDraftId === 'number')) setDraftId(nextDraftId);
      const completed = typeof reply.step_completed === 'number' ? reply.step_completed : null;
      if (completed === apiStep) {
        setStep(Math.min(steps.length - 1, apiStep));
        return;
      }
      const nextStep = typeof reply.next_step === 'number' ? reply.next_step : null;
      if (nextStep != null && nextStep >= 1 && nextStep <= steps.length) setStep(nextStep - 1);
      setError(t(b('Deze stap is nog niet afgerond.', 'This step is not complete yet.')));
    } catch (failure) {
      const fields = fieldErrorsOf(failure);
      if (step === 0) {
        if (fields.event_name || fields.event_type || fields['details.event_name']) setEventNameError(fields.event_name || fields['details.event_name'] || fields.event_type);
        if (fields.guest_count) setGuestError(fields.guest_count);
        if (fields.event_date) setDateError(fields.event_date);
        if (fields.address || fields['details.address']) setAddressError(fields.address || fields['details.address']);
        if (fields.city) setCityError(fields.city);
        if (fields.postcode) setPostcodeError(fields.postcode);
        if (fields.venue_type || fields['details.venue_type']) setVenueError(fields.venue_type || fields['details.venue_type']);
        if (fields.indoor_outdoor) setSettingError(fields.indoor_outdoor);
        if (fields.occasion || fields['details.occasion']) setOccasionError(fields.occasion || fields['details.occasion']);
        if (Object.keys(fields).length) scrollRef.current?.scrollTo({ y: 0, animated: true });
      }
      const backendMessage = failure && typeof failure === 'object' && 'message' in failure && typeof failure.message === 'string' ? failure.message.trim() : '';
      setError(backendMessage);
    }
  };

  const back = () => {
    setError('');
    if (step === 0) {
      router.back();
      return;
    }
    setStep((current) => current - 1);
  };

  const onSubmit = async () => {
    setError('');
    if (invalidGuests || !filled(draft.eventName) || !isValidRequestDate(draft.date) || !filled(draft.address) || !filled(draft.city) || !filled(draft.postcode) || !filled(draft.venueType) || !filled(draft.setting) || !filled(draft.occasion)) {
      setStep(0);
      setGuestError(invalidGuests ? guestMessage : '');
      setEventNameError(!filled(draft.eventName) ? t(b('Vul de evenementnaam in.', 'Enter the event name.')) : '');
      setDateError(!isValidRequestDate(draft.date) ? t(b('Vul de datum van het evenement in.', 'Select an event date.')) : '');
      setAddressError(!filled(draft.address) ? t(b('Vul het adres van het evenement in.', 'Enter the event address.')) : '');
      setCityError(!filled(draft.city) ? t(b('Vul de stad van het evenement in.', 'Enter the event city.')) : '');
      setPostcodeError(!filled(draft.postcode) ? t(b('Vul de postcode van het evenement in.', 'Enter the event postcode.')) : '');
      setVenueError(!filled(draft.venueType) ? t(b('Kies de evenementlocatie.', 'Choose the event location.')) : '');
      setSettingError(!filled(draft.setting) ? t(b('Kies binnen, buiten of beide.', 'Choose indoor, outdoor or both.')) : '');
      setOccasionError(!filled(draft.occasion) ? t(b('Kies een gelegenheid.', 'Choose an occasion.')) : '');
      return;
    }
    if (!validateCuisine()) return;
    if (!draft.consent) {
      setError(t(b('Bevestig de gegevens voordat je verstuurt.', 'Confirm the details before you submit.')));
      return;
    }
    if (editing && params.requestId) {
      const { step: _step, draft_id: _draftId, ...fields } = requestBody(5) as Record<string, unknown>;
      try {
        await updateRequest({ ...fields, request_id: params.requestId }).unwrap();
        router.replace(`/customer/request/${params.requestId}` as never);
      } catch (failure) {
        setError(failureMessage(failure, t(b('De aanvraag kon niet worden bijgewerkt.', 'The request could not be updated.'))));
      }
      return;
    }
    if (API_ENABLED && session.signedIn && session.mode === 'customer') {
      if (draftId == null) {
        setError(t(b('Rond eerst de vorige stappen af.', 'Complete the earlier steps first.')));
        return;
      }
      try {
        const offer = requestBody(2) as Record<string, unknown>;
        const reply = await submitRequest({
          draft_id: draftId,
          consent: true,
          ...(Array.isArray(offer.cuisines) ? { cuisines: offer.cuisines } : {}),
          ...(offer.details ? { details: offer.details } : {}),
        }).unwrap();
        logRequestSubmitted();
        const requestId = String(reply.request_id ?? reply.id ?? '');
        if (!requestId) {
          router.replace('/customer/(tabs)/requests' as any);
          return;
        }
        router.replace(`/customer/request/${requestId}` as any);
        return;
      } catch (failure) {
        setError(failureMessage(failure, t(b('De aanvraag kon niet worden verstuurd. Probeer het opnieuw.', 'The request could not be submitted. Please try again.'))));
        return;
      }
    }
    setError(t(b('Log in as a customer and connect to the API before submitting.', 'Log in as a customer and connect to the API before submitting.')));
  };

  const vegetarianOnly = draft.vegetarian === 'full';

  if (params.providerId && !providerQuery.isLoading && (providerQuery.isError || !providerRecord || (flagTrue(providerRecord.profile_hidden) && !flagTrue(providerRecord.offers_while_hidden)))) {
    return (
      <Screen header={<Header title={t(b('Aanvraag', 'Request'))} back />}>
        <EmptyState
          icon="store"
          title={t(b('Cateraar niet beschikbaar', 'Caterer unavailable'))}
          body={t(b('Deze cateraar is niet beschikbaar voor een aanvraag.', 'This caterer is not available for a request.'))}
          action={t(b('Terug', 'Back'))}
          onAction={() => router.back()}
        />
      </Screen>
    );
  }

  return (
    <View style={styles.screen}>
    <Screen
      scrollRef={scrollRef}
      keyboardScrollExtra={step === 0 && addressFocused ? 280 : 0}
      liftFooter={false}
      loading={(editing && detailsQuery.isLoading) || Boolean(params.providerId && providerQuery.isLoading)}
      header={<Header title={editing ? t(b('Aanvraag bijwerken', 'Update request')) : t(b('Aanvraag', 'Request'))} subtitle={editing ? t(b('Controleer elke stap en sla je wijzigingen op.', 'Check each step, then save your changes.')) : provider?.name || (typeof providerRecord?.name === 'string' ? providerRecord.name : '') || (typeof providerRecord?.business_name === 'string' ? providerRecord.business_name : '') || params.providerName || t(b('Matching met passende aanbieders', 'Matching with suitable providers'))} back />}
      footer={
        <View style={styles.footerRow}>
          <Button label={t(b('Vorige', 'Back'))} variant="secondary" onPress={back} style={market.backAction} />
          {step < steps.length - 1 ? <Button label={t(b('Volgende', 'Next'))} loading={!editing && saveState.isLoading} onPress={() => void next()} style={styles.footerBtn} /> : <Button label={editing ? t(b('Aanvraag bijwerken', 'Update request')) : t(b('Aanvraag versturen', 'Submit request'))} loading={editing ? updateState.isLoading : submitState.isLoading} onPress={() => void onSubmit()} style={styles.footerBtn} />}
        </View>
      }>
      <ProgressSteps
        steps={steps}
        current={step}
        onPress={(index) => { if (editing || index < step) { setError(''); setStep(index); } }}
        title={stepTitles[step]}
        subtitle={stepSubtitles[step]}
      />
      {error ? <Notice tone="error" body={error} /> : null}

      {step === 0 ? (
        <Card>
          <Input label={t(b('Evenementnaam', 'Event name'))} required error={eventNameError} value={draft.eventName} onChangeText={(value) => { if (filled(value)) setEventNameError(''); patchDraft({ eventName: value }); }} placeholder={t(b('bijv. Verjaardag van Elise', 'e.g. Elise’s birthday'))} autoCapitalize="words" />
          <Input
            label={t(b('Aantal personen', 'Number of guests'))}
            required="dot"
            error={guestError}
            value={draft.guests ? String(draft.guests) : ''}
            onChangeText={(value) => {
              const digits = value.replace(/\D/g, '').slice(0, 4);
              if (Number(digits) > 0) setGuestError('');
              patchDraft({ guests: digits ? Math.min(9999, Number(digits)) : 0 });
            }}
            placeholder={t(b('bijv. 50', 'e.g. 50'))}
            keyboardType="number-pad"
            inputMode="numeric"
            maxLength={4}
            autoCapitalize="none"
            rightIcon="people"
          />
          <DateField
            label={t(b('Evenementdatum', 'Event date'))}
            value={draft.date}
            onChange={(value) => { setDateError(''); patchDraft({ date: value }); }}
            placeholder={t(b('Nog geen datum', 'No date selected'))}
            required
            error={dateError}
          />
          <View style={styles.addressField}>
            <AddressAutocomplete
              label={t(b('Adres', 'Address'))}
              required
              error={addressError}
              placeholder={t(b('Zoek een adres', 'Search for an address'))}
              language={lang}
              value={draft.address}
              onFocusChange={setAddressFocused}
              onChangeText={(address) => { if (filled(address)) setAddressError(''); patchDraft({ address, coordinates: undefined }); }}
              onSelect={({ street, houseNumber, city, postcode, coordinates }) => {
                setAddressError('');
                if (filled(city)) setCityError('');
                setPostcodeError('');
                patchDraft({ address: [street, houseNumber].filter(Boolean).join(' '), city, postcode, coordinates });
              }}
            />
          </View>
          <Input label={t(b('Stad', 'City'))} required error={cityError} value={draft.city} onChangeText={(value) => { if (filled(value)) setCityError(''); patchDraft({ city: value, coordinates: undefined }); }} autoCapitalize="words" />
          <Input label={t(b('Postcode', 'Postcode'))} value={draft.postcode} onChangeText={(value) => { if (filled(value)) setPostcodeError(''); patchDraft({ postcode: value, coordinates: undefined }); }} placeholder={t(b('bijv. 1012 AB', 'e.g. 1012 AB'))} autoCapitalize="characters" required error={postcodeError} />
          <View style={styles.choiceGroup}>
            <ChoiceButtons label={t(b('Evenementlocatie', 'Event location'))} required error={venueError} options={lists.venueTypes} value={draft.venueType} onChange={(value) => { if (value) setVenueError(''); patchDraft({ venueType: value as RequestDraft['venueType'] }); }} />
            <ChoiceButtons label={t(b('Binnen / buiten', 'Indoor / outdoor'))} required error={settingError} options={lists.settings} value={draft.setting} onChange={(value) => { if (value) setSettingError(''); patchDraft({ setting: value as RequestDraft['setting'] }); }} />
            <ChoiceButtons label={t(b('Gelegenheid', 'Occasion'))} required error={occasionError} options={lists.occasions} value={draft.occasion} onChange={(value) => { if (value) setOccasionError(''); patchDraft({ occasion: value }); }} />
          </View>
          {draft.venueType === 'venue' ? <Input label={t(b('Naam venue', 'Venue name'))} value={draft.venueName} onChangeText={(value) => patchDraft({ venueName: value })} autoCapitalize="words" /> : null}
        </Card>
      ) : null}

      {step === 1 ? (
        <>
          {skipCuisine ? (
            <Card>
              <Notice tone="info" body={t(b('Deze cateraar biedt geen eten aan. Alleen de diensten van deze cateraar kun je aanvragen.', 'This caterer does not offer food. You can only request the services this caterer offers.'))} />
            </Card>
          ) : (
            <Card>
              <ChipGroup
                title={t(b('Keuken', 'Cuisine'))}
                required
                error={showCuisineErrors && !filled(draft.cuisineRegion) ? t(b('Kies een hoofdcategorie.', 'Choose a main category.')) : undefined}
                hint={t(b('Hoofdcategorie', 'Main category'))}
                options={cuisineRegions.map((item) => ({ value: item.value, label: optionText(item.label, lang) }))}
                selected={draft.cuisineRegion ? [draft.cuisineRegion] : []}
                onToggle={(value) => {
                  const next = draft.cuisineRegion === value ? '' : value;
                  const children = cuisineRegions.find((item) => item.value === next)?.cuisines ?? [];
                  patchDraft({ cuisineRegion: next, cuisine: children.length === 1 ? children[0].value : '', cuisineStyle: '' });
                }}
              />
              {draft.cuisineRegion ? (
                <ChipGroup
                  title={t(b('Subcategorie', 'Subcategory'))}
                  required={requestCuisines.length > 0}
                  error={showCuisineErrors && requestCuisines.length > 0 && !filled(draft.cuisine) ? t(b('Kies één keuken.', 'Choose one cuisine.')) : undefined}
                  options={requestCuisines.map((item) => ({ value: item.value, label: optionText(item.label, lang) }))}
                  selected={draft.cuisine ? [draft.cuisine] : []}
                  onToggle={(value) => patchDraft({ cuisine: draft.cuisine === value ? '' : value, cuisineStyle: '' })}
                />
              ) : null}
            </Card>
          )}
          {showDrinks || showServices || showRentals ? (
            <Card>
              {showDrinks ? (
                <ChipGroup
                  title={t(b('Drank', 'Drinks'))}
                  required={drinksOnly}
                  hint={t(b('Meerdere keuzes mogelijk', 'Multiple choices allowed'))}
                  options={drinkOfferOptions.map((item) => ({ value: item.value, label: optionText(item.label, lang) }))}
                  selected={draft.requestedDrinks ?? []}
                  onToggle={(value) => {
                    const requestedDrinks = toggleValue(draft.requestedDrinks ?? [], value);
                    const types = drinkTypesFromOfferings(requestedDrinks);
                    patchDraft({
                      requestedDrinks,
                      drinks: requestedDrinks.length ? 'yes' : 'no',
                      ...(types?.length === 1 ? { drinkType: types[0] } : requestedDrinks.length ? { drinkType: 'both' } : {}),
                    });
                  }}
                />
              ) : null}
              {showServices ? (
                <ChipGroup
                  title={t(b('Diensten', 'Services'))}
                  hint={t(b('Meerdere keuzes mogelijk', 'Multiple choices allowed'))}
                  options={serviceOfferOptions.map((item) => ({ value: item.value, label: optionText(item.label, lang) }))}
                  selected={draft.requestedServices ?? []}
                  onToggle={(value) => patchDraft({ requestedServices: toggleValue(draft.requestedServices ?? [], value) })}
                />
              ) : null}
              {showRentals ? (
                <ChipGroup
                  title={t(b('Verhuur', 'Rental'))}
                  hint={t(b('Meerdere keuzes mogelijk', 'Multiple choices allowed'))}
                  options={rentalOfferOptions.map((item) => ({ value: item.value, label: optionText(item.label, lang) }))}
                  selected={draft.requestedRentals ?? []}
                  onToggle={(value) => patchDraft({ requestedRentals: toggleValue(draft.requestedRentals ?? [], value) })}
                />
              ) : null}
            </Card>
          ) : null}
          {skipCuisine ? null : (
            <>
              <Card>
                <ChipGroup
                  title={t(b('Vegetarisch', 'Vegetarian'))}
                  options={lists.vegetarians.map((item) => ({ value: item.value, label: optionText(item.label, lang) }))}
                  selected={draft.vegetarian ? [draft.vegetarian] : []}
                  onToggle={(value) => {
                    const vegetarian = (draft.vegetarian === value ? '' : value) as RequestDraft['vegetarian'];
                    if (vegetarian === 'full') {
                      const counts = { ...draft.counts };
                      for (const field of lists.counts) {
                        if (field.animal) counts[field.key] = 0;
                      }
                      patchDraft({ vegetarian, counts });
                    } else {
                      patchDraft({ vegetarian });
                    }
                  }}
                />
              </Card>
              <Card style={styles.countsCard}>
                <SectionTitle
                  title={t(b('Gerechten per categorie', 'Dishes per category'))}
                  subtitle={vegetarianOnly
                    ? t(b('Bij een volledig vegetarisch menu zijn niet-vegetarische gerechten uitgeschakeld.', 'Non-vegetarian dishes are disabled for a fully vegetarian menu.'))
                    : t(b('Kies het aantal gerechten per categorie.', 'Choose how many dishes you want in each category.'))}
                />
                {lists.counts.map((field) => {
                  const tooltip = countTooltipText(field.tooltip, lang);
                  return (
                    <Stepper
                      key={field.key}
                      label={optionText(field.label, lang)}
                      disabled={vegetarianOnly && field.animal}
                      value={draft.counts[field.key] ?? 0}
                      onChange={(value) => patchCount(field.key, value)}
                      min={0}
                      max={50}
                      onLabelPress={tooltip ? (anchor) => {
                        anchor.measureInWindow((x, y, width, height) => {
                          setDishTip({ body: tooltip, anchor: { x, y, width, height } });
                        });
                      } : undefined}
                    />
                  );
                })}
              </Card>
            </>
          )}
        </>
      ) : null}

      {step === 2 ? (
        <>
          <Card style={styles.deliveryCard}>
            <Choice
              label={t(b('Bezorging en service', 'Delivery & Services'))}
              options={fulfilmentOptions}
              value={draft.fulfilment}
              onChange={(value) => {
                const fulfilment = value as Fulfilment;
                if (fulfilment === 'pickup') {
                  patchDraft({
                    fulfilment,
                    staff: skipStaff ? 'no' : '' as RequestDraft['staff'],
                    warm: skipWarm ? 'no' : '' as RequestDraft['warm'],
                    plates: '' as RequestDraft['plates'],
                    cutlery: '' as RequestDraft['cutlery'],
                    glasses: '' as RequestDraft['glasses'],
                  });
                  return;
                }
                if (fulfilment === 'delivery') {
                  patchDraft({ fulfilment, staff: skipStaff ? 'no' : '' as RequestDraft['staff'], warm: skipWarm ? 'no' : '' as RequestDraft['warm'], plates: 'no', cutlery: 'no', glasses: 'no' });
                  return;
                }
                patchDraft({ fulfilment: 'onsite', staff: skipStaff ? 'no' : 'yes', warm: skipWarm ? 'no' : 'yes', plates: 'no', cutlery: 'no', glasses: 'no', start: draft.start || '19:00', end: draft.end || '22:00' });
              }}
            />
          </Card>
          {skipCuisine ? null : (
          <Card>
            <Choice label={t(b('Serveervorm', 'Serving format'))} options={lists.formats} value={draft.format} onChange={(value) => patchDraft({ format: value as RequestDraft['format'] })} />
          </Card>
          )}
          {skipStaff && skipWarm ? null : (
          <Card>
            {skipStaff ? null : (
            <Choice
              label={t(b('Bediening', 'Staffed service'))}
              options={lists.yesNo}
              value={draft.staff}
              onChange={(value) => patchDraft({
                staff: value as RequestDraft['staff'],
                ...(value === 'yes' ? { start: draft.start || '19:00', end: draft.end || '22:00' } : {}),
              })}
            />
            )}
            {skipWarm ? null : <Choice label={t(b('Warmhoudbakken gewenst', 'Warming trays requested'))} options={lists.yesNo} value={draft.warm} onChange={(value) => patchDraft({ warm: value as RequestDraft['warm'] })} hint={t(b('Ook mogelijk met bediening.', 'Also possible with staff.'))} />}
          </Card>
          )}
          {draft.staff === 'yes' ? (
            <Card>
              <TimeField label={t(b('Starttijd catering', 'Catering start time'))} value={draft.start || '19:00'} onChange={(value) => patchDraft({ start: value })} placeholder="19:00" />
              <TimeField label={t(b('Eindtijd catering', 'Catering end time'))} value={draft.end || '22:00'} onChange={(value) => patchDraft({ end: value })} placeholder="22:00" />
            </Card>
          ) : (
            <Card>
              <TimeField label={t(b('Bezorg- / ophaaltijd', 'Delivery / pickup time'))} value={draft.handoverTime} onChange={(value) => patchDraft({ handoverTime: value })} />
            </Card>
          )}
          {skipTableware ? null : (
          <Card>
            <Choice label={t(b('Servies', 'Tableware'))} options={wareOptions} value={draft.ware} onChange={(value) => patchDraft({ ware: value as RequestDraft['ware'] })} />
            {draft.ware !== 'own' ? (
              <>
                <Choice label={t(b('Borden gewenst', 'Plates requested'))} options={lists.yesNo} value={draft.plates} onChange={(value) => patchDraft({ plates: value as RequestDraft['plates'] })} />
                <Choice label={t(b('Bestek gewenst', 'Cutlery requested'))} options={lists.yesNo} value={draft.cutlery} onChange={(value) => patchDraft({ cutlery: value as RequestDraft['cutlery'] })} />
                <Choice label={t(b('Glazen gewenst', 'Glasses requested'))} options={lists.yesNo} value={draft.glasses} onChange={(value) => patchDraft({ glasses: value as RequestDraft['glasses'] })} />
              </>
            ) : null}
          </Card>
          )}
          {draft.staff === 'yes' ? (
            <Card>
              <SectionTitle title={t(b('Werkzaamheden', 'Tasks'))} />
              {taskOptions.map((task) => (
                <Choice key={task.key} label={optionText(task.label, lang)} options={lists.yesNo} value={draft.tasks[task.key]} onChange={(value) => patchTask(task.key, value as 'no' | 'yes')} />
              ))}
            </Card>
          ) : null}
        </>
      ) : null}

      {step === 3 ? (
        <>
          {editing && ((draft.requestedDrinks ?? []).length || draft.drinks === 'yes' || drinksOnly) ? (
          <Card>
            <Input label={t(b('Drankhoeveelheid / pakketwens', 'Drink quantity / package'))} value={draft.drinkQuantity} onChangeText={(value) => patchDraft({ drinkQuantity: value })} />
          </Card>
          ) : null}
          {skipCuisine ? null : (
          <Card>
            <Choice label={t(b('Halal vereist', 'Halal required'))} options={lists.yesNo} value={draft.halal} onChange={(value) => patchDraft({ halal: value as RequestDraft['halal'] })} />
            <Choice label={t(b('Veganistische opties vereist', 'Vegan options required'))} options={lists.yesNo} value={draft.vegan} onChange={(value) => patchDraft({ vegan: value as RequestDraft['vegan'] })} />
            <Input label={t(b('Allergieën en kruisbesmettingseisen', 'Allergies and cross-contact requirements'))} value={draft.allergies} onChangeText={(value) => patchDraft({ allergies: value })} multiline />
            <Input label={t(b('Verboden ingrediënten / eiwitten', 'Forbidden ingredients / proteins'))} value={draft.forbidden} onChangeText={(value) => patchDraft({ forbidden: value })} multiline />
            {editing ? <Input label={t(b('Overige dieetwensen', 'Other dietary needs'))} value={draft.dietNotes} onChangeText={(value) => patchDraft({ dietNotes: value })} multiline /> : null}
          </Card>
          )}
          <Card>
            <Input label={t(b('Budget totaal (€ incl. btw), 0 = onbekend', 'Total budget (€ incl. VAT), 0 = unknown'))} value={draft.budget ? String(draft.budget) : ''} onChangeText={(value) => patchDraft({ budget: Number(value.replace(/[^0-9.]/g, '')) || 0 })} keyboardType="numeric" />
            <Input label={t(b('Opmerkingen / persoonlijke wensen', 'Comments / personal wishes'))} value={draft.comments} onChangeText={(value) => patchDraft({ comments: value })} multiline hint={t(b('Vermeld hier gerechten, drankhoeveelheden of andere dieetwensen.', 'Include specific dishes, drink quantities or other dietary needs.'))} />
          </Card>
        </>
      ) : null}

      {step === 4 ? (
        <>
          <RequestSummary request={draft} hideFood={skipCuisine} />
          <Card>
            <PressableRow checked={draft.consent} onPress={() => patchDraft({ consent: !draft.consent })} label={t(b('Ik bevestig de gegevens en begrijp dat dit een indicatie is, geen boeking.', 'I confirm the details and understand this is an indication, not a booking.'))} />
          </Card>
        </>
      ) : null}
    </Screen>
    <DishCountTooltip
      key={dishTip ? `${dishTip.anchor.y}:${dishTip.body}` : 'closed'}
      visible={Boolean(dishTip)}
      body={dishTip?.body ?? ''}
      anchor={dishTip?.anchor ?? null}
      onClose={() => setDishTip(null)}
    />
    </View>
  );
}

const OCCASION_CODES = new Set(['birthday', 'wedding', 'business', 'commercial', 'other']);

function recordText(record: ApiRecord, ...keys: string[]) {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === 'string' || typeof value === 'number') return String(value);
  }
  return '';
}

function yesNo(value: unknown): 'yes' | 'no' {
  return value === 'yes' ? 'yes' : 'no';
}

function draftPatchFromRequest(record: ApiRecord): Partial<RequestDraft> {
  const details = record.details && typeof record.details === 'object' && !Array.isArray(record.details) ? record.details as ApiRecord : {};
  const cuisines = Array.isArray(record.cuisines) ? record.cuisines.map(String) : [];
  const dietary = Array.isArray(record.dietary) ? record.dietary.map(String) : [];
  const services = Array.isArray(record.services) ? record.services.map(String) : [];
  const eventType = recordText(record, 'event_type');
  const occasion = recordText(details, 'occasion') || (OCCASION_CODES.has(eventType) ? eventType : '');
  const vegetarianRaw = dietary.find((item) => item.startsWith('vegetarian:'))?.split(':')[1] ?? '';
  const description = recordText(record, 'description');
  const lines = description.split('\n').filter(Boolean);
  const allergies = lines.find((line) => line.startsWith('Allergies:'))?.replace(/^Allergies:\s*/, '') ?? '';
  const forbidden = lines.find((line) => line.startsWith('Avoid:'))?.replace(/^Avoid:\s*/, '') ?? '';
  const comments = lines.filter((line) => !line.startsWith('Allergies:') && !line.startsWith('Avoid:')).join('\n');
  const counts = emptyCounts();
  const countsRaw = details.counts && typeof details.counts === 'object' ? details.counts as Record<string, unknown> : {};
  (Object.keys(counts) as (keyof DishCounts)[]).forEach((key) => {
    const value = Number(countsRaw[key]);
    if (Number.isFinite(value)) counts[key] = value;
  });
  const tasks: RequestDraft['tasks'] = { decorate: 'no', buffet: 'no', serve: 'no', bar: 'no', wash: 'no', clean: 'no' };
  (Object.keys(tasks) as (keyof RequestDraft['tasks'])[]).forEach((key) => {
    if (services.includes(key)) tasks[key] = 'yes';
  });
  const cents = Number(record.budget_total_cents);
  const setting = recordText(record, 'indoor_outdoor');
  const format = recordText(details, 'serving_format');
  const tableware = recordText(details, 'tableware');
  const drinkType = recordText(details, 'drink_type');
  const listFrom = (value: unknown) => Array.isArray(value) ? value.map(String).filter(Boolean) : typeof value === 'string' && value.trim() ? value.split(',').map((item) => item.trim()).filter(Boolean) : [];
  const requestedDrinks = listFrom(details.drink_offerings ?? record.drink_offerings);
  const requestedServices = listFrom(details.service_offerings ?? record.service_offerings);
  const requestedRentals = listFrom(details.rental_items ?? record.rental_items);
  const venueType = recordText(details, 'venue_type');
  return {
    eventName: recordText(record, 'event_name') || recordText(details, 'event_name') || (occasion && eventType === occasion ? '' : eventType),
    occasion,
    guests: Number(record.guest_count) || 0,
    date: recordText(record, 'event_date'),
    coordinates: addressCoordinates(record.lat, record.lng) ?? addressCoordinates(details.lat, details.lng),
    address: recordText(details, 'address') || recordText(record, 'address'),
    city: recordText(record, 'city'),
    postcode: recordText(record, 'postcode'),
    venueName: recordText(record, 'location'),
    venueType: venueType === 'venue' || recordText(record, 'location') ? 'venue' : venueType === 'home' ? 'home' : '',
    setting: setting === 'indoor' || setting === 'outdoor' || setting === 'both' ? setting : '',
    comments,
    allergies,
    forbidden,
    cuisine: cuisines[0] ?? '',
    cuisineRegion: recordText(details, 'cuisine_region'),
    cuisineStyle: recordText(details, 'cuisine_style') || cuisines[0]?.replace(/^surinamese_/, '') || cuisines[1] || '',
    vegetarian: vegetarianRaw === 'full' || vegetarianRaw === 'mixed' || vegetarianRaw === 'no' ? vegetarianRaw : 'no',
    format: format === 'plated' || format === 'bites' ? format : 'buffet',
    counts,
    staff: yesNo(details.staff),
    warm: yesNo(details.warming),
    fulfilment: recordText(details, 'fulfilment') === 'pickup' || recordText(details, 'fulfilment') === 'onsite' ? recordText(details, 'fulfilment') as RequestDraft['fulfilment'] : 'delivery',
    handoverTime: recordText(details, 'handover_time'),
    ware: tableware === 'real' || tableware === 'plastic' ? tableware : 'own',
    plates: yesNo(details.plates),
    cutlery: yesNo(details.cutlery),
    glasses: yesNo(details.glasses),
    start: recordText(record, 'start_time') || '19:00',
    end: recordText(record, 'end_time') || '22:00',
    endDate: recordText(details, 'end_date'),
    tasks,
    drinks: requestedDrinks.length || details.drinks === 'yes' ? 'yes' : yesNo(details.drinks),
    drinkType: drinkType === 'alcohol' || drinkType === 'both' ? drinkType : 'soft',
    drinkQuantity: recordText(details, 'drink_quantity'),
    requestedDrinks,
    requestedServices,
    requestedRentals,
    halal: details.halal === 'yes' || dietary.includes('halal') ? 'yes' : 'no',
    vegan: details.vegan === 'yes' || dietary.includes('vegan') ? 'yes' : 'no',
    dietNotes: recordText(details, 'diet_notes'),
    budget: Number.isFinite(cents) ? cents / 100 : 0,
    providerId: recordText(record, 'provider_id') || undefined,
    consent: false,
  };
}

function PressableRow({ checked, onPress, label }: { checked: boolean; onPress: () => void; label: string }) {
  const type = useType();
  return (
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked }} onPress={onPress} style={[styles.consentRow, { backgroundColor: checked ? palette.accentSoft : palette.well }]}>
      <View style={[styles.checkbox, checked && styles.checkboxOn]}>{checked ? <Text style={[styles.checkmark, { fontSize: type.body, lineHeight: leading(type.body, 3) }]}>✓</Text> : null}</View>
      <Text style={[styles.consentText, { fontSize: type.secondary, lineHeight: leading(type.secondary, 6) }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  deliveryCard: { borderColor: palette.accentMid, borderWidth: 2 },
  screen: { flex: 1 },
  addressField: { zIndex: 10, elevation: 10 },
  footerRow: { flexDirection: 'row', gap: 10 },
  footerBtn: { flex: 1 },
  countsCard: { paddingVertical: 10 },
  choiceGroup: { gap: spacing.sm },
  choiceWrap: { gap: spacing.xs },
  choiceLabel: { fontWeight: '700', color: palette.ink },
  required: { color: palette.danger, fontWeight: '800' },
  fieldError: { color: palette.danger, fontWeight: '600' },
  choiceRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  choiceGridItem: { flexBasis: '47%' },
  choiceBtn: {
    flexGrow: 1,
    flexBasis: 0,
    minHeight: 44,
    borderRadius: radius.full,
    paddingHorizontal: 8,
    paddingVertical: 4,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: palette.surface,
    borderWidth: 1.5,
    borderColor: palette.line,
  },
  choiceBtnOn: { backgroundColor: palette.accentSoft, borderColor: palette.accent },
  choiceBtnPressed: { backgroundColor: palette.well, borderColor: palette.accentMid },
  choiceBtnText: { color: palette.inkSecondary, fontWeight: '600', textAlign: 'center' },
  choiceBtnTextOn: { color: palette.accentDark, fontWeight: '700' },
  chipGroup: { gap: 8 },
  chipHint: { color: palette.muted, fontWeight: '600' },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  filterChip: {
    minHeight: 30,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: palette.line,
    backgroundColor: palette.surfaceRaised,
    justifyContent: 'center',
  },
  filterChipOn: { backgroundColor: palette.accentSoft, borderColor: palette.accent },
  filterChipText: { color: palette.inkSecondary, fontWeight: '600' },
  filterChipTextOn: { color: palette.accentDark, fontWeight: '700' },
  consentRow: { padding: 12, borderRadius: 16, flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  checkbox: { width: 24, height: 24, borderRadius: 7, borderWidth: 1.5, borderColor: palette.line, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.surface },
  checkboxOn: { backgroundColor: palette.accent, borderColor: palette.accent },
  checkmark: { color: '#fff', fontWeight: '800' },
  consentText: { flex: 1, color: palette.ink },
});
