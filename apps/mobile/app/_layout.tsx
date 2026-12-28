import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import {
  useFonts,
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
  Inter_800ExtraBold_Italic,
} from '@expo-google-fonts/inter';
import { AuthProvider } from '@/context/AuthContext';
import { CalendarProvider } from '@/context/CalendarContext';
import { PrivacyProvider } from '@/context/PrivacyContext';
import { ScheduleProvider } from '@/context/ScheduleContext';
import { ToastProvider } from '@/context/ToastContext';
import { AuthModal } from '@/components/AuthModal';
import { DeepLinkRouter } from '@/components/DeepLinkRouter';
import { PrivacyOverlay } from '@/components/PrivacyOverlay';
import { ensureNotificationHandler } from '@/lib/localReminders';
import { COLORS } from '@/theme/tokens';

export default function RootLayout() {
  useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
    Inter_800ExtraBold_Italic,
  });

  useEffect(() => {
    ensureNotificationHandler();
  }, []);

  return (
    <SafeAreaProvider>
      <AuthProvider>
        <CalendarProvider>
          <PrivacyProvider>
            <ScheduleProvider>
              <ToastProvider>
                <View style={styles.root}>
                  <StatusBar style="dark" />
                  <DeepLinkRouter />
                  <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: COLORS.paper } }}>
                    <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
                  </Stack>
                  <AuthModal />
                  <PrivacyOverlay />
                </View>
              </ToastProvider>
            </ScheduleProvider>
          </PrivacyProvider>
        </CalendarProvider>
      </AuthProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.paper,
  },
});
