import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme } from '../theme';
import { AppBar } from './AppBar';

/**
 * A screen: safe area, top bar, scrolling content. Tab screens leave the bottom edge to the tab bar.
 * `background`: 'paper' for settings-style lists (design: Profiel).
 */
export function Page({ title, back, action, children, background = 'bg', scroll = true, tab }: {
  title: string;
  back?: boolean;
  action?: React.ReactNode;
  children: React.ReactNode;
  background?: 'bg' | 'paper';
  scroll?: boolean;
  tab?: boolean;
}) {
  const theme = useTheme();
  const content = scroll ? (
    <ScrollView contentContainerStyle={{ padding: theme.space[4], gap: theme.space[4] }} keyboardShouldPersistTaps="handled">{children}</ScrollView>
  ) : (
    <View style={{ flex: 1, padding: theme.space[4], gap: theme.space[4] }}>{children}</View>
  );
  return (
    <SafeAreaView edges={tab ? ['top', 'left', 'right'] : ['top', 'left', 'right', 'bottom']} style={{ flex: 1, backgroundColor: theme[background] }}>
      <AppBar title={title} back={back} action={action} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>{content}</KeyboardAvoidingView>
    </SafeAreaView>
  );
}

/** A rounded group of rows with hairlines between them (design: settings groups, lists). */
export function Group({ children }: { children: React.ReactNode }) {
  const theme = useTheme();
  const items = (Array.isArray(children) ? children : [children]).filter(Boolean);
  return (
    <View style={{ borderRadius: theme.radius.lg, borderWidth: 1, borderColor: theme.border, overflow: 'hidden', backgroundColor: theme.bg }}>
      {items.map((child, i) => (
        <View key={i} style={i > 0 ? { borderTopWidth: 1, borderTopColor: theme.border } : undefined}>{child}</View>
      ))}
    </View>
  );
}
