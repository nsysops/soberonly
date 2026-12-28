import React, { useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { Tabs } from 'expo-router';
import {
  ExploreTabIcon,
  MeTabIcon,
  MyWeekTabIcon,
  SocialTabIcon,
  TodayTabIcon,
} from '@/components/Icons';
import { TopBar } from '@/components/TopBar';
import { CityTravelModal } from '@/components/CityTravelModal';
import { COLORS, FONT_FAMILY, FONT_SIZE, RADII } from '@/theme/tokens';

function TabIconWrap({
  focused,
  children,
}: {
  focused: boolean;
  children: React.ReactNode;
}) {
  if (Platform.OS === 'android' && focused) {
    return <View style={styles.androidPill}>{children}</View>;
  }
  return <View style={styles.iconWrap}>{children}</View>;
}

export default function TabsLayout() {
  const [cityModalOpen, setCityModalOpen] = useState(false);

  return (
    <View style={styles.root}>
      <TopBar onPressCityPill={() => setCityModalOpen(true)} />
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: COLORS.sun,
          tabBarInactiveTintColor: COLORS.inkMuted,
          tabBarStyle: styles.tabBar,
          tabBarLabelStyle: styles.tabLabel,
          sceneStyle: { backgroundColor: COLORS.paper },
        }}
      >
        <Tabs.Screen
          name="index"
          options={{
            title: 'Today',
            tabBarIcon: ({ color, focused }) => (
              <TabIconWrap focused={focused}>
                <TodayTabIcon color={String(color)} size={19} strokeWidth={2.2} />
              </TabIconWrap>
            ),
          }}
        />
        <Tabs.Screen
          name="explore"
          options={{
            title: 'Explore',
            tabBarIcon: ({ color, focused }) => (
              <TabIconWrap focused={focused}>
                <ExploreTabIcon color={String(color)} size={19} strokeWidth={2.2} />
              </TabIconWrap>
            ),
          }}
        />
        <Tabs.Screen
          name="social"
          options={{
            title: 'Social',
            tabBarIcon: ({ color, focused }) => (
              <TabIconWrap focused={focused}>
                <SocialTabIcon color={String(color)} size={19} strokeWidth={2.2} />
              </TabIconWrap>
            ),
          }}
        />
        <Tabs.Screen
          name="my-week"
          options={{
            title: 'My Week',
            tabBarIcon: ({ color, focused }) => (
              <TabIconWrap focused={focused}>
                <MyWeekTabIcon color={String(color)} size={19} strokeWidth={2.2} />
              </TabIconWrap>
            ),
          }}
        />
        <Tabs.Screen
          name="me"
          options={{
            title: 'Me',
            tabBarIcon: ({ color, focused }) => (
              <TabIconWrap focused={focused}>
                <MeTabIcon color={String(color)} size={19} strokeWidth={2.2} />
              </TabIconWrap>
            ),
          }}
        />
      </Tabs>
      <CityTravelModal visible={cityModalOpen} onClose={() => setCityModalOpen(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.paper,
  },
  tabBar: {
    backgroundColor: COLORS.surface,
    borderTopColor: COLORS.border,
    borderTopWidth: 1,
    paddingTop: 8,
    paddingBottom: Platform.OS === 'ios' ? 22 : 10,
    height: Platform.OS === 'ios' ? 84 : 66,
  },
  tabLabel: {
    fontSize: FONT_SIZE.xs,
    fontFamily: FONT_FAMILY.semiBold,
    fontWeight: '600',
    marginTop: 2,
  },
  iconWrap: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  androidPill: {
    backgroundColor: COLORS.sunSoft,
    borderRadius: RADII.pill,
    paddingHorizontal: 12,
    paddingVertical: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
