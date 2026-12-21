import { useCallback, useEffect, useRef, type ReactNode } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { Platform, StyleSheet, useWindowDimensions, View } from 'react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  NavigationContainer,
  createNavigationContainerRef,
} from '@react-navigation/native';
import { type BottomTabScreenProps, createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider, useAuth } from './src/auth/AuthContext';
import { SplashOverlay } from './src/components/SplashOverlay';
import { usePushNotifications } from './src/notifications/usePushNotifications';
import { BookingDetailScreen } from './src/screens/BookingDetailScreen';
import { BookingsScreen } from './src/screens/BookingsScreen';
import { CalendarScreen } from './src/screens/CalendarScreen';
import { CustomersScreen } from './src/screens/CustomersScreen';
import { DashboardScreen } from './src/screens/DashboardScreen';
import { LoginScreen } from './src/screens/LoginScreen';
import { MessagesScreen } from './src/screens/MessagesScreen';
import { MoreSettingsScreen } from './src/screens/MoreSettingsScreen';
import { MyFarmhouseScreen } from './src/screens/MyFarmhouseScreen';
import { NotificationsScreen } from './src/screens/NotificationsScreen';
import { PricingRulesScreen } from './src/screens/PricingRulesScreen';
import { SettlementsScreen } from './src/screens/SettlementsScreen';
import { TeamScreen } from './src/screens/TeamScreen';
import { theme } from './src/theme/tokens';

export type RootStackParamList = {
  Tabs: undefined;
  BookingDetail: { bookingId: string };
  MyFarmhouse: undefined;
  PricingRules: undefined;
  Settlements: undefined;
  Customers: undefined;
  Team: undefined;
  Notifications: undefined;
  Messages: undefined;
};

type TabParamList = {
  Home: undefined;
  Calendar: undefined;
  Bookings: undefined;
  More: undefined;
};

const Stack = createNativeStackNavigator<RootStackParamList>();
const Tab = createBottomTabNavigator<TabParamList>();
const navRef = createNavigationContainerRef<RootStackParamList>();

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 15_000,
      gcTime: 1000 * 60 * 60 * 24,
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

  const openMyFarmhouse = useCallback(() => {
    if (navRef.isReady()) {
      navRef.navigate('MyFarmhouse');
    }
  }, []);

  const openPricing = useCallback(() => {
    if (navRef.isReady()) {
      navRef.navigate('PricingRules');
    }
  }, []);

  const openSettlements = useCallback(() => {
    if (navRef.isReady()) {
      navRef.navigate('Settlements');
    }
  }, []);

  const openCustomers = useCallback(() => {
    if (navRef.isReady()) {
      navRef.navigate('Customers');
    }
  }, []);

  const openTeam = useCallback(() => {
    if (navRef.isReady()) {
      navRef.navigate('Team');
    }
  }, []);

  const openNotifications = useCallback(() => {
    if (navRef.isReady()) {
      navRef.navigate('Notifications');
    }
  }, []);

  const openMessages = useCallback(() => {
    if (navRef.isReady()) {
      navRef.navigate('Messages');
    }
  }, []);

  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        tabBarActiveTintColor: theme.colors.goldAccent,
        tabBarInactiveTintColor: theme.colors.inkLightMuted,
        tabBarStyle: {
          backgroundColor: theme.colors.darkBg,
          borderTopColor: theme.colors.darkBorder,
          height: 64,
          paddingBottom: 8,
          paddingTop: 6,
        },
        tabBarLabelStyle: { fontSize: 11, fontWeight: '600' },
        headerStyle: { backgroundColor: theme.colors.darkBg },
        headerTintColor: '#FFFFFF',
        headerTitleStyle: { fontWeight: '700' },
        tabBarIcon: ({ color, size, focused }) => {
          const iconMap: Record<string, keyof typeof Ionicons.glyphMap> = {
            Home: focused ? 'home' : 'home-outline',
            Calendar: focused ? 'calendar' : 'calendar-outline',
            Bookings: focused ? 'receipt' : 'receipt-outline',
            More: focused ? 'ellipsis-horizontal-circle' : 'ellipsis-horizontal-circle-outline',
          };
          return <Ionicons name={iconMap[route.name] ?? 'ellipse-outline'} size={size} color={color} />;
        },
      })}
    >
      <Tab.Screen name="Home" options={{ headerShown: false }}>
        {({ navigation }: BottomTabScreenProps<TabParamList, 'Home'>) => (
          <DashboardScreen
            onOpenBooking={openBooking}
            onEnablePush={onEnablePush}
            onOpenMyFarmhouse={openMyFarmhouse}
            onOpenPricing={openPricing}
            onOpenSettlements={openSettlements}
            onOpenNotifications={openNotifications}
            onOpenBookings={() => {
              navigation.navigate('Bookings');
            }}
          />
        )}
      </Tab.Screen>
      <Tab.Screen name="Calendar" options={{ title: 'Calendar' }}>
        {() => <CalendarScreen onSelectBooking={openBooking} />}
      </Tab.Screen>
      <Tab.Screen name="Bookings" options={{ title: 'Bookings' }}>
        {() => <BookingsScreen onSelectBooking={openBooking} />}
      </Tab.Screen>
      <Tab.Screen name="More" options={{ title: 'Settings' }}>
        {() => (
          <MoreSettingsScreen
            onOpenBooking={openBooking}
            onOpenMyFarmhouse={openMyFarmhouse}
            onOpenPricing={openPricing}
            onOpenSettlements={openSettlements}
            onOpenCustomers={openCustomers}
            onOpenTeam={openTeam}
            onOpenNotifications={openNotifications}
            onOpenMessages={openMessages}
          />
        )}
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

  const openMessages = useCallback(() => {
    if (navRef.isReady()) {
      navRef.navigate('Messages');
    }
  }, []);

  const { registerPushToken } = usePushNotifications(isAuthenticated, openBooking, openMessages);

  const pushRegisteredRef = useRef(false);
  useEffect(() => {
    if (isAuthenticated && !pushRegisteredRef.current && Platform.OS !== 'web') {
      pushRegisteredRef.current = true;
      void registerPushToken();
    }
  }, [isAuthenticated, registerPushToken]);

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
      <Stack.Navigator
        screenOptions={{
          headerStyle: { backgroundColor: theme.colors.darkBg },
          headerTintColor: '#FFFFFF',
        }}
      >
        <Stack.Screen name="Tabs" options={{ headerShown: false }}>
          {() => <MainTabs onEnablePush={handleEnablePush} />}
        </Stack.Screen>
        <Stack.Screen name="BookingDetail" options={{ title: 'Booking Details' }}>
          {({ route }) => <BookingDetailScreen bookingId={route.params.bookingId} />}
        </Stack.Screen>
        <Stack.Screen name="MyFarmhouse" component={MyFarmhouseScreen} options={{ title: 'Farmhouse Details' }} />
        <Stack.Screen name="PricingRules" component={PricingRulesScreen} options={{ title: 'Pricing Rules' }} />
        <Stack.Screen name="Settlements" component={SettlementsScreen} options={{ title: 'Settlements' }} />
        <Stack.Screen name="Customers" options={{ title: 'Customers' }}>
          {() => <CustomersScreen onOpenBooking={openBooking} />}
        </Stack.Screen>
        <Stack.Screen name="Team" component={TeamScreen} options={{ title: 'Team' }} />
        <Stack.Screen name="Notifications" options={{ title: 'Notifications' }}>
          {() => (
            <NotificationsScreen onOpenBooking={openBooking} onOpenMessages={openMessages} />
          )}
        </Stack.Screen>
        <Stack.Screen name="Messages" component={MessagesScreen} options={{ title: 'Messages' }} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}

/** On desktop web, render the app inside a phone-sized frame. */
function PhoneFrame({ children }: { children: ReactNode }) {
  const { height, width } = useWindowDimensions();
  const frameHeight = Math.min(height * 0.92, 920);
  const frameWidth = Math.min(400, width * 0.92);
  return (
    <View style={frameStyles.backdrop}>
      <View style={[frameStyles.phone, { height: frameHeight, width: frameWidth }]}>
        <View style={{ flex: 1 }}>{children}</View>
      </View>
    </View>
  );
}

const frameStyles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: '#08110D',
    alignItems: 'center',
    justifyContent: 'center',
  },
  phone: {
    borderRadius: 44,
    overflow: 'hidden',
    backgroundColor: '#0F1E16',
    borderWidth: 10,
    borderColor: '#1B3829',
    boxShadow: '0 30px 80px rgba(0,0,0,0.6)',
  },
});

export default function App() {
  const { width } = useWindowDimensions();
  const usePhoneFrame = Platform.OS === 'web' && width > 560;

  const content = (
    <>
      <RootNavigator />
      <SplashOverlay />
    </>
  );

  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <SafeAreaProvider>
          <StatusBar style="light" />
          {usePhoneFrame ? <PhoneFrame>{content}</PhoneFrame> : content}
        </SafeAreaProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}
