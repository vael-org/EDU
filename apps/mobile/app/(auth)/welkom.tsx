import { router } from 'expo-router';
import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Icon } from '../../src/components/Icon';
import { Button, Text, useTheme } from '../../src/components/ui';
import { useI18n } from '../../src/i18n';

/** Welkom (design): the signed-out start. Brand, one line on what the app does, create account or sign in. */
export default function WelcomeScreen() {
  const theme = useTheme();
  const { t } = useI18n();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg }}>
      <View style={{ flex: 1, padding: theme.space[5], gap: theme.space[4], justifyContent: 'center' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.space[2] }}>
          <View accessible={false} style={{ width: 40, height: 40, borderRadius: theme.radius.lg, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.primary }}>
            <Icon name="book" size={22} color="onPrimary" />
          </View>
          <Text style={theme.type.title}>{t('common.appName')}</Text>
        </View>
        <Text accessibilityRole="header" style={theme.type.display}>{t('app.welcome.title')}</Text>
        <Text style={{ color: theme.muted }}>{t('app.welcome.body')}</Text>
      </View>
      <View style={{ padding: theme.space[5], gap: theme.space[3] }}>
        <Button title={t('app.welcome.signUp')} onPress={() => router.push('/register')} />
        <Button title={t('app.welcome.signIn')} variant="outline" onPress={() => router.push('/login')} />
      </View>
    </SafeAreaView>
  );
}
