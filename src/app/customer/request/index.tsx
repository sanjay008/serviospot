import { market } from '@/components/MarketDesign';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, type ScrollView, StyleSheet, Text, View } from 'react-native';

import { logRequestSubmitted } from '@/analytics';
import { API_ENABLED, useGetRequestDetailsQuery, useSaveRequestDraftMutation, useSubmitRequestMutation, useUpdateRequestMutation, type RequestBody } from '@/api';
import { fieldErrorsOf } from '@/api/fieldErrors';
import { recordOf } from '@/api/mappers';
import type { ApiRecord } from '@/api/types';
import { Button } from '@/flow2/components/Button';
import { Card } from '@/flow2/components/Card';
import { addressCoordinates } from '@/flow2/data/googlePlaces';
import { AddressAutocomplete } from '@/flow2/components/AddressAutocomplete';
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
import { b, emptyCounts, optionText } from '@/flow2/data/options';
import type { Bilingual, DishCounts, Fulfilment, RequestDraft } from '@/flow2/data/types';
import { useApp } from '@/flow2/state/app';
import { leading, useType } from '@/hooks/use-type';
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
}: {
  label: string;
  options: Option[];
  value: string;
  onChange: (value: string) => void;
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
      <Text style={[styles.choiceLabel, { fontSize: type.label, lineHeight: leading(type.label, 4) }]}>{label}</Text>
      <View style={styles.choiceRow}>{buttons}</View>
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
  const loadedRequestId = useRef('');
  const [step, setStep] = useState(0);
  const scrollRef = useRef<ScrollView>(null);
  const [draftId, setDraftId] = useState<string | number | null>(null);
  const [error, setError] = useState('');
  const [showCuisineErrors, setShowCuisineErrors] = useState(false);
  const [guestError, setGuestError] = useState('');
  const [dateError, setDateError] = useState('');
  const [addressFocused, setAddressFocused] = useState(false);
  const [postcodeError, setPostcodeError] = useState('');
  const [dishTip, setDishTip] = useState<{ body: string; anchor: TooltipAnchor } | null>(null);
  useEffect(() => {
    const frame = requestAnimationFrame(() => scrollRef.current?.scrollTo({ y: 0, animated: false }));
    return () => cancelAnimationFrame(frame);
  }, [step]);

  const provider = providers.find((item) => item.id === params.providerId);
  const requestCuisineRegion = lists.cuisineRegions.find((region) => region.value === draft.cuisineRegion);
  const requestCuisines = requestCuisineRegion?.cuisines ?? [];

  useEffect(() => {
    if (params.requestId) return;
    resetDraft();
    if (params.providerId) patchDraft({ providerId: params.providerId });
  }, [params.providerId, params.fresh, params.requestId, patchDraft, resetDraft]);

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
    t(b('Keuken & gerechten', 'Cuisine & dishes')),
    t(b('Bediening & logistiek', 'Staff & logistics')),
    t(b('Extra wensen', 'Extra wishes')),
    t(b('Controleren', 'Review & submit')),
  ];
  const stepSubtitles = [
    t(b('Vertel waar en wanneer het evenement plaatsvindt.', 'Tell us where and when the event takes place.')),
    t(b('Kies keuken, dieet en gerechten.', 'Choose cuisine, diet and dishes.')),
    t(b('Geef bediening, tijden en servies door.', 'Share staffing, timing and tableware.')),
    t(b('Drank, dieetwensen en budget.', 'Drinks, dietary needs and budget.')),
    t(b('Controleer alles voordat je verstuurt.', 'Check everything before you send.')),
  ];

  const filled = (value: string) => value.trim() !== '';
  const requestBody = (apiStep: number) => {
    const services = Object.entries(draft.tasks).filter(([, value]) => value === 'yes').map(([key]) => key);
    const cuisines = [draft.cuisine].filter(filled);
    const cuisineStyle = draft.cuisine.startsWith('surinamese_')
      ? draft.cuisine.slice('surinamese_'.length)
      : draft.cuisineRegion === 'surinamese' && draft.cuisine === 'surinamese'
        ? draft.cuisineStyle
        : '';
    const dietary = [
      filled(draft.vegetarian) ? `vegetarian:${draft.vegetarian}` : '',
      draft.halal === 'yes' ? 'halal' : '',
      draft.vegan === 'yes' ? 'vegan' : '',
      draft.dietNotes,
    ].filter(filled);
    const providerId = params.providerId || draft.providerId;
    return {
      step: apiStep,
      ...(draftId != null ? { draft_id: draftId } : {}),
      ...(providerId ? { provider_id: providerId } : {}),
      ...(filled(draft.occasion) || filled(draft.eventName) ? { event_type: draft.occasion || draft.eventName } : {}),
      ...(filled(draft.date) ? { event_date: draft.date } : {}),
      ...(filled(draft.start) || draft.staff === 'yes' ? { start_time: draft.start || '19:00' } : {}),
      ...(filled(draft.end) || draft.staff === 'yes' ? { end_time: draft.end || '22:00' } : {}),
      ...draft.coordinates,
      ...(filled(draft.city) ? { city: draft.city } : {}),
      ...(filled(draft.postcode) ? { postcode: draft.postcode } : {}),
      ...(draft.venueType === 'venue' && filled(draft.venueName) ? { location: draft.venueName } : {}),
      ...(draft.setting ? { indoor_outdoor: draft.setting } : {}),
      guest_count: draft.guests,
      needs: ['food'],
      ...(cuisines.length ? { cuisines } : {}),
      ...(dietary.length ? { dietary } : {}),
      ...(services.length ? { services } : {}),
      ...(draft.budget > 0 ? { budget_total_cents: Math.round(draft.budget * 100) } : {}),
      ...([draft.comments, draft.access, draft.allergies && `Allergies: ${draft.allergies}`, draft.forbidden && `Avoid: ${draft.forbidden}`].filter(Boolean).join('\n')
        ? { description: [draft.comments, draft.access, draft.allergies && `Allergies: ${draft.allergies}`, draft.forbidden && `Avoid: ${draft.forbidden}`].filter(Boolean).join('\n') }
        : {}),
      details: {
        ...(filled(draft.address) ? { address: draft.address.trim() } : {}),
        ...(filled(draft.venueType) ? { venue_type: draft.venueType } : {}),
        ...(filled(draft.occasion) ? { occasion: draft.occasion } : {}),
        ...(filled(draft.cuisineRegion) ? { cuisine_region: draft.cuisineRegion } : {}),
        ...(filled(cuisineStyle) ? { cuisine_style: cuisineStyle } : {}),
        counts: draft.counts,
        ...(filled(draft.format) ? { serving_format: draft.format } : {}),
        ...(filled(draft.staff) ? { staff: draft.staff } : {}),
        ...(filled(draft.warm) ? { warming: draft.warm } : {}),
        ...(filled(draft.fulfilment) ? { fulfilment: draft.fulfilment } : {}),
        ...(filled(draft.handoverTime) ? { handover_time: draft.handoverTime } : {}),
        ...(filled(draft.ware) ? { tableware: draft.ware } : {}),
        ...(filled(draft.plates) ? { plates: draft.plates } : {}),
        ...(filled(draft.cutlery) ? { cutlery: draft.cutlery } : {}),
        ...(filled(draft.glasses) ? { glasses: draft.glasses } : {}),
        ...(filled(draft.endDate) ? { end_date: draft.endDate } : {}),
        ...(filled(draft.drinks) ? { drinks: draft.drinks } : {}),
        ...(filled(draft.drinkType) ? { drink_type: draft.drinkType } : {}),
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
    const missing = !filled(draft.cuisineRegion) || !filled(draft.cuisine);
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
      const missingDate = !isValidRequestDate(draft.date);
      const missingPostcode = !filled(draft.postcode);
      setDateError(missingDate ? t(b('Vul de datum van het evenement in.', 'Select an event date.')) : '');
      setPostcodeError(missingPostcode ? t(b('Vul de postcode van het evenement in.', 'Enter the event postcode.')) : '');
      if (invalidGuests || missingDate || missingPostcode) {
        if (invalidGuests) scrollRef.current?.scrollTo({ y: 0, animated: true });
        return;
      }
    }
    if (step === 1 && !validateCuisine()) return;
    if (step === 2 && !filled(draft.fulfilment)) {
      setError(t(b('Kies ophalen, bezorgen of service op locatie.', 'Choose pickup, delivery or service on location.')));
      return;
    }
    if (step === 2 && (!filled(draft.staff) || !filled(draft.warm))) {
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
      if (reply.draft_id != null && (typeof reply.draft_id === 'string' || typeof reply.draft_id === 'number')) setDraftId(reply.draft_id);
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
      if (step === 0 && fields.guest_count) {
        setGuestError(fields.guest_count);
        scrollRef.current?.scrollTo({ y: 0, animated: true });
        if (Object.keys(fields).length === 1) return;
      }
      setError(failureMessage(failure, t(b('Deze stap kon niet worden opgeslagen. Probeer het opnieuw.', 'This step could not be saved. Please try again.'))));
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
    if (invalidGuests) {
      setGuestError(guestMessage);
      setStep(0);
      return;
    }
    if (!validateCuisine()) return;
    if (!draft.consent) {
      setError(t(b('Bevestig de gegevens voordat je verstuurt.', 'Confirm the details before you submit.')));
      return;
    }
    if (editing && params.requestId) {
      const { step: _step, draft_id: _draftId, ...fields } = requestBody(5);
      try {
        await updateRequest({ ...fields, request_id: params.requestId } as RequestBody & { request_id: string }).unwrap();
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
        const reply = await submitRequest({ draft_id: draftId, consent: true }).unwrap();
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

  return (
    <View style={styles.screen}>
    <Screen
      scrollRef={scrollRef}
      keyboardScrollExtra={step === 0 && addressFocused ? 280 : 0}
      liftFooter={false}
      loading={editing && detailsQuery.isLoading}
      header={<Header title={editing ? t(b('Aanvraag bijwerken', 'Update request')) : t(b('Aanvraag', 'Request'))} subtitle={editing ? t(b('Controleer elke stap en sla je wijzigingen op.', 'Check each step, then save your changes.')) : provider?.name || params.providerName || t(b('Matching met passende aanbieders', 'Matching with suitable providers'))} back />}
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
          <Input label={t(b('Evenementnaam', 'Event name'))} value={draft.eventName} onChangeText={(value) => patchDraft({ eventName: value })} placeholder={t(b('bijv. Verjaardag van Elise', 'e.g. Elise’s birthday'))} autoCapitalize="words" />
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
              placeholder={t(b('Zoek een adres', 'Search for an address'))}
              language={lang}
              value={draft.address}
              onFocusChange={setAddressFocused}
              onChangeText={(address) => patchDraft({ address, coordinates: undefined })}
              onSelect={({ street, houseNumber, city, postcode, coordinates }) => {
                setPostcodeError('');
                patchDraft({ address: [street, houseNumber].filter(Boolean).join(' '), city, postcode, coordinates });
              }}
            />
          </View>
          <Input label={t(b('Stad', 'City'))} value={draft.city} onChangeText={(value) => patchDraft({ city: value, coordinates: undefined })} autoCapitalize="words" />
          <Input label={t(b('Postcode', 'Postcode'))} value={draft.postcode} onChangeText={(value) => { if (filled(value)) setPostcodeError(''); patchDraft({ postcode: value, coordinates: undefined }); }} placeholder={t(b('bijv. 1012 AB', 'e.g. 1012 AB'))} autoCapitalize="characters" required error={postcodeError} />
          <View style={styles.choiceGroup}>
            <ChoiceButtons label={t(b('Evenementlocatie', 'Event location'))} options={lists.venueTypes} value={draft.venueType} onChange={(value) => patchDraft({ venueType: value as RequestDraft['venueType'] })} />
            <ChoiceButtons label={t(b('Binnen / buiten', 'Indoor / outdoor'))} options={lists.settings} value={draft.setting} onChange={(value) => patchDraft({ setting: value as RequestDraft['setting'] })} />
            <ChoiceButtons label={t(b('Gelegenheid', 'Occasion'))} options={lists.occasions} value={draft.occasion} onChange={(value) => patchDraft({ occasion: value })} />
          </View>
          {draft.venueType === 'venue' ? <Input label={t(b('Naam venue', 'Venue name'))} value={draft.venueName} onChangeText={(value) => patchDraft({ venueName: value })} autoCapitalize="words" /> : null}
          <Input label={t(b('Toegang, keukenruimte, stroom en water', 'Access, kitchen facilities, power and water'))} value={draft.access} onChangeText={(value) => patchDraft({ access: value })} multiline />
        </Card>
      ) : null}

      {step === 1 ? (
        <>
          <Card>
            <Choice
              label={t(b('Keukenregio', 'Cuisine region'))}
              required
              error={showCuisineErrors && !filled(draft.cuisineRegion) ? t(b('Kies een keukenregio.', 'Choose a cuisine region.')) : undefined}
              options={lists.cuisineRegions}
              value={draft.cuisineRegion}
              onChange={(value) => patchDraft({ cuisineRegion: value, cuisine: '', cuisineStyle: '' })}
            />
            {draft.cuisineRegion ? (
              <Choice
                label={t(b('Soort keuken', 'Cuisine'))}
                required
                error={showCuisineErrors && !filled(draft.cuisine) ? t(b('Kies een keuken.', 'Choose a cuisine.')) : undefined}
                options={requestCuisines}
                value={draft.cuisine}
                onChange={(value) => patchDraft({ cuisine: value, cuisineStyle: '' })}
              />
            ) : null}
            <Choice
              label={t(b('Vegetarisch', 'Vegetarian'))}
              options={lists.vegetarians}
              value={draft.vegetarian}
              onChange={(value) => {
                const vegetarian = value as RequestDraft['vegetarian'];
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
      ) : null}

      {step === 2 ? (
        <>
          <Card style={styles.deliveryCard}>
            <Choice
              label={t(b('Bezorging en service', 'Delivery & Services'))}
              options={lists.fulfilments}
              value={draft.fulfilment}
              onChange={(value) => {
                const fulfilment = value as Fulfilment;
                if (fulfilment === 'pickup') {
                  patchDraft({
                    fulfilment,
                    staff: '' as RequestDraft['staff'],
                    warm: '' as RequestDraft['warm'],
                    plates: '' as RequestDraft['plates'],
                    cutlery: '' as RequestDraft['cutlery'],
                    glasses: '' as RequestDraft['glasses'],
                  });
                  return;
                }
                if (fulfilment === 'delivery') {
                  patchDraft({ fulfilment, staff: '' as RequestDraft['staff'], warm: '' as RequestDraft['warm'], plates: 'no', cutlery: 'no', glasses: 'no' });
                  return;
                }
                patchDraft({ fulfilment: 'onsite', staff: 'yes', warm: 'yes', plates: 'no', cutlery: 'no', glasses: 'no', start: draft.start || '19:00', end: draft.end || '22:00' });
              }}
            />
          </Card>
          <Card>
            <Choice label={t(b('Serveervorm', 'Serving format'))} options={lists.formats} value={draft.format} onChange={(value) => patchDraft({ format: value as RequestDraft['format'] })} />
          </Card>
          <Card>
            <Choice
              label={t(b('Bediening', 'Staffed service'))}
              options={lists.yesNo}
              value={draft.staff}
              onChange={(value) => patchDraft({
                staff: value as RequestDraft['staff'],
                ...(value === 'yes' ? { start: draft.start || '19:00', end: draft.end || '22:00' } : {}),
              })}
            />
            <Choice label={t(b('Warmhoudbakken gewenst', 'Warming trays requested'))} options={lists.yesNo} value={draft.warm} onChange={(value) => patchDraft({ warm: value as RequestDraft['warm'] })} hint={t(b('Ook mogelijk met bediening.', 'Also possible with staff.'))} />
          </Card>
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
          <Card>
            <Choice label={t(b('Servies', 'Tableware'))} options={lists.ware} value={draft.ware} onChange={(value) => patchDraft({ ware: value as RequestDraft['ware'] })} />
            {draft.ware !== 'own' ? (
              <>
                <Choice label={t(b('Borden gewenst', 'Plates requested'))} options={lists.yesNo} value={draft.plates} onChange={(value) => patchDraft({ plates: value as RequestDraft['plates'] })} />
                <Choice label={t(b('Bestek gewenst', 'Cutlery requested'))} options={lists.yesNo} value={draft.cutlery} onChange={(value) => patchDraft({ cutlery: value as RequestDraft['cutlery'] })} />
                <Choice label={t(b('Glazen gewenst', 'Glasses requested'))} options={lists.yesNo} value={draft.glasses} onChange={(value) => patchDraft({ glasses: value as RequestDraft['glasses'] })} />
              </>
            ) : null}
          </Card>
          {draft.staff === 'yes' ? (
            <Card>
              <SectionTitle title={t(b('Werkzaamheden', 'Tasks'))} />
              {lists.tasks.map((task) => (
                <Choice key={task.key} label={optionText(task.label, lang)} options={lists.yesNo} value={draft.tasks[task.key]} onChange={(value) => patchTask(task.key, value as 'no' | 'yes')} />
              ))}
            </Card>
          ) : null}
        </>
      ) : null}

      {step === 3 ? (
        <>
          <Card>
            <Choice label={t(b('Drank gewenst', 'Drinks requested'))} options={lists.yesNo} value={draft.drinks} onChange={(value) => patchDraft({ drinks: value as RequestDraft['drinks'] })} />
            {draft.drinks === 'yes' ? <Choice label={t(b('Soort drank', 'Drink type'))} options={lists.drinkTypes} value={draft.drinkType} onChange={(value) => patchDraft({ drinkType: value as RequestDraft['drinkType'] })} /> : null}
            {editing && draft.drinks === 'yes' ? <Input label={t(b('Drankhoeveelheid / pakketwens', 'Drink quantity / package'))} value={draft.drinkQuantity} onChangeText={(value) => patchDraft({ drinkQuantity: value })} /> : null}
          </Card>
          <Card>
            <Choice label={t(b('Halal vereist', 'Halal required'))} options={lists.yesNo} value={draft.halal} onChange={(value) => patchDraft({ halal: value as RequestDraft['halal'] })} />
            <Choice label={t(b('Veganistische opties vereist', 'Vegan options required'))} options={lists.yesNo} value={draft.vegan} onChange={(value) => patchDraft({ vegan: value as RequestDraft['vegan'] })} />
            <Input label={t(b('Allergieën en kruisbesmettingseisen', 'Allergies and cross-contact requirements'))} value={draft.allergies} onChangeText={(value) => patchDraft({ allergies: value })} multiline />
            <Input label={t(b('Verboden ingrediënten / eiwitten', 'Forbidden ingredients / proteins'))} value={draft.forbidden} onChangeText={(value) => patchDraft({ forbidden: value })} multiline />
            {editing ? <Input label={t(b('Overige dieetwensen', 'Other dietary needs'))} value={draft.dietNotes} onChangeText={(value) => patchDraft({ dietNotes: value })} multiline /> : null}
          </Card>
          <Card>
            <Input label={t(b('Budget totaal (€ incl. btw), 0 = onbekend', 'Total budget (€ incl. VAT), 0 = unknown'))} value={draft.budget ? String(draft.budget) : ''} onChangeText={(value) => patchDraft({ budget: Number(value.replace(/[^0-9.]/g, '')) || 0 })} keyboardType="numeric" />
            <Input label={t(b('Opmerkingen / persoonlijke wensen', 'Comments / personal wishes'))} value={draft.comments} onChangeText={(value) => patchDraft({ comments: value })} multiline hint={t(b('Vermeld hier gerechten, drankhoeveelheden of andere dieetwensen.', 'Include specific dishes, drink quantities or other dietary needs.'))} />
          </Card>
        </>
      ) : null}

      {step === 4 ? (
        <>
          <RequestSummary request={draft} />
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

const OCCASION_CODES = new Set(['birthday', 'wedding', 'business', 'other']);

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
  const venueType = recordText(details, 'venue_type');
  return {
    eventName: occasion && eventType === occasion ? '' : eventType,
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
    drinks: yesNo(details.drinks),
    drinkType: drinkType === 'alcohol' || drinkType === 'both' ? drinkType : 'soft',
    drinkQuantity: recordText(details, 'drink_quantity'),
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
  consentRow: { padding: 12, borderRadius: 16, flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  checkbox: { width: 24, height: 24, borderRadius: 7, borderWidth: 1.5, borderColor: palette.line, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.surface },
  checkboxOn: { backgroundColor: palette.accent, borderColor: palette.accent },
  checkmark: { color: '#fff', fontWeight: '800' },
  consentText: { flex: 1, color: palette.ink },
});
