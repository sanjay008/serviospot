import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { palette, radius } from '@/flow2/constants/theme';
import { useType } from '@/hooks/use-type';
import { Button } from './Button';
import { Input } from './Input';

export function CatalogAddDialog({
  visible,
  title,
  hint,
  nameLabel,
  placeholder,
  addLabel,
  cancelLabel,
  name,
  error,
  loading,
  onChangeName,
  onSubmit,
  onClose,
}: {
  visible: boolean;
  title: string;
  hint: string;
  nameLabel: string;
  placeholder: string;
  addLabel: string;
  cancelLabel: string;
  name: string;
  error: string;
  loading: boolean;
  onChangeName: (value: string) => void;
  onSubmit: () => void;
  onClose: () => void;
}) {
  const type = useType();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={styles.dialog}>
          <Text style={[styles.heading, { fontSize: type.sectionTitle }]}>{title}</Text>
          <Text style={[styles.hint, { fontSize: type.secondary }]}>{hint}</Text>
          <Input
            label={nameLabel}
            required
            value={name}
            onChangeText={onChangeName}
            placeholder={placeholder}
            autoCapitalize="words"
            maxLength={80}
            error={error}
          />
          <Button label={addLabel} loading={loading} disabled={loading} onPress={onSubmit} />
          <Button label={cancelLabel} variant="secondary" disabled={loading} onPress={onClose} />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: palette.overlay, alignItems: 'center', justifyContent: 'center', padding: 24 },
  dialog: { width: '100%', maxWidth: 420, gap: 12, backgroundColor: palette.surface, borderRadius: radius.xl, padding: 18, borderWidth: 1.5, borderColor: palette.lineStrong },
  heading: { fontWeight: '800', color: palette.ink },
  hint: { color: palette.muted, lineHeight: 21 },
});
