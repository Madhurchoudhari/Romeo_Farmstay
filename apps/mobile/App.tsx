import { useCallback, useRef } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  NavigationContainer,
  createNavigationContainerRef,
} from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { StatusBar } from 'expo-status-bar';
import { AuthProvider, useAuth } from './src/auth/AuthContext';
import { usePushNotifications } from './src/notifications/usePushNotifications';
import { BookingDetailScreen } from './src/screens/BookingDetailScreen';
import { BookingsScreen } from './src/screens/BookingsScreen';
import { CalendarScreen } from './src/screens/CalendarScreen';
import { DashboardScreen } from './src/screens/DashboardScreen';
import { LoginScreen } from './src/screens/LoginScreen';
import { MoreSettingsScreen } from './src/screens/MoreSettingsScreen';
import { theme } from './src/theme/tokens';

export type RootStackParamList = {
  Tabs: undefined;
  BookingDetail: { bookingId: string };
};

const Stack = createNativeStackNavigator<RootStackParamList>();
const Tab = createBottomTabNavigator();
const navRef = createNavigationContainerRef<RootStackParamList>();

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 15_000,
      gcTime: 1000 * 60 * 60 * 24, // keep cached read-only data for offline viewing
      retry: 1,
    },
  },
});

function MainTabs({ onEnablePush }: { onEnablePush: () => void }) {
  const openBooking = useCallback((bookingId: string) => {
    if (navRef.isReady()) {
      navRef.navigate('BookingDetail', { bookingId });
    }
  }, []);

  return (
    <Tab.Navigator
      screenOptions={{
        tabBarActiveTintColor: theme.colors.primary,
        tabBarInactiveTintColor: theme.colors.inkMuted,
        headerStyle: { backgroundColor: theme.colors.surface },
        headerTintColor: theme.colors.primary,
      }}
    >
      <Tab.Screen name="Dashboard">
        {() => <DashboardScreen onOpenBooking={openBooking} onEnablePush={onEnablePush} />}
      </Tab.Screen>
      <Tab.Screen name="Bookings">
        {() => <BookingsScreen onSelectBooking={openBooking} />}
      </Tab.Screen>
      <Tab.Screen name="Calendar" component={CalendarScreen} />
      <Tab.Screen name="More">
        {() => <MoreSettingsScreen onOpenBooking={openBooking} />}
      </Tab.Screen>
    </Tab.Navigator>
  );
}

function RootNavigator() {
  const { isAuthenticated, isInitializing, isLockedByBiometrics } = useAuth();
  const pushPromptedRef = useRef(false);

  const openBooking = useCallback((bookingId: string) => {
    if (navRef.isReady()) {
      navRef.navigate('BookingDetail', { bookingId });
    }
  }, []);

  const { registerPushToken } = usePushNotifications(isAuthenticated, openBooking);

  const handleEnablePush = useCallback(() => {
    if (!pushPromptedRef.current) {
      pushPromptedRef.current = true;
      void registerPushToken();
    }
  }, [registerPushToken]);

  if (isInitializing) return null;

  if (!isAuthenticated || isLockedByBiometrics) {
    return <LoginScreen />;
  }

  return (
    <NavigationContainer ref={navRef}>
      <Stack.Navigator>
        <Stack.Screen name="Tabs" options={{ headerShown: false }}>
          {() => <MainTabs onEnablePush={handleEnablePush} />}
        </Stack.Screen>
        <Stack.Screen
          name="BookingDetail"
          options={{ title: 'Booking Detail', headerTintColor: theme.colors.primary }}
        >
          {({ route }) => <BookingDetailScreen bookingId={route.params.bookingId} />}
        </Stack.Screen>
      </Stack.Navigator>
    </NavigationContainer>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <StatusBar style="dark" />
        <RootNavigator />
      </AuthProvider>
    </QueryClientProvider>
  );
}
