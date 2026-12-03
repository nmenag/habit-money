import { MaterialCommunityIcons } from '@expo/vector-icons';
import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { PieChart } from 'react-native-chart-kit';
import { Card, Text, useTheme } from 'react-native-paper';
import { getValidCategoryIcon } from '../../../constants';
import { useStore, useTranslation } from '../../../store/useStore';
import { AppTheme } from '../../../theme/theme';
import {
  CategoryGrowthResult,
  calculateCategoryGrowth,
} from '../../../utils/categoryGrowth';
import { addAlpha } from '../../../utils/colorUtils';
import { CategoryExpense } from '../services/types';

export type CategoryBreakdownVariant = 'expense' | 'income';

export interface CategoryBreakdownItem {
  id: string;
  name: string;
  amount: number;
  color: string;
  icon?: string | null;
  percentage: string;
}

interface CategoryBreakdownCardProps {
  variant: CategoryBreakdownVariant;
  title: string;
  accessibilityLabel: string;
  items: CategoryBreakdownItem[];
  total: number;
  previousItems: CategoryExpense[];
  chartWidth: number;
  isAllTime: boolean;
}

interface BadgeColors {
  background: string;
  text: string;
}

interface LegendRowProps {
  item: CategoryBreakdownItem;
  variant: CategoryBreakdownVariant;
  previousAmount: number;
  isAllTime: boolean;
}

const getBadgeColors = (
  growth: CategoryGrowthResult,
  variant: CategoryBreakdownVariant,
  theme: AppTheme,
): BadgeColors => {
  const positive = {
    background: addAlpha(theme.colors.income, 0.12, '#16A34A'),
    text: theme.colors.income,
  };
  const negative = {
    background: addAlpha(theme.colors.error, 0.12, '#EF4444'),
    text: theme.colors.error,
  };
  const isIncome = variant === 'income';
  const pct = growth.displayGrowthPercentage;

  if (growth.status === 'new') {
    return {
      background: addAlpha(theme.colors.primary, 0.12, '#22C55E'),
      text: theme.colors.primary,
    };
  }
  if (growth.status === 'no_spend') {
    return isIncome ? negative : positive;
  }
  if (growth.status === 'normal' && pct !== null && pct !== 0) {
    const increased = pct > 0;
    return increased === isIncome ? positive : negative;
  }
  return {
    background: addAlpha(theme.colors.onSurfaceVariant, 0.08, '#64748B'),
    text: theme.colors.onSurfaceVariant,
  };
};

const LegendRow = ({
  item,
  variant,
  previousAmount,
  isAllTime,
}: LegendRowProps): React.JSX.Element => {
  const theme = useTheme<AppTheme>();
  const styles = createStyles(theme);
  const { t, language } = useTranslation();
  const formatCurrency = useStore((s) => s.formatCurrency);
  const currency = useStore((s) => s.currency);

  const growth = calculateCategoryGrowth({
    currentSpending: item.amount,
    previousMonthTotal: previousAmount,
    currencyCode: currency,
    language,
  });

  const statusLabel =
    variant === 'income' && growth.status === 'no_spend'
      ? t('growthLabelNoIncome')
      : growth.statusLabel;
  const badgeText =
    isAllTime && growth.status === 'new'
      ? null
      : growth.growthPercentageBadge || statusLabel;
  const badgeColors = getBadgeColors(growth, variant, theme);

  return (
    <View style={styles.legendRow}>
      <View
        style={[
          styles.legendIconContainer,
          {
            backgroundColor: addAlpha(item.color, 0.08, '#64748B'),
            borderColor: addAlpha(item.color, 0.17, '#64748B'),
          },
        ]}
      >
        <MaterialCommunityIcons
          name={
            getValidCategoryIcon(
              item.icon,
            ) as keyof typeof MaterialCommunityIcons.glyphMap
          }
          size={14}
          color={item.color}
        />
      </View>
      <Text style={styles.legendName} numberOfLines={1}>
        {item.name}
      </Text>
      {badgeText && (
        <View
          style={[
            styles.growthBadge,
            { backgroundColor: badgeColors.background },
          ]}
        >
          <Text style={[styles.growthBadgeText, { color: badgeColors.text }]}>
            {badgeText}
          </Text>
        </View>
      )}
      <Text style={styles.legendPercentage}>{item.percentage}%</Text>
      <Text style={styles.legendAmount} numberOfLines={1} adjustsFontSizeToFit>
        {formatCurrency(item.amount)}
      </Text>
    </View>
  );
};

const CategoryBreakdownCardComponent = ({
  variant,
  title,
  accessibilityLabel,
  items,
  total,
  previousItems,
  chartWidth,
  isAllTime,
}: CategoryBreakdownCardProps): React.JSX.Element | null => {
  const theme = useTheme<AppTheme>();
  const styles = createStyles(theme);

  const pieData = useMemo(
    () =>
      items.map((item) => ({
        name: '',
        population:
          total > 0 ? parseFloat(((item.amount / total) * 100).toFixed(1)) : 0,
        color: item.color,
        legendFontColor: theme.colors.onSurfaceVariant,
        legendFontSize: 11,
      })),
    [items, total, theme.colors.onSurfaceVariant],
  );

  if (items.length === 0) return null;

  return (
    <Card
      style={styles.card}
      mode="contained"
      accessible={true}
      accessibilityLabel={accessibilityLabel}
    >
      <Card.Content>
        <Text style={styles.chartTitle}>{title}</Text>
        <PieChart
          data={pieData}
          width={chartWidth}
          height={200}
          chartConfig={{
            color: (opacity = 1) => `rgba(0,0,0,${opacity})`,
          }}
          accessor="population"
          backgroundColor="transparent"
          paddingLeft="50"
          absolute
          hasLegend={false}
        />
        <View style={styles.legendList}>
          {items.map((item) => (
            <LegendRow
              key={item.id}
              item={item}
              variant={variant}
              previousAmount={
                previousItems.find((p) => p.categoryId === item.id)?.amount ?? 0
              }
              isAllTime={isAllTime}
            />
          ))}
        </View>
      </Card.Content>
    </Card>
  );
};

export const CategoryBreakdownCard = React.memo(CategoryBreakdownCardComponent);

const createStyles = (theme: AppTheme) =>
  StyleSheet.create({
    card: {
      borderRadius: 20,
      marginBottom: 16,
      backgroundColor: theme.colors.surface,
      borderColor: theme.colors.outlineVariant,
      borderWidth: 1,
    },
    chartTitle: {
      fontSize: 16,
      marginBottom: 4,
      color: theme.colors.onSurface,
      fontFamily: 'Inter-SemiBold',
      fontWeight: '600',
    },
    legendList: {
      marginTop: 12,
    },
    legendRow: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingVertical: 8,
      borderBottomWidth: 1,
      borderBottomColor: theme.colors.outlineVariant,
    },
    legendIconContainer: {
      width: 24,
      height: 24,
      borderRadius: 12,
      borderWidth: 1,
      justifyContent: 'center',
      alignItems: 'center',
      marginRight: 10,
    },
    legendName: {
      flex: 1,
      fontFamily: 'Inter-Medium',
      fontWeight: '500',
      color: theme.colors.onSurface,
      fontSize: 13,
    },
    legendPercentage: {
      fontFamily: 'Inter-Medium',
      color: theme.colors.onSurfaceVariant,
      fontWeight: '500',
      fontSize: 12,
      marginLeft: 4,
    },
    legendAmount: {
      marginLeft: 8,
      fontFamily: 'Inter-Medium',
      fontWeight: '500',
      color: theme.colors.onSurface,
      flexShrink: 1,
      textAlign: 'right',
      fontSize: 13,
    },
    growthBadge: {
      paddingHorizontal: 6,
      paddingVertical: 2,
      borderRadius: 6,
      marginRight: 6,
    },
    growthBadgeText: {
      fontFamily: 'Inter-SemiBold',
      fontWeight: '600',
      fontSize: 10,
    },
  });
