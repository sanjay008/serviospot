import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { palette, radius, spacing } from '@/flow2/constants/theme';
import { useUiText } from '@/localization/useUiText';
import { Button } from './Button';
import { Card } from './Card';
import { ChipGroup } from './Chip';
import { Icon } from './Icon';
import { OnboardingSheet } from './OnboardingSheet';
import { SectionTitle } from './SectionTitle';

type Choice = { code: string; label: string };
type Region = Choice & { choices: Choice[] };
type Category = Choice & { choices: Choice[]; selected: string[]; toggle: (code: string) => void };
type Props = {
  open: boolean;
  close: () => void;
  title: string;
  done: string;
  regionsTitle: string;
  foodTitle: string;
  regions: Region[];
  cuisines: string[];
  custom: string[];
  categories: Category[];
  errors: string[];
  onFood: (code: string, region: string) => void;
  removeCustom: (name: string) => void;
  onAdd?: (categoryCode: string) => void;
};

export function VendorOfferings(props: Props) {
  const ui = useUiText();
  const rows = [
    ...props.cuisines.map((code) => {
      const region = props.regions.find((entry) => entry.choices.some((item) => item.code === code));
      const cuisine = region?.choices.find((item) => item.code === code);
      return {
        key: 'food:' + code, title: props.foodTitle,
        labels: region ? [region.label, cuisine?.label ?? code] : [code],
        remove: () => props.onFood(code, region?.code ?? ''),
      };
    }),
    ...props.custom.map((name) => ({
      key: 'custom:' + name, title: props.foodTitle, labels: [name], remove: () => props.removeCustom(name),
    })),
    ...props.categories.flatMap((category) => category.selected.map((code) => ({
      key: category.code + ':' + code, title: category.label,
      labels: [category.choices.find((item) => item.code === code)?.label ?? code],
      remove: () => category.toggle(code),
    }))),
  ];

  return (
    <View style={styles.stack}>
      {props.errors.map((message) => <Text key={message} style={styles.error}>{message}</Text>)}
      {rows.map((row) => (
        <Card key={row.key} style={styles.block}>
          <View style={styles.heading}>
            <Text style={styles.title}>{row.title}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel={ui('Remove') + ' ' + row.labels.join(', ')}
              onPress={row.remove} hitSlop={6} style={styles.remove}>
              <Icon name="close" size={17} color={palette.danger} />
            </Pressable>
          </View>
          <View style={styles.wrap}>
            {row.labels.map((label, index) => <Text key={index} style={styles.tag}>✓  {label}</Text>)}
          </View>
        </Card>
      ))}
      {props.open ? <OfferingPicker {...props} /> : null}
    </View>
  );
}

function OfferingPicker(props: Props) {
  const ui = useUiText();
  const [page, setPage] = useState<'category' | 'region' | 'item'>('category');
  const [categoryCode, setCategory] = useState('');
  const [regionCode, setRegion] = useState('');
  const [value, setValue] = useState('');
  const food = categoryCode === 'foods_drinks';
  const category = props.categories.find((entry) => entry.code === categoryCode);
  const regions = props.regions.filter((region) => region.choices.some((item) => !props.cuisines.includes(item.code)));
  const region = regions.find((entry) => entry.code === regionCode);
  const available = [
    ...(regions.length ? [{ code: 'foods_drinks', label: props.foodTitle }] : []),
    ...props.categories.filter((entry) => entry.choices.some((item) => !entry.selected.includes(item.code))),
  ];
  const source = food ? region : category;
  const selected = food ? props.cuisines : category?.selected ?? [];
  const choices = page === 'category' ? available : page === 'region' ? regions
    : source?.choices.filter((item) => !selected.includes(item.code)) ?? [];
  const current = page === 'category' ? categoryCode : page === 'region' ? regionCode : value;
  const choose = (code: string) => {
    if (page === 'category') {
      setCategory(code);
      setRegion('');
      setValue('');
    } else if (page === 'region') {
      setRegion(code);
      setValue('');
    } else setValue(code);
  };
  const back = () => {
    if (page === 'category') props.close();
    else setPage(page === 'item' && food ? 'region' : 'category');
  };
  const next = () => {
    if (page === 'category') return setPage(food ? 'region' : 'item');
    if (page === 'region') return setPage('item');
    if (food) props.onFood(value, regionCode);
    else category?.toggle(value);
    props.close();
  };
  return (
    <OnboardingSheet visible onClose={props.close} onBack={back}>
      <SectionTitle required title={page === 'category' ? props.title : page === 'region' ? props.regionsTitle : source?.label ?? ''} />
      {choices.length ? (
        <ChipGroup options={choices.map((item) => item.code)} selected={current ? [current] : []}
          onToggle={choose} labelOf={(code) => choices.find((item) => item.code === code)?.label ?? code} />
      ) : <Text>{ui('All options have been added.')}</Text>}
      {page === 'item' && !food && props.onAdd ? (
        <Button variant="secondary" label={ui('Add option')} onPress={() => props.onAdd?.(categoryCode)} />
      ) : null}
      <Button label={page === 'item' ? props.done : ui('Next')} disabled={!choices.some((item) => item.code === current)} onPress={next} />
    </OnboardingSheet>
  );
}

const styles = StyleSheet.create({
  stack: { gap: spacing.md },
  block: { gap: spacing.sm, paddingVertical: spacing.md },
  heading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { flex: 1, fontSize: 16, fontWeight: '700', color: palette.accentDark },
  remove: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  tag: { maxWidth: '100%', padding: spacing.sm, borderWidth: 1, borderRadius: radius.full,
    borderColor: palette.accent, backgroundColor: palette.accentSoft, color: palette.accentDark, fontWeight: '600' },
  error: { color: palette.danger, fontWeight: '600' },
});
