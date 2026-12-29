import { router } from 'expo-router';
import { View } from 'react-native';

import { HomeFilterSheet } from '@/flow2/components/HomeFilterSheet';
import { palette } from '@/flow2/constants/theme';

export default function CustomerFiltersScreen() {
  return (
    <View style={{ flex: 1, backgroundColor: palette.bg }}>
      <HomeFilterSheet
        visible
        onClose={() => router.back()}
        onSaved={() => undefined}
      />
    </View>
  );
}
