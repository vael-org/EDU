import { View } from 'react-native';
import { useTheme } from '../theme';
import { Icon, type IconName } from './Icon';
import { Button, Text } from './ui';

/** `live`: announce changes (Android live region). The container stays non-accessible so its button stays reachable. */
function Centered({ children, live }: { children: React.ReactNode; live?: boolean }) {
  const theme = useTheme();
  return (
    <View accessibilityLiveRegion={live ? 'polite' : undefined} style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: theme.space[3], padding: theme.space[5] }}>
      {children}
    </View>
  );
}

function Badge({ icon, tint, color }: { icon: IconName; tint: 'primaryTint' | 'surface'; color: 'primary' | 'muted' }) {
  const theme = useTheme();
  return (
    <View style={{ width: 88, height: 88, borderRadius: 44, alignItems: 'center', justifyContent: 'center', backgroundColor: theme[tint] }}>
      <Icon name={icon} size={40} color={color} />
    </View>
  );
}

/** Empty list: one line why, one action (e.g. "Ontdek cursussen"). */
export function EmptyState({ icon, title, body, actionLabel, onAction }: { icon: IconName; title: string; body: string; actionLabel?: string; onAction?: () => void }) {
  const theme = useTheme();
  return (
    <Centered>
      <Badge icon={icon} tint="primaryTint" color="primary" />
      <Text accessibilityRole="header" style={[theme.type.title, { textAlign: 'center' }]}>{title}</Text>
      <Text style={{ color: theme.muted, textAlign: 'center' }}>{body}</Text>
      {actionLabel && onAction ? <View style={{ alignSelf: 'stretch' }}><Button title={actionLabel} onPress={onAction} /></View> : null}
    </Centered>
  );
}

/** A failed load: what happened, a retry, and optionally a second way out (e.g. sign out). */
export function ErrorState({ title, body, retryLabel, onRetry, offline, secondaryLabel, onSecondary }: {
  title: string;
  body: string;
  retryLabel: string;
  onRetry: () => void;
  offline?: boolean;
  secondaryLabel?: string;
  onSecondary?: () => void;
}) {
  const theme = useTheme();
  return (
    <Centered live>
      <Badge icon={offline ? 'wifi-off' : 'alert'} tint="surface" color="muted" />
      <Text accessibilityRole="header" style={[theme.type.title, { textAlign: 'center' }]}>{title}</Text>
      <Text accessibilityRole="alert" style={{ color: theme.muted, textAlign: 'center' }}>{body}</Text>
      <View style={{ alignSelf: 'stretch', gap: theme.space[2] }}>
        <Button title={retryLabel} variant="outline" onPress={onRetry} />
        {secondaryLabel && onSecondary ? <Button title={secondaryLabel} variant="ghost" onPress={onSecondary} /> : null}
      </View>
    </Centered>
  );
}
