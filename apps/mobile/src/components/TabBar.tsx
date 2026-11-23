import type { BottomTabBarProps } from 'expo-router/tabs';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../theme';
import { useI18n } from '../i18n';
import { Icon, type IconName } from './Icon';
import { Text } from './ui';

const TABS: Record<string, { icon: IconName; label: string }> = {
  index: { icon: 'book', label: 'app.tabs.learn' },
  ontdekken: { icon: 'compass', label: 'app.tabs.discover' },
  berichten: { icon: 'message', label: 'app.tabs.messages' },
  profiel: { icon: 'user', label: 'app.tabs.profile' },
};

/** The design's tab bar: icon + label always visible; the active tab in the brand colour on a tinted pill. */
export function TabBar({ state, navigateToTab }: BottomTabBarProps) {
  const theme = useTheme();
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  return (
    <View accessibilityRole="tablist" style={{ flexDirection: 'row', borderTopWidth: 1, borderTopColor: theme.border, backgroundColor: theme.bg, paddingTop: theme.space[2], paddingBottom: Math.max(insets.bottom, theme.space[2]) }}>
      {state.routes.map((route, i) => {
        const tab = TABS[route.name];
        if (!tab) return null;
        const selected = state.index === i;
        const label = t(tab.label);
        return (
          <Pressable
            key={route.key}
            accessibilityRole="tab"
            accessibilityLabel={label}
            accessibilityState={{ selected }}
            onPress={() => navigateToTab(route.key)}
            style={{ flex: 1, minHeight: theme.touch.comfortable, alignItems: 'center', justifyContent: 'center', gap: theme.space[1] }}
          >
            <View style={{ width: 56, height: 28, borderRadius: theme.radius.full, alignItems: 'center', justifyContent: 'center', backgroundColor: selected ? theme.primaryTint : 'transparent' }}>
              <Icon name={tab.icon} color={selected ? 'primary' : 'muted'} />
            </View>
            <Text numberOfLines={1} style={[selected ? theme.type.metaStrong : theme.type.meta, { color: selected ? theme.primary : theme.muted }]}>{label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
