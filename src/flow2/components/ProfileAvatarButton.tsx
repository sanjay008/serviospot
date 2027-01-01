import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet } from 'react-native';

import { Icon } from '@/flow2/components/Icon';
import { palette, radius } from '@/flow2/constants/theme';
import { b } from '@/flow2/data/options';
import { useApp } from '@/flow2/state/app';
import { useProfileAvatarUri } from '@/hooks/use-profile-avatar';

export function ProfileAvatarButton() {
  const { t } = useApp();
  const uri = useProfileAvatarUri();
  const [failedUri, setFailedUri] = useState<string>();
  const showImage = !!uri && failedUri !== uri;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t(b('Profiel', 'Profile'))}
      onPress={() => router.push('/customer/account' as never)}
      style={styles.button}>
      {showImage ? (
        <Image
          source={{ uri }}
          style={styles.image}
          contentFit="cover"
          onError={() => setFailedUri(uri)}
          accessibilityLabel={t(b('Profiel', 'Profile'))}
        />
      ) : (
        <Icon name="person" color={palette.ink} size={18} />
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    width: 36,
    height: 36,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.94)',
    overflow: 'hidden',
  },
  image: { width: 36, height: 36 },
});
