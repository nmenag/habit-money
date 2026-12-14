import { useMemo } from 'react';
import { Dimensions, PixelRatio, useWindowDimensions } from 'react-native';

const baseWidth = 375;
const EXPANDED_BREAKPOINT = 600;

export const scaleForWidth = (size: number, width: number): number => {
  const factor =
    width >= EXPANDED_BREAKPOINT
      ? Math.min(width / baseWidth, 1.2)
      : width / baseWidth;
  return size * factor;
};

export const moderateScaleForWidth = (
  size: number,
  width: number,
  factor = 0.5,
): number => size + (scaleForWidth(size, width) - size) * factor;

export const fontScaleForWidth = (size: number, width: number): number => {
  const factor =
    width >= EXPANDED_BREAKPOINT
      ? Math.min(width / baseWidth, 1.15)
      : width / baseWidth;
  const newSize = size * factor;
  return Math.round(PixelRatio.roundToNearestPixel(newSize));
};

export interface ResponsiveMetrics {
  width: number;
  height: number;
  isCompact: boolean;
  isExpanded: boolean;
  scale: (size: number) => number;
  moderateScale: (size: number, factor?: number) => number;
  fontScale: (size: number) => number;
}

export const useResponsive = (): ResponsiveMetrics => {
  const { width, height } = useWindowDimensions();

  return useMemo(
    () => ({
      width,
      height,
      isCompact: width < EXPANDED_BREAKPOINT,
      isExpanded: width >= EXPANDED_BREAKPOINT,
      scale: (size: number) => scaleForWidth(size, width),
      moderateScale: (size: number, factor = 0.5) =>
        moderateScaleForWidth(size, width, factor),
      fontScale: (size: number) => fontScaleForWidth(size, width),
    }),
    [width, height],
  );
};

export const scale = (size: number): number =>
  scaleForWidth(size, Dimensions.get('window').width);

export const moderateScale = (size: number, factor = 0.5): number =>
  moderateScaleForWidth(size, Dimensions.get('window').width, factor);

export const fontScale = (size: number): number =>
  fontScaleForWidth(size, Dimensions.get('window').width);

export const getScreenWidth = (): number => Dimensions.get('window').width;
export const getScreenHeight = (): number => Dimensions.get('window').height;

export const SCREEN_WIDTH = Dimensions.get('window').width;
export const SCREEN_HEIGHT = Dimensions.get('window').height;
