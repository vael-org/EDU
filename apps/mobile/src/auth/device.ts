import * as Device from 'expo-device';
import { Platform } from 'react-native';
import type { DeviceInfo } from '@edu/shared';
import { APP_VERSION } from '../config';
import { getDeviceKey } from './storage';

export async function deviceInfo(): Promise<DeviceInfo> {
  return {
    deviceKey: await getDeviceKey(),
    platform: Platform.OS === 'ios' ? 'IOS' : Platform.OS === 'android' ? 'ANDROID' : 'WEB',
    name: Device.modelName ?? Device.deviceName ?? undefined,
    appVersion: APP_VERSION,
  };
}
