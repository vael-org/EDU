import { forwardRef } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text as RNText,
  TextInput,
  useColorScheme,
  View,
  type PressableProps,
  type TextInputProps,
  type TextProps,
} from 'react-native';
import { useI18n } from '../i18n';

export function useTheme() {
  const dark = useColorScheme() === 'dark';
  return {
    dark,
    bg: dark ? '#0b1220' : '#ffffff',
    card: dark ? '#111a2e' : '#f6f8fb',
    text: dark ? '#e8edf5' : '#0f172a',
    muted: dark ? '#93a1b8' : '#5b6578',
    border: dark ? '#26324a' : '#d9e0ea',
    primary: dark ? '#4f8cff' : '#1d4ed8',
    onPrimary: '#ffffff',
    danger: dark ? '#f87171' : '#b91c1c',
  };
}

/** Text that switches to a Unicode Myanmar font (and roomier line height) for Burmese. */
export function Text({ style, ...props }: TextProps) {
  const { locale } = useI18n();
  const theme = useTheme();
  const my = locale === 'my';
  return (
    <RNText
      {...props}
      style={[{ color: theme.text, fontSize: 16 }, my && { fontFamily: 'NotoSansMyanmar_400Regular', lineHeight: 28 }, style]}
    />
  );
}

export const Field = forwardRef<TextInput, TextInputProps & { label: string; error?: string }>(function Field({ label, error, style, ...props }, ref) {
  const theme = useTheme();
  return (
    <View style={{ gap: 6 }}>
      <Text style={{ fontSize: 14, fontWeight: '600' }}>{label}</Text>
      <TextInput
        ref={ref}
        placeholderTextColor={theme.muted}
        accessibilityLabel={label}
        style={[styles.input, { borderColor: error ? theme.danger : theme.border, color: theme.text, backgroundColor: theme.bg }, style]}
        {...props}
      />
      {error ? <Text style={{ color: theme.danger, fontSize: 13 }}>{error}</Text> : null}
    </View>
  );
});

export function Button({ title, loading, variant = 'primary', disabled, ...props }: PressableProps & { title: string; loading?: boolean; variant?: 'primary' | 'outline' | 'ghost' | 'danger' }) {
  const theme = useTheme();
  const bg = variant === 'primary' ? theme.primary : variant === 'danger' ? theme.danger : 'transparent';
  const fg = variant === 'primary' || variant === 'danger' ? theme.onPrimary : theme.primary;
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled || loading}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: bg, borderColor: variant === 'outline' ? theme.border : bg, opacity: disabled ? 0.5 : pressed ? 0.85 : 1 },
      ]}
      {...props}
    >
      {loading ? <ActivityIndicator color={fg} /> : <Text style={{ color: fg, fontWeight: '600' }}>{title}</Text>}
    </Pressable>
  );
}

export function ErrorBanner({ message }: { message: string | null }) {
  const theme = useTheme();
  if (!message) return null;
  return (
    <View accessibilityRole="alert" style={[styles.banner, { borderColor: theme.danger }]}>
      <Text style={{ color: theme.danger }}>{message}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  input: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 12, fontSize: 16 },
  button: { minHeight: 48, borderRadius: 10, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16, borderWidth: 1 },
  banner: { borderWidth: 1, borderRadius: 10, padding: 12 },
});
