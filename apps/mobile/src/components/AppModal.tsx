import type { ReactNode } from 'react';
import { Modal, Platform, StyleSheet, View } from 'react-native';

/**
 * Modal that stays inside the app container on web (so the phone frame
 * preview isn't overflowed) and uses a real RN Modal on native.
 */
export function AppModal({
  visible,
  onRequestClose,
  children,
  animationType = 'fade',
}: {
  visible: boolean;
  onRequestClose?: () => void;
  children: ReactNode;
  animationType?: 'fade' | 'slide' | 'none';
}) {
  if (Platform.OS === 'web') {
    if (!visible) return null;
    return <View style={styles.webOverlay}>{children}</View>;
  }
  return (
    <Modal
      visible={visible}
      transparent
      animationType={animationType}
      onRequestClose={onRequestClose}
    >
      {children}
    </Modal>
  );
}

const styles = StyleSheet.create({
  webOverlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 999,
  },
});
