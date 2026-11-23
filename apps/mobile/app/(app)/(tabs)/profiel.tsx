import Constants from 'expo-constants';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import type { UserDto } from '@edu/shared';
import { toApiLocale, type AppLocale } from '@edu/i18n';
import { api } from '../../../src/api/client';
import { useAuth } from '../../../src/auth/AuthProvider';
import { Icon } from '../../../src/components/Icon';
import { Group, Page } from '../../../src/components/Page';
import { SettingsRow } from '../../../src/components/SettingsRow';
import { Sheet } from '../../../src/components/Sheet';
import { Text, useTheme } from '../../../src/components/ui';
import { useI18n } from '../../../src/i18n';

/** Profiel tab (design: Profiel): who you are, devices, language, sign out, delete account. */
export default function ProfileTab() {
  const { t, locale, setLocale } = useI18n();
  const theme = useTheme();
  const { user, logout, setUser } = useAuth();
  const [languageOpen, setLanguageOpen] = useState(false);

  const chooseLanguage = async (next: AppLocale) => {
    setLanguageOpen(false);
    if (next === locale) return;
    setLocale(next);
    const updated = await api<UserDto>('/me', { method: 'PATCH', json: { locale: toApiLocale(next) } }).catch(() => null);
    if (updated) setUser(updated);
  };

  const initials = (user?.name ?? '?').split(/\s+/).filter(Boolean).map((w) => w[0]).slice(0, 2).join('').toUpperCase();
  return (
    <Page title={t('app.tabs.profile')} tab background="paper">
      {user ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.space[3] }}>
          <View accessible={false} style={{ width: theme.size.avatar, height: theme.size.avatar, borderRadius: theme.size.avatar / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.primary }}>
            <Text style={[theme.type.heading, { color: theme.onPrimary }]}>{initials}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={theme.type.heading}>{user.name}</Text>
            <Text style={[theme.type.meta, { color: theme.muted }]}>{user.email ?? user.phone}</Text>
          </View>
        </View>
      ) : null}

      <Group>
        <SettingsRow icon="device" label={t('app.profile.devices')} onPress={() => router.push('/apparaten')} />
      </Group>
      <Group>
        <SettingsRow icon="globe" label={t('app.profile.language')} value={t(`app.language.${locale}`)} onPress={() => setLanguageOpen(true)} />
      </Group>
      <Group>
        <SettingsRow icon="logout" label={t('app.profile.signOut')} onPress={() => void logout()} />
        <SettingsRow icon="alert" label={t('app.profile.deleteAccount')} danger onPress={() => router.push('/delete-account')} />
      </Group>
      <Text style={[theme.type.meta, { color: theme.muted, textAlign: 'center' }]}>{t('app.profile.version', { version: Constants.expoConfig?.version ?? '' })}</Text>

      <Sheet visible={languageOpen} title={t('app.language.title')} onClose={() => setLanguageOpen(false)}>
        <Group>
          {(['nl', 'en'] as const).map((l) => (
            <Pressable
              key={l}
              accessibilityRole="radio"
              accessibilityState={{ checked: locale === l }}
              accessibilityLabel={t(`app.language.${l}`)}
              onPress={() => void chooseLanguage(l)}
              style={{ minHeight: theme.size.row, flexDirection: 'row', alignItems: 'center', paddingHorizontal: theme.space[4], backgroundColor: locale === l ? theme.primaryTint : theme.bg }}
            >
              <Text lang={l} style={[locale === l ? theme.type.bodyStrong : theme.type.body, { flex: 1 }]}>{t(`app.language.${l}`)}</Text>
              {locale === l ? <Icon name="check" color="primary" /> : null}
            </Pressable>
          ))}
        </Group>
      </Sheet>
    </Page>
  );
}
