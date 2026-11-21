import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useI18n } from '../i18n';
import { Button, Text, useTheme } from './ui';

export function Screen({ title, children, showLocale = true }: { title?: string; children: React.ReactNode; showLocale?: boolean }) {
  const theme = useTheme();
  const { locale, setLocale } = useI18n();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={{ padding: 20, gap: 16 }} keyboardShouldPersistTaps="handled">
          {showLocale && (
            <View style={{ flexDirection: 'row', justifyContent: 'flex-end' }}>
              <Button
                variant="ghost"
                title={locale === 'en' ? 'Nederlands' : 'English'}
                accessibilityLabel="Change language"
                onPress={() => setLocale(locale === 'en' ? 'nl' : 'en')}
              />
            </View>
          )}
          {title ? <Text style={{ fontSize: 26, fontWeight: '700' }}>{title}</Text> : null}
          {children}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
