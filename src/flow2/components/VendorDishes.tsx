import { useEffect, useState, type RefObject } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';

import { palette, radius, spacing } from '@/flow2/constants/theme';
import { dishLabel, dishNameError, enabledItems, type DishGroup, type DishItem, type DishType } from '@/flow2/data/vendorDishes';
import { useApp } from '@/flow2/state/app';
import { useType } from '@/hooks/use-type';
import { useUiText } from '@/localization/useUiText';
import { Button } from './Button';
import { Card } from './Card';
import { Icon } from './Icon';
import { Input } from './Input';
import { Notice } from './Notice';
import { Pill, SectionTitle } from './SectionTitle';

type Props = {
  types: DishType[];
  groups: DishGroup[];
  onChange: (groups: DishGroup[]) => void;
  errors: Record<string, string>;
  preview: boolean;
  saving: boolean;
  scrollRef: RefObject<ScrollView | null>;
};

export function VendorDishes({ types, groups, onChange, errors, preview, saving, scrollRef }: Props) {
  const ui = useUiText();
  const { lang } = useApp();
  const type = useType();
  const [selectedCode, setSelectedCode] = useState('');
  const [selectedCodes, setSelectedCodes] = useState<string[]>([]);
  const [drafts, setDrafts] = useState<Record<string, DishGroup>>({});
  const [deleteConfirm, setDeleteConfirm] = useState(false);
  const selectedType = types.find((item) => item.code === selectedCode);
  const selectedGroup = groups.find((group) => group.type_code === selectedType?.code);
  const selectedDraft = selectedType ? drafts[selectedType.code] ?? selectedGroup : undefined;
  const selectedGroupIndex = groups.findIndex((group) => group.type_code === selectedType?.code);
  useEffect(() => {
    if (!selectedCode) return;
    const frame = requestAnimationFrame(() => scrollRef.current?.scrollToEnd({ animated: true }));
    return () => cancelAnimationFrame(frame);
  }, [scrollRef, selectedCode]);
  const save = (group: DishGroup) => {
    const index = groups.findIndex((item) => item.type_code === group.type_code);
    onChange(index < 0 ? [...groups, group] : groups.map((item, i) => i === index ? group : item));
    setDrafts((current) => { const next = { ...current }; delete next[group.type_code]; return next; });
    setDeleteConfirm(false);
  };
  const removeSelected = () => {
    if (!selectedType) return;
    onChange(groups.filter((group) => group.type_code !== selectedType.code));
    setDrafts((current) => { const next = { ...current }; delete next[selectedType.code]; return next; });
    setSelectedCodes((current) => current.filter((code) => code !== selectedType.code));
    setSelectedCode('');
    setDeleteConfirm(false);
  };

  return (
    <View style={styles.stack}>
      {preview ? <Notice tone="warning" body={ui('Preview only. The server does not support saving dishes yet.')} /> : null}
      <Card>
        <SectionTitle title={ui('Choose a dish or drink type')} subtitle={ui('Select a type to add its items and dietary options.')} />
        {errors.dish_groups ? <Notice tone="error" body={errors.dish_groups} /> : null}
        <View style={styles.typeList}>
          {types.map((item) => {
            const group = groups.find((entry) => entry.type_code === item.code);
            const activeCount = group ? enabledItems(group).length : 0;
            const selected = !!group || selectedCodes.includes(item.code);
            const active = selectedCode === item.code;
            const description = dishLabel(item.description, lang);
            return (
              <Pressable
                key={item.code}
                accessibilityRole="button"
                accessibilityState={{ selected: active, checked: selected }}
                onPress={() => {
                  setSelectedCode(item.code);
                  if (!selected) setSelectedCodes((current) => current.includes(item.code) ? current : [...current, item.code]);
                  setDeleteConfirm(false);
                }}
                style={({ pressed }) => [styles.typeRow, active && styles.typeRowSelected, pressed && styles.pressed]}>
                <View style={[styles.radio, selected && styles.radioSelected]}>
                  {selected ? <Icon name="check" size={13} color={palette.white} /> : null}
                </View>
                <View style={styles.typeCopy}>
                  <Text style={[styles.typeName, { fontSize: type.body, lineHeight: type.body + 4 }]} numberOfLines={1}>{dishLabel(item.label, lang)}</Text>
                  {description ? <Text style={[styles.typeDescription, { fontSize: type.small, lineHeight: type.small + 4 }]} numberOfLines={2}>{description}</Text> : null}
                </View>
                <Pill label={group ? ui('{count} enabled', { count: activeCount }) : selected ? ui('Selected') : ui('Select')} tone={group && activeCount ? 'good' : selected ? 'accent' : 'neutral'} />
              </Pressable>
            );
          })}
        </View>
      </Card>

      {selectedType ? (
        <DishEditor
          key={selectedType.code}
          setup={selectedType}
          group={selectedDraft}
          prefix={`dish_groups.${selectedGroupIndex < 0 ? groups.length : selectedGroupIndex}`}
          errors={errors}
          saving={saving}
          deleting={deleteConfirm}
          onDeletePrompt={() => setDeleteConfirm(true)}
          onCancelDelete={() => setDeleteConfirm(false)}
          onDelete={removeSelected}
          onDraft={(draft) => setDrafts((current) => ({ ...current, [selectedType.code]: draft }))}
          onSave={save}
        />
      ) : null}
    </View>
  );
}

function DishEditor({ setup, group, prefix, errors, saving, deleting, onDeletePrompt, onCancelDelete, onDelete, onDraft, onSave }: {
  setup: DishType;
  group?: DishGroup;
  prefix: string;
  errors: Record<string, string>;
  saving: boolean;
  deleting: boolean;
  onDeletePrompt: () => void;
  onCancelDelete: () => void;
  onDelete: () => void;
  onDraft: (group: DishGroup) => void;
  onSave: (group: DishGroup) => void;
}) {
  const { lang } = useApp();
  const ui = useUiText();
  const type = useType();
  const [items, setItems] = useState<DishItem[]>(group?.items.length ? group.items : [{ name: '', enabled: true }]);
  const [options, setOptions] = useState(group?.option_codes ?? []);
  const [validate, setValidate] = useState(false);
  const [changed, setChanged] = useState(false);
  const updateDraft = (nextItems: DishItem[], nextOptions = options) => onDraft({ type_code: setup.code, items: nextItems, option_codes: nextOptions });
  const update = (index: number, patch: Partial<DishItem>) => {
    setChanged(true);
    const next = items.map((row, i) => i === index ? { ...row, ...patch } : row);
    setItems(next);
    updateDraft(next);
  };
  const valid = () => {
    setValidate(true);
    return !items.some((_, i) => dishNameError(items, i));
  };
  const save = () => {
    if (valid()) onSave({
      type_code: setup.code,
      items: items.map((item) => ({ ...item, name: item.name.trim() })),
      option_codes: options,
    });
  };
  const description = dishLabel(setup.description, lang);

  return (
    <View style={styles.stack}>
      <Card>
        <View style={styles.editorHeading}>
          <View style={styles.editorTitleCopy}>
            <SectionTitle title={dishLabel(setup.label, lang)} subtitle={description || ui('Add the items you offer in this category.')} />
          </View>
          {group ? <Pill label={ui('{count} active', { count: enabledItems(group).length })} tone={enabledItems(group).length ? 'good' : 'neutral'} /> : null}
        </View>
        {items.map((item, i) => {
          const itemLabel = ui('Item {number}', { number: i + 1 });
          const error = validate ? dishNameError(items, i) : '';
          return (
            <View key={i} style={styles.itemRow}>
              <View style={styles.itemInput}>
                <Input
                  label={itemLabel}
                  value={item.name}
                  placeholder={ui('Enter a name')}
                  onChangeText={(name) => update(i, { name })}
                  error={error ? ui(error) : !changed ? errors[`${prefix}.items.${i}.name`] : undefined}
                />
              </View>
              <View style={styles.itemControls}>
                <Switch
                  accessibilityLabel={ui('Enable {name}', { name: item.name || itemLabel })}
                  value={item.enabled}
                  trackColor={{ false: palette.lineStrong, true: palette.mintDark }}
                  onValueChange={(enabled) => update(i, { enabled })}
                />
                {items.length > 1 ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={ui('Delete {name}', { name: item.name || itemLabel })}
                    style={styles.removeItem}
                    onPress={() => {
                      setChanged(true);
                      const next = items.filter((_, position) => i !== position);
                      setItems(next);
                      updateDraft(next);
                    }}>
                    <Icon name="close" size={16} color={palette.danger} />
                  </Pressable>
                ) : null}
              </View>
            </View>
          );
        })}
        <Button label={ui('Add another item')} variant="secondary" onPress={() => {
          if (!valid()) return;
          setValidate(false);
          setChanged(true);
          const next = [...items, { name: '', enabled: true }];
          setItems(next);
          updateDraft(next);
        }} />
      </Card>

      {setup.options.length ? (
        <Card>
          <SectionTitle title={ui('Dietary options')} subtitle={ui('Turn on every option that applies to this category.')} />
          <View style={styles.optionList}>
            {setup.options.map((option) => {
              const optionTitle = dishLabel(option.label, lang);
              const enabled = options.includes(option.code);
              return (
                <View style={styles.optionRow} key={option.code}>
                  <View style={styles.optionCopy}>
                    <Text style={[styles.typeName, { fontSize: type.secondary }]}>{optionTitle}</Text>
                    <Text style={[styles.typeDescription, { fontSize: type.small }]}>{enabled ? ui('Offered') : ui('Not offered')}</Text>
                  </View>
                  <Switch
                    accessibilityLabel={optionTitle}
                    value={enabled}
                    trackColor={{ false: palette.lineStrong, true: palette.mintDark }}
                    onValueChange={(value) => {
                      const next = value ? [...options, option.code] : options.filter((code) => code !== option.code);
                      setOptions(next);
                      updateDraft(items, next);
                    }}
                  />
                </View>
              );
            })}
          </View>
        </Card>
      ) : null}

      <View style={styles.actions}>
        <Button style={styles.deleteButton} label={ui('Remove selection')} variant="secondary" disabled={saving} onPress={onDeletePrompt} />
        <Button style={styles.saveButton} label={ui('Save {name}', { name: dishLabel(setup.label, lang) })} disabled={saving} onPress={save} />
      </View>
      {deleting ? (
        <Card style={styles.deleteConfirm}>
          <Text style={[styles.confirmText, { fontSize: type.secondary }]}>{ui('Remove this type and all its items?')}</Text>
          <View style={styles.actions}>
            <Button style={styles.saveButton} label={ui('Keep type')} variant="secondary" onPress={onCancelDelete} />
            <Button style={styles.saveButton} label={ui('Remove')} variant="danger" disabled={saving} onPress={onDelete} />
          </View>
        </Card>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: spacing.md },
  typeList: { gap: spacing.sm },
  typeRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md, borderRadius: radius.md, borderWidth: 1, borderColor: palette.line, backgroundColor: palette.surface },
  typeRowSelected: { borderColor: palette.accent, backgroundColor: palette.accentSoft },
  radio: { width: 22, height: 22, borderRadius: radius.full, borderWidth: 2, borderColor: palette.lineStrong, alignItems: 'center', justifyContent: 'center' },
  radioSelected: { borderColor: palette.accent, backgroundColor: palette.accent },
  radioDot: { width: 10, height: 10, borderRadius: radius.full, backgroundColor: palette.accent },
  typeCopy: { flex: 1, minWidth: 0, gap: 2 },
  typeName: { color: palette.ink, fontWeight: '700' },
  typeDescription: { color: palette.muted },
  pressed: { opacity: 0.8 },
  editorHeading: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  editorTitleCopy: { flex: 1, minWidth: 0 },
  itemRow: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm },
  itemInput: { flex: 1, minWidth: 0 },
  itemControls: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingBottom: 2 },
  removeItem: { width: 36, height: 36, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.dangerSoft },
  optionList: { gap: spacing.sm },
  optionRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.xs, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: palette.line },
  optionCopy: { flex: 1, gap: 2 },
  actions: { flexDirection: 'row', gap: spacing.sm },
  saveButton: { flex: 1 },
  deleteButton: { flex: 1 },
  deleteConfirm: { borderColor: palette.dangerSoft },
  confirmText: { color: palette.ink, fontWeight: '600' },
});
