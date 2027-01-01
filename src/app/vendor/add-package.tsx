import { currentLanguage } from '@/localization/i18n';
import { useAppOptions } from '@/flow2/data/appOptions';
import { optionText } from '@/flow2/data/options';
import { enabledItems, profileDishGroups } from '@/flow2/data/vendorDishes';
import { changedPackageFields, isPriceInput, packagePriceOptions, packageGroup, packageDraft, packageImagePayload, packageImageUrl, savedPackageImage } from '@/flow2/data/packages';
import { pickPackageImage } from '@/flow2/data/pickVendorImage';
import { usePackageText } from '@/localization/usePackageText';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { Pressable, type ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';

import { API_ENABLED, useGetVendorOnboardingQuery, useGetVendorDashboardQuery, useGetVendorOfferingsQuery, useGetVendorProfileQuery, useSaveOfferingMutation, useUpdateOfferingMutation, type VendorOffering, type ApiFailure } from '@/api';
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
import { palette, radius } from '@/flow2/constants/theme';
import { useType } from '@/hooks/use-type';

export default function AddPackageScreen() {
  const ui = usePackageText();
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

function savedFulfilment(item?: VendorOffering) {
  const raw = item?.fulfillment ?? item?.fulfilment;
  const list = Array.isArray(raw) ? raw : typeof raw === 'string' ? [raw] : [];
  const code = list.map((value) => String(value).trim().toLowerCase().replace('-', '_')).find((value) => value === 'delivery' || value === 'pickup' || value === 'onsite' || value === 'on_site');
  return code === 'on_site' ? 'onsite' : code ?? '';
}

function PackageForm({ item, enabled, canActivate, upgradeSource }: { item?: VendorOffering; enabled: boolean; canActivate: boolean; upgradeSource: unknown }) {
  const ui = usePackageText();
  const { categories, categoryFor, optionsQuery, capabilities, diet } = usePackageOptions({ refreshCategories: true });
  const [saveOffering, saveState] = useSaveOfferingMutation();
  const [updateOffering, updateState] = useUpdateOfferingMutation();
  const offeringsQuery = useGetVendorOfferingsQuery(undefined, { skip: !enabled });
  const saving = saveState.isLoading || updateState.isLoading;
  const [original] = useState(() => packageDraft(item));
  const [name, setName] = useState(original.title);
  const [people, setPeople] = useState(String(original.number_of_guests ?? ''));
  const [priceType, setPriceType] = useState(original.price_type);
  const [price, setPrice] = useState(original.price_cents ? (original.price_cents / 100).toFixed(2) : '');
  const initialCategory = packageGroup(original.category)?.code ?? '';
  const [category, setCategory] = useState(initialCategory);
  const [fulfilment, setFulfilment] = useState(() => savedFulfilment(item));
  const lists = useAppOptions();
  const onboardingQuery = useGetVendorOnboardingQuery(undefined, { skip: !enabled });
  const menu = onboardingQuery;
  const fulfilmentOptions = [
    { value: 'delivery', label: ui('Delivery') },
    { value: 'pickup', label: ui('Pickup') },
    { value: 'onsite', label: ui('On-site') },
  ];
  const [description, setDescription] = useState(original.description);
  const [selected, setSelected] = useState({ capabilities: original.capabilities, diet: original.diet });
  const [imagePreview, setImagePreview] = useState(() => packageImageUrl(item) ?? '');
  const [imageData, setImageData] = useState('');
  const [picking, setPicking] = useState(false);
  const scroll = useRef<ScrollView>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const issue = (key: string) => errors[key] ? <Text accessibilityRole="alert" style={styles.fieldError}>{errors[key]}</Text> : null;
  const [showAll, setShowAll] = useState(false);
  const [dishInput, setDishInput] = useState('');
  const [contents, setContents] = useState<Record<string, string[]>>({ [initialCategory]: original.dishes });
  const dishes = contents[category] ?? [];
  const setDishes = (update: (items: string[]) => string[]) =>
    setContents(current => ({ ...current, [category]: update(current[category] ?? []) }));
  const [error, setError] = useState('');
  const [upgradeOpen, setUpgradeOpen] = useState(false);
  const [upgradeFrom, setUpgradeFrom] = useState<unknown>(upgradeSource);
  const [priceTypeOpen, setPriceTypeOpen] = useState(false);
  const type = useType();
  const selectedPriceOption = packagePriceOptions.find((option) => option.value === priceType) ?? packagePriceOptions[0];
  const categoriesMissing = categories.length === 0;
  const loadingCategories = optionsQuery.isFetching && categoriesMissing;
  const selectedCategory = categoryFor(category);
  const selectedFulfilment = fulfilmentOptions.some((option) => option.value === fulfilment) ? fulfilment : '';
  const showCapabilities = selectedFulfilment === 'delivery' || selectedFulfilment === 'onsite';
  const choices = selectedCategory?.section === 'drinks' ? lists.drinkOfferings
    : selectedCategory?.section === 'service' ? lists.serviceOfferings
    : selectedCategory?.section === 'rentals' ? lists.rentalItems : [];
  const suggestions = category === 'food'
    ? profileDishGroups(menu.currentData ?? {}).flatMap(group => enabledItems(group).map(item => item.name.trim()))
    : choices.map(choice => optionText(choice.label, currentLanguage()));
  const matches = [...new Set(suggestions)].filter(name =>
    !dishes.some(dish => dish.toLowerCase() === name.toLowerCase()) &&
    name.toLowerCase().includes(dishInput.trim().toLowerCase()));
  const selectCategory = (code: string) => {
    setCategory(code);
    setShowAll(false);
    setDishInput('');
    setErrors(current => ({ ...current, category: '', dishes: '' }));
    setError('');
  };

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
    if (!selectedCategory) issues.category = ui('Enter a category.');
    if (fulfilmentOptions.length && !selectedFulfilment) issues.fulfillment = ui('Choose delivery, pickup, or on-site.');
    if (selectedCategory && !dishes.length && (!item || original.dishes.length || category !== initialCategory)) issues.dishes = ui('Add at least one item.');
    if (!Number.isSafeInteger(cents) || cents < 1) issues.price_cents = ui('Enter a price greater than zero.');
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
      title: name.trim(), number_of_guests: Number(people), category: category === initialCategory ? original.category : category, description: description.trim(),
      price_cents: cents, price_type: priceType, dishes,
      capabilities: showCapabilities ? selected.capabilities : [],
      diet: selected.diet,
      fulfillment: selectedFulfilment ? [selectedFulfilment === 'onsite' ? 'on_site' : selectedFulfilment] : [],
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
        reply = await saveOffering({ ...fields, image: imagePayload, is_active: canActivate }).unwrap();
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
      loading={optionsQuery.isLoading || onboardingQuery.isLoading}
      refreshing={optionsQuery.isFetching && !optionsQuery.isLoading && !categoriesMissing}
      onRefresh={enabled ? () => { void optionsQuery.refetch(); } : undefined}
      header={<Header title={ui(item ? 'Edit package' : 'Add package')} subtitle={ui('Name, people, category, image and contents')} back />}
      footer={<Button label={ui(item ? 'Save changes' : 'Save offering')} disabled={!enabled || picking || (categoriesMissing && !item) || !optionsQuery.currentData} loading={saving} onPress={save} style={styles.save} />}>
      <Card style={styles.form}>
        {error ? <Notice tone="error" body={error} /> : null}
        {optionsQuery.isError && <Notice tone="error" body={ui('Could not load package options. Pull down to retry.')} />}
        <Field label={ui('Package image')} required={!item} hint={ui('Customers will see this photo on the package.')}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={imagePreview ? ui('Change photo') : ui('Choose from gallery')}
            disabled={picking || saving}
            onPress={() => { void chooseImage(); }}
            style={({ pressed }) => [styles.imagePicker, !item && (imagePreview ? styles.addPreview : styles.addPicker), pressed && styles.buttonPressed]}>
            {imagePreview ? (
              <Image source={{ uri: imagePreview }} style={StyleSheet.absoluteFill} contentFit="cover" />
            ) : null}
            <View pointerEvents="none" style={styles.imageEmpty}>
              <View style={styles.galleryButton}>
                <Icon name="photo" color={palette.accentDark} size={20} />
              </View>
            </View>
          </Pressable>
        </Field>
        {issue('image')}
        <Input label={ui('Package name')} required value={name} error={errors.title} onChangeText={setName} placeholder={ui('e.g. My package one')} autoCapitalize="words" />
        <Input
          label={ui('Number of guests')}
          required={!item || original.number_of_guests !== null}
          value={people}
          rightIcon="people"
          keyboardType="number-pad"
          inputMode="numeric"
          maxLength={4}
          placeholder="50"
          error={errors.number_of_guests}
          onChangeText={text => setPeople(text.replace(/\D/g, ''))}
        />
        <Field label={ui('Category')} required>
          {loadingCategories ? (
            <Text style={styles.helper}>{ui('Loading categories…')}</Text>
          ) : categoriesMissing ? (
            <>
              <Notice tone="error" body={ui(optionsQuery.isError
                ? 'Could not load categories from the server.'
                : 'No categories available. Please try again.')} />
              {enabled && <Button label={ui('Try again')} variant="secondary" onPress={() => void optionsQuery.refetch()} />}
            </>
          ) : (
            <View style={styles.dropdownOptions} accessibilityRole="radiogroup">
              {categories.map((item) => {
                const checked = category === item.code;
                return (
                  <Pressable
                    key={item.code}
                    accessibilityRole="radio"
                    accessibilityState={{ checked }}
                    onPress={() => selectCategory(item.code)}
                    style={({ pressed }) => [styles.dropdownOption, styles.priceOption, checked && styles.dropdownOptionSelected, pressed && styles.buttonPressed]}>
                    <Text style={[styles.dropdownOptionText, { fontSize: type.small }, checked && styles.dropdownOptionTextSelected]} numberOfLines={1}>{item.label}</Text>
                    <View style={[styles.radio, checked && styles.radioChecked]}>
                      {checked ? <View style={styles.radioDot} /> : null}
                    </View>
                  </Pressable>
                );
              })}
            </View>
          )}
        </Field>
        {issue('category')}
        {fulfilmentOptions.length ? (
          <Field label={ui('Delivery, pickup or on-site')} required>
            <View style={styles.dropdownOptions} accessibilityRole="radiogroup">
              {fulfilmentOptions.map((option) => {
                const checked = selectedFulfilment === option.value;
                return (
                  <Pressable
                    key={option.value}
                    accessibilityRole="radio"
                    accessibilityState={{ checked }}
                    onPress={() => { setFulfilment(option.value); setErrors((current) => ({ ...current, fulfillment: '' })); }}
                    style={({ pressed }) => [styles.dropdownOption, styles.priceOption, checked && styles.dropdownOptionSelected, pressed && styles.buttonPressed]}>
                    <Text style={[styles.dropdownOptionText, { fontSize: type.small }, checked && styles.dropdownOptionTextSelected]}>{option.label}</Text>
                    <View style={[styles.radio, checked && styles.radioChecked]}>
                      {checked ? <View style={styles.radioDot} /> : null}
                    </View>
                  </Pressable>
                );
              })}
            </View>
          </Field>
        ) : null}
        {issue('fulfillment')}
        <Input label={ui('Description')} optionalLabel={ui('Optional')} multiline value={description} error={errors.description} onChangeText={setDescription} />
        <Field label={ui('Price')} required>
          <View style={[styles.priceField, (errors.price_cents || errors.price_type) && styles.priceFieldBad]}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={ui('Price options')}
              accessibilityState={{ expanded: priceTypeOpen }}
              onPress={() => setPriceTypeOpen((open) => !open)}
              style={({ pressed }) => [styles.priceTypeBtn, pressed && styles.buttonPressed]}>
              <Text style={[styles.priceTypeText, { fontSize: type.small }]} numberOfLines={1}>{ui(selectedPriceOption.label)}</Text>
              <View style={priceTypeOpen ? styles.priceTypeArrowOpen : styles.priceTypeArrow}>
                <Icon name="chevron" color={palette.muted} size={14} />
              </View>
            </Pressable>
            <View style={styles.priceDivider} />
            <View style={styles.priceValue}>
              <TextInput
                value={price}
                onChangeText={(value) => { if (isPriceInput(value)) setPrice(value); }}
                placeholder="25.00"
                placeholderTextColor={palette.muted}
                inputMode="decimal"
                keyboardType="decimal-pad"
                style={[styles.priceInput, { fontSize: type.input }]}
              />
              <Text style={[styles.priceCurrency, { fontSize: type.secondary }]}>{item?.currency && item.currency !== 'EUR' ? item.currency : '€'}</Text>
            </View>
          </View>
          {priceTypeOpen ? (
            <View style={styles.dropdownOptions} accessibilityRole="radiogroup">
              {packagePriceOptions.map(({ value, label }) => {
                const checked = priceType === value;
                return (
                  <Pressable
                    key={value}
                    accessibilityRole="radio"
                    accessibilityState={{ checked }}
                    onPress={() => { setPriceType(value); setPriceTypeOpen(false); }}
                    style={[styles.dropdownOption, styles.priceOption, checked && styles.dropdownOptionSelected]}>
                    <Text style={[styles.dropdownOptionText, { fontSize: type.small }, checked && styles.dropdownOptionTextSelected]}>{ui(label)}</Text>
                    {checked ? <Icon name="check" color={palette.accentDark} size={15} /> : null}
                  </Pressable>
                );
              })}
            </View>
          ) : null}
        </Field>
        {issue('price_cents')}
        {issue('price_type')}
        {selectedCategory && (
          <Field label={selectedCategory.title} required={!item || original.dishes.length > 0 || category !== initialCategory} hint={ui('Type an item and tap the check button to add it.')}>
            <View style={styles.dishInputRow}>
              <TextInput
                value={dishInput}
                onChangeText={setDishInput}
                placeholder={ui(category === 'food' ? 'e.g. Chicken curry' : category === 'drinks' ? 'e.g. Lemonade' : category === 'full_service' ? 'e.g. Table service' : 'e.g. Folding chairs')}
                placeholderTextColor={palette.muted}
                autoCapitalize="words"
                returnKeyType="done"
                onSubmitEditing={addDish}
                style={[styles.dishInput, { fontSize: type.small }]}
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={ui('Add item')}
                accessibilityState={{ disabled: !dishInput.trim() }}
                disabled={!dishInput.trim()}
                onPress={addDish}
                style={({ pressed }) => [styles.addDishButton, pressed && styles.buttonPressed, !dishInput.trim() && styles.buttonDisabled]}>
                <Icon name="check" color="#FFFFFF" size={20} />
              </Pressable>
            </View>
            {matches.length > 0 && (
              <View style={styles.suggestions}>
                {(showAll ? matches : matches.slice(0, 4)).map(name => (
                  <Pressable key={name} accessibilityRole="button" style={styles.suggestion}
                    onPress={() => { setDishes(items => items.includes(name) ? items : [...items, name]); setDishInput(''); }}>
                    <Text style={[styles.suggestionText, { fontSize: type.small }]}>+ {name}</Text>
                  </Pressable>
                ))}
                {matches.length > 4 && (
                  <Pressable accessibilityRole="button" onPress={() => setShowAll(value => !value)} style={styles.suggestion}>
                    <Text style={[styles.suggestionText, { fontSize: type.small }]}>{ui(showAll ? 'Show less' : 'Show more')}</Text>
                  </Pressable>
                )}
              </View>
            )}
            <View style={styles.dishList}>
              {dishes.map((dish, index) => (
                <View key={`${dish}-${index}`} style={styles.dishItem}>
                  <Text style={[styles.dishName, { fontSize: type.small }]}>{dish}</Text>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={ui('Remove {item}', { item: dish })}
                    onPress={() => setDishes((items) => items.filter((_, itemIndex) => itemIndex !== index))}
                    hitSlop={8}
                    style={styles.removeDishButton}>
                    <Icon name="close" color={palette.muted} size={16} />
                  </Pressable>
                </View>
              ))}
            </View>
          </Field>
        )}
        {issue('dishes')}
        {(['capabilities', 'diet'] as const).map(group => {
          if (group === 'capabilities' && !showCapabilities) return null;
          const options = group === 'capabilities' ? capabilities : diet;
          const title = ui(group === 'capabilities' ? 'Catering capabilities' : 'Dietary options');
          return options.length ? (
            <Field key={group} label={title}>
              {issue(group)}
              {options.map(({ code, label }) => (
                <View key={code} style={styles.optionRow}>
                  <Text style={[styles.optionLabel, { fontSize: type.small }]}>{label}</Text>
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
            </Field>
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
  optionRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 40 },
  optionLabel: { flex: 1, color: palette.inkSecondary, fontWeight: '500' },
  save: { minHeight: 52 },
  helper: { color: palette.muted, fontSize: 12 },
  dropdown: { minHeight: 52, borderRadius: radius.md, borderWidth: 1, borderColor: palette.lineStrong, backgroundColor: palette.surfaceRaised, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  dropdownOpen: { borderColor: palette.accent },
  dropdownText: { flex: 1, color: palette.ink, fontWeight: '600' },
  placeholder: { color: palette.muted, fontWeight: '400' },
  priceOption: { minHeight: 46, paddingVertical: 8 },
  priceField: { minHeight: 52, borderRadius: radius.md, borderWidth: 1, borderColor: palette.lineStrong, backgroundColor: palette.surfaceRaised, flexDirection: 'row', alignItems: 'center', overflow: 'hidden' },
  priceFieldBad: { borderColor: palette.danger, backgroundColor: '#FFF8F8' },
  priceTypeBtn: { width: '35%', minHeight: 52, paddingLeft: 12, paddingRight: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 4 },
  priceTypeText: { flex: 1, color: palette.inkSecondary, fontWeight: '600' },
  priceTypeArrow: { transform: [{ rotate: '90deg' }] },
  priceTypeArrowOpen: { transform: [{ rotate: '-90deg' }] },
  priceDivider: { width: StyleSheet.hairlineWidth, alignSelf: 'stretch', backgroundColor: palette.lineStrong },
  priceValue: { width: '65%', minHeight: 52, flexDirection: 'row', alignItems: 'center' },
  priceInput: { flex: 1, minHeight: 52, paddingHorizontal: 12, color: palette.ink },
  priceCurrency: { paddingRight: 12, color: palette.muted, fontWeight: '700' },
  radio: { width: 20, height: 20, borderRadius: radius.full, borderWidth: 1.5, borderColor: palette.muted, alignItems: 'center', justifyContent: 'center' },
  radioChecked: { borderColor: palette.accent },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: palette.accent },
  dropdownOptions: { borderWidth: 1, borderColor: palette.line, borderRadius: radius.md, backgroundColor: palette.surface, overflow: 'hidden' },
  dropdownOption: { minHeight: 36, paddingHorizontal: 11, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: palette.line },
  dropdownOptionSelected: { backgroundColor: palette.accentSoft },
  dropdownOptionText: { flex: 1, color: palette.inkSecondary, fontWeight: '500' },
  dropdownOptionTextSelected: { color: palette.accentDark, fontWeight: '600' },
  imagePicker: { width: '100%', aspectRatio: 4 / 3, borderRadius: radius.lg, overflow: 'hidden', backgroundColor: palette.accentSoft, borderWidth: 1, borderColor: palette.line },
  addPicker: { aspectRatio: undefined, minHeight: 104, paddingVertical: 12 },
  addPreview: { aspectRatio: undefined, height: 144 },
  imageEmpty: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  galleryButton: { width: 44, height: 44, borderRadius: radius.full, borderWidth: 1.5, borderColor: palette.accentDark, backgroundColor: palette.surface, alignItems: 'center', justifyContent: 'center' },
  dishInputRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dishInput: { flex: 1, minHeight: 42, borderRadius: radius.md, borderWidth: 1, borderColor: palette.line, backgroundColor: palette.surface, paddingHorizontal: 11, color: palette.ink },
  addDishButton: { width: 42, height: 42, borderRadius: radius.md, backgroundColor: palette.accent, alignItems: 'center', justifyContent: 'center' },
  buttonPressed: { opacity: 0.8 },
  buttonDisabled: { opacity: 0.45 },
  suggestions: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  suggestion: { maxWidth: '100%', minHeight: 36, justifyContent: 'center', paddingHorizontal: 10, paddingVertical: 6, backgroundColor: palette.accentSoft, borderRadius: radius.lg },
  suggestionText: { color: palette.accentDark, fontWeight: '600' },
  dishList: { gap: 8 },
  dishItem: { minHeight: 36, paddingLeft: 10, paddingRight: 6, borderRadius: radius.md, borderWidth: 1, borderColor: palette.line, backgroundColor: palette.well, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  dishName: { flex: 1, color: palette.ink, fontWeight: '600' },
  removeDishButton: { width: 26, height: 26, borderRadius: radius.sm, backgroundColor: palette.surface, alignItems: 'center', justifyContent: 'center' },
});
