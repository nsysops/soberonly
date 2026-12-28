import React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { COLORS } from '@/theme/tokens';
import type { DiscreetIconId } from '@/lib/appIcon';

interface BrandMarkProps {
  size?: number;
  sunColor?: string;
  pathColor?: string;
}

// Exact rising-sun-with-path SVG geometry from soberonly.com/mark.svg
export function BrandMark({
  size = 24,
  sunColor = COLORS.sun,
  pathColor = COLORS.ink,
}: BrandMarkProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 102 102" fill="none">
      <Path
        d="M56 5v12 M31 14l7 9M16 31l10 5M81 14l-7 9M95 31l-10 5"
        stroke={sunColor}
        strokeWidth={9}
        strokeLinecap="round"
      />
      <Path d="M32 50a24 24 0 0 1 48-2Q56 45 32 50" fill={sunColor} />
      <Path
        d="M99 55Q66 48 31 55C13 59 4 67 12 70C22 74 68 72 64 77Q53 81 1 91L26 101C53 93 92 84 92 73C93 62 50 65 35 63Q31 61 91 57Z"
        fill={pathColor}
      />
    </Svg>
  );
}

// Matches APP_ICONS and iconSvgById in soberonly-mobile-app-mockup.html
export function DiscreetIconPreview({
  iconId,
  size = 48,
}: {
  iconId: DiscreetIconId;
  size?: number;
}) {
  const bg =
    iconId === 'classic_sun'
      ? COLORS.ink
      : iconId === 'quiet_path'
      ? COLORS.softFill
      : iconId === 'calendar_mark'
      ? COLORS.skySoft
      : COLORS.sunSoft;

  return (
    <View style={[styles.tile, { width: size, height: size, backgroundColor: bg }]}>
      {iconId === 'classic_sun' ? (
        <BrandMark size={Math.round(size * 0.5)} sunColor={COLORS.sun} pathColor={COLORS.surface} />
      ) : iconId === 'quiet_path' ? (
        <Svg width={Math.round(size * 0.5)} height={Math.round(size * 0.5)} viewBox="0 0 24 24" fill="none">
          <Path d="M4 17c4-6 12-6 16 0" stroke={COLORS.ink} strokeWidth={2.2} strokeLinecap="round" />
          <Circle cx={12} cy={9} r={3} stroke={COLORS.ink} strokeWidth={2.2} />
        </Svg>
      ) : iconId === 'calendar_mark' ? (
        <Svg width={Math.round(size * 0.5)} height={Math.round(size * 0.5)} viewBox="0 0 24 24" fill="none">
          <Rect x={3} y={5} width={18} height={16} rx={3} stroke={COLORS.sky} strokeWidth={2.2} />
          <Path d="M8 3v4M16 3v4M3 10h18" stroke={COLORS.sky} strokeWidth={2.2} strokeLinecap="round" />
        </Svg>
      ) : (
        <Svg width={Math.round(size * 0.5)} height={Math.round(size * 0.5)} viewBox="0 0 24 24" fill="none">
          <Circle cx={12} cy={14} r={5} stroke={COLORS.sunDark} strokeWidth={2.2} />
          <Path d="M3 19h18M12 4v3" stroke={COLORS.sunDark} strokeWidth={2.2} strokeLinecap="round" />
        </Svg>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  tile: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
