import { useUiText } from '@/localization/useUiText';
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useSaveOutcomeMutation, useSaveReviewMutation } from '@/api';
import { Button } from '@/flow2/components/Button';
import { Card } from '@/flow2/components/Card';
import { EmptyState } from '@/flow2/components/EmptyState';
import { Header } from '@/flow2/components/Header';
import { Icon } from '@/flow2/components/Icon';
import { Input } from '@/flow2/components/Input';
import { Notice } from '@/flow2/components/Notice';
import { Screen } from '@/flow2/components/Screen';
import { palette, radius } from '@/flow2/constants/theme';
import { useAppOptions } from '@/flow2/data/appOptions';
import { optionText } from '@/flow2/data/options';
import { useApp } from '@/flow2/state/app';
import { leading, useType } from '@/hooks/use-type';
import { useApp as useSession } from '@/state/store';

const APP_LOADED_AT = Date.now();

type RatingKey = 'overall' | 'food' | 'communication' | 'reliability' | 'value' | 'service';

const RATING_KEYS = new Set<RatingKey>(['overall', 'food', 'communication', 'reliability', 'value', 'service']);

export default function CustomerReviewScreen() {
  const ui = useUiText();
  const { providerId, requestId, providerName } = useLocalSearchParams<{ providerId: string; requestId?: string; providerName?: string }>();
  const { providers, requests, proposalsFor, lang, t } = useApp();
  const { session } = useSession();
  const reviewFields = useAppOptions().reviewFields.filter((field) => RATING_KEYS.has(field.value as RatingKey));
  const tx = (en: string) => t({ en, nl: en });
  const [selectedRequestId, setSelectedRequestId] = useState(requestId ?? '');
  const [ratings, setRatings] = useState<Record<RatingKey, number>>({ overall: 0, food: 0, communication: 0, reliability: 0, value: 0, service: 0 });
  const [body, setBody] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [confirmEvent, setConfirmEvent] = useState(false);
  const [saveOutcome] = useSaveOutcomeMutation();
  const [saveReview] = useSaveReviewMutation();
  const type = useType();

  const eligibleRequests = useMemo(() => requests.filter((request) =>
    new Date(request.date).getTime() < APP_LOADED_AT &&
    proposalsFor(request.id).some((proposal) => proposal.providerId === providerId && proposal.contactReleased),
  ), [providerId, proposalsFor, requests]);
  const selectedRequest = eligibleRequests.find((request) => request.id === selectedRequestId) ?? eligibleRequests[0];
  const reviewRequestId = selectedRequest?.id || requestId || '';
  const provider = providers.find((item) => item.id === providerId);
  const openedFromRequest = Boolean(providerId && reviewRequestId);

  const sendReview = async () => {
    if (!reviewRequestId || !providerId) return;
    if (reviewFields.some((field) => ratings[field.value as RatingKey] < 1 || ratings[field.value as RatingKey] > 5)) {
      setError(ui('Choose a star rating for every category.'));
      return;
    }
    if (!body.trim()) {
      setError(ui('Write about your experience.'));
      return;
    }
    if (!confirmEvent) {
      setError(ui('Confirm that the event took place and this caterer provided the service.'));
      return;
    }

    setError('');
    setSubmitting(true);
    try {
      await saveOutcome({ request_id: reviewRequestId, provider_id: providerId, outcome: 'happened' }).unwrap();
      await saveReview({ request_id: reviewRequestId, provider_id: providerId, ...ratings, body: body.trim() }).unwrap();
      setSubmitted(true);
    } catch (cause) {
      const failure = cause as { data?: { message?: unknown; error?: unknown }; message?: unknown };
      const message = failure.data?.message ?? failure.data?.error ?? failure.message;
      setError(typeof message === 'string' ? message : ui('Could not submit your review. Please try again.'));
    } finally {
      setSubmitting(false);
    }
  };

  if (!session.signedIn || session.mode !== 'customer') {
    return (
      <Screen header={<Header title={tx('Write a review')} back />}>
        <EmptyState
          icon="star"
          title={tx('Login required')}
          body={tx('Rating stars can only be done by registered users.')}
          action={tx('Log in')}
          onAction={() => router.push('/customer/auth?role=customer' as never)}
        />
      </Screen>
    );
  }

  if (!openedFromRequest && !eligibleRequests.length) {
    return (
      <Screen header={<Header title={tx('Write a review')} back />}>
        <EmptyState
          icon="star"
          title={tx('No eligible event yet')}
          body={ui('Verified reviews can be added after the event, once you confirm that this caterer served you.')}
          action={ui('Back to caterer')}
          onAction={() => router.back()}
        />
      </Screen>
    );
  }

  if (submitted) {
    return (
      <Screen header={<Header title={tx('Review submitted')} back />}>
        <Notice tone="success" title={tx('Thank you for your review')} body={tx('Your verified review has been submitted.')} />
        <Button label={tx('Back to caterer')} onPress={() => router.back()} />
      </Screen>
    );
  }

  return (
    <Screen header={<Header title={tx('Write a review')} subtitle={providerName || provider?.name || tx('Caterer')} back />}>
      <Notice tone="info" body={ui('Your review is linked to an event you confirmed with this caterer.')} />
      {eligibleRequests.length > 1 ? (
        <Card>
          <Text style={[styles.sectionTitle, { fontSize: type.cardTitle }]}>{ui('Choose the event')}<Text style={styles.required}> *</Text></Text>
          {eligibleRequests.map((request) => (
            <Pressable key={request.id} accessibilityRole="radio" accessibilityState={{ selected: selectedRequest?.id === request.id }} onPress={() => setSelectedRequestId(request.id)} style={styles.requestChoice}>
              <View style={[styles.radio, selectedRequest?.id === request.id && styles.radioSelected]} />
              <Text style={[styles.requestLabel, { fontSize: type.secondary }]}>{request.occasion} · {request.date}</Text>
            </Pressable>
          ))}
        </Card>
      ) : null}
      <Card style={styles.ratingsCard}>
        <Text style={[styles.sectionTitle, { fontSize: type.cardTitle }]}>{ui('Rate your experience')}<Text style={styles.required}> *</Text></Text>
        {reviewFields.map((field) => (
          <View key={field.value} style={styles.ratingRow}>
            <Text style={[styles.ratingLabel, { fontSize: type.secondary }]}>{optionText(field.label, lang)}</Text>
            <View style={styles.stars}>
              {[1, 2, 3, 4, 5].map((value) => (
                <Pressable key={value} accessibilityRole="button" accessibilityLabel={`${optionText(field.label, lang)}: ${value} ${ui('stars')}`} accessibilityState={{ selected: ratings[field.value as RatingKey] === value }} onPress={() => setRatings((current) => ({ ...current, [field.value]: value }))} hitSlop={4}>
                  <Icon name="star" color={ratings[field.value as RatingKey] >= value ? palette.gold : palette.line} size={23} filled={ratings[field.value as RatingKey] >= value} />
                </Pressable>
              ))}
            </View>
          </View>
        ))}
      </Card>
      <Card>
        <Input label={tx('Your review')} required value={body} onChangeText={setBody} placeholder={tx('How was your experience?')} multiline />
      </Card>
      <Pressable style={styles.confirmRow} onPress={() => setConfirmEvent((value) => !value)} accessibilityRole="checkbox" accessibilityState={{ checked: confirmEvent }}>
        <View style={[styles.checkbox, confirmEvent && styles.checkboxSelected]}>{confirmEvent ? <Icon name="check" color="#fff" size={14} /> : null}</View>
        <Text style={[styles.confirmText, { fontSize: type.secondary, lineHeight: leading(type.secondary, 6) }]}>{ui('I confirm the event happened and this caterer provided the service.')}<Text style={styles.required}> *</Text></Text>
      </Pressable>
      {error ? <Notice tone="error" body={error} /> : null}
      <Button label={tx('Submit review')} loading={submitting} onPress={() => void sendReview()} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  ratingsCard: { gap: 16 },
  sectionTitle: { color: palette.ink, fontWeight: '800' },
  ratingRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  ratingLabel: { flex: 1, color: palette.ink, fontWeight: '600' },
  stars: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  requestChoice: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 7 },
  radio: { width: 18, height: 18, borderRadius: radius.full, borderWidth: 1.5, borderColor: palette.line },
  radioSelected: { borderColor: palette.accent, backgroundColor: palette.accent },
  requestLabel: { flex: 1, color: palette.ink },
  confirmRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  checkbox: { width: 22, height: 22, borderWidth: 1.5, borderColor: palette.line, borderRadius: 6, alignItems: 'center', justifyContent: 'center' },
  checkboxSelected: { backgroundColor: palette.accent, borderColor: palette.accent },
  confirmText: { flex: 1, color: palette.ink },
  required: { color: palette.danger, fontWeight: '800' },
});
