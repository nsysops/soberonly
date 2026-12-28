import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { COLORS, RADII } from '@/theme/tokens';

interface ToggleSwitchProps {
  value: boolean;
  onValueChange: (next: boolean) => void;
  accessibilityLabel?: string;
}

// Custom 44x24 pill toggle matching soberonly-mobile-app-mockup.html
export function ToggleSwitch({ value, onValueChange, accessibilityLabel }: ToggleSwitchProps) {
  return (
    <Pressable
      onPress={() => onValueChange(!value)}
      accessibilityRole="switch"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ checked: value }}
      hitSlop={8}
      style={[
        styles.track,
        {
          backgroundColor: value ? COLORS.mint : COLORS.strongLine,
          justifyContent: value ? 'flex-end' : 'flex-start',
        },
      ]}
    >
      <View style={styles.thumb} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  track: {
    width: 44,
    height: 24,
    borderRadius: RADII.pill,
    padding: 2,
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 0,
  },
  thumb: {
    width: 20,
    height: 20,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.surface,
    shadowColor: '#121318',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.16,
    shadowRadius: 2,
    elevation: 2,
  },
});
