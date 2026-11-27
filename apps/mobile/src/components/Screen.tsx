import { router } from 'expo-router';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useI18n } from '../i18n';
import { IconButton } from './IconButton';
import { Button, Text, useTheme } from './ui';

/**
 * Frame for the sign-in screens (design: Inloggen, Registreren, …): back arrow when there's a screen to go
 * back to, the language switch, a display-size title, and content that moves up with the keyboard.
 */
export function Screen({ title, children, showLocale = true }: { title?: string; children: React.ReactNode; showLocale?: boolean }) {
  const theme = useTheme();
  const { t, locale, setLocale } = useI18n();
  const canGoBack = router.canGoBack();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <View style={{ minHeight: theme.size.bar, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: theme.space[1] }}>
          {canGoBack ? <IconButton icon="chevron-left" label={t('common.back')} onPress={() => router.back()} /> : <View />}
          {showLocale ? (
            <Button
              variant="ghost"
              title={locale === 'en' ? 'Nederlands' : 'English'}
              accessibilityLabel={locale === 'en' ? 'Nederlands' : 'English'}
              onPress={() => setLocale(locale === 'en' ? 'nl' : 'en')}
            />
          ) : null}
        </View>
        <ScrollView contentContainerStyle={{ paddingHorizontal: theme.space[5], paddingBottom: theme.space[6], gap: theme.space[4] }} keyboardShouldPersistTaps="handled">
          {title ? <Text accessibilityRole="header" style={theme.type.display}>{title}</Text> : null}
          {children}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
