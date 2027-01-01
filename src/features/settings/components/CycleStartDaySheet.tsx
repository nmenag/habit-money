import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { Text, useTheme } from 'react-native-paper';
import { Ionicons } from '@expo/vector-icons';
import { format } from 'date-fns';
import { enUS, es as esLocale } from 'date-fns/locale';
import * as Haptics from 'expo-haptics';

import { BottomSheet } from '../../../shared/components/BottomSheet';
import { useTranslation } from '../../../store/useStore';
import { AppTheme, radius, spacing } from '../../../theme/theme';
import { getMonthRange } from '../../../utils/dateFilters';
import { fontScale } from '../../../utils/responsive';

const COLUMNS = 7;
const TOTAL_DAYS = 31;

function buildDayRows(): (number | null)[][] {
  const rows: (number | null)[][] = [];
  for (let start = 1; start <= TOTAL_DAYS; start += COLUMNS) {
    const row: (number | null)[] = [];
    for (let offset = 0; offset < COLUMNS; offset += 1) {
      const day = start + offset;
      row.push(day <= TOTAL_DAYS ? day : null);
    }
    rows.push(row);
  }
  return rows;
}

const DAY_ROWS = buildDayRows();

function formatCyclePreview(day: number, language: string): string {
  const locale = language === 'es' ? esLocale : enUS;
  const range = getMonthRange(day);
  const startLabel = format(range.startDate, 'd MMM', { locale });
  const endLabel = format(range.endDate, 'd MMM', { locale });
  return `${startLabel} – ${endLabel}`;
}

interface CyclePreviewBannerProps {
  dayLabel: string;
  currentCycleLabel: string;
  cycleRangeLabel: string;
  theme: AppTheme;
}

const CyclePreviewBanner: React.FC<CyclePreviewBannerProps> = ({
  dayLabel,
  currentCycleLabel,
  cycleRangeLabel,
  theme,
}) => (
  <View
    style={[
      styles.previewBanner,
      {
        backgroundColor: theme.colors.surfaceSubtle,
        borderColor: theme.colors.outlineVariant,
      },
    ]}
  >
    <View style={styles.previewIconContainer}>
      <Ionicons
        name="calendar-outline"
        size={20}
        color={theme.colors.primary}
      />
    </View>
    <View style={styles.previewTextContainer}>
      <Text style={[styles.previewDayText, { color: theme.colors.onSurface }]}>
        {dayLabel}
      </Text>
      <Text
        style={[
          styles.previewRangeText,
          { color: theme.colors.onSurfaceVariant },
        ]}
      >
        {`${currentCycleLabel}: ${cycleRangeLabel}`}
      </Text>
    </View>
  </View>
);

interface DayGridCellProps {
  day: number;
  isSelected: boolean;
  accessibilityLabel: string;
  onPress: (day: number) => void;
  theme: AppTheme;
}

const DayGridCell: React.FC<DayGridCellProps> = ({
  day,
  isSelected,
  accessibilityLabel,
  onPress,
  theme,
}) => (
  <TouchableOpacity
    style={[
      styles.dayCell,
      {
        backgroundColor: isSelected
          ? theme.colors.primary
          : theme.colors.surfaceSubtle,
        borderColor: isSelected
          ? theme.colors.primary
          : theme.colors.outlineVariant,
      },
    ]}
    onPress={() => onPress(day)}
    activeOpacity={0.75}
    accessibilityRole="button"
    accessibilityLabel={accessibilityLabel}
    accessibilityState={{ selected: isSelected }}
  >
    <Text
      style={[
        styles.dayCellText,
        {
          color: isSelected ? theme.colors.onPrimary : theme.colors.onSurface,
          fontFamily: isSelected ? 'Inter-SemiBold' : 'Inter-Medium',
          fontWeight: isSelected ? '600' : '500',
        },
      ]}
    >
      {day}
    </Text>
  </TouchableOpacity>
);

interface CycleStartDaySheetProps {
  visible: boolean;
  selectedDay: number;
  onSelectDay: (day: number) => void;
  onClose: () => void;
}

export const CycleStartDaySheet: React.FC<CycleStartDaySheetProps> = ({
  visible,
  selectedDay,
  onSelectDay,
  onClose,
}) => {
  const theme = useTheme<AppTheme>();
  const { t, language } = useTranslation();
  const [draftDay, setDraftDay] = useState<number>(selectedDay);

  useEffect(() => {
    if (visible) {
      setDraftDay(selectedDay);
    }
  }, [visible, selectedDay]);

  const cycleRangeLabel = useMemo(
    () => formatCyclePreview(draftDay, language),
    [draftDay, language],
  );

  const handleSelectCell = (day: number): void => {
    Haptics.selectionAsync().catch(() => {});
    setDraftDay(day);
  };

  const handleSave = (): void => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    onSelectDay(draftDay);
    onClose();
  };

  const footer = (
    <TouchableOpacity
      style={[styles.saveButton, { backgroundColor: theme.colors.primary }]}
      onPress={handleSave}
      activeOpacity={0.85}
      accessibilityRole="button"
      accessibilityLabel={t('save')}
    >
      <Text style={[styles.saveButtonText, { color: theme.colors.onPrimary }]}>
        {t('save')}
      </Text>
    </TouchableOpacity>
  );

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title={t('selectCycleStartDay')}
      footer={footer}
    >
      <Text
        style={[styles.helperText, { color: theme.colors.onSurfaceVariant }]}
      >
        {t('cycleStartDayHelper')}
      </Text>

      <CyclePreviewBanner
        dayLabel={t('cycleStartDayShort').replace('{day}', String(draftDay))}
        currentCycleLabel={t('cycleStartDayCurrentCycle')}
        cycleRangeLabel={cycleRangeLabel}
        theme={theme}
      />

      <View style={styles.grid}>
        {DAY_ROWS.map((row, rowIndex) => (
          <View key={rowIndex} style={styles.gridRow}>
            {row.map((day, colIndex) =>
              day !== null ? (
                <DayGridCell
                  key={day}
                  day={day}
                  isSelected={draftDay === day}
                  accessibilityLabel={t('cycleStartDayFormat').replace(
                    '{day}',
                    String(day),
                  )}
                  onPress={handleSelectCell}
                  theme={theme}
                />
              ) : (
                <View key={`spacer-${colIndex}`} style={styles.dayCellSpacer} />
              ),
            )}
          </View>
        ))}
      </View>

      {draftDay >= 29 && (
        <View style={styles.clampNoteRow}>
          <Ionicons
            name="information-circle-outline"
            size={16}
            color={theme.colors.onSurfaceVariant}
          />
          <Text
            style={[
              styles.clampNoteText,
              { color: theme.colors.onSurfaceVariant },
            ]}
          >
            {t('cycleStartDayClampNote')}
          </Text>
        </View>
      )}
    </BottomSheet>
  );
};

const styles = StyleSheet.create({
  helperText: {
    fontFamily: 'Inter-Regular',
    fontSize: fontScale(13),
    lineHeight: 18,
    marginBottom: spacing.md,
  },
  previewBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radius.md,
    borderWidth: 1,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  previewIconContainer: {
    marginRight: spacing.sm,
  },
  previewTextContainer: {
    flex: 1,
  },
  previewDayText: {
    fontFamily: 'Inter-SemiBold',
    fontWeight: '600',
    fontSize: fontScale(15),
    lineHeight: 20,
  },
  previewRangeText: {
    fontFamily: 'Inter-Regular',
    fontSize: fontScale(13),
    lineHeight: 18,
    marginTop: 2,
  },
  grid: {
    gap: spacing.sm,
  },
  gridRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  dayCell: {
    flex: 1,
    minHeight: 44,
    borderRadius: radius.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayCellSpacer: {
    flex: 1,
    minHeight: 44,
  },
  dayCellText: {
    fontSize: fontScale(14),
  },
  clampNoteRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginTop: spacing.md,
  },
  clampNoteText: {
    flex: 1,
    fontFamily: 'Inter-Regular',
    fontSize: fontScale(12),
    lineHeight: 16,
  },
  saveButton: {
    minHeight: 48,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveButtonText: {
    fontFamily: 'Inter-SemiBold',
    fontWeight: '600',
    fontSize: fontScale(15),
  },
});
