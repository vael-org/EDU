import { Modal, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../theme';
import { Text } from './ui';

/** Bottom sheet over a dimmed screen. Closes on the scrim, system back, or the caller's own action. */
export function Sheet({ visible, title, onClose, children }: { visible: boolean; title: string; onClose: () => void; children: React.ReactNode }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <Pressable accessibilityRole="button" accessibilityLabel={title} onPress={onClose} style={{ flex: 1, backgroundColor: theme.scrim }} />
      <View style={{ backgroundColor: theme.bg, borderTopLeftRadius: theme.radius.xl, borderTopRightRadius: theme.radius.xl, paddingHorizontal: theme.space[4], paddingTop: theme.space[3], paddingBottom: theme.space[5] + insets.bottom, gap: theme.space[3] }}>
        <View style={{ alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: theme.borderStrong }} />
        <Text accessibilityRole="header" style={theme.type.heading}>{title}</Text>
        {children}
      </View>
    </Modal>
  );
}
