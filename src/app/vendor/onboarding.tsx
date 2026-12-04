import { router } from 'expo-router';
import { useEffect, useRef, useState, type MutableRefObject, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { useGetVendorOnboardingQuery, useSaveVendorOnboardingMutation } from '@/api';
import { Button } from '@/flow2/components/Button';
import { Card } from '@/flow2/components/Card';
import { ChipGroup } from '@/flow2/components/Chip';
import { Field } from '@/flow2/components/Field';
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

const FIELD_ORDER = [
  'full_name', 'email', 'phone', 'profile_name', 'business_name', 'kvk', 'street', 'house_number', 'postcode', 'city',
  'cuisines', 'cuisine_styles', 'capabilities', 'snacks',
  'delivery', 'pickup', 'onsite', 'radius_km', 'lead_days',
  'min_delivery', 'max_delivery', 'min_pickup', 'max_pickup', 'min_onsite', 'max_onsite',
  'description', 'from_price', 'trial_consent', 'terms',
];

function errorsOf(value: unknown) {
  if (!value || typeof value !== 'object') return {};
  const record = value as Record<string, unknown>;
  const nested = record.data && typeof record.data === 'object' && !Array.isArray(record.data) ? record.data as Record<string, unknown> : undefined;
  const source = record.errors ?? nested?.errors;
  if (!source || typeof source !== 'object' || Array.isArray(source)) return {};
  const errors: Record<string, string> = {};
  for (const [key, item] of Object.entries(source)) {
    const text = Array.isArray(item) ? item.find((entry) => typeof entry === 'string' && entry.trim()) : item;
    if (typeof text === 'string' && text.trim()) errors[key] = text.trim();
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
  const nested = reply.onboarding && typeof reply.onboarding === 'object' && !Array.isArray(reply.onboarding) ? reply.onboarding as Record<string, unknown> : undefined;
  return nested ?? reply;
}

function textField(record: Record<string, unknown>, key: string) {
  const value = record[key];
  return typeof value === 'string' ? value : undefined;
}

function draftFromSaved(reply: Record<string, unknown>) {
  const saved = savedRecord(reply);
  const cuisines = stringList(saved.cuisines);
  const cuisineStyles = stringList(saved.cuisine_styles);
  const capabilities = stringList(saved.capabilities);
  const snacks = stringList(saved.snacks);
  return {
    ...(textField(saved, 'full_name') !== undefined ? { name: textField(saved, 'full_name') } : {}),
    ...(textField(saved, 'email') !== undefined ? { email: textField(saved, 'email') } : {}),
    ...(textField(saved, 'profile_name') !== undefined ? { profileName: textField(saved, 'profile_name') } : {}),
    ...(textField(saved, 'business_name') !== undefined ? { company: textField(saved, 'business_name') } : {}),
    ...(textField(saved, 'kvk') !== undefined ? { kvk: textField(saved, 'kvk') } : {}),
    ...(textField(saved, 'street') !== undefined ? { street: textField(saved, 'street') } : {}),
    ...(textField(saved, 'house_number') !== undefined ? { house: textField(saved, 'house_number') } : {}),
    ...(textField(saved, 'postcode') !== undefined ? { postal: textField(saved, 'postcode') } : {}),
    ...(textField(saved, 'city') !== undefined ? { city: textField(saved, 'city') } : {}),
    ...(cuisines ? { cuisines } : {}),
    ...(cuisineStyles ? { cuisineStyles } : {}),
    ...(capabilities ? { capabilities } : {}),
    ...(snacks ? { snacks } : {}),
  };
}

function customValues(selected: string[], known: AppChoice[]) {
  const codes = new Set(known.map((item) => item.value));
  return selected.filter((item) => !codes.has(item));
}

function withCustom(known: AppChoice[], selected: string[]): AppChoice[] {
  return [...known, ...customValues(selected, known).map((value) => ({ value, label: { nl: value, en: value } }))];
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
  const { onboarding, patchOnboarding, submitOnboarding, lang, t } = useApp();
  const tx = (en: string) => t({ en, nl: en });
  const { hydrate, session } = useSessionApp();
  const type = useType();
  const [step, setStep] = useState(0);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [scrollTarget, setScrollTarget] = useState<{ key: string; at: number } | null>(null);
  const scrollRef = useRef<ScrollView>(null);
  const anchors = useRef<Record<string, View | null>>({});
  const lists = useAppOptions();
  const [saveVendorOnboarding, { isLoading: saving }] = useSaveVendorOnboardingMutation();
  const savedOnboarding = useGetVendorOnboardingQuery(undefined, { skip: !session.signedIn || session.mode !== 'provider' });
  const seededName = useRef(false);
  const restoredWizard = useRef(false);

  useEffect(() => {
    if (!session.signedIn || session.mode !== 'provider') return;
    const writtenName = /[A-Za-z]/.test(session.name) ? session.name.trim() : '';
    patchOnboarding({
      email: session.email,
      emailRequired: !session.email,
      phone: session.phone,
      accountCreated: true,
      emailVerified: Boolean(session.email),
      phoneVerified: Boolean(session.phone),
      ...(seededName.current ? {} : { name: writtenName, profileName: writtenName }),
    });
    seededName.current = true;
  }, [session.signedIn, session.mode, session.name, session.email, session.phone, patchOnboarding]);

  useEffect(() => {
    if (restoredWizard.current || !savedOnboarding.data) return;
    const saved = savedRecord(savedOnboarding.data);
    if (!saved) return;
    restoredWizard.current = true;
    patchOnboarding(draftFromSaved(saved));
    const done = new Set(numberList(saved.completed_steps));
    const next = [1, 2, 3, 4, 5].find((item) => !done.has(item)) ?? 5;
    setStep(Math.max(0, Math.min(4, next - 1)));
  }, [savedOnboarding.data, patchOnboarding]);

  const optionLabel = (items: AppChoice[], code: string) => labelOf(items, code, lang);
  const steps = [tx('Personal'), tx('Cuisine'), tx('Delivery'), tx('Profile'), tx('Review')];
  const subtitles = [
    tx('Your name, business, and private address.'),
    tx('Cuisines and what you can offer.'),
    tx('How you deliver, and the guest limits for each option.'),
    tx('A short description and your starting price.'),
    tx('Check everything, then confirm.'),
  ];

  const body = (apiStep: number) => ({
    step: apiStep,
    email: onboarding.email.trim().toLowerCase(),
    full_name: onboarding.name.trim(),
    profile_name: onboarding.profileName.trim(),
    provider_type: 'business' as const,
    business_name: onboarding.company.trim(),
    ...(onboarding.kvk.trim() ? { kvk: onboarding.kvk.trim() } : {}),
    street: onboarding.street.trim(),
    ...(onboarding.house.trim() ? { house_number: onboarding.house.trim() } : {}),
    postcode: onboarding.postal.trim().toUpperCase(),
    city: onboarding.city.trim(),
    delivery: onboarding.delivery,
    pickup: onboarding.pickup,
    onsite: onboarding.onsite,
    radius_km: onboarding.radius,
    cuisines: onboarding.cuisines,
    cuisine_styles: onboarding.cuisineStyles,
    capabilities: onboarding.capabilities,
    snacks: onboarding.snacks ?? [],
    custom_cuisines: customValues(onboarding.cuisines, lists.cuisines),
    custom_offers: customValues(onboarding.capabilities, lists.offeringCategories),
    custom_snacks: customValues(onboarding.snacks ?? [], lists.snacks),
    min_delivery: onboarding.minDelivery,
    max_delivery: onboarding.maxDelivery,
    min_pickup: onboarding.minPickup,
    max_pickup: onboarding.maxPickup,
    min_onsite: onboarding.minOnsite,
    max_onsite: onboarding.maxOnsite,
    lead_days: onboarding.leadDays,
    description: onboarding.description.trim(),
    from_price: onboarding.fromPrice.trim(),
    trial_consent: onboarding.trialConsent,
    terms: onboarding.terms,
  });

  const stepNumber = (value: unknown) => {
    if (typeof value === 'number' && Number.isFinite(value)) return value;
    if (typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value))) return Number(value);
    return null;
  };

  const showIssues = (message: string, errors: Record<string, string>) => {
    setFieldErrors(errors);
    const fieldMessages = Object.values(errors);
    setError(message && !fieldMessages.includes(message) ? message : '');
    const first = FIELD_ORDER.find((key) => errors[key]);
    if (first) setScrollTarget({ key: first, at: Date.now() });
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
    }, 60);
    return () => clearTimeout(timer);
  }, [scrollTarget]);

  const advance = (reply: Record<string, unknown>, apiStep: number) => {
    const completed = stepNumber(reply.step_completed);
    if (completed === apiStep) {
      setFieldErrors({});
      setError('');
      patchOnboarding(draftFromSaved(reply));
      setStep(Math.min(steps.length - 1, apiStep));
      return true;
    }
    const nextStep = stepNumber(reply.next_step);
    if (nextStep != null && nextStep >= 1 && nextStep <= steps.length) setStep(nextStep - 1);
    showIssues(typeof reply.message === 'string' ? reply.message.trim() : '', errorsOf(reply));
    return false;
  };

  const next = async () => {
    setError('');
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
    setStep((current) => Math.max(0, current - 1));
  };

  const clearField = (key: string) => {
    setFieldErrors((current) => {
      if (!current[key]) return current;
      const next = { ...current };
      delete next[key];
      return next;
    });
  };

  const submit = async () => {
    setError('');
    try {
      const saved = await saveVendorOnboarding(body(5)).unwrap();
      const completed = stepNumber(saved.step_completed);
      if (completed !== 5 && Number(saved.vendor_profile_complete) !== 1) {
        showIssues(typeof saved.message === 'string' ? saved.message.trim() : '', errorsOf(saved));
        return;
      }
      if (typeof saved.email === 'string') patchOnboarding({ email: saved.email, emailRequired: false });
      hydrate({ session: { ...(typeof saved.email === 'string' ? { email: saved.email } : {}), hasProviderProfile: true, vendorProfileComplete: 1 } });
      submitOnboarding();
      router.replace('/vendor' as never);
    } catch (failure) {
      showIssues(apiMessage(failure, ''), errorsOf(failure));
    }
  };

  const toggleList = (key: 'cuisines' | 'cuisineStyles' | 'capabilities' | 'snacks', value: string) => {
    const current = onboarding[key] ?? [];
    patchOnboarding({ [key]: current.includes(value) ? current.filter((item) => item !== value) : [...current, value] });
  };

  const addChoice = (key: 'cuisines' | 'capabilities' | 'snacks', label: string, known: AppChoice[]) => {
    const name = label.trim();
    if (!name) return;
    const match = known.find((item) => item.value.toLowerCase() === name.toLowerCase() || optionLabel([item], item.value).toLowerCase() === name.toLowerCase());
    const value = match?.value ?? name;
    const current = onboarding[key] ?? [];
    if (!current.includes(value)) patchOnboarding({ [key]: [...current, value] });
  };

  return (
    <Screen
      scrollRef={scrollRef}
      liftFooter={false}
      header={<Header title={tx('Provider onboarding')} subtitle={tx(`Step ${step + 1} of 5`)} prominent />}
      footer={
        <View style={styles.footerRow}>
          {step > 0 ? <Button label={tx('Back')} variant="secondary" onPress={back} style={styles.footerBtn} /> : null}
          {step < steps.length - 1 ? (
            <Button label={tx('Next')} loading={saving} onPress={() => void next()} style={styles.footerBtn} />
          ) : (
            <Button label={tx('Confirm & submit')} onPress={() => void submit()} loading={saving} style={styles.footerBtn} />
          )}
        </View>
      }>
      <ProgressSteps
        steps={steps}
        current={step}
        onPress={(index) => { if (index < step) { setError(''); setStep(index); } }}
        title={steps[step]}
        subtitle={subtitles[step]}
        showCount={false}
      />
      {error ? <Notice tone="error" body={error} /> : null}

      {step === 0 ? (
        <View style={styles.page}>
          <Card>
            <SectionTitle title={tx('Personal details')} subtitle={tx('This is who we contact. Customers do not see your private address.')} />
            <FieldAnchor name="full_name" anchors={anchors}>
              <Input label={tx('Full name')} value={onboarding.name} error={fieldErrors.full_name} onChangeText={(value) => { clearField('full_name'); patchOnboarding({ name: value }); }} placeholder={tx('Your name')} autoCapitalize="words" />
            </FieldAnchor>
            <FieldAnchor name="email" anchors={anchors}>
              <Input label={tx('Email')} value={onboarding.email} error={fieldErrors.email} onChangeText={(value) => { clearField('email'); patchOnboarding({ email: value, emailVerified: false }); }} placeholder="you@example.com" keyboardType="email-address" autoCapitalize="none" />
            </FieldAnchor>
            <FieldAnchor name="phone" anchors={anchors}>
              <Row label={tx('Phone')} value={onboarding.phone || '—'} error={fieldErrors.phone} />
            </FieldAnchor>
          </Card>
          <Card>
            <SectionTitle title={tx('Business')} subtitle={tx('The name customers see on your profile.')} />
            <FieldAnchor name="profile_name" anchors={anchors}>
              <Input label={tx('Public profile name')} value={onboarding.profileName} error={fieldErrors.profile_name} onChangeText={(value) => { clearField('profile_name'); patchOnboarding({ profileName: value }); }} autoCapitalize="words" />
            </FieldAnchor>
            <FieldAnchor name="business_name" anchors={anchors}>
              <Input label={tx('Business name')} value={onboarding.company} error={fieldErrors.business_name} onChangeText={(value) => { clearField('business_name'); patchOnboarding({ company: value }); }} autoCapitalize="words" />
            </FieldAnchor>
            <FieldAnchor name="kvk" anchors={anchors}>
              <Input label={tx('KvK number — optional')} value={onboarding.kvk} error={fieldErrors.kvk} onChangeText={(value) => { clearField('kvk'); patchOnboarding({ kvk: value }); }} autoCapitalize="none" />
            </FieldAnchor>
          </Card>
          <Card>
            <SectionTitle title={tx('Private address')} subtitle={tx('Used for your service area. Not shown publicly.')} />
            <FieldAnchor name="street" anchors={anchors}>
              <Input label={tx('Street')} value={onboarding.street} error={fieldErrors.street} onChangeText={(value) => { clearField('street'); patchOnboarding({ street: value }); }} autoCapitalize="words" />
            </FieldAnchor>
            <FieldAnchor name="house_number" anchors={anchors}>
              <Input label={tx('House number')} value={onboarding.house} error={fieldErrors.house_number} onChangeText={(value) => { clearField('house_number'); patchOnboarding({ house: value }); }} autoCapitalize="none" />
            </FieldAnchor>
            <FieldAnchor name="postcode" anchors={anchors}>
              <Input label={tx('Postcode')} value={onboarding.postal} error={fieldErrors.postcode} onChangeText={(value) => { clearField('postcode'); patchOnboarding({ postal: value }); }} autoCapitalize="characters" />
            </FieldAnchor>
            <FieldAnchor name="city" anchors={anchors}>
              <Input label={tx('City')} value={onboarding.city} error={fieldErrors.city} onChangeText={(value) => { clearField('city'); patchOnboarding({ city: value }); }} autoCapitalize="words" />
            </FieldAnchor>
          </Card>
        </View>
      ) : null}

      {step === 1 ? (
        <View style={styles.page}>
          <AddChoices
            title={tx('Cuisines')}
            subtitle={tx('Choose every cuisine you cook, or add your own.')}
            field="cuisines"
            options={withCustom(lists.cuisines, onboarding.cuisines)}
            selected={onboarding.cuisines}
            labelOf={(value) => optionLabel(withCustom(lists.cuisines, onboarding.cuisines), value)}
            error={fieldErrors.cuisines}
            placeholder={tx('Your cuisine')}
            anchors={anchors}
            onToggle={(value) => { clearField('cuisines'); toggleList('cuisines', value); }}
            onAdd={(label) => { clearField('cuisines'); addChoice('cuisines', label, lists.cuisines); }}
          />
          {onboarding.cuisines.includes('surinamese') ? (
            <Card>
              <SectionTitle title={tx('Surinamese styles')} subtitle={tx('Shown because you selected Surinamese.')} />
              <FieldAnchor name="cuisine_styles" anchors={anchors}>
                <Field>
                  <ChipGroup options={lists.cuisineStyles.map((item) => item.value)} selected={onboarding.cuisineStyles} onToggle={(value) => { clearField('cuisine_styles'); toggleList('cuisineStyles', value); }} labelOf={(value) => optionLabel(lists.cuisineStyles, value)} />
                </Field>
                <FieldNote message={fieldErrors.cuisine_styles} />
              </FieldAnchor>
            </Card>
          ) : null}
          <AddChoices
            title={tx('What can you offer?')}
            subtitle={tx('Food, drinks, staff, and anything else you provide.')}
            field="capabilities"
            options={withCustom(lists.offeringCategories, onboarding.capabilities)}
            selected={onboarding.capabilities}
            labelOf={(value) => optionLabel(withCustom(lists.offeringCategories, onboarding.capabilities), value)}
            error={fieldErrors.capabilities}
            placeholder={tx('Your offer')}
            anchors={anchors}
            onToggle={(value) => { clearField('capabilities'); toggleList('capabilities', value); }}
            onAdd={(label) => { clearField('capabilities'); addChoice('capabilities', label, lists.offeringCategories); }}
          />
          <AddChoices
            title={tx('Snacks')}
            subtitle={tx('Choose the snacks you serve, or add your own.')}
            field="snacks"
            options={withCustom(lists.snacks, onboarding.snacks ?? [])}
            selected={onboarding.snacks ?? []}
            labelOf={(value) => optionLabel(withCustom(lists.snacks, onboarding.snacks ?? []), value)}
            error={fieldErrors.snacks}
            placeholder={tx('Your snack')}
            anchors={anchors}
            onToggle={(value) => { clearField('snacks'); toggleList('snacks', value); }}
            onAdd={(label) => { clearField('snacks'); addChoice('snacks', label, lists.snacks); }}
          />
        </View>
      ) : null}

      {step === 2 ? (
        <View style={styles.page}>
          <Card>
            <SectionTitle title={tx('How do you fulfil orders?')} subtitle={tx('Turn on every option you offer. Guest limits appear under each one.')} />
            <FieldAnchor name="delivery" anchors={anchors}>
              <Field>
                <ChipGroup
                  options={lists.vendorFulfilments.map((item) => item.value)}
                  selected={[onboarding.delivery && 'delivery', onboarding.pickup && 'pickup', onboarding.onsite && 'onsite'].filter(Boolean) as string[]}
                  onToggle={(value) => { clearField(value); patchOnboarding(value === 'delivery' ? { delivery: !onboarding.delivery } : value === 'pickup' ? { pickup: !onboarding.pickup } : { onsite: !onboarding.onsite }); }}
                  labelOf={(value) => optionLabel(lists.vendorFulfilments, value)}
                />
              </Field>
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
          {onboarding.delivery ? (
            <Card>
              <SectionTitle title={tx('Delivery')} subtitle={tx('Minimum and maximum guests for delivery.')} />
              <FieldAnchor name="min_delivery" anchors={anchors}>
                <Stepper label={tx('Minimum guests')} value={onboarding.minDelivery} onChange={(value) => { clearField('min_delivery'); patchOnboarding({ minDelivery: value }); }} min={1} max={500} />
                <FieldNote message={fieldErrors.min_delivery} />
              </FieldAnchor>
              <FieldAnchor name="max_delivery" anchors={anchors}>
                <Stepper label={tx('Maximum guests')} value={onboarding.maxDelivery} onChange={(value) => { clearField('max_delivery'); patchOnboarding({ maxDelivery: value }); }} min={1} max={1000} />
                <FieldNote message={fieldErrors.max_delivery} />
              </FieldAnchor>
            </Card>
          ) : null}
          {onboarding.pickup ? (
            <Card>
              <SectionTitle title={tx('Pickup')} subtitle={tx('Minimum and maximum guests for pickup.')} />
              <FieldAnchor name="min_pickup" anchors={anchors}>
                <Stepper label={tx('Minimum guests')} value={onboarding.minPickup} onChange={(value) => { clearField('min_pickup'); patchOnboarding({ minPickup: value }); }} min={1} max={500} />
                <FieldNote message={fieldErrors.min_pickup} />
              </FieldAnchor>
              <FieldAnchor name="max_pickup" anchors={anchors}>
                <Stepper label={tx('Maximum guests')} value={onboarding.maxPickup} onChange={(value) => { clearField('max_pickup'); patchOnboarding({ maxPickup: value }); }} min={1} max={1000} />
                <FieldNote message={fieldErrors.max_pickup} />
              </FieldAnchor>
            </Card>
          ) : null}
          {onboarding.onsite ? (
            <Card>
              <SectionTitle title={tx('On-site')} subtitle={tx('Minimum and maximum guests for on-site service.')} />
              <FieldAnchor name="min_onsite" anchors={anchors}>
                <Stepper label={tx('Minimum guests')} value={onboarding.minOnsite} onChange={(value) => { clearField('min_onsite'); patchOnboarding({ minOnsite: value }); }} min={1} max={500} />
                <FieldNote message={fieldErrors.min_onsite} />
              </FieldAnchor>
              <FieldAnchor name="max_onsite" anchors={anchors}>
                <Stepper label={tx('Maximum guests')} value={onboarding.maxOnsite} onChange={(value) => { clearField('max_onsite'); patchOnboarding({ maxOnsite: value }); }} min={1} max={1000} />
                <FieldNote message={fieldErrors.max_onsite} />
              </FieldAnchor>
            </Card>
          ) : null}
        </View>
      ) : null}

      {step === 3 ? (
        <View style={styles.page}>
          <Card>
            <SectionTitle title={tx('Public profile')} subtitle={tx('Customers read this before they send a request.')} />
            <FieldAnchor name="description" anchors={anchors}>
              <Input label={tx('Profile description')} value={onboarding.description} error={fieldErrors.description} onChangeText={(value) => { clearField('description'); patchOnboarding({ description: value }); }} multiline hint={fieldErrors.description ? undefined : tx('At least 20 characters.')} />
            </FieldAnchor>
            <FieldAnchor name="from_price" anchors={anchors}>
              <Input label={tx('Starting price per guest (€ incl. VAT) — optional')} value={onboarding.fromPrice} error={fieldErrors.from_price} onChangeText={(value) => { clearField('from_price'); patchOnboarding({ fromPrice: value }); }} keyboardType="numeric" />
            </FieldAnchor>
          </Card>
          <Card>
            <SectionTitle title={tx('Full plan · 6 months free')} subtitle={tx('Starts after approval. No billing details now.')} />
            <Text style={[styles.paragraph, { fontSize: type.secondary, lineHeight: leading(type.secondary, 7) }]}>{tx('After the free period you choose a paid plan or Free. Without an active plan, new leads stop.')}</Text>
            <FieldAnchor name="trial_consent" anchors={anchors}>
              <CheckRow checked={onboarding.trialConsent} onPress={() => { clearField('trial_consent'); patchOnboarding({ trialConsent: !onboarding.trialConsent }); }} label={tx('I understand the free period and the plan choice after.')} />
              <FieldNote message={fieldErrors.trial_consent} />
            </FieldAnchor>
          </Card>
        </View>
      ) : null}

      {step === 4 ? (
        <View style={styles.page}>
          <Card>
            <SectionTitle title={tx('Summary')} subtitle={tx('Go back if something needs a change.')} />
            <Row label={tx('Full name')} value={onboarding.name || '—'} />
            <Row label={tx('Profile name')} value={onboarding.profileName || '—'} />
            <Row label={tx('Business name')} value={onboarding.company || '—'} />
            <Row label={tx('City')} value={onboarding.city || '—'} />
            <Row label={tx('Service area')} value={`${onboarding.radius} km`} />
            <Row label={tx('Cuisines')} value={String(onboarding.cuisines.length)} />
            <Row label={tx('Offerings')} value={String(onboarding.capabilities.length)} />
            <Row label={tx('Fulfilment')} value={[onboarding.delivery && tx('Delivery'), onboarding.pickup && tx('Pickup'), onboarding.onsite && tx('On-site')].filter(Boolean).join(', ') || '—'} />
            <Row label={tx('Starting price')} value={onboarding.fromPrice ? `€ ${onboarding.fromPrice}` : '—'} />
          </Card>
          <FieldAnchor name="terms" anchors={anchors}>
            <CheckRow checked={onboarding.terms} onPress={() => { clearField('terms'); patchOnboarding({ terms: !onboarding.terms }); }} label={tx('I confirm my details are accurate and accept the terms.')} />
            <FieldNote message={fieldErrors.terms} />
          </FieldAnchor>
        </View>
      ) : null}
    </Screen>
  );
}

function AddChoices({
  title,
  subtitle,
  field,
  options,
  selected,
  labelOf: labelFor,
  error,
  placeholder,
  anchors,
  onToggle,
  onAdd,
}: {
  title: string;
  subtitle: string;
  field: string;
  options: AppChoice[];
  selected: string[];
  labelOf: (value: string) => string;
  error?: string;
  placeholder: string;
  anchors: MutableRefObject<Record<string, View | null>>;
  onToggle: (value: string) => void;
  onAdd: (label: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const add = () => {
    onAdd(draft);
    setDraft('');
    setOpen(false);
  };
  return (
    <Card>
      <View style={styles.choiceHead}>
        <View style={styles.choiceCopy}>
          <SectionTitle title={title} subtitle={subtitle} />
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel={`Add ${title}`} onPress={() => setOpen((current) => !current)} style={styles.addButton}>
          <Icon name="plus" color={palette.white} size={18} />
        </Pressable>
      </View>
      {open ? <Input label={placeholder} value={draft} onChangeText={setDraft} autoCapitalize="words" rightAction={{ label: 'Add', onPress: add }} /> : null}
      <FieldAnchor name={field} anchors={anchors}>
        <Field>
          <ChipGroup options={options.map((item) => item.value)} selected={selected} onToggle={onToggle} labelOf={labelFor} />
        </Field>
        <FieldNote message={error} />
      </FieldAnchor>
    </Card>
  );
}

function FieldAnchor({ name, anchors, children }: { name: string; anchors: MutableRefObject<Record<string, View | null>>; children: ReactNode }) {
  return <View ref={(node) => { anchors.current[name] = node; }} collapsable={false}>{children}</View>;
}

function FieldNote({ message }: { message?: string }) {
  const type = useType();
  if (!message) return null;
  return <Text style={[styles.fieldError, { fontSize: type.helper, lineHeight: leading(type.helper, 4) }]}>{message}</Text>;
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

function CheckRow({ checked, onPress, label }: { checked: boolean; onPress: () => void; label: string }) {
  const type = useType();
  return (
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked }} onPress={onPress} style={styles.checkRow}>
      <View style={[styles.checkbox, checked && styles.checkboxOn]}>{checked ? <Text style={[styles.checkmark, { fontSize: type.body, lineHeight: leading(type.body, 3) }]}>✓</Text> : null}</View>
      <Text style={[styles.checkText, { fontSize: type.secondary, lineHeight: leading(type.secondary, 6) }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  page: { gap: 16 },
  choiceHead: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  choiceCopy: { flex: 1 },
  addButton: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.accentDark, marginTop: 2 },
  footerRow: { flexDirection: 'row', gap: 10 },
  footerBtn: { flex: 1 },
  paragraph: { color: palette.ink },
  fieldError: { color: palette.danger, fontWeight: '600' },
  rowWrap: { gap: 4 },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 6 },
  rowLabel: { flex: 1, color: palette.muted },
  rowValue: { flex: 1, fontWeight: '700', color: palette.ink, textAlign: 'right' },
  checkRow: { flexDirection: 'row', gap: 10, alignItems: 'flex-start', paddingVertical: 4 },
  checkbox: { width: 24, height: 24, borderRadius: 7, borderWidth: 1.5, borderColor: palette.line, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.surface },
  checkboxOn: { backgroundColor: palette.accent, borderColor: palette.accent },
  checkmark: { color: '#fff', fontWeight: '800' },
  checkText: { flex: 1, color: palette.ink },
});
