import { useRef, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { palette, radius } from '@/constants/theme';
import { Icon } from '@/flow2/components/Icon';
import { useApp } from '@/flow2/state/app';
import { getSelectableLanguages, resolveLanguage } from '@/localization/i18n';

const languages = getSelectableLanguages();

export function AuthLanguageMenu() {
  const { lang, setLang, t } = useApp();
  const trigger = useRef<View>(null);
  const { width, height } = useWindowDimensions();
  const [anchor, setAnchor] = useState<{ top: number; right: number } | null>(null);
  const close = () => setAnchor(null);
  const open = () => trigger.current?.measureInWindow((x, y, w, h) => {
    setAnchor({ top: y + h + 4, right: Math.max(8, width - x - w) });
  });

  return (
    <View style={styles.wrap}>
      <Pressable hitSlop={4} ref={trigger} accessibilityRole="button" accessibilityState={{ expanded: !!anchor }}
        accessibilityLabel={t('Language')}
        accessibilityValue={{ text: lang.toUpperCase() }} onPress={open} style={styles.trigger}>
        <Text style={styles.code}>{lang.toUpperCase()}</Text>
        <View style={styles.arrow}><Icon name="chevron" size={14} color={palette.accentDark} /></View>
      </Pressable>
      <Modal transparent visible={!!anchor} onRequestClose={close} statusBarTranslucent>
        <Pressable accessible={false} onPress={close} style={StyleSheet.absoluteFill} />
        <View style={[styles.menu, anchor, { maxHeight: height - (anchor?.top ?? 0) - 8 }]} onAccessibilityEscape={close}>
          {languages.map(({ language_shortname: code, language_name: name }) => (
            <Pressable key={code} accessibilityRole="button" accessibilityState={{ selected: code === lang }}
              onPress={() => { setLang(resolveLanguage(code)); close(); }}
              style={[styles.row, code === lang && styles.active]}>
              <Text style={styles.code}>{code.toUpperCase()}</Text>
              <Text style={styles.name}>{name}</Text>
              {code === lang && <Icon name="check" size={16} color={palette.accent} />}
            </Pressable>
          ))}
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginLeft: 'auto' },
  trigger: { minWidth: 56, minHeight: 44, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, borderRadius: radius.md, borderWidth: 1, borderColor: palette.lineStrong, backgroundColor: palette.surface },
  arrow: { transform: [{ rotate: '90deg' }] },
  code: { color: palette.accentDark, fontSize: 13, fontWeight: '800' },
  menu: { position: 'absolute', minWidth: 174, padding: 4, borderRadius: radius.md, backgroundColor: palette.surface, borderWidth: 1, borderColor: palette.line, boxShadow: '0 6px 20px rgba(17,47,45,0.14)' },
  row: { minHeight: 44, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: radius.sm },
  active: { backgroundColor: palette.accentSoft },
  name: { flexGrow: 1, fontSize: 14, color: palette.ink, fontWeight: '600' },
});
