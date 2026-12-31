import { market } from '@/components/MarketDesign';
import { changedPackageFields, packageDraft, packageImagePayload, packageImageUrl, savedPackageImage } from '@/flow2/data/packages';
import { pickPackageImage } from '@/flow2/data/pickVendorImage';
import { useUiText } from '@/localization/useUiText';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { Pressable, type ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';

import { API_ENABLED, useGetVendorDashboardQuery, useGetVendorOfferingsQuery, useGetVendorProfileQuery, useSaveOfferingMutation, useUpdateOfferingMutation, type VendorOffering, type ApiFailure } from '@/api';
import { fieldErrorsOf } from '@/api/fieldErrors';
import { canActivatePackages, isUpgradeRequired, upgradePayloadOf } from '@/payments/planFeatures';
import { UpgradePrompt } from '@/flow2/components/UpgradePrompt';
import { usePackageOptions } from '@/flow2/data/usePackageOptions';
import { useApp as useSession } from '@/state/store';
import { Button } from '@/flow2/components/Button';
import { Card } from '@/flow2/components/Card';
import { Field } from '@/flow2/components/Field';
import { Header } from '@/flow2/components/Header';
import { Icon } from '@/flow2/components/Icon';
import { Input } from '@/flow2/components/Input';
import { Notice } from '@/flow2/components/Notice';
import { Screen } from '@/flow2/components/Screen';
import { palette } from '@/flow2/constants/theme';
import { useType } from '@/hooks/use-type';

export default function AddPackageScreen() {
  const ui = useUiText();
  const { offering_id } = useLocalSearchParams<{ offering_id?: string }>();
  const { session, restored } = useSession();
  const enabled = API_ENABLED && restored && session.signedIn && session.mode === 'provider' && session.hasProviderProfile;
  const query = useGetVendorOfferingsQuery(undefined, { skip: !enabled });
  const profileQuery = useGetVendorProfileQuery(undefined, { skip: !enabled });
  const dashboardQuery = useGetVendorDashboardQuery(undefined, { skip: !enabled });
  const canActivate = canActivatePackages(query.data, profileQuery.data, dashboardQuery.data);
  const item = query.data?.offerings?.find(row => String(row.offering_id ?? row.id) === offering_id);
  if (offering_id && !item) {
    return (
      <Screen header={<Header title={ui('Edit package')} back />} loading={!restored || query.isFetching}>
        <Notice tone="error" body={ui('Package unavailable')} />
        {enabled && <Button label={ui('Try again')} onPress={() => void query.refetch()} />}
      </Screen>
    );
  }
  return <PackageForm key={offering_id ?? 'new'} item={item} enabled={enabled} canActivate={canActivate} upgradeSource={profileQuery.data ?? dashboardQuery.data ?? query.data} />;
}

function PackageForm({ item, enabled, canActivate, upgradeSource }: { item?: VendorOffering; enabled: boolean; canActivate: boolean; upgradeSource: unknown }) {
  const ui = useUiText();
  const { categories, categoriesQuery, optionsQuery, capabilities, diet } = usePackageOptions({ refreshCategories: true });
  const [saveOffering, saveState] = useSaveOfferingMutation();
  const [updateOffering, updateState] = useUpdateOfferingMutation();
  const offeringsQuery = useGetVendorOfferingsQuery(undefined, { skip: !enabled });
  const saving = saveState.isLoading || updateState.isLoading;
  const [original] = useState(() => packageDraft(item));
  const [name, setName] = useState(original.title);
  const [people, setPeople] = useState(String(original.number_of_guests ?? ''));
  const [price, setPrice] = useState(original.price_cents ? (original.price_cents / 100).toFixed(2) : '');
  const [category, setCategory] = useState(original.category);
  const [description, setDescription] = useState(original.description);
  const [selected, setSelected] = useState({ capabilities: original.capabilities, diet: original.diet });
  const [imagePreview, setImagePreview] = useState(() => packageImageUrl(item) ?? '');
  const [imageData, setImageData] = useState('');
  const [picking, setPicking] = useState(false);
  const scroll = useRef<ScrollView>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const issue = (key: string) => errors[key] ? <Text accessibilityRole="alert" style={styles.fieldError}>{errors[key]}</Text> : null;
  const [dishInput, setDishInput] = useState('');
  const [dishes, setDishes] = useState(original.dishes);
  const [error, setError] = useState('');
  const [upgradeOpen, setUpgradeOpen] = useState(false);
  const [upgradeFrom, setUpgradeFrom] = useState<unknown>(upgradeSource);
  const [categoriesOpen, setCategoriesOpen] = useState(false);
  const type = useType();
  const categoriesMissing = categories.length === 0;
  const loadingCategories = categoriesQuery.isFetching && categoriesMissing;
  const selectedCategory = categories.find((item) => item.code === category);

  const addDish = () => {
    const dish = dishInput.trim();
    if (!dish || dishes.some((item) => item.toLocaleLowerCase() === dish.toLocaleLowerCase())) return;
    setDishes((items) => [...items, dish]);
    setDishInput('');
  };

  const chooseImage = async () => {
    if (picking || saving) return;
    setPicking(true);
    setError('');
    try {
      const prepared = await pickPackageImage(ui('Allow photo access in Settings, then try again.'));
      if (!prepared) return;
      const payload = packageImagePayload(prepared.dataUri);
      if (!payload) {
        setErrors((current) => ({ ...current, image: ui('Use a JPEG, PNG, or WebP photo under 3 MB.') }));
        return;
      }
      setImagePreview(prepared.uri);
      setImageData(payload);
      setErrors((current) => {
        if (!current.image) return current;
        const next = { ...current };
        delete next.image;
        return next;
      });
    } catch (cause) {
      setError(cause instanceof Error && cause.message ? cause.message : ui('Could not open your gallery. Try again.'));
    } finally {
      setPicking(false);
    }
  };

  const save = async () => {
    if (!enabled || saving) return;
    setError('');
    const issues: Record<string, string> = {};
    const cents = Math.round(Number(price.trim().replace(',', '.')) * 100);
    if (!name.trim()) issues.title = ui('Enter a package name.');
    if ((!item || people || original.number_of_guests !== null) && (!/^[0-9]{1,4}$/.test(people) || Number(people) < 1)) {
      issues.number_of_guests = ui('Enter between 1 and 9999 guests.');
    }
    if (!selectedCategory && (!item || category !== original.category)) issues.category = ui('Enter a category.');
    if (!dishes.length && (!item || original.dishes.length)) issues.dishes = ui('Add at least one dish, separated by commas.');
    if (!Number.isSafeInteger(cents) || cents < 1) issues.price_cents = ui('Enter a price per person greater than €0.');
    const imagePayload = imageData ? packageImagePayload(imageData) : '';
    if (!item && !imagePayload) issues.image = ui('Add a package image.');
    if (imageData && !imagePayload) issues.image = ui('Use a JPEG, PNG, or WebP photo under 3 MB.');
    setErrors(issues);
    if (Object.keys(issues).length) {
      setError(Object.values(issues)[0]);
      scroll.current?.scrollTo({ y: 0 });
      return;
    }
    const fields = {
      title: name.trim(), number_of_guests: Number(people), category, description: description.trim(),
      price_cents: cents, dishes, ...selected,
    };
    try {
      let reply: unknown;
      if (item) {
        const changes = changedPackageFields(original, { ...fields, number_of_guests: people ? Number(people) : null, image: original.image });
        const payload = imagePayload ? { ...changes, image: imagePayload } : changes;
        if (Object.keys(payload).length) {
          reply = await updateOffering({ offering_id: item.offering_id ?? item.id, ...payload }).unwrap();
        }
      } else {
        reply = await saveOffering({ ...fields, image: imagePayload, price_type: 'per_person', is_active: canActivate }).unwrap();
      }
      const returned = savedPackageImage(reply);
      if (returned) setImagePreview(returned);
      await offeringsQuery.refetch();
      router.back();
    } catch (cause) {
      const failure = cause as ApiFailure;
      const apiErrors = { ...fieldErrorsOf(failure.payload), ...(failure.errors ?? {}) };
      const issues: Record<string, string> = {};
      for (const [path, message] of Object.entries(apiErrors)) {
        issues[path.split('.')[0]] = message;
      }
      if (apiErrors.photo && !issues.image) issues.image = apiErrors.photo;
      setErrors(issues);
      scroll.current?.scrollTo({ y: 0 });
      if (isUpgradeRequired(cause) || isUpgradeRequired(upgradePayloadOf(cause))) {
        setUpgradeFrom(upgradePayloadOf(cause));
        setUpgradeOpen(true);
        setError('');
        return;
      }
      setError(issues.image || (cause && typeof cause === 'object' && 'message' in cause && typeof cause.message === 'string' ? cause.message : ui('Could not save this offering.')));
    }
  };

  return (
    <Screen
      scrollRef={scroll}
      liftFooter={false}
      loading={categoriesQuery.isLoading || optionsQuery.isLoading}
      refreshing={categoriesQuery.isFetching && !categoriesQuery.isLoading && !categoriesMissing}
      onRefresh={enabled ? () => { void categoriesQuery.refetch(); void optionsQuery.refetch(); } : undefined}
      header={<Header title={ui(item ? 'Edit package' : 'Add package')} subtitle={ui('Name, people, category, image and dishes')} back />}
      footer={<Button label={ui(item ? 'Save changes' : 'Save offering')} disabled={!enabled || picking || (categoriesMissing && !item) || !optionsQuery.currentData} loading={saving} onPress={save} style={styles.save} />}>
      <Card style={styles.form}>
        {error ? <Notice tone="error" body={error} /> : null}
        {optionsQuery.isError && <Notice tone="error" body={ui('Could not load package options. Pull down to retry.')} />}
        <Field label={ui('Package image')} hint={ui('Customers will see this photo on the package.')}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={imagePreview ? ui('Change photo') : ui('Choose from gallery')}
            disabled={picking || saving}
            onPress={() => { void chooseImage(); }}
            style={({ pressed }) => [styles.imagePicker, pressed && styles.buttonPressed]}>
            {imagePreview ? (
              <Image source={{ uri: imagePreview }} style={StyleSheet.absoluteFill} contentFit="cover" />
            ) : (
              <View style={styles.imageEmpty}>
                <Icon name="photo" color={palette.accentDark} size={28} />
                <Text style={[styles.imageHint, { fontSize: type.small }]}>{picking ? ui('Opening gallery…') : ui('Tap to choose from gallery')}</Text>
              </View>
            )}
          </Pressable>
          <View style={styles.imageActions}>
            <Pressable accessibilityRole="button" disabled={picking || saving} onPress={() => { void chooseImage(); }} hitSlop={8} style={styles.imageAction}>
              <Icon name="photo" color={palette.accentDark} size={18} />
              <Text style={[styles.imageActionText, { fontSize: type.small }]}>{picking ? ui('Opening gallery…') : imagePreview ? ui('Change photo') : ui('Choose from gallery')}</Text>
            </Pressable>
          </View>
        </Field>
        {issue('image')}
        <Input label={ui('Package name')} value={name} error={errors.title} onChangeText={setName} placeholder={ui('e.g. My package one')} autoCapitalize="words" />
        <Input
          label={ui('Number of guests')}
          value={people}
          rightIcon="people"
          keyboardType="number-pad"
          inputMode="numeric"
          maxLength={4}
          placeholder="50"
          error={errors.number_of_guests}
          onChangeText={text => setPeople(text.replace(/\D/g, ''))}
        />
        <Field label={ui('Category')}>
          {loadingCategories ? (
            <Text style={styles.helper}>{ui('Loading categories…')}</Text>
          ) : categoriesMissing ? (
            <>
              <Notice tone="error" body={ui(categoriesQuery.isError
                ? 'Could not load categories from the server.'
                : 'No categories available. Please try again.')} />
              {enabled && <Button label={ui('Try again')} variant="secondary" onPress={() => void categoriesQuery.refetch()} />}
            </>
          ) : (
            <>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={ui('Choose package category')}
                accessibilityState={{ expanded: categoriesOpen }}
                onPress={() => setCategoriesOpen((open) => !open)}
                style={({ pressed }) => [styles.dropdown, market.field, categoriesOpen && styles.dropdownOpen, pressed && styles.buttonPressed]}>
                <Text style={[styles.dropdownText, { fontSize: type.input }, !selectedCategory && styles.placeholder]} numberOfLines={1}>
                  {selectedCategory?.label || category || ui('Select a category')}
                </Text>
                <Icon name="chevron" color={palette.muted} size={16} />
              </Pressable>
              {categoriesOpen ? (
                <View style={styles.dropdownOptions}>
                  {categories.map((item) => (
                    <Pressable
                      key={item.code}
                      accessibilityRole="button"
                      accessibilityState={{ selected: category === item.code }}
                      onPress={() => { setCategory(item.code); setCategoriesOpen(false); }}
                      style={({ pressed }) => [styles.dropdownOption, category === item.code && styles.dropdownOptionSelected, pressed && styles.buttonPressed]}>
                      <Text style={[styles.dropdownOptionText, { fontSize: type.small }, category === item.code && styles.dropdownOptionTextSelected]} numberOfLines={1}>{item.label}</Text>
                      {category === item.code ? <Icon name="check" color={palette.accentDark} size={15} /> : null}
                    </Pressable>
                  ))}
                </View>
              ) : null}
            </>
          )}
        </Field>
        {issue('category')}
        <Input label={ui('Description')} optionalLabel={ui('Optional')} multiline value={description} error={errors.description} onChangeText={setDescription} />
        <Input label={`${ui(item?.price_type === 'fixed' ? 'Price' : 'Price per person')} (${item?.currency && item.currency !== 'EUR' ? item.currency : '€'})`} error={errors.price_cents} value={price} onChangeText={setPrice} placeholder="25.00" keyboardType="decimal-pad" />
        <Field label={ui('Dishes')} hint={ui('Type one dish and tap the check button to add it.')}>
          <View style={styles.dishInputRow}>
            <TextInput
              value={dishInput}
              onChangeText={setDishInput}
              placeholder={ui('e.g. Chicken curry')}
              placeholderTextColor={palette.muted}
              autoCapitalize="words"
              returnKeyType="done"
              onSubmitEditing={addDish}
              style={[styles.dishInput, { fontSize: type.caption }]}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={ui('Add dish')}
              accessibilityState={{ disabled: !dishInput.trim() }}
              disabled={!dishInput.trim()}
              onPress={addDish}
              style={({ pressed }) => [styles.addDishButton, pressed && styles.buttonPressed, !dishInput.trim() && styles.buttonDisabled]}>
              <Icon name="check" color="#FFFFFF" size={20} />
            </Pressable>
          </View>
          <View style={styles.dishList}>
            {dishes.map((dish, index) => (
              <View key={`${dish}-${index}`} style={styles.dishItem}>
                <Text style={[styles.dishName, { fontSize: type.small }]}>{dish}</Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={ui('Remove {dish}', { dish })}
                  onPress={() => setDishes((items) => items.filter((_, itemIndex) => itemIndex !== index))}
                  hitSlop={8}
                  style={styles.removeDishButton}>
                  <Icon name="close" color={palette.muted} size={16} />
                </Pressable>
              </View>
            ))}
          </View>
        </Field>
        {issue('dishes')}
        {(['capabilities', 'diet'] as const).map(group => {
          const options = group === 'capabilities' ? capabilities : diet;
          const title = ui(group === 'capabilities' ? 'Catering capabilities' : 'Dietary options');
          return options.length ? (
            <View key={group} style={styles.optionSection}>
              <Text accessibilityRole="header" style={[styles.optionHeading, { fontSize: type.cardTitle }]}>{title}</Text>
              {issue(group)}
              {options.map(({ code, label }) => (
                <View key={code} style={styles.optionRow}>
                  <Text style={[styles.optionLabel, { fontSize: type.body }]}>{label}</Text>
                  <Switch
                    accessibilityLabel={label}
                    disabled={saving}
                    value={selected[group].includes(code)}
                    onValueChange={(active) => setSelected(current => ({
                      ...current,
                      [group]: active ? [...new Set([...current[group], code])] : current[group].filter(value => value !== code),
                    }))}
                    trackColor={{ false: palette.lineStrong, true: palette.mintDark }}
                    thumbColor={palette.surface}
                  />
                </View>
              ))}
            </View>
          ) : null;
        })}
      </Card>
      <UpgradePrompt
        modalOnly
        visible={upgradeOpen}
        title={ui('Packages')}
        body={ui('Upgrade your plan to activate this package.')}
        source={upgradeFrom}
        onClose={() => setUpgradeOpen(false)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  fieldError: { color: palette.danger, fontWeight: '600' },
  form: { gap: 14 },
  optionSection: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: palette.line, paddingTop: 14 },
  optionHeading: { color: palette.ink, fontWeight: '700', marginBottom: 4 },
  optionRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 46 },
  optionLabel: { flex: 1, color: palette.inkSecondary, fontWeight: '500' },
  save: { minHeight: 52 },
  helper: { color: palette.muted, fontSize: 12 },
  dropdown: { minHeight: 42, borderRadius: 10, borderWidth: 1, borderColor: palette.line, backgroundColor: palette.surface, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  dropdownOpen: { borderColor: palette.accent },
  dropdownText: { flex: 1, color: palette.ink, fontWeight: '600' },
  placeholder: { color: palette.muted, fontWeight: '400' },
  dropdownOptions: { borderWidth: 1, borderColor: palette.line, borderRadius: 10, backgroundColor: palette.surface, overflow: 'hidden' },
  dropdownOption: { minHeight: 36, paddingHorizontal: 11, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: palette.line },
  dropdownOptionSelected: { backgroundColor: palette.accentSoft },
  dropdownOptionText: { flex: 1, color: palette.ink },
  dropdownOptionTextSelected: { color: palette.accentDark, fontWeight: '700' },
  imagePicker: { width: '100%', aspectRatio: 4 / 3, borderRadius: 14, overflow: 'hidden', backgroundColor: palette.accentSoft, borderWidth: 1, borderColor: palette.line },
  imageEmpty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 16 },
  imageHint: { color: palette.muted, textAlign: 'center' },
  imageActions: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  imageAction: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 32 },
  imageActionText: { color: palette.accentDark, fontWeight: '700' },
  dishInputRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dishInput: { flex: 1, minHeight: 42, borderRadius: 10, borderWidth: 1, borderColor: palette.line, backgroundColor: palette.surface, paddingHorizontal: 11, color: palette.ink },
  addDishButton: { width: 42, height: 42, borderRadius: 12, backgroundColor: palette.accent, alignItems: 'center', justifyContent: 'center' },
  buttonPressed: { opacity: 0.8 },
  buttonDisabled: { opacity: 0.45 },
  dishList: { gap: 8 },
  dishItem: { minHeight: 36, paddingLeft: 10, paddingRight: 6, borderRadius: 10, borderWidth: 1, borderColor: palette.line, backgroundColor: palette.well, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  dishName: { flex: 1, color: palette.ink, fontWeight: '600' },
  removeDishButton: { width: 26, height: 26, borderRadius: 8, backgroundColor: palette.surface, alignItems: 'center', justifyContent: 'center' },
});
