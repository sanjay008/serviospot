import { useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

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
  useGetVendorReviewsQuery,
  useSaveCalendarMutation,
  useSavePreferencesMutation,
  useSaveReviewResponseMutation,
  useSaveSubscriptionMutation,
  useSaveTemplateMutation,
  useSaveVendorServicesMutation,
  useSaveVerificationMutation,
  type PlanName,
} from '@/api';
import { recordOf, rowsOf, textOf } from '@/api/mappers';
import { Button } from '@/flow2/components/Button';
import { Card } from '@/flow2/components/Card';
import { Header } from '@/flow2/components/Header';
import { Icon, type IconName } from '@/flow2/components/Icon';
import { Input } from '@/flow2/components/Input';
import { Notice } from '@/flow2/components/Notice';
import { Screen } from '@/flow2/components/Screen';
import { palette, shadowSoft } from '@/flow2/constants/theme';
import { useAppOptions } from '@/flow2/data/appOptions';
import { useApp as useFlow2 } from '@/flow2/state/app';
import { useType } from '@/hooks/use-type';
import { checkoutUrlOf, clearMollieSuccess, currentMollieSuccess, mollieReturnUrl, openMollieCheckout, paymentIdOf, paymentPlanOf, paymentStatusOf, publishMollieSuccess, rememberMollieCheckout, subscribeMollieSuccess } from '@/payments/mollie';
import { useApp as useSession } from '@/state/store';

const STEP_IDS = ['verification', 'services', 'availability', 'templates', 'reviews', 'subscription'] as const;

export default function CompleteProfileScreen() {
  const params = useLocalSearchParams<{ step?: string }>();
  const requested = STEP_IDS.includes(params.step as typeof STEP_IDS[number]) ? params.step : '';
  const { onboarding, t } = useFlow2();
  const appOptions = useAppOptions();
  const tx = (en: string) => t({ en, nl: en });
  const { session, restored } = useSession();
  const type = useType();
  const enabled = API_ENABLED && restored && session.signedIn && session.mode === 'provider';

  const vendorProfileQuery = useGetVendorProfileQuery(undefined, { skip: !enabled });
  const prefsQuery = useGetPreferencesQuery(undefined, { skip: !enabled });
  const calendarQuery = useGetCalendarQuery(undefined, { skip: !enabled });
  const templatesQuery = useGetTemplatesQuery(undefined, { skip: !enabled });
  const reviewsQuery = useGetVendorReviewsQuery(undefined, { skip: !enabled });
  const subscriptionQuery = useGetSubscriptionQuery(undefined, { skip: !enabled });
  const invoicesQuery = useGetInvoicesQuery(undefined, { skip: !enabled });
  const plansQuery = useGetPlansQuery(undefined, { skip: !enabled });

  const [saveVerification, verificationState] = useSaveVerificationMutation();
  const [saveVendorServices, servicesState] = useSaveVendorServicesMutation();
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
  const servicesDone = (savedServices.length > 0 || profileCategories.length > 0 || onboarding.cuisines.length > 0 || onboarding.capabilities.length > 0) && (savedRadius !== undefined || Boolean(onboarding.city.trim()));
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

  const run = async (id: string, action: () => Promise<unknown>, success: string) => {
    setStepFeedback(null);
    try {
      await action();
      if (success) setStepFeedback({ id, tone: 'success', message: success });
      void Promise.all([
        vendorProfileQuery.refetch(),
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
        : 'Could not save. Try again.';
      setStepFeedback({ id, tone: 'error', message });
      setOpenStep(id);
    }
  };

  const notice = (id: string) => stepFeedback?.id === id ? <Notice tone={stepFeedback.tone} body={stepFeedback.message} /> : null;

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
              <Input label={tx('Registered business name')} value={legalName} onChangeText={setLegalName} autoCapitalize="words" hint={tx('The legal name shown on your registration.')} />
              <Input label={tx('Chamber of Commerce number (KVK)')} value={kvk} onChangeText={setKvk} autoCapitalize="characters" />
              <Input label={tx('VAT / tax number (optional)')} value={vat} onChangeText={setVat} autoCapitalize="characters" />
              <Button label={tx('Save verification')} loading={verificationState.isLoading} onPress={() => void run('verification', () => saveVerification({ kvk_number: kvk.trim(), vat_number: vat.trim() || undefined, legal_name: legalName.trim() }).unwrap(), tx('Verification details submitted.'))} />
            </>
          ) : null}
          {step.id === 'services' ? (
            <>
              {notice('services')}
              <Text style={[styles.hint, { fontSize: type.small }]}>{tx('Customers use this information to find vendors who can serve their event.')}</Text>
              <Input label={tx('What do you provide?')} value={servicesText} onChangeText={setServicesText} placeholder={tx('Food, drinks, staff')} hint={tx('Separate each service with a comma.')} />
              <Input label={tx('Maximum travel distance (km)')} value={radiusKm} onChangeText={setRadiusKm} keyboardType="number-pad" />
              <Button label={tx('Save services')} loading={servicesState.isLoading} onPress={() => void run('services', () => saveVendorServices(servicesText.split(',').map((item) => item.trim()).filter(Boolean)).unwrap(), tx('Services saved.'))} />
              <Button label={tx('Save preferences')} loading={preferencesState.isLoading} variant="secondary" onPress={() => void run('services', () => savePreferences({ city: onboarding.city || undefined, radius_km: Number(radiusKm) || undefined, cuisines: onboarding.cuisines.length ? onboarding.cuisines : undefined }).unwrap(), tx('Preferences saved.'))} />
            </>
          ) : null}
          {step.id === 'availability' ? (
            <>
              {notice('availability')}
              <Input label={tx('Date (year-month-day)')} value={calendarDate} onChangeText={setCalendarDate} autoCapitalize="none" hint={tx('Example: 2026-12-25')} />
              <Button label={tx('Mark available')} loading={calendarState.isLoading} onPress={() => void run('availability', () => saveCalendar({ date: calendarDate.trim(), status: 'available' }).unwrap(), tx('Calendar day saved.'))} />
              <Button label={tx('Mark unavailable')} variant="secondary" loading={calendarState.isLoading} onPress={() => void run('availability', () => saveCalendar({ date: calendarDate.trim(), status: 'unavailable' }).unwrap(), tx('Calendar day saved.'))} />
            </>
          ) : null}
          {step.id === 'templates' ? (
            <>
              {notice('templates')}
              <Input label={tx('Template name (only you can see this)')} value={templateName} onChangeText={setTemplateName} />
              <Input label={tx('Message customers will receive')} value={templateMessage} onChangeText={setTemplateMessage} multiline />
              <Button label={tx('Save template')} loading={templateState.isLoading} onPress={() => void run('templates', () => saveTemplate({ name: templateName.trim(), body: { message: templateMessage.trim() } }).unwrap(), tx('Template saved.'))} />
              {templateRows.slice(0, 3).map((row) => {
                const id = String(row.id ?? row.template_id ?? '');
                if (!id) return null;
                return <Button key={id} label={`${tx('Delete')} ${textOf(row, 'name') || id}`} variant="danger" loading={deleteTemplateState.isLoading} onPress={() => void run('templates', () => deleteTemplate(id).unwrap(), tx('Template deleted.'))} />;
              })}
            </>
          ) : null}
          {step.id === 'reviews' ? (
            <>
              {notice('reviews')}
              {firstOpenReview ? (
                <>
                  <Text style={[styles.hint, { fontSize: type.secondary }]}>{textOf(firstOpenReview, 'body', 'comment') || tx('Customer review')}</Text>
                  <Input label={tx('Your response')} value={reviewReply} onChangeText={setReviewReply} multiline />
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
              {(planOptions.length ? planOptions : appOptions.plans.map((item) => item.value).filter((code): code is PlanName => code === 'free' || code === 'gold' || code === 'platinum')).map((plan) => {
                const planRow = rowsOf(plansQuery.data).find((row) => String(row.code ?? row.plan ?? '') === plan);
                const cents = typeof planRow?.price_cents === 'number' ? planRow.price_cents : null;
                const priceLabel = cents != null && cents > 0 ? ` · €${(cents / 100).toFixed(2)}` : '';
                return (
                  <Button
                    key={plan}
                    label={plan === 'free' ? tx('Switch to free') : mollieReady ? `Pay for ${plan}${priceLabel}` : `Switch to ${plan}${priceLabel}`}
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
                      if (!checkoutUrl || !paymentId) throw new Error('The server did not return a Mollie checkout link.');
                      rememberMollieCheckout(paymentId, plan);
                      await openMollieCheckout(checkoutUrl);
                      const statusReply = await getMolliePayment({ payment_id: paymentId }).unwrap();
                      const status = paymentStatusOf(statusReply);
                      if (status !== 'paid' && status !== 'authorized') {
                        throw new Error(status === 'canceled' || status === 'cancelled' || status === 'expired' || status === 'failed'
                          ? 'Mollie did not complete this payment.'
                          : 'Payment is still pending. The plan updates when Mollie confirms it.');
                      }
                      publishMollieSuccess(paymentPlanOf(statusReply) || plan);
                      void subscriptionQuery.refetch();
                      void invoicesQuery.refetch();
                    }, mollieReady && plan !== 'free' ? '' : `Plan set to ${plan}.`)}
                  />
                );
              })}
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
          <Text style={[styles.status, { fontSize: type.micro }, done ? styles.statusDone : styles.statusPending]}>{done ? 'Done' : 'Pending'}</Text>
        </Pressable>
        {expanded ? <View style={styles.stepBody}>{children}</View> : null}
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  hint: { color: palette.muted, lineHeight: 20 },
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
