import { market } from '@/components/MarketDesign';
import { Tabs, router } from 'expo-router';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, type IconName } from '@/flow2/components/Icon';
import { palette } from '@/flow2/constants/theme';
import { useLoginGate } from '@/hooks/use-login-gate';
import { useType } from '@/hooks/use-type';
import { useApp } from '@/flow2/state/app';
import { useApp as useSession } from '@/state/store';

function TabIcon({ name, color, size }: { name: IconName; color: string; size: number }) {
  return (
    <View style={[market.tab, color === palette.accent && market.tabSelected]}>
      <Icon name={name} color={color} size={Math.max(16, size - 2)} />
    </View>
  );
}

export default function CustomerTabsLayout() {
  const { resetDraft, t } = useApp();
  const { session } = useSession();
  const { requireLogin, gate } = useLoginGate();
  const tx = (en: string) => t({ en, nl: en });
  const insets = useSafeAreaInsets();
  const type = useType();
  const bottom = Math.max(insets.bottom, Platform.OS === 'ios' ? 4 : 8);
  const openIfSignedIn = (target: string, props: { onPress?: () => void }) => {
    if (session.signedIn) props.onPress?.();
    else requireLogin(target, () => props.onPress?.());
  };

  return (
    <>
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarHideOnKeyboard: true,
        tabBarActiveTintColor: palette.accent,
        tabBarInactiveTintColor: palette.muted,
        tabBarStyle: {
          backgroundColor: palette.surface,
          borderTopColor: palette.line,
          borderTopWidth: StyleSheet.hairlineWidth,
          height: 64 + bottom,
          paddingTop: 8,
          paddingBottom: bottom,
          elevation: 0,
          shadowOpacity: 0,
          shadowRadius: 0,
          shadowOffset: { width: 0, height: 0 },
        },
        tabBarLabelStyle: { fontSize: type.tab, fontWeight: '700' as const },
        tabBarItemStyle: { paddingHorizontal: 2 },
        tabBarButton: (props: any) => (
          <Pressable
            onPress={props.onPress}
            onLongPress={props.onLongPress}
            android_ripple={{ color: 'transparent' }}
            accessibilityRole="tab"
            accessibilityLabel={props.accessibilityLabel}
            accessibilityState={props.accessibilityState}
            style={props.style}
          >
            {props.children}
          </Pressable>
        ),
      }}
    >
      <Tabs.Screen
        name="index"
        options={{ title: tx('Home'), tabBarIcon: ({ color, size }) => <TabIcon name="home" color={String(color)} size={size} /> }}
      />
      <Tabs.Screen
        name="requests"
        options={{
          title: tx('Requests'),
          tabBarIcon: ({ color, size }) => <TabIcon name="inbox" color={String(color)} size={size} />,
          tabBarButton: (props: any) => (
            <Pressable
              onPress={() => openIfSignedIn('/customer/requests', props)}
              onLongPress={props.onLongPress}
              android_ripple={{ color: 'transparent' }}
              accessibilityRole="tab"
            accessibilityLabel={props.accessibilityLabel}
            accessibilityState={props.accessibilityState}
            style={props.style}
            >
              {props.children}
            </Pressable>
          ),
        }}
      />
      <Tabs.Screen
        name="new-request"
        options={{
          title: tx('New request'),
          tabBarLabel: () => null,
          tabBarButton: (props: any) => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={tx('Start a new request')}
              onPress={() => requireLogin('/customer/request', () => { resetDraft(); router.push({ pathname: '/customer/request', params: { fresh: String(Date.now()) } } as any); })}
              android_ripple={{ color: 'transparent' }}
              style={[props.style, styles.createTab]}>
              <View style={styles.createButton}><TabIcon name="plus" color="#FFFFFF" size={27} /></View>
              <Text style={[styles.createLabel, { fontSize: type.micro, lineHeight: type.micro + 2 }]}>{tx('New')}</Text>
            </Pressable>
          ),
        }}
      />
      <Tabs.Screen
        name="chat"
        options={{
          title: tx('Chat'),
          tabBarIcon: ({ color, size }) => <TabIcon name="chat" color={String(color)} size={size} />,
          tabBarButton: (props: any) => (
            <Pressable
              onPress={() => openIfSignedIn('/customer/chat', props)}
              onLongPress={props.onLongPress}
              android_ripple={{ color: 'transparent' }}
              accessibilityRole="tab"
            accessibilityLabel={props.accessibilityLabel}
            accessibilityState={props.accessibilityState}
            style={props.style}
            >
              {props.children}
            </Pressable>
          ),
        }}
      />
      <Tabs.Screen
        name="account"
        options={{ title: tx('Me'), tabBarIcon: ({ color, size }) => <TabIcon name="person" color={String(color)} size={size} /> }}
      />
    </Tabs>
    {gate}
    </>
  );
}

const styles = StyleSheet.create({
  createTab: { flex: 0, width: 68, alignItems: 'center', justifyContent: 'center', marginTop: -17 },
  createButton: { width: 50, height: 50, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.accent, shadowColor: palette.accentDark, shadowOpacity: 0.22, shadowRadius: 8, shadowOffset: { width: 0, height: 4 }, elevation: 5 },
  createLabel: { marginTop: 3, fontWeight: '700', color: palette.accentDark },
});
