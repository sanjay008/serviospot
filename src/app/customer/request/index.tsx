import { market } from '@/components/MarketDesign';
import * as Location from 'expo-location';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Keyboard, Pressable, type ScrollView, StyleSheet, Text, View } from 'react-native';

import { logRequestSubmitted } from '@/analytics';
import { API_ENABLED, useGetProviderDetailsQuery, useGetRequestDetailsQuery, useSaveRequestDraftMutation, useSubmitRequestMutation, useUpdateRequestMutation } from '@/api';
import { fieldErrorsOf } from '@/api/fieldErrors';
import { recordOf } from '@/api/mappers';
import type { ApiRecord } from '@/api/types';
import { canUpdateRequest } from '@/components/RequestBrief';
import { Button } from '@/flow2/components/Button';
import { Card } from '@/flow2/components/Card';
import { addressCoordinates, mergePlaceAddress, reverseGeocodeCoordinates, streetAddressLine, type PlaceAddress } from '@/flow2/data/googlePlaces';
import { AddressAutocomplete } from '@/flow2/components/AddressAutocomplete';
import { EmptyState } from '@/flow2/components/EmptyState';
import { DateField } from '@/flow2/components/DateField';
import { DishCountField } from '@/flow2/components/DishCountField';
import { DishCountTooltip, type TooltipAnchor } from '@/flow2/components/DishCountTooltip';
import { Header } from '@/flow2/components/Header';
import { Input } from '@/flow2/components/Input';
import { Notice } from '@/flow2/components/Notice';
import { ProgressSteps } from '@/flow2/components/ProgressSteps';
import { RequestSummary } from '@/flow2/components/RequestSummary';
import { Screen } from '@/flow2/components/Screen';
import { SectionTitle } from '@/flow2/components/SectionTitle';
import { TimeField } from '@/flow2/components/TimeField';
import { palette, radius, spacing } from '@/flow2/constants/theme';
import { countTooltipText, useAppOptions } from '@/flow2/data/appOptions';
import { clampDishCounts, dishCountLimitsOf, dishCountMax } from '@/flow2/data/dishCountLimits';
import { drinkTypesFromOfferings, filterByValues, filterCuisineRegions, offeredChoices, providerOfferOf, tasksForOffer, wareForOffer } from '@/flow2/data/providerOffer';
import { FILTER_COPY, toggleValue } from '@/flow2/data/homeFilters';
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
  required,
  error,
}: {
  label: string;
  options: Option[];
  value: string;
  onChange: (value: string) => void;
  hint?: string;
  required?: boolean;
  error?: string;
}) {
  return (
    <ChoiceButtons
      label={label}
      options={options}
      value={value}
      onChange={onChange}
      hint={hint}
      required={required}
      error={error}
    />
  );
}

function yesNoRank(value: string) {
  if (value === 'yes') return 0;
  if (value === 'no') return 1;
  return 2;
}

function ChoiceRadio({
  label,
  options,
  value,
  onChange,
  hint,
  required,
  error,
}: {
  label: string;
  options: Option[];
  value: string;
  onChange: (value: string) => void;
  hint?: string;
  required?: boolean;
  error?: string;
}) {
  const { lang } = useApp();
  const type = useType();
  const ordered = [...options].sort((left, right) => yesNoRank(left.value) - yesNoRank(right.value));
  return (
    <View style={styles.radioBlock}>
      <View style={styles.radioLine}>
        <Text style={[styles.radioLabel, { fontSize: type.label, lineHeight: leading(type.label, 4) }]}>
          {label}
          {required ? <Text style={styles.required}> *</Text> : null}
        </Text>
        <View style={styles.radioRow}>
          {ordered.map((option) => {
            const selected = value === option.value;
            return (
              <Pressable
                key={option.value}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                onPress={() => onChange(option.value)}
                style={styles.radioOption}>
                <View style={[styles.radio, selected && styles.radioOn]}>
                  {selected ? <View style={styles.radioDot} /> : null}
                </View>
                <Text style={[styles.radioText, { fontSize: type.secondary, lineHeight: leading(type.secondary, 4) }, selected && styles.radioTextOn]}>
                  {optionText(option.label, lang)}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>
      {error ? <Text accessibilityRole="alert" style={[styles.fieldError, { fontSize: type.caption, lineHeight: leading(type.caption, 4) }]}>{error}</Text> : hint ? <Text style={[styles.chipHint, { fontSize: type.caption, lineHeight: leading(type.caption, 3) }]}>{hint}</Text> : null}
    </View>
  );
}

function ChoiceButtons({
  label,
  options,
  value,
  onChange,
  hint,
  required,
  error,
}: {
  label: string;
  options: Option[];
  value: string;
  onChange: (value: string) => void;
  hint?: string;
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
        onPress={() => onChange(option.value)}
        style={({ pressed }) => [
          styles.choiceBtn,
          options.length !== 2 && styles.choiceGridItem,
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
      {error ? <Text accessibilityRole="alert" style={[styles.fieldError, { fontSize: type.caption, lineHeight: leading(type.caption, 4) }]}>{error}</Text> : hint ? <Text style={[styles.chipHint, { fontSize: type.caption, lineHeight: leading(type.caption, 3) }]}>{hint}</Text> : null}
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
  const [locating, setLocating] = useState(false);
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
  const dishCountLimits = useMemo(
    () => (params.providerId && providerRecord ? dishCountLimitsOf(providerRecord) : null),
    [params.providerId, providerRecord],
  );
  const requestCounts = clampDishCounts(draft.counts, dishCountLimits);
  const cuisineRegions = filterCuisineRegions(lists.cuisineRegions, providerOffer);
  const skipCuisine = Boolean(providerOffer && !providerOffer.offersFood);
  const skipTableware = Boolean(params.providerId) ? !providerOffer || !providerOffer.offersTableware : Boolean(providerOffer && !providerOffer.offersTableware);
  const drinksOnly = Boolean(providerOffer && providerOffer.offersDrinks && !providerOffer.offersFood);
  const requestCuisineRegion = cuisineRegions.find((region) => region.value === draft.cuisineRegion);
  const requestCuisines = requestCuisineRegion?.cuisines ?? [];
  const cuisineSelected = !skipCuisine && Boolean(draft.cuisine.trim() || (draft.cuisineRegion.trim() && requestCuisines.length === 0));
  const skipFood = skipCuisine || !cuisineSelected;
  const rentalSelected = (draft.requestedRentals ?? []).length > 0;
  const skipLogistics = !cuisineSelected && !rentalSelected;
  const logisticsStep = skipLogistics ? 3 : 2;
  const onsiteCatering = draft.fulfilment === 'onsite';
  const drinkOfferOptions = offeredChoices(lists.drinkOfferings, providerOffer?.drinkOfferings, Boolean(providerOffer));
  const serviceOfferOptions = offeredChoices(lists.serviceOfferings, providerOffer?.serviceOfferings, Boolean(providerOffer));
  const rentalOfferOptions = offeredChoices(lists.rentalItems, providerOffer?.rentalItems, Boolean(providerOffer));
  const showDrinks = !providerOffer || providerOffer.offersDrinks;
  const showServices = !providerOffer || providerOffer.serviceOfferings.length > 0 || providerOffer.offersStaff;
  const showRentals = !providerOffer || providerOffer.rentalItems.length > 0;
  const fulfilmentOptions = filterByValues(lists.fulfilments, providerOffer?.fulfilments.length ? providerOffer.fulfilments : null).map((item) => (
    item.value === 'onsite' ? { ...item, label: b('Catering', 'Catering') } : item
  ));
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

  const steps = skipLogistics
    ? [t(b('Event', 'Event')), t(b('Diensten', 'Services')), t(b('Extras', 'Extras')), t(b('Review', 'Review'))]
    : [t(b('Event', 'Event')), t(b('Diensten', 'Services')), t(b('Staff', 'Staff')), t(b('Extras', 'Extras')), t(b('Review', 'Review'))];
  const stepTitles = [
    t(b('Evenement', 'Event details')),
    t(b('Diensten', 'Services')),
    t(b('Bediening & logistiek', 'Staff & logistics')),
    t(b('Extra wensen', 'Extra wishes')),
    t(b('Controleren', 'Review & submit')),
  ];
  const stepSubtitles = [
    t(b('Vertel waar en wanneer het evenement plaatsvindt.', 'Tell us where and when the event takes place.')),
    '',
    t(b('Kies ophalen, bezorgen of catering en de bijbehorende tijd.', 'Choose pickup, delivery or catering and the matching time.')),
    skipLogistics
      ? t(b('Kies bezorging, tijden, budget en opmerkingen.', 'Choose delivery, timing, budget and comments.'))
      : skipFood ? t(b('Drank, budget en opmerkingen.', 'Drinks, budget and comments.')) : t(b('Gerechten, dieetwensen en budget.', 'Dishes, dietary needs and budget.')),
    t(b('Controleer alles voordat je verstuurt.', 'Check everything before you send.')),
  ];
  const progressIndex = skipLogistics && step >= 3 ? step - 1 : step;

  const filled = (value: string) => value.trim() !== '';
  const formatPostcode = (value: string) => {
    const clean = value.replace(/\s+/g, '').toUpperCase();
    return /^\d{4}[A-Z]{2}$/.test(clean) ? `${clean.slice(0, 4)} ${clean.slice(4)}` : value.trim().toUpperCase();
  };
  const locateAddress = async () => {
    if (locating) return;
    setLocating(true);
    setAddressError('');
    Keyboard.dismiss();
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== 'granted') {
        setAddressError(t(FILTER_COPY.gpsDenied));
        return;
      }
      const servicesOn = await Location.hasServicesEnabledAsync();
      if (!servicesOn) {
        setAddressError(t(b('Zet locatie aan om het huidige adres te gebruiken.', 'Turn on location to use the current address.')));
        return;
      }
      let position: Location.LocationObject | null = null;
      try {
        position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      } catch {
        position = await Location.getLastKnownPositionAsync() ?? await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      }
      if (!position) {
        setAddressError(t(b('Adres kon niet via GPS worden bepaald.', 'Could not detect the address from GPS.')));
        return;
      }
      const latitude = position.coords.latitude;
      const longitude = position.coords.longitude;
      const coordinates = addressCoordinates(latitude, longitude);
      let google: PlaceAddress | null = null;
      try {
        google = await reverseGeocodeCoordinates(latitude, longitude, lang);
      } catch {
        google = null;
      }
      let device: PlaceAddress | null = null;
      try {
        const places = await Location.reverseGeocodeAsync({ latitude, longitude });
        const place = places[0];
        if (place) {
          device = {
            street: place.street || (place.name && place.name !== place.city ? place.name : '') || '',
            houseNumber: place.streetNumber || '',
            city: place.city || place.district || place.subregion || place.region || '',
            postcode: place.postalCode || '',
            formattedAddress: place.formattedAddress || undefined,
            coordinates,
          };
        }
      } catch {
        device = null;
      }
      const located = mergePlaceAddress(google, device);
      const address = located ? streetAddressLine(located) : '';
      const city = located?.city?.trim() ?? '';
      const nextPostcode = located?.postcode ? formatPostcode(located.postcode) : '';
      patchDraft({
        ...(address ? { address } : {}),
        ...(city ? { city } : {}),
        ...(nextPostcode ? { postcode: nextPostcode } : {}),
        ...(coordinates ? { coordinates } : {}),
      });
      if (address) setAddressError('');
      if (city) setCityError('');
      if (nextPostcode) setPostcodeError('');
      if (!address || !city || !nextPostcode) {
        setAddressError(t(b('Adres kon niet via GPS worden bepaald.', 'Could not detect the address from GPS.')));
      }
    } catch {
      setAddressError(t(b('Adres kon niet via GPS worden bepaald.', 'Could not detect the address from GPS.')));
    } finally {
      setLocating(false);
    }
  };
  const requestBody = (apiStep: number) => {
    const services = draft.fulfilment === 'onsite' ? Object.entries(draft.tasks).filter(([, value]) => value === 'yes').map(([key]) => key) : [];
    const cuisines = skipFood ? [] : [draft.cuisine || (requestCuisines.length ? '' : draft.cuisineRegion)].filter(filled).slice(0, 1);
    const cuisineStyle = draft.cuisine.startsWith('surinamese_')
      ? draft.cuisine.slice('surinamese_'.length)
      : draft.cuisineRegion === 'surinamese' && draft.cuisine === 'surinamese'
        ? draft.cuisineStyle
        : '';
    const dietary = skipFood ? [] : [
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
    const foodExtras = !skipFood && cuisines.length > 0;
    const offerDetails = {
      ...(foodExtras && filled(draft.cuisineRegion) ? { cuisine_region: draft.cuisineRegion } : { cuisine_region: '' }),
      drink_offerings: draft.requestedDrinks ?? [],
      service_offerings: draft.requestedServices ?? [],
      rental_items: draft.requestedRentals ?? [],
    };
    const foodDetails = foodExtras ? {
      ...(filled(cuisineStyle) ? { cuisine_style: cuisineStyle } : {}),
      counts: requestCounts,
      ...(filled(draft.format) ? { serving_format: draft.format } : {}),
      ...(filled(draft.vegetarian) ? { vegetarian: draft.vegetarian } : {}),
      ...(filled(draft.halal) ? { halal: draft.halal } : {}),
      ...(filled(draft.vegan) ? { vegan: draft.vegan } : {}),
      ...(filled(draft.dietNotes) ? { diet_notes: draft.dietNotes } : {}),
      ...(filled(draft.allergies) ? { allergies: draft.allergies } : {}),
      ...(filled(draft.forbidden) ? { forbidden_ingredients: draft.forbidden } : {}),
    } : {};
    if (apiStep === 2) {
      return {
        step: 2,
        ...(draftId != null ? { draft_id: draftId } : {}),
        cuisines,
        details: {
          ...offerDetails,
          ...(foodExtras && filled(cuisineStyle) ? { cuisine_style: cuisineStyle } : {}),
          ...(foodExtras ? { counts: requestCounts } : {}),
          ...(foodExtras && filled(draft.format) ? { serving_format: draft.format } : {}),
        },
      };
    }
    const description = [
      draft.comments,
      foodExtras && draft.allergies ? `Allergies: ${draft.allergies}` : '',
      foodExtras && draft.forbidden ? `Avoid: ${draft.forbidden}` : '',
    ].filter(Boolean).join('\n');
    return {
      step: apiStep,
      ...(draftId != null ? { draft_id: draftId } : {}),
      ...step1,
      ...(onsiteCatering && filled(draft.start) ? { start_time: draft.start } : {}),
      ...(onsiteCatering && filled(draft.end) ? { end_time: draft.end } : {}),
      ...draft.coordinates,
      ...(draft.venueType === 'venue' && filled(draft.venueName) ? { location: draft.venueName } : {}),
      cuisines,
      ...(dietary.length ? { dietary } : {}),
      ...(services.length ? { services } : {}),
      ...(draft.budget > 0 ? { budget_total_cents: Math.round(draft.budget * 100) } : {}),
      ...(description ? { description } : {}),
      details: {
        ...step1.details,
        ...offerDetails,
        ...foodDetails,
        ...(filled(draft.eventName) ? { event_name: draft.eventName.trim() } : {}),
        ...(filled(draft.address) ? { address: draft.address.trim() } : {}),
        staff: 'no',
        warming: 'no',
        ...(filled(draft.fulfilment) ? { fulfilment: draft.fulfilment } : {}),
        ...(!onsiteCatering && filled(draft.handoverTime) ? { handover_time: draft.handoverTime } : {}),
        ...(skipLogistics || skipTableware ? { tableware: 'own' } : filled(draft.ware) ? { tableware: draft.ware } : {}),
        ...(filled(draft.endDate) ? { end_date: draft.endDate } : {}),
        ...((draft.requestedDrinks ?? []).length || filled(draft.drinks) || drinksOnly ? { drinks: (draft.requestedDrinks ?? []).length || drinksOnly ? 'yes' : draft.drinks } : {}),
        ...(((draft.requestedDrinks ?? []).length || draft.drinks === 'yes' || drinksOnly) && filled(draft.drinkType) ? { drink_type: draft.drinkType } : {}),
        ...(filled(draft.drinkQuantity) ? { drink_quantity: draft.drinkQuantity } : {}),
      },
    };
  };

  useEffect(() => {
    if (error) scrollRef.current?.scrollTo({ y: 0, animated: true });
  }, [error]);

  const failureMessage = (failure: unknown, fallback: string) => {
    const messages = [...new Set(Object.values(fieldErrorsOf(failure)))];
    if (messages.length) return messages.join('\n');
    if (failure && typeof failure === 'object' && 'message' in failure && typeof failure.message === 'string' && failure.message.trim()) {
      return failure.message.trim();
    }
    return fallback;
  };

  const guestMessage = t(b('Het aantal personen moet tussen 1 en 9999 liggen.', 'Guest count must be between 1 and 9999.'));
  const invalidGuests = !Number.isInteger(draft.guests) || draft.guests < 1 || draft.guests > 9999;

  const validClock = (value: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(value.trim());
  const validateCuisine = () => {
    if (skipCuisine) return true;
    const incomplete = filled(draft.cuisineRegion) && requestCuisines.length > 0 && !filled(draft.cuisine);
    setShowCuisineErrors(incomplete);
    if (incomplete) {
      setStep(1);
      setError(t(b('Kies een keuken voor deze keukenregio.', 'Select a cuisine for this cuisine region.')));
      scrollRef.current?.scrollTo({ y: 0, animated: true });
    }
    return !incomplete;
  };
  const hasOfferSelection = cuisineSelected
    || (draft.requestedDrinks ?? []).length > 0
    || (draft.requestedServices ?? []).length > 0
    || (draft.requestedRentals ?? []).length > 0;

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
    if (step === 1 && !hasOfferSelection) {
      setError(t(b('Kies een keuken, drank, dienst of verhuurartikel.', 'Select a cuisine, drinks, service, or rental items.')));
      return;
    }
    if (step === 1 && !skipFood && draft.cuisine && requestCuisines.length && !requestCuisines.some((item) => item.value === draft.cuisine)) {
      setError(t(b('Deze keuken hoort niet bij de gekozen hoofdcategorie.', 'This cuisine does not belong to the selected main category.')));
      return;
    }
    if (step === 1 && providerOffer && draft.cuisine && providerOffer.cuisines.length && !providerOffer.cuisines.includes(draft.cuisine)) {
      setError(t(b('Deze cateraar biedt deze keuken niet aan.', 'This caterer does not offer this cuisine.')));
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
    if (step === logisticsStep && !filled(draft.fulfilment)) {
      setError(t(b('Kies ophalen, bezorgen of service op locatie.', 'Choose pickup, delivery or service on location.')));
      return;
    }
    if (step === logisticsStep && providerOffer?.fulfilments.length && !providerOffer.fulfilments.includes(draft.fulfilment as 'pickup' | 'delivery' | 'onsite')) {
      setError(t(b('Deze cateraar biedt deze bezorgvorm niet aan.', 'This caterer does not offer this fulfilment option.')));
      return;
    }
    if (step === 2 && !skipLogistics && !skipTableware && !filled(draft.ware)) {
      setError(t(b('Kies het servies.', 'Choose tableware.')));
      return;
    }
    if (step === logisticsStep && onsiteCatering && !filled(draft.start)) {
      setError(t(b('Starttijd is verplicht voor service op locatie.', 'Start time is required for on-site requests.')));
      return;
    }
    if (step === logisticsStep && onsiteCatering && !filled(draft.end)) {
      setError(t(b('Eindtijd is verplicht voor service op locatie.', 'End time is required for on-site requests.')));
      return;
    }
    if (step === logisticsStep && onsiteCatering && (!validClock(draft.start) || !validClock(draft.end))) {
      setError(t(b('Tijd moet HH:MM zijn.', 'Time must be HH:MM.')));
      return;
    }
    if (step === logisticsStep && !onsiteCatering && !filled(draft.handoverTime)) {
      setError(draft.fulfilment === 'pickup'
        ? t(b('Ophaaltijd is verplicht.', 'Pickup time is required.'))
        : t(b('Bezorgtijd is verplicht.', 'Delivery time is required.')));
      return;
    }
    if (step === logisticsStep && !onsiteCatering && filled(draft.handoverTime) && !validClock(draft.handoverTime)) {
      setError(t(b('Tijd moet HH:MM zijn.', 'Time must be HH:MM.')));
      return;
    }
    if (step === 3 && !skipFood && dishCountLimits) {
      const over = lists.counts.find((field) => (draft.counts[field.key] ?? 0) > dishCountMax(dishCountLimits, field.key));
      if (over) {
        setError(t(b(
          `Deze cateraar biedt maximaal ${dishCountMax(dishCountLimits, over.key)} ${optionText(over.label, lang).toLowerCase()}.`,
          `This caterer offers at most ${dishCountMax(dishCountLimits, over.key)} ${optionText(over.label, lang).toLowerCase()}.`,
        )));
        return;
      }
    }
    if (!API_ENABLED || !session.signedIn || session.mode !== 'customer') {
      setError(t(b('Log in as a customer and connect to the API before continuing.', 'Log in as a customer and connect to the API before continuing.')));
      return;
    }
    const nextUi = step === 1 && skipLogistics ? 3 : Math.min(4, step + 1);
    const apiStep = step + 1;
    if (editing) {
      setStep(nextUi);
      return;
    }
    try {
      if (skipLogistics && step === 3) {
        const logisticsReply = await saveRequestDraft(requestBody(3)).unwrap();
        const logisticsDraftId = logisticsReply.draft_id ?? (logisticsReply.draft && typeof logisticsReply.draft === 'object' ? (logisticsReply.draft as ApiRecord).draft_id ?? (logisticsReply.draft as ApiRecord).id : null);
        if (logisticsDraftId != null && (typeof logisticsDraftId === 'string' || typeof logisticsDraftId === 'number')) setDraftId(logisticsDraftId);
      }
      const reply = await saveRequestDraft(requestBody(apiStep)).unwrap();
      const nextDraftId = reply.draft_id ?? (reply.draft && typeof reply.draft === 'object' ? (reply.draft as ApiRecord).draft_id ?? (reply.draft as ApiRecord).id : null);
      if (nextDraftId != null && (typeof nextDraftId === 'string' || typeof nextDraftId === 'number')) setDraftId(nextDraftId);
      const completed = typeof reply.step_completed === 'number' ? reply.step_completed : null;
      if (completed === apiStep) {
        setStep(nextUi);
        return;
      }
      const nextStep = typeof reply.next_step === 'number' ? reply.next_step : null;
      if (nextStep != null && nextStep >= 1 && nextStep <= 5) {
        setStep(skipLogistics && nextStep === 3 ? 3 : nextStep - 1);
        return;
      }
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
    setStep((current) => (skipLogistics && current === 3 ? 1 : current - 1));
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
    if (!hasOfferSelection) {
      setStep(1);
      setError(t(b('Kies een keuken, drank, dienst of verhuurartikel.', 'Select a cuisine, drinks, service, or rental items.')));
      return;
    }
    if (!filled(draft.fulfilment)) {
      setStep(logisticsStep);
      setError(t(b('Kies ophalen, bezorgen of service op locatie.', 'Choose pickup, delivery or service on location.')));
      return;
    }
    if (onsiteCatering && !filled(draft.start)) {
      setStep(logisticsStep);
      setError(t(b('Starttijd is verplicht voor service op locatie.', 'Start time is required for on-site requests.')));
      return;
    }
    if (onsiteCatering && !filled(draft.end)) {
      setStep(logisticsStep);
      setError(t(b('Eindtijd is verplicht voor service op locatie.', 'End time is required for on-site requests.')));
      return;
    }
    if (!onsiteCatering && !filled(draft.handoverTime)) {
      setStep(logisticsStep);
      setError(draft.fulfilment === 'pickup'
        ? t(b('Ophaaltijd is verplicht.', 'Pickup time is required.'))
        : t(b('Bezorgtijd is verplicht.', 'Delivery time is required.')));
      return;
    }
    if ((onsiteCatering && (!validClock(draft.start) || !validClock(draft.end))) || (!onsiteCatering && !validClock(draft.handoverTime))) {
      setStep(logisticsStep);
      setError(t(b('Tijd moet HH:MM zijn.', 'Time must be HH:MM.')));
      return;
    }
    if (!draft.consent) {
      setError(t(b('Bevestig de gegevens voordat je verstuurt.', 'Confirm the details before you submit.')));
      return;
    }
    if (editing && params.requestId) {
      const currentStatus = String(recordOf(detailsQuery.data, 'request')?.status ?? '');
      if (!canUpdateRequest(currentStatus)) {
        setError(t(b('Deze aanvraag kan niet meer worden bijgewerkt.', 'This request can no longer be updated.')));
        return;
      }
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
          cuisines: Array.isArray(offer.cuisines) ? offer.cuisines : [],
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

  const editStatus = String(recordOf(detailsQuery.data, 'request')?.status ?? '');
  if (editing && !detailsQuery.isLoading && detailsQuery.data && !canUpdateRequest(editStatus)) {
    return (
      <Screen header={<Header title={t(b('Aanvraag bijwerken', 'Update request'))} back />}>
        <EmptyState
          icon="doc"
          title={t(b('Aanvraag bijwerken', 'Update request'))}
          body={t(b('Deze aanvraag kan niet meer worden bijgewerkt.', 'This request can no longer be updated.'))}
          action={t(b('Terug', 'Back'))}
          onAction={() => router.back()}
        />
      </Screen>
    );
  }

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
          {step < 4 ? <Button label={t(b('Volgende', 'Next'))} loading={!editing && saveState.isLoading} onPress={() => void next()} style={styles.footerBtn} /> : <Button label={editing ? t(b('Aanvraag bijwerken', 'Update request')) : t(b('Aanvraag versturen', 'Submit request'))} loading={editing ? updateState.isLoading : submitState.isLoading} onPress={() => void onSubmit()} style={styles.footerBtn} />}
        </View>
      }>
      <ProgressSteps
        steps={steps}
        current={progressIndex}
        onPress={(index) => {
          const target = skipLogistics && index >= 2 ? index + 1 : index;
          if (editing || target < step) { setError(''); setStep(target); }
        }}
        title={stepTitles[step]}
        subtitle={stepSubtitles[step]}
      />
      {error ? <Notice tone="error" body={error} /> : null}

      {step === 0 ? (
        <Card style={styles.requestCard}>
          <Input label={t(b('Evenementnaam', 'Event name'))} required error={eventNameError} value={draft.eventName} onChangeText={(value) => { if (filled(value)) setEventNameError(''); patchDraft({ eventName: value }); }} placeholder={t(b('bijv. Verjaardag van Elise', 'e.g. Elise’s birthday'))} autoCapitalize="words" />
          <Input
            label={t(b('Aantal personen', 'Number of guests'))}
            required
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
              onLocate={() => { void locateAddress(); }}
              locating={locating}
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
            <Card style={styles.requestCard}>
              <Notice tone="info" body={t(b('Deze cateraar biedt geen eten aan. Alleen de diensten van deze cateraar kun je aanvragen.', 'This caterer does not offer food. You can only request the services this caterer offers.'))} />
            </Card>
          ) : (
            <Card style={styles.requestCard}>
              <ChipGroup
                title={t(b('Keuken', 'Cuisine'))}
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
                  error={showCuisineErrors && requestCuisines.length > 0 && !filled(draft.cuisine) ? t(b('Kies een keuken voor deze keukenregio.', 'Select a cuisine for this cuisine region.')) : undefined}
                  options={requestCuisines.map((item) => ({ value: item.value, label: optionText(item.label, lang) }))}
                  selected={draft.cuisine ? [draft.cuisine] : []}
                  onToggle={(value) => {
                    if (draft.cuisine === value) patchDraft({ cuisine: '', cuisineRegion: '', cuisineStyle: '' });
                    else patchDraft({ cuisine: value, cuisineStyle: '' });
                  }}
                />
              ) : null}
            </Card>
          )}
          {showDrinks || showServices || showRentals ? (
            <Card style={styles.requestCard}>
              {showDrinks ? (
                <ChipGroup
                  title={t(b('Drank', 'Drinks'))}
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
        </>
      ) : null}

      {step === 2 && !skipLogistics ? (
        <>
          <Card style={[styles.requestCard, styles.deliveryCard]}>
            <Choice
              label={t(b('Bezorging en service', 'Delivery & Services'))}
              required
              options={fulfilmentOptions}
              value={draft.fulfilment}
              onChange={(value) => {
                if (value === draft.fulfilment) {
                  patchDraft({ fulfilment: '' as Fulfilment });
                  return;
                }
                const fulfilment = value as Fulfilment;
                if (fulfilment === 'pickup' || fulfilment === 'delivery') {
                  patchDraft({ fulfilment, staff: 'no', warm: 'no', plates: 'no', cutlery: 'no', glasses: 'no' });
                  return;
                }
                patchDraft({ fulfilment: 'onsite', staff: 'no', warm: 'no', plates: 'no', cutlery: 'no', glasses: 'no', start: draft.start || '19:00', end: draft.end || '22:00' });
              }}
            />
          </Card>
          {skipFood ? null : (
          <Card style={styles.requestCard}>
            <Choice label={t(b('Serveervorm', 'Serving format'))} options={lists.formats} value={draft.format} onChange={(value) => patchDraft({ format: (value === draft.format ? '' : value) as RequestDraft['format'] })} />
          </Card>
          )}
          {onsiteCatering ? (
            <Card style={styles.requestCard}>
              <TimeField label={t(b('Start catering', 'Start catering'))} required value={draft.start || '19:00'} onChange={(value) => patchDraft({ start: value })} placeholder="19:00" />
              <TimeField label={t(b('Einde catering', 'End catering'))} required value={draft.end || '22:00'} onChange={(value) => patchDraft({ end: value })} placeholder="22:00" />
            </Card>
          ) : draft.fulfilment === 'pickup' || draft.fulfilment === 'delivery' ? (
            <Card style={styles.requestCard}>
              <TimeField
                label={draft.fulfilment === 'pickup' ? t(b('Ophaaltijd', 'Pickup time')) : t(b('Bezorgtijd', 'Delivery time'))}
                required
                value={draft.handoverTime}
                onChange={(value) => patchDraft({ handoverTime: value })}
              />
            </Card>
          ) : null}
          {skipTableware ? null : (
          <Card style={styles.requestCard}>
            <Choice label={t(b('Servies', 'Tableware'))} required options={wareOptions} value={draft.ware} onChange={(value) => patchDraft({ ware: (value === draft.ware ? '' : value) as RequestDraft['ware'] })} />
          </Card>
          )}
          {onsiteCatering ? (
            <Card style={styles.requestCard}>
              <SectionTitle title={t(b('Werkzaamheden', 'Tasks'))} />
              {taskOptions.map((task) => (
                <ChoiceRadio key={task.key} label={optionText(task.label, lang)} options={lists.yesNo} value={draft.tasks[task.key]} onChange={(value) => patchTask(task.key, value as 'no' | 'yes')} />
              ))}
            </Card>
          ) : null}
        </>
      ) : null}

      {step === 3 ? (
        <>
          {skipLogistics ? (
          <>
          <Card style={[styles.requestCard, styles.deliveryCard]}>
            <Choice
              label={t(b('Bezorging en service', 'Delivery & Services'))}
              required
              options={fulfilmentOptions}
              value={draft.fulfilment}
              onChange={(value) => {
                if (value === draft.fulfilment) {
                  patchDraft({ fulfilment: '' as Fulfilment });
                  return;
                }
                const fulfilment = value as Fulfilment;
                if (fulfilment === 'pickup') {
                  patchDraft({ fulfilment, staff: 'no', warm: 'no', plates: 'no', cutlery: 'no', glasses: 'no', ware: 'own' });
                  return;
                }
                if (fulfilment === 'delivery') {
                  patchDraft({ fulfilment, staff: 'no', warm: 'no', plates: 'no', cutlery: 'no', glasses: 'no', ware: 'own' });
                  return;
                }
                patchDraft({ fulfilment: 'onsite', staff: 'no', warm: 'no', plates: 'no', cutlery: 'no', glasses: 'no', ware: 'own', start: draft.start || '19:00', end: draft.end || '22:00' });
              }}
            />
          </Card>
          {onsiteCatering ? (
            <Card style={styles.requestCard}>
              <TimeField label={t(b('Start catering', 'Start catering'))} required value={draft.start || '19:00'} onChange={(value) => patchDraft({ start: value })} placeholder="19:00" />
              <TimeField label={t(b('Einde catering', 'End catering'))} required value={draft.end || '22:00'} onChange={(value) => patchDraft({ end: value })} placeholder="22:00" />
            </Card>
          ) : draft.fulfilment === 'pickup' || draft.fulfilment === 'delivery' ? (
            <Card style={styles.requestCard}>
              <TimeField
                label={draft.fulfilment === 'pickup' ? t(b('Ophaaltijd', 'Pickup time')) : t(b('Bezorgtijd', 'Delivery time'))}
                required
                value={draft.handoverTime}
                onChange={(value) => patchDraft({ handoverTime: value })}
              />
            </Card>
          ) : null}
          {onsiteCatering ? (
            <Card style={styles.requestCard}>
              <SectionTitle title={t(b('Werkzaamheden', 'Tasks'))} />
              {taskOptions.map((task) => (
                <ChoiceRadio key={task.key} label={optionText(task.label, lang)} options={lists.yesNo} value={draft.tasks[task.key]} onChange={(value) => patchTask(task.key, value as 'no' | 'yes')} />
              ))}
            </Card>
          ) : null}
          </>
          ) : null}
          {editing && ((draft.requestedDrinks ?? []).length || draft.drinks === 'yes' || drinksOnly) ? (
          <Card style={styles.requestCard}>
            <Input label={t(b('Drankhoeveelheid / pakketwens', 'Drink quantity / package'))} value={draft.drinkQuantity} onChangeText={(value) => patchDraft({ drinkQuantity: value })} />
          </Card>
          ) : null}
          {skipFood ? null : (
          <>
          <Card style={styles.requestCard}>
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
                  patchDraft({ vegetarian, counts: clampDishCounts(counts, dishCountLimits) });
                } else {
                  patchDraft({ vegetarian });
                }
              }}
            />
          </Card>
          <Card style={[styles.requestCard, styles.countsCard]}>
            <SectionTitle
              title={t(b('Gerechten per categorie', 'Dishes per category'))}
              subtitle={vegetarianOnly
                ? t(b('Bij een volledig vegetarisch menu zijn niet-vegetarische gerechten uitgeschakeld.', 'Non-vegetarian dishes are disabled for a fully vegetarian menu.'))
                : dishCountLimits
                  ? t(b('Deze cateraar bepaalt het maximum per categorie. Max 0 betekent dat die categorie niet wordt aangeboden.', 'This caterer sets the maximum for each category. Max 0 means that category is not offered.'))
                  : t(b('Vul het aantal gerechten per categorie in.', 'Enter how many dishes you want in each category.'))}
            />
            {lists.counts.map((field) => {
              const tooltip = countTooltipText(field.tooltip, lang);
              const max = dishCountMax(dishCountLimits, field.key);
              const knownMax = dishCountLimits?.[field.key];
              return (
                <DishCountField
                  key={field.key}
                  label={optionText(field.label, lang)}
                  disabled={(vegetarianOnly && field.animal) || knownMax === 0}
                  value={Math.min(draft.counts[field.key] ?? 0, max)}
                  onChange={(value) => patchCount(field.key, Math.min(value, max))}
                  max={max}
                  maxLabel={knownMax == null ? undefined : t(b(`max ${knownMax}`, `max ${knownMax}`))}
                  onLabelPress={tooltip ? (anchor) => {
                    anchor.measureInWindow((x, y, width, height) => {
                      setDishTip({ body: tooltip, anchor: { x, y, width, height } });
                    });
                  } : undefined}
                />
              );
            })}
          </Card>
          <Card style={styles.requestCard}>
            <ChoiceRadio label={t(b('Halal vereist', 'Halal required'))} options={lists.yesNo} value={draft.halal} onChange={(value) => patchDraft({ halal: value as RequestDraft['halal'] })} />
            <ChoiceRadio label={t(b('Veganistische opties vereist', 'Vegan options required'))} options={lists.yesNo} value={draft.vegan} onChange={(value) => patchDraft({ vegan: value as RequestDraft['vegan'] })} />
            <Input label={t(b('Allergieën en kruisbesmettingseisen', 'Allergies and cross-contact requirements'))} value={draft.allergies} onChangeText={(value) => patchDraft({ allergies: value })} multiline />
            <Input label={t(b('Verboden ingrediënten / eiwitten', 'Forbidden ingredients / proteins'))} value={draft.forbidden} onChangeText={(value) => patchDraft({ forbidden: value })} multiline />
            {editing ? <Input label={t(b('Overige dieetwensen', 'Other dietary needs'))} value={draft.dietNotes} onChangeText={(value) => patchDraft({ dietNotes: value })} multiline /> : null}
          </Card>
          </>
          )}
          <Card style={styles.requestCard}>
            <Input label={t(b('Budget totaal (€ incl. btw), 0 = onbekend', 'Total budget (€ incl. VAT), 0 = unknown'))} value={draft.budget ? String(draft.budget) : ''} onChangeText={(value) => patchDraft({ budget: Number(value.replace(/[^0-9.]/g, '')) || 0 })} keyboardType="numeric" />
            <Input label={t(b('Opmerkingen / persoonlijke wensen', 'Comments / personal wishes'))} value={draft.comments} onChangeText={(value) => patchDraft({ comments: value })} multiline hint={t(b('Vermeld hier gerechten, drankhoeveelheden of andere dieetwensen.', 'Include specific dishes, drink quantities or other dietary needs.'))} />
          </Card>
        </>
      ) : null}

      {step === 4 ? (
        <>
          <RequestSummary request={{ ...draft, counts: requestCounts }} hideFood={skipFood} />
          <Card style={styles.requestCard}>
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
  const details = (() => {
    const value = record.details;
    if (value && typeof value === 'object' && !Array.isArray(value)) return value as ApiRecord;
    if (typeof value === 'string' && value.trim()) {
      try {
        const parsed = JSON.parse(value) as unknown;
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed as ApiRecord;
      } catch {
        return {};
      }
    }
    return {};
  })();
  const cuisines = Array.isArray(record.cuisines) ? record.cuisines.map(String) : Array.isArray(details.cuisines) ? details.cuisines.map(String) : [];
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
  const fulfilment = recordText(details, 'fulfilment') || recordText(record, 'fulfilment');
  const handoverTime = recordText(details, 'handover_time') || recordText(record, 'handover_time');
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
    allergies: recordText(details, 'allergies') || allergies,
    forbidden: recordText(details, 'forbidden_ingredients', 'forbidden') || forbidden,
    cuisine: cuisines[0] ?? '',
    cuisineRegion: recordText(details, 'cuisine_region'),
    cuisineStyle: recordText(details, 'cuisine_style') || cuisines[0]?.replace(/^surinamese_/, '') || cuisines[1] || '',
    vegetarian: vegetarianRaw === 'full' || vegetarianRaw === 'mixed' || vegetarianRaw === 'no' ? vegetarianRaw : 'no',
    format: format === 'plated' || format === 'bites' ? format : format === 'buffet' ? 'buffet' : '' as RequestDraft['format'],
    counts,
    staff: yesNo(details.staff),
    warm: yesNo(details.warming),
    fulfilment: fulfilment === 'pickup' || fulfilment === 'onsite' || fulfilment === 'delivery' ? fulfilment as RequestDraft['fulfilment'] : '' as RequestDraft['fulfilment'],
    handoverTime,
    ware: tableware === 'real' || tableware === 'plastic' ? tableware : 'own',
    plates: yesNo(details.plates),
    cutlery: yesNo(details.cutlery),
    glasses: yesNo(details.glasses),
    start: recordText(record, 'start_time') || (fulfilment === 'onsite' ? '19:00' : ''),
    end: recordText(record, 'end_time') || (fulfilment === 'onsite' ? '22:00' : ''),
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
      <Text style={[styles.consentText, { fontSize: type.secondary, lineHeight: leading(type.secondary, 6) }]}>
        {label}<Text style={styles.required}>{'\u00A0*'}</Text>
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  requestCard: { borderColor: palette.lineStrong, borderWidth: 1.5 },
  deliveryCard: { borderColor: palette.lineStrong, borderWidth: 1.5 },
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
  radioBlock: {
    gap: 6,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: palette.line,
    borderRadius: radius.md,
    backgroundColor: palette.surfaceRaised,
  },
  radioLine: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 44 },
  radioLabel: { flex: 1, fontWeight: '700', color: palette.ink },
  radioRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 14, flexShrink: 0 },
  radioOption: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 36 },
  radio: {
    width: 20,
    height: 20,
    borderRadius: radius.full,
    borderWidth: 1.5,
    borderColor: palette.lineStrong,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: palette.surface,
  },
  radioOn: { borderColor: palette.accent },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: palette.accent },
  radioText: { color: palette.inkSecondary, fontWeight: '600' },
  radioTextOn: { color: palette.accentDark, fontWeight: '700' },
  chipGroup: { gap: 8 },
  chipHint: { color: palette.muted, fontWeight: '600' },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  filterChip: {
    minHeight: 40,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: palette.line,
    backgroundColor: palette.surfaceRaised,
    justifyContent: 'center',
  },
  filterChipOn: { backgroundColor: palette.accentSoft, borderColor: palette.accent },
  filterChipText: { color: palette.inkSecondary, fontWeight: '600' },
  filterChipTextOn: { color: palette.accentDark, fontWeight: '700' },
  consentRow: { padding: 12, borderRadius: radius.lg, flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  checkbox: { width: 24, height: 24, borderRadius: radius.sm, borderWidth: 1.5, borderColor: palette.line, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.surface },
  checkboxOn: { backgroundColor: palette.accent, borderColor: palette.accent },
  checkmark: { color: '#fff', fontWeight: '800' },
  consentText: { flex: 1, color: palette.ink },
});
