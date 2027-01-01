import { useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';

import { palette, radius, spacing } from '@/flow2/constants/theme';
import { dishLabel, draftNameError, type DishGroup, type DishItem, type DishType } from '@/flow2/data/vendorDishes';
import { useApp } from '@/flow2/state/app';
import { useType } from '@/hooks/use-type';
import { useUiText } from '@/localization/useUiText';
import { Button } from './Button';
import { Icon } from './Icon';
import { Input } from './Input';
import { Notice } from './Notice';
import { OnboardingSheet } from './OnboardingSheet';
import { SectionTitle } from './SectionTitle';
import { PlusButton } from './PlusButton';

type Props = {
  types: DishType[];
  selectedCode: string;
  setSelectedCode: (code: string) => void;
  groups: DishGroup[];
  onChange: (groups: DishGroup[]) => void;
  errors: Record<string, string>;
  preview: boolean;
  saving: boolean;
};

export function VendorDishes({ types, selectedCode, setSelectedCode, groups, onChange, errors, preview, saving }: Props) {
  const ui = useUiText();
  const { lang } = useApp();
  const type = useType();
  const [expandedCode, setExpandedCode] = useState('');
  const selectedType = types.find((item) => item.code === selectedCode);
  const selectedGroup = groups.find((group) => group.type_code === selectedType?.code);
  const selectedGroupIndex = groups.findIndex((group) => group.type_code === selectedType?.code);

  const openDish = (code: string, editIndex?: number) => {
    const group = groups.find((entry) => entry.type_code === code);
    const items = group?.items ?? [];
    const nextItems = editIndex === undefined
      ? [...items, { name: '', enabled: true, draftName: '' }]
      : items.map((item, i) => i === editIndex ? { ...item, draftName: item.name } : item);
    onChange(group
      ? groups.map((entry) => entry === group ? { ...entry, items: nextItems } : entry)
      : [...groups, { type_code: code, items: nextItems, option_codes: [] }]);
    setSelectedCode(code);
    setExpandedCode(code);
  };

  const closeDish = () => {
    if (selectedGroup) {
      const items = selectedGroup.items.filter((item) => item.name.trim())
        .map(({ name, enabled }) => ({ name, enabled }));
      onChange(items.length
        ? groups.map((entry) => entry === selectedGroup ? { ...entry, items } : entry)
        : groups.filter((entry) => entry !== selectedGroup));
    }
    setSelectedCode('');
  };

  return (
    <View style={styles.categories}>
      {preview ? <Notice tone="warning" body={ui('Preview only. The server does not support saving dishes yet.')} /> : null}
      {errors.dish_groups ? <Notice tone="error" body={errors.dish_groups} /> : null}

      {types.map((setup) => {
        const groupIndex = groups.findIndex((entry) => entry.type_code === setup.code);
        const group = groups[groupIndex];
        const count = group?.items.filter((item) => item.name.trim()).length ?? 0;
        const open = count > 0 && expandedCode === setup.code;
        const title = dishLabel(setup.label, lang);
        const description = dishLabel(setup.description, lang);
        return (
          <View key={setup.code} style={styles.category}>
            <View style={styles.groupHeader}>
              <View style={styles.groupCopy}>
                <Text style={[styles.savedName, { fontSize: type.secondary }]}>{title}</Text>
                {description ? <Text style={[styles.typeDescription, { fontSize: type.small }]}>{description}</Text> : null}
              </View>
              <View style={[styles.count, count > 0 && styles.activeCount]}>
                <Text style={[styles.countText, { fontSize: type.small }]}>{count}</Text>
              </View>
              {count ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${open ? ui('Collapse') : ui('Expand')} ${title}`}
                  accessibilityState={{ expanded: open }}
                  hitSlop={4}
                  onPress={() => setExpandedCode(open ? '' : setup.code)}
                  style={[styles.expandButton, open && styles.expanded]}>
                  <Icon name="chevron" size={16} color={palette.ink} />
                </Pressable>
              ) : (
                <PlusButton label={`${ui('Add')} ${title}`} disabled={saving} onPress={() => openDish(setup.code)} />
              )}
            </View>
            {open && group ? (
              <View style={styles.stack}>
                {group.items.map((item, index) => item.name.trim() ? (
                  <View key={`${group.type_code}-${index}`} style={styles.savedRow}>
                    <Icon name="check" size={16} color={palette.accent} />
                    <Text style={[styles.savedName, { fontSize: type.secondary }]}>{item.name}</Text>
                    <Switch
                      disabled={saving}
                      value={item.enabled}
                      trackColor={{ false: palette.lineStrong, true: palette.mintDark }}
                      onValueChange={(enabled) => onChange(groups.map((entry, i) => i === groupIndex
                        ? { ...entry, items: entry.items.map((row, rowIndex) => rowIndex === index ? { ...row, enabled } : row) }
                        : entry))}
                    />
                    <Pressable accessibilityRole="button" disabled={saving} onPress={() => openDish(setup.code, index)} style={styles.iconButton}>
                      <Icon name="edit" size={16} color={palette.accentDark} />
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      disabled={saving}
                      onPress={() => {
                        const nextItems = group.items.filter((_, rowIndex) => rowIndex !== index);
                        onChange(nextItems.length
                          ? groups.map((entry, i) => i === groupIndex ? { ...entry, items: nextItems } : entry)
                          : groups.filter((_, i) => i !== groupIndex));
                      }}
                      style={styles.iconButton}>
                      <Icon name="close" size={16} color={palette.danger} />
                    </Pressable>
                  </View>
                ) : null)}
                <Pressable accessibilityRole="button" disabled={saving} onPress={() => openDish(setup.code)} style={styles.addItem}>
                  <Icon name="plus" size={18} color={palette.accentDark} />
                  <Text style={styles.addLabel}>{ui('Add another item')}</Text>
                </Pressable>
              </View>
            ) : null}
          </View>
        );
      })}

      <OnboardingSheet visible={!!selectedType && !!selectedGroup} onClose={closeDish}>
        {selectedType && selectedGroup ? (
          <DishEditor
            setup={selectedType}
            group={selectedGroup}
            prefix={`dish_groups.${selectedGroupIndex}`}
            errors={errors}
            saving={saving}
            onDraft={(draft) => {
              if (!draft.items.length) {
                onChange(groups.filter((_, index) => index !== selectedGroupIndex));
                setSelectedCode('');
                return;
              }
              onChange(groups.map((group, index) => index === selectedGroupIndex ? draft : group));
            }}
            onAddNew={() => {
              const items = selectedGroup.items
                .map((item) => item.draftName !== undefined ? { name: item.draftName.trim(), enabled: item.enabled } : item)
                .filter((item) => item.name);
              onChange(groups.map((group, index) => index === selectedGroupIndex
                ? { ...selectedGroup, items: [...items, { name: '', enabled: true, draftName: '' }] }
                : group));
            }}
            onFinish={() => {
              const items = selectedGroup.items
                .map((item) => item.draftName !== undefined ? { name: item.draftName.trim(), enabled: item.enabled } : item)
                .filter((item) => item.name);
              onChange(items.length
                ? groups.map((group, index) => index === selectedGroupIndex ? { ...selectedGroup, items } : group)
                : groups.filter((_, index) => index !== selectedGroupIndex));
              setSelectedCode('');
            }}
          />
        ) : null}
      </OnboardingSheet>
    </View>
  );
}

function DishEditor({ setup, group, prefix, errors, saving, onDraft, onAddNew, onFinish }: {
  setup: DishType;
  group: DishGroup;
  prefix: string;
  errors: Record<string, string>;
  saving: boolean;
  onDraft: (group: DishGroup) => void;
  onAddNew: () => void;
  onFinish: () => void;
}) {
  const { lang } = useApp();
  const ui = useUiText();
  const type = useType();
  const items = group.items.length ? group.items : [{ name: '', enabled: true, draftName: '' }];
  const options = group.option_codes;
  const [validate, setValidate] = useState(false);
  const updateDraft = (nextItems: DishItem[], nextOptions = options) => onDraft({ type_code: setup.code, items: nextItems, option_codes: nextOptions });
  const update = (index: number, patch: Partial<DishItem>) => updateDraft(items.map((row, i) => i === index ? { ...row, ...patch } : row));
  const finishEdit = (index: number, confirm: boolean) => {
    const item = items[index];
    if (confirm && draftNameError(items, index)) {
      setValidate(true);
      return;
    }
    setValidate(false);
    const name = confirm ? item.draftName?.trim() : item.name;
    updateDraft(name
      ? items.map((row, i) => i === index ? { name, enabled: item.enabled } : row)
      : items.filter((_, i) => i !== index));
  };

  return (
    <View style={styles.stack}>
      <SectionTitle title={dishLabel(setup.label, lang)} subtitle={dishLabel(setup.description, lang) || ui('Add the items you offer in this category.')} />
      {items.map((item, i) => {
        const itemLabel = ui('Item {number}', { number: i + 1 });
        const error = errors[`${prefix}.items.${i}.name`];
        const draftName = item.draftName ?? (item.name ? undefined : '');
        if (draftName !== undefined) {
          const invalid = validate && draftNameError(items.map((row, index) => index === i ? { ...row, draftName } : row), i);
          return (
            <View key={i} style={styles.itemRow}>
              <View style={styles.itemInput}>
                <Input editable={!saving} label={itemLabel} value={draftName}
                  placeholder={ui('Enter a name')}
                  onChangeText={(value) => update(i, { draftName: value })}
                  error={invalid ? ui(invalid) : error} />
              </View>
              <Pressable accessibilityRole="button" disabled={saving} style={styles.confirmItem} onPress={() => finishEdit(i, true)}>
                <Icon name="check" size={21} color={palette.white} />
              </Pressable>
              <Pressable accessibilityRole="button" disabled={saving} style={styles.removeItem} onPress={() => finishEdit(i, false)}>
                <Icon name="close" size={19} color={palette.danger} />
              </Pressable>
            </View>
          );
        }
        return (
          <View key={i} style={styles.savedRow}>
            <Icon name="check" size={18} color={palette.accent} />
            <Text style={[styles.savedName, { fontSize: type.body }]}>{item.name}</Text>
            <Switch disabled={saving} value={item.enabled} trackColor={{ false: palette.lineStrong, true: palette.mintDark }}
              onValueChange={(enabled) => update(i, { enabled })} />
            <Pressable accessibilityRole="button" disabled={saving} onPress={() => update(i, { draftName: item.name })} style={styles.iconButton}>
              <Icon name="edit" size={16} color={palette.accentDark} />
            </Pressable>
            <Pressable accessibilityRole="button" disabled={saving} onPress={() => updateDraft(items.filter((_, position) => position !== i))} style={styles.iconButton}>
              <Icon name="close" size={16} color={palette.danger} />
            </Pressable>
          </View>
        );
      })}

      {setup.options.length ? (
        <View style={styles.stack}>
          <SectionTitle title={ui('Dietary options')} subtitle={ui('Turn on every option that applies to this category.')} />
          {setup.options.map((option) => {
            const optionTitle = dishLabel(option.label, lang);
            const enabled = options.includes(option.code);
            return (
              <View style={styles.optionRow} key={option.code}>
                <View style={styles.optionCopy}>
                  <Text style={[styles.typeName, { fontSize: type.secondary }]}>{optionTitle}</Text>
                  <Text style={styles.typeDescription}>{enabled ? ui('Offered') : ui('Not offered')}</Text>
                </View>
                <Switch disabled={saving} value={enabled} trackColor={{ false: palette.lineStrong, true: palette.mintDark }}
                  onValueChange={(value) => updateDraft(items, value ? [...options, option.code] : options.filter((code) => code !== option.code))} />
              </View>
            );
          })}
        </View>
      ) : null}

      <Button label={ui('Save & add new dish')} onPress={onAddNew} />
      <Button label={ui('Save & finish')} variant="secondary" onPress={onFinish} />
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: spacing.md },
  groupHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  groupCopy: { flex: 1, gap: 2 },
  categories: { gap: 8 },
  category: { paddingVertical: 10, gap: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: palette.line },
  count: { minWidth: 32, minHeight: 24, paddingHorizontal: 6, borderRadius: radius.full,
    alignItems: 'center', justifyContent: 'center', backgroundColor: palette.well },
  activeCount: { backgroundColor: palette.mint },
  countText: { fontWeight: '700', color: palette.accentDark },
  expandButton: { width: 36, height: 36, borderRadius: radius.full, backgroundColor: palette.saffron, alignItems: 'center', justifyContent: 'center' },
  savedRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, backgroundColor: palette.accentSoft, borderRadius: radius.md, padding: spacing.xs },
  savedName: { flex: 1, color: palette.ink, fontWeight: '700' },
  iconButton: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  addItem: { minHeight: 46, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm, borderRadius: radius.md, borderWidth: 1, borderColor: palette.accent },
  addLabel: { color: palette.accentDark, fontWeight: '700' },
  expanded: { transform: [{ rotate: '90deg' }] },
  typeName: { color: palette.ink, fontWeight: '700' },
  typeDescription: { color: palette.muted },
  itemRow: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm },
  itemInput: { flex: 1, minWidth: 0 },
  confirmItem: { width: 44, height: 44, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.accent },
  removeItem: { width: 44, height: 44, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.dangerSoft },
  optionRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.xs, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: palette.line },
  optionCopy: { flex: 1, gap: 2 },
});
