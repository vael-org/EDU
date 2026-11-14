import * as AppleAuthentication from 'expo-apple-authentication';
import * as Crypto from 'expo-crypto';
import { isRunningInExpoGo } from 'expo';
import { useEffect, useState } from 'react';
import { Platform, View } from 'react-native';
import { GOOGLE_IOS_CLIENT_ID, GOOGLE_WEB_CLIENT_ID } from '../config';
import { useI18n } from '../i18n';
import { Button, Text, useTheme } from './ui';

type SocialPayload = { provider: 'GOOGLE' | 'APPLE'; idToken: string; nonce?: string; name?: string };

/**
 * Apple (iOS) and Google sign-in. Google needs a development build with client IDs
 * configured (not Expo Go), so its button only appears when that's the case.
 */
export function SocialButtons({ onToken, onError }: { onToken: (p: SocialPayload) => Promise<void>; onError: (code: string) => void }) {
  const { t } = useI18n();
  const theme = useTheme();
  const [appleAvailable, setAppleAvailable] = useState(false);
  const googleAvailable = !!GOOGLE_WEB_CLIENT_ID && !isRunningInExpoGo();

  useEffect(() => {
    if (Platform.OS === 'ios') void AppleAuthentication.isAvailableAsync().then(setAppleAvailable);
  }, []);

  const apple = async () => {
    try {
      const rawNonce = Crypto.randomUUID();
      const hashed = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, rawNonce);
      const cred = await AppleAuthentication.signInAsync({
        requestedScopes: [AppleAuthentication.AppleAuthenticationScope.FULL_NAME, AppleAuthentication.AppleAuthenticationScope.EMAIL],
        nonce: hashed,
      });
      if (!cred.identityToken) return onError('SOCIAL_TOKEN_INVALID');
      const name = [cred.fullName?.givenName, cred.fullName?.familyName].filter(Boolean).join(' ') || undefined;
      await onToken({ provider: 'APPLE', idToken: cred.identityToken, nonce: rawNonce, name });
    } catch (e) {
      if ((e as { code?: string }).code !== 'ERR_REQUEST_CANCELED') throw e;
    }
  };

  const google = async () => {
    const { GoogleSignin, isSuccessResponse } =
      require('@react-native-google-signin/google-signin') as typeof import('@react-native-google-signin/google-signin');
    GoogleSignin.configure({ webClientId: GOOGLE_WEB_CLIENT_ID, iosClientId: GOOGLE_IOS_CLIENT_ID || undefined });
    await GoogleSignin.hasPlayServices();
    const res = await GoogleSignin.signIn();
    if (!isSuccessResponse(res)) return; // cancelled
    if (!res.data.idToken) return onError('SOCIAL_TOKEN_INVALID');
    await onToken({ provider: 'GOOGLE', idToken: res.data.idToken });
  };

  if (!appleAvailable && !googleAvailable) return null;
  return (
    <View style={{ gap: 12 }}>
      <Text style={{ textAlign: 'center', color: theme.muted }}>{t('common.or')}</Text>
      {googleAvailable && <Button variant="outline" title={t('auth.continueWithGoogle')} onPress={google} />}
      {appleAvailable && (
        <AppleAuthentication.AppleAuthenticationButton
          buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
          buttonStyle={theme.dark ? AppleAuthentication.AppleAuthenticationButtonStyle.WHITE : AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
          cornerRadius={10}
          style={{ height: 48 }}
          onPress={apple}
        />
      )}
    </View>
  );
}
