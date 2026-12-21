import { useEffect, useRef, useState } from 'react';
import { Animated, Image, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { VILLA_HERO_IMAGE } from '../theme/assets';
import { theme } from '../theme/tokens';

const VILLA_HERO = VILLA_HERO_IMAGE;

export function SplashOverlay({ onFinish }: { onFinish?: () => void }) {
  const [visible, setVisible] = useState(true);
  const opacity = useRef(new Animated.Value(1)).current;
  const scale = useRef(new Animated.Value(0.94)).current;
  const progress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.spring(scale, {
      toValue: 1,
      friction: 7,
      tension: 50,
      useNativeDriver: true,
    }).start();

    Animated.timing(progress, {
      toValue: 1,
      duration: 1100,
      useNativeDriver: false,
    }).start();

    const timer = setTimeout(() => {
      Animated.timing(opacity, {
        toValue: 0,
        duration: 400,
        useNativeDriver: true,
      }).start(() => {
        setVisible(false);
        onFinish?.();
      });
    }, 1250);

    return () => clearTimeout(timer);
  }, [opacity, progress, scale, onFinish]);

  if (!visible) return null;

  const barWidth = progress.interpolate({
    inputRange: [0, 1],
    outputRange: ['15%', '100%'],
  });

  return (
    <Animated.View style={[styles.overlay, { opacity }]}>
      <Image source={VILLA_HERO} style={styles.bgImage} resizeMode="cover" />
      <View style={styles.scrim} />

      <Animated.View style={[styles.centerBox, { transform: [{ scale }] }]}>
        <View style={styles.emblem}>
          <Ionicons name="home-outline" size={34} color={theme.colors.goldAccent} />
        </View>
        <Text style={styles.title}>Roamio</Text>
        <Text style={styles.titleSub}>Farmstay</Text>
        <Text style={styles.subtitle}>Stay · Relax · Roam</Text>
      </Animated.View>

      <View style={styles.progressTrack}>
        <Animated.View style={[styles.progressFill, { width: barWidth }]} />
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 100,
    backgroundColor: theme.colors.darkBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bgImage: {
    ...StyleSheet.absoluteFillObject,
    width: '100%',
    height: '100%',
    opacity: 0.45,
  },
  scrim: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(15, 30, 22, 0.72)',
  },
  centerBox: {
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  emblem: {
    width: 72,
    height: 72,
    borderRadius: 22,
    backgroundColor: 'rgba(221, 185, 114, 0.14)',
    borderWidth: 1.5,
    borderColor: theme.colors.goldAccent,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  title: {
    fontSize: 38,
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: 0.6,
  },
  titleSub: {
    fontSize: 22,
    fontWeight: '500',
    color: theme.colors.goldAccent,
    marginTop: -4,
  },
  subtitle: {
    marginTop: 10,
    fontSize: 13,
    fontWeight: '500',
    letterSpacing: 1.8,
    color: 'rgba(246, 242, 233, 0.85)',
  },
  progressTrack: {
    position: 'absolute',
    bottom: 52,
    width: 140,
    height: 4,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.18)',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: theme.colors.goldAccent,
    borderRadius: 999,
  },
});
