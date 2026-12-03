import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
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
import { fontScale } from '../../../utils/responsive';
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
  expenseItems: CategoryBreakdownItem[];
  totalExpenses: number;
  previousExpenseItems: CategoryExpense[];
  incomeItems: CategoryBreakdownItem[];
  totalIncome: number;
  previousIncomeItems: CategoryExpense[];
  chartWidth: number;
  isAllTime: boolean;
}

interface BadgeColors {
  background: string;
  text: string;
}

interface BreakdownTabBarProps {
  activeTab: CategoryBreakdownVariant;
  onSelect: (tab: CategoryBreakdownVariant) => void;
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

const BreakdownTabBar = ({
  activeTab,
  onSelect,
}: BreakdownTabBarProps): React.JSX.Element => {
  const theme = useTheme<AppTheme>();
  const styles = createStyles(theme);
  const { t } = useTranslation();

  const tabs: {
    key: CategoryBreakdownVariant;
    label: string;
    icon: 'arrow-down-circle' | 'arrow-up-circle';
    activeColor: string;
  }[] = [
    {
      key: 'expense',
      label: t('expenses'),
      icon: 'arrow-down-circle',
      activeColor: theme.colors.error,
    },
    {
      key: 'income',
      label: t('income'),
      icon: 'arrow-up-circle',
      activeColor: theme.colors.income,
    },
  ];

  return (
    <View
      style={[
        styles.menuTrack,
        {
          backgroundColor: theme.colors.surfaceVariant,
          borderColor: theme.colors.outlineVariant,
        },
      ]}
      accessibilityRole="tablist"
    >
      {tabs.map((tab) => {
        const selected = activeTab === tab.key;
        return (
          <TouchableOpacity
            key={tab.key}
            style={[
              styles.tabBtn,
              selected && [
                styles.tabBtnActive,
                {
                  backgroundColor: theme.colors.surface,
                  borderColor: theme.colors.outlineVariant,
                  shadowOpacity: theme.dark ? 0.3 : 0.08,
                },
              ],
            ]}
            onPress={() => onSelect(tab.key)}
            activeOpacity={0.75}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            accessibilityLabel={tab.label}
          >
            <View style={styles.tabContent}>
              <Ionicons
                name={tab.icon}
                size={16}
                color={selected ? tab.activeColor : theme.colors.outline}
                style={styles.tabIcon}
              />
              <Text
                style={[
                  styles.tabLabel,
                  {
                    color: selected
                      ? theme.colors.onSurface
                      : theme.colors.onSurfaceVariant,
                    fontFamily: selected ? 'Inter-SemiBold' : 'Inter-Medium',
                    fontWeight: selected ? '600' : '500',
                  },
                ]}
              >
                {tab.label}
              </Text>
            </View>
          </TouchableOpacity>
        );
      })}
    </View>
  );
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
  expenseItems,
  totalExpenses,
  previousExpenseItems,
  incomeItems,
  totalIncome,
  previousIncomeItems,
  chartWidth,
  isAllTime,
}: CategoryBreakdownCardProps): React.JSX.Element | null => {
  const theme = useTheme<AppTheme>();
  const styles = createStyles(theme);
  const { t } = useTranslation();
  const [activeTab, setActiveTab] = useState<CategoryBreakdownVariant>(
    expenseItems.length > 0 ? 'expense' : 'income',
  );

  const isIncome = activeTab === 'income';
  const activeItems = isIncome ? incomeItems : expenseItems;
  const activeTotal = isIncome ? totalIncome : totalExpenses;
  const activePrevious = isIncome ? previousIncomeItems : previousExpenseItems;

  const pieData = useMemo(
    () =>
      activeItems.map((item) => ({
        name: '',
        population:
          activeTotal > 0
            ? parseFloat(((item.amount / activeTotal) * 100).toFixed(1))
            : 0,
        color: item.color,
        legendFontColor: theme.colors.onSurfaceVariant,
        legendFontSize: 11,
      })),
    [activeItems, activeTotal, theme.colors.onSurfaceVariant],
  );

  if (expenseItems.length === 0 && incomeItems.length === 0) return null;

  const title = isIncome ? t('incomeChartTitle') : t('chartTitle');
  const chartDescription = isIncome
    ? t('incomePieChartDescription')
    : t('categoryPieChartDescription');

  return (
    <Card style={styles.card} mode="contained">
      <Card.Content>
        <Text style={styles.chartTitle}>{title}</Text>
        <BreakdownTabBar activeTab={activeTab} onSelect={setActiveTab} />
        {activeItems.length === 0 ? (
          <View style={styles.emptyState}>
            <Ionicons
              name="pie-chart-outline"
              size={36}
              color={theme.colors.outlineVariant}
            />
            <Text style={styles.emptyText}>
              {isIncome ? t('noIncomeForPeriod') : t('noExpensesForPeriod')}
            </Text>
          </View>
        ) : (
          <>
            <View
              accessible={true}
              accessibilityLabel={`${title}. ${chartDescription}`}
            >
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
            </View>
            <View style={styles.legendList}>
              {activeItems.map((item) => (
                <LegendRow
                  key={item.id}
                  item={item}
                  variant={activeTab}
                  previousAmount={
                    activePrevious.find((p) => p.categoryId === item.id)
                      ?.amount ?? 0
                  }
                  isAllTime={isAllTime}
                />
              ))}
            </View>
          </>
        )}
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
    menuTrack: {
      flexDirection: 'row',
      borderRadius: 14,
      padding: 3,
      borderWidth: 1,
      gap: 4,
      marginTop: 12,
      marginBottom: 8,
    },
    tabBtn: {
      flex: 1,
      minHeight: 44,
      borderRadius: 11,
      justifyContent: 'center',
      alignItems: 'center',
      borderWidth: 1,
      borderColor: 'transparent',
    },
    tabBtnActive: {
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 1.5 },
      shadowOpacity: 0.08,
      shadowRadius: 2.5,
      elevation: 2,
    },
    tabContent: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
    },
    tabIcon: {
      marginRight: 6,
    },
    tabLabel: {
      fontSize: fontScale(13),
      letterSpacing: -0.2,
    },
    emptyState: {
      alignItems: 'center',
      paddingVertical: 28,
      gap: 8,
    },
    emptyText: {
      fontFamily: 'Inter-Medium',
      fontWeight: '500',
      fontSize: 13,
      color: theme.colors.onSurfaceVariant,
      textAlign: 'center',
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
