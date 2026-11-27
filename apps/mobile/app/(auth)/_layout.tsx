import { Stack } from 'expo-router';

// expo-router 58 takes the first screen from here instead of a Stack prop.
export const unstable_settings = { anchor: 'welkom' };

export default function AuthLayout() {
  return <Stack screenOptions={{ headerShown: false }} />;
}
