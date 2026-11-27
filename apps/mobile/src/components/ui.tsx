import { forwardRef, useState, type ComponentRef } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text as RNText,
  TextInput,
  View,
  type PressableProps,
  type TextInputProps,
  type TextProps,
} from 'react-native';
import { useTheme } from '../theme';
import { Icon } from './Icon';

export { useTheme };

/** Text in the theme colour and the body style (Noto Sans). */
export function Text({ style, ...props }: TextProps) {
  const theme = useTheme();
  return <RNText {...props} style={[theme.type.body, { color: theme.text }, style]} />;
}

/** Text field: label above, 48 high, edge borderStrong (3:1); focus = primary 2 px; error = danger 2 px + message. */
export const Field = forwardRef<ComponentRef<typeof TextInput>, TextInputProps & { label: string; error?: string }>(function Field({ label, error, style, onFocus, onBlur, ...props }, ref) {
  const theme = useTheme();
  const [focused, setFocused] = useState(false);
  const edge = error ? theme.danger : focused ? theme.primary : theme.borderStrong;
  return (
    <View style={{ gap: theme.space[2] }}>
      <Text style={theme.type.metaStrong}>{label}</Text>
      <TextInput
        ref={ref}
        placeholderTextColor={theme.muted}
        accessibilityLabel={label}
        accessibilityHint={error}
        onFocus={(e) => { setFocused(true); onFocus?.(e); }}
        onBlur={(e) => { setFocused(false); onBlur?.(e); }}
        style={[styles.input, theme.type.body, { minHeight: theme.touch.comfortable, paddingHorizontal: theme.space[3], paddingVertical: theme.space[2], borderColor: edge, borderWidth: error || focused ? 2 : 1, borderRadius: theme.radius.md, color: theme.text, backgroundColor: theme.bg }, style]}
        {...props}
      />
      {error ? <Text style={[theme.type.metaStrong, { color: theme.danger }]}>{error}</Text> : null}
    </View>
  );
});

type ButtonVariant = 'primary' | 'outline' | 'ghost' | 'danger';

/** Primary = the main action (one per screen); outline = secondary; ghost = low emphasis; danger = destructive (tinted, never competing with primary). */
export function Button({ title, loading, variant = 'primary', disabled, ...props }: PressableProps & { title: string; loading?: boolean; variant?: ButtonVariant }) {
  const theme = useTheme();
  const look: Record<ButtonVariant, { bg: string; fg: string; edge: string }> = {
    primary: { bg: theme.primary, fg: theme.onPrimary, edge: theme.primary },
    outline: { bg: theme.bg, fg: theme.primary, edge: theme.borderStrong },
    ghost: { bg: 'transparent', fg: theme.primary, edge: 'transparent' },
    danger: { bg: theme.dangerTint, fg: theme.danger, edge: theme.dangerTint },
  };
  const { bg, fg, edge } = look[variant];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ busy: !!loading, disabled: !!(disabled || loading) }}
      disabled={disabled || loading}
      style={({ pressed }) => [
        styles.button,
        { minHeight: theme.touch.comfortable, borderRadius: theme.radius.md, paddingHorizontal: theme.space[4], backgroundColor: pressed && variant === 'primary' ? theme.primaryPressed : bg, borderColor: edge, opacity: disabled ? 0.45 : pressed ? 0.85 : 1 },
      ]}
      {...props}
    >
      {loading ? <ActivityIndicator color={fg} /> : <Text style={[theme.type.label, { color: fg, textAlign: 'center' }]}>{title}</Text>}
    </Pressable>
  );
}

/** An inline error message above a form (failures are shown where they happen, not in a toast). */
export function ErrorBanner({ message }: { message: string | null }) {
  const theme = useTheme();
  if (!message) return null;
  return (
    <View accessible accessibilityRole="alert" style={{ flexDirection: 'row', gap: theme.space[2], padding: theme.space[3], borderRadius: theme.radius.md, backgroundColor: theme.dangerTint }}>
      <Icon name="alert" size={20} color="danger" />
      <Text style={[theme.type.bodyStrong, { color: theme.danger, flex: 1 }]}>{message}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  input: {},
  button: { alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
});
