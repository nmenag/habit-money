import { Ionicons } from '@expo/vector-icons';
import { FlashList } from '@shopify/flash-list';
import { format, parseISO, subDays } from 'date-fns';
import { enUS, es } from 'date-fns/locale';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { safePush } from '../../../utils/navigationUtils';
import React, { useCallback, useMemo } from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { Card, IconButton, Text, useTheme } from 'react-native-paper';
import Animated, {
  FadeIn,
  FadeInUp,
  useReducedMotion,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BannerAdComponent } from '../../../shared/components/BannerAdComponent';
import { Category, Transaction } from '../../../store/types';
import { useStore, useTranslation } from '../../../store/useStore';
import { AppTheme, radius, spacing } from '../../../theme/theme';
import { getLocalDateString } from '../../../utils/dateUtils';
import { fontScale } from '../../../utils/responsive';
import { isAdjustmentTransaction } from '../../../utils/transactionUtils';
import { TransactionItem } from '../../transactions/components/TransactionItem';

type AccountDetailListItem =
  | { kind: 'header'; id: string; title: string }
  | { kind: 'transaction'; id: string; transaction: Transaction };

export const AccountDetailScreen = () => {
  const params = useLocalSearchParams<{ accountId: string }>();
  const { accountId } = params;
  const accounts = useStore((state) => state.accounts);
  const transactions = useStore((state) => state.transactions);
  const categories = useStore((state) => state.categories);
  const formatCurrency = useStore((state) => state.formatCurrency);
  const unarchiveAccount = useStore((state) => state.unarchiveAccount);
  const { t, translateName, language } = useTranslation();
  const theme = useTheme<AppTheme>();
  const styles = useMemo(() => defaultStyles(theme), [theme]);
  const insets = useSafeAreaInsets();
  const reducedMotion = useReducedMotion();

  const account = useMemo(
    () => accounts.find((a) => a.id === accountId),
    [accounts, accountId],
  );

  const categoryMap = useMemo(() => {
    const map = new Map<string, Category>();
    categories.forEach((cat) => {
      map.set(cat.id, cat);
    });
    return map;
  }, [categories]);

  const accountTransactions = useMemo(() => {
    return transactions
      .filter(
        (tx) => tx.accountId === accountId || tx.toAccountId === accountId,
      )
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [transactions, accountId]);

  const hasOutflowExpenses = useMemo(
    () =>
      accountTransactions.some(
        (tx) => tx.type === 'expense' && !isAdjustmentTransaction(tx),
      ),
    [accountTransactions],
  );

  const { chartData, maxSpendingAmount } = useMemo(() => {
    const data: { label: string; amount: number; heightPercent: number }[] = [];
    const dateLocale = language === 'es' ? es : enUS;
    const today = parseISO(getLocalDateString());

    let maxAmount = 1;

    for (let i = 6; i >= 0; i--) {
      const day = subDays(today, i);
      const dayStr = format(day, 'yyyy-MM-dd');
      const dayLabel = format(day, 'EEE', { locale: dateLocale }).toUpperCase();

      let dayExpenseSum = 0;
      accountTransactions.forEach((tx) => {
        if (
          tx.date.startsWith(dayStr) &&
          tx.type === 'expense' &&
          !isAdjustmentTransaction(tx)
        ) {
          dayExpenseSum += tx.amount;
        }
      });

      if (dayExpenseSum > maxAmount) {
        maxAmount = dayExpenseSum;
      }

      data.push({
        label: dayLabel,
        amount: dayExpenseSum,
        heightPercent: 0,
      });
    }

    const normalized = data.map((item) => ({
      ...item,
      heightPercent: Math.max(
        8,
        Math.min(100, (item.amount / maxAmount) * 100),
      ),
    }));

    return {
      chartData: normalized,
      maxSpendingAmount: maxAmount > 1 ? maxAmount : 0,
    };
  }, [accountTransactions, language]);

  const { monthlyInflow, monthlyOutflow } = useMemo(() => {
    const currentMonthPrefix = getLocalDateString().substring(0, 7);

    let inflow = 0;
    let outflow = 0;

    accountTransactions.forEach((tx) => {
      if (isAdjustmentTransaction(tx)) {
        return;
      }
      if (tx.date.startsWith(currentMonthPrefix)) {
        if (tx.type === 'income') {
          inflow += tx.amount;
        } else if (tx.type === 'expense') {
          outflow += tx.amount;
        }
      }
    });

    return {
      monthlyInflow: inflow,
      monthlyOutflow: outflow,
    };
  }, [accountTransactions]);

  const listItems = useMemo<AccountDetailListItem[]>(() => {
    const items: AccountDetailListItem[] = [];
    const dateLocale = language === 'es' ? es : enUS;
    let currentDayStr = '';

    accountTransactions.forEach((tx) => {
      const txDayStr = tx.date.substring(0, 10);
      if (txDayStr !== currentDayStr) {
        currentDayStr = txDayStr;
        let groupTitle = txDayStr;
        try {
          groupTitle = format(parseISO(txDayStr), 'EEEE, MMMM d', {
            locale: dateLocale,
          });
        } catch {
          groupTitle = txDayStr;
        }
        items.push({
          kind: 'header',
          id: `header-${txDayStr}`,
          title: groupTitle,
        });
      }
      items.push({
        kind: 'transaction',
        id: tx.id,
        transaction: tx,
      });
    });

    return items;
  }, [accountTransactions, language]);

  const handleBack = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/accounts');
    }
  }, []);

  const handleEditAccount = useCallback(() => {
    if (!account) return;
    safePush({
      pathname: '/add-account',
      params: { account: JSON.stringify(account) },
    });
  }, [account]);

  const handleAddTransaction = useCallback(() => {
    if (!account) return;
    safePush({
      pathname: '/add-transaction',
      params: { accountId: account.id },
    });
  }, [account]);

  const handleUnarchiveAccount = useCallback(() => {
    if (!account) return;
    unarchiveAccount(account.id);
  }, [account, unarchiveAccount]);

  const handleTransactionPress = useCallback((tx: Transaction) => {
    safePush({
      pathname: '/add-transaction',
      params: {
        transaction: JSON.stringify(tx),
        isEditing: 'true',
      },
    });
  }, []);

  const renderBackButton = useCallback(
    () => (
      <TouchableOpacity
        onPress={handleBack}
        style={styles.headerBackBtn}
        activeOpacity={0.7}
        hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
        accessibilityRole="button"
        accessibilityLabel={t('back')}
      >
        <Ionicons
          name="arrow-back"
          size={24}
          color={theme.colors.onSurface}
          accessibilityElementsHidden
          importantForAccessibility="no"
        />
      </TouchableOpacity>
    ),
    [handleBack, styles.headerBackBtn, t, theme.colors.onSurface],
  );

  const keyExtractor = useCallback(
    (item: AccountDetailListItem) => item.id,
    [],
  );

  const getItemType = useCallback(
    (item: AccountDetailListItem) => item.kind,
    [],
  );

  const renderItem = useCallback(
    ({ item }: { item: AccountDetailListItem }) => {
      if (item.kind === 'header') {
        return (
          <View
            style={[
              styles.sectionHeader,
              { backgroundColor: theme.colors.background },
            ]}
          >
            <Text
              accessibilityRole="header"
              style={[
                styles.sectionHeaderText,
                { color: theme.colors.onSurfaceVariant },
              ]}
            >
              {item.title}
            </Text>
          </View>
        );
      }

      const category = item.transaction.categoryId
        ? categoryMap.get(item.transaction.categoryId)
        : undefined;

      return (
        <TouchableOpacity
          activeOpacity={0.7}
          accessibilityRole="button"
          onPress={() => handleTransactionPress(item.transaction)}
        >
          <TransactionItem transaction={item.transaction} category={category} />
        </TouchableOpacity>
      );
    },
    [
      categoryMap,
      handleTransactionPress,
      styles.sectionHeader,
      styles.sectionHeaderText,
      theme.colors.background,
      theme.colors.onSurfaceVariant,
    ],
  );

  if (!account) {
    return (
      <View
        style={[styles.container, { backgroundColor: theme.colors.background }]}
      >
        <Stack.Screen
          options={{
            headerShown: true,
            title: t('accountNotFound'),
            headerLeft: renderBackButton,
          }}
        />
        <Text style={[styles.errorText, { color: theme.colors.error }]}>
          {t('accountNotFound')}
        </Text>
      </View>
    );
  }

  const accountColor = account.color || theme.colors.primary;
  const inflowBg = theme.colors.incomeContainer;
  const inflowBorder = `${theme.colors.income}33`;
  const outflowBg = theme.colors.errorContainer;
  const outflowBorder = `${theme.colors.error}33`;

  const chartAccessibilityLabel =
    maxSpendingAmount > 0
      ? `${t('sevenDayOutflowVelocity')}, ${t('maxLabel')}: ${formatCurrency(
          maxSpendingAmount,
          account.currency,
        )}`
      : t('sevenDayOutflowVelocity');

  const listHeader = (
    <View>
      <Animated.View
        entering={reducedMotion ? undefined : FadeIn.duration(250)}
      >
        <Card
          style={[
            styles.creditCard,
            {
              backgroundColor: theme.colors.surface,
              borderColor: theme.colors.outlineVariant,
            },
          ]}
          mode="contained"
        >
          <Card.Content style={styles.creditCardContent}>
            <View style={styles.cardMidRow}>
              <Text
                style={[
                  styles.cardBalanceLabel,
                  { color: theme.colors.onSurfaceVariant },
                ]}
              >
                {t('currentBalanceLabel').toUpperCase()}
              </Text>
              <Text
                style={[
                  styles.cardBalance,
                  {
                    color:
                      account.currentBalance < 0
                        ? theme.colors.error
                        : theme.colors.onSurface,
                  },
                ]}
                numberOfLines={1}
                adjustsFontSizeToFit
              >
                {formatCurrency(account.currentBalance, account.currency)}
              </Text>
            </View>

            <View style={styles.cardBottomRow}>
              <View style={styles.cardInfoCol}>
                <View style={styles.cardLabelRow}>
                  <Text
                    style={[
                      styles.cardHolderLabel,
                      { color: theme.colors.onSurfaceVariant },
                    ]}
                  >
                    {t(account.type).toUpperCase()}
                  </Text>
                  {account.isArchived && (
                    <View
                      style={[
                        styles.archivedBadge,
                        { backgroundColor: theme.colors.surfaceVariant },
                      ]}
                    >
                      <Text
                        style={[
                          styles.archivedBadgeText,
                          { color: theme.colors.onSurfaceVariant },
                        ]}
                      >
                        {t('archived')}
                      </Text>
                    </View>
                  )}
                </View>
                <Text
                  style={[
                    styles.cardHolderName,
                    { color: theme.colors.onSurface },
                  ]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                >
                  {translateName(account.name)}
                </Text>
              </View>
              <View style={styles.headerActions}>
                <IconButton
                  icon="pencil-outline"
                  mode="contained"
                  containerColor={theme.colors.elevation.level1}
                  iconColor={theme.colors.onSurface}
                  size={20}
                  accessibilityLabel={t('edit')}
                  onPress={handleEditAccount}
                  style={styles.actionIconBtn}
                />
                {account.isArchived ? (
                  <IconButton
                    icon="archive-arrow-up-outline"
                    mode="contained"
                    containerColor={theme.colors.primary}
                    iconColor={theme.colors.onPrimary}
                    size={20}
                    accessibilityLabel={t('unarchive')}
                    onPress={handleUnarchiveAccount}
                    style={styles.actionIconBtn}
                  />
                ) : (
                  <IconButton
                    icon="plus"
                    mode="contained"
                    containerColor={theme.colors.primary}
                    iconColor={theme.colors.onPrimary}
                    size={20}
                    accessibilityLabel={t('addTransaction')}
                    onPress={handleAddTransaction}
                    style={styles.actionIconBtn}
                  />
                )}
              </View>
            </View>
          </Card.Content>
        </Card>
      </Animated.View>

      <Animated.View
        entering={reducedMotion ? undefined : FadeInUp.delay(80).duration(250)}
        style={styles.cashFlowSummaryRow}
      >
        <View
          accessible
          accessibilityLabel={`${t('inflowMonth')}: +${formatCurrency(
            monthlyInflow,
            account.currency,
          )}`}
          style={[
            styles.cashFlowCapsule,
            { backgroundColor: inflowBg, borderColor: inflowBorder },
          ]}
        >
          <View
            style={[
              styles.flowIconBox,
              { backgroundColor: theme.colors.incomeContainer },
            ]}
          >
            <Ionicons
              name="arrow-down"
              size={14}
              color={theme.colors.income}
              accessibilityElementsHidden
              importantForAccessibility="no"
            />
          </View>
          <View style={styles.flowTextCol}>
            <Text
              style={[
                styles.flowLabel,
                { color: theme.colors.onSurfaceVariant },
              ]}
            >
              {t('inflowMonth')}
            </Text>
            <Text
              style={[styles.flowAmount, { color: theme.colors.income }]}
              numberOfLines={1}
              adjustsFontSizeToFit
            >
              +{formatCurrency(monthlyInflow, account.currency)}
            </Text>
          </View>
        </View>

        <View
          accessible
          accessibilityLabel={`${t('outflowMonth')}: -${formatCurrency(
            monthlyOutflow,
            account.currency,
          )}`}
          style={[
            styles.cashFlowCapsule,
            { backgroundColor: outflowBg, borderColor: outflowBorder },
          ]}
        >
          <View
            style={[
              styles.flowIconBox,
              { backgroundColor: theme.colors.errorContainer },
            ]}
          >
            <Ionicons
              name="arrow-up"
              size={14}
              color={theme.colors.error}
              accessibilityElementsHidden
              importantForAccessibility="no"
            />
          </View>
          <View style={styles.flowTextCol}>
            <Text
              style={[
                styles.flowLabel,
                { color: theme.colors.onSurfaceVariant },
              ]}
            >
              {t('outflowMonth')}
            </Text>
            <Text
              style={[styles.flowAmount, { color: theme.colors.error }]}
              numberOfLines={1}
              adjustsFontSizeToFit
            >
              -{formatCurrency(monthlyOutflow, account.currency)}
            </Text>
          </View>
        </View>
      </Animated.View>

      {hasOutflowExpenses && (
        <Animated.View
          entering={
            reducedMotion ? undefined : FadeInUp.delay(140).duration(250)
          }
          style={styles.chartSection}
        >
          <View style={styles.chartHeader}>
            <View style={styles.chartTitleBox}>
              <Ionicons
                name="speedometer-outline"
                size={16}
                color={theme.colors.primary}
                accessibilityElementsHidden
                importantForAccessibility="no"
              />
              <Text
                accessibilityRole="header"
                style={[styles.chartTitle, { color: theme.colors.onSurface }]}
              >
                {t('sevenDayOutflowVelocity')}
              </Text>
            </View>
            {maxSpendingAmount > 0 && (
              <View
                style={[
                  styles.chartBadge,
                  {
                    backgroundColor: `${accountColor}12`,
                    borderColor: `${accountColor}2B`,
                  },
                ]}
              >
                <Text style={[styles.chartBadgeText, { color: accountColor }]}>
                  {t('maxLabel')}:{' '}
                  {formatCurrency(maxSpendingAmount, account.currency)}
                </Text>
              </View>
            )}
          </View>
          <Card
            accessible
            accessibilityLabel={chartAccessibilityLabel}
            style={[
              styles.chartCard,
              {
                backgroundColor: theme.colors.surface,
                borderColor: theme.colors.outlineVariant,
              },
            ]}
            mode="contained"
          >
            <Card.Content style={styles.chartCardContent}>
              <View
                style={styles.chartGridLines}
                accessibilityElementsHidden
                importantForAccessibility="no"
              >
                <View
                  style={[
                    styles.gridLine,
                    {
                      borderColor: theme.colors.outlineVariant,
                      borderStyle: 'dashed',
                    },
                  ]}
                />
                <View
                  style={[
                    styles.gridLine,
                    {
                      borderColor: theme.colors.outlineVariant,
                      borderStyle: 'dashed',
                    },
                  ]}
                />
              </View>

              <View
                style={styles.chartBarsContainer}
                accessibilityElementsHidden
                importantForAccessibility="no"
              >
                {chartData.map((day, idx) => (
                  <View key={idx} style={styles.chartBarCol}>
                    <View style={styles.chartBarTrack}>
                      <View
                        style={[
                          styles.chartBarFill,
                          {
                            height: `${day.heightPercent}%`,
                            backgroundColor:
                              day.amount > 0
                                ? accountColor
                                : theme.colors.outlineVariant,
                          },
                        ]}
                      />
                    </View>
                    <Text
                      style={[
                        styles.chartDayLabel,
                        { color: theme.colors.onSurfaceVariant },
                      ]}
                    >
                      {day.label}
                    </Text>
                  </View>
                ))}
              </View>
            </Card.Content>
          </Card>
        </Animated.View>
      )}

      <Text
        accessibilityRole="header"
        style={[styles.sectionTitle, { color: theme.colors.onSurface }]}
      >
        {t('recentTransactions')}
      </Text>
    </View>
  );

  const listEmpty = (
    <View style={styles.emptyTransactions}>
      <Ionicons
        name="receipt-outline"
        size={54}
        color={theme.colors.outlineVariant}
        accessibilityElementsHidden
        importantForAccessibility="no"
      />
      <Text
        style={[styles.emptyTextText, { color: theme.colors.onSurfaceVariant }]}
      >
        {t('noTransactions')}
      </Text>
    </View>
  );

  return (
    <View
      style={[styles.container, { backgroundColor: theme.colors.background }]}
    >
      <Stack.Screen
        options={{
          headerShown: true,
          title: translateName(account.name),
          headerLeft: renderBackButton,
        }}
      />
      <FlashList
        data={listItems}
        keyExtractor={keyExtractor}
        getItemType={getItemType}
        renderItem={renderItem}
        ListHeaderComponent={listHeader}
        ListEmptyComponent={listEmpty}
        contentContainerStyle={{
          paddingHorizontal: spacing.md,
          paddingTop: spacing.md,
          paddingBottom: insets.bottom + spacing.xl,
        }}
        showsVerticalScrollIndicator={false}
      />
      <BannerAdComponent />
    </View>
  );
};

const defaultStyles = (theme: AppTheme) =>
  StyleSheet.create({
    container: {
      flex: 1,
    },
    headerBackBtn: {
      minWidth: 44,
      minHeight: 44,
      justifyContent: 'center',
      alignItems: 'center',
      marginLeft: -spacing.sm,
    },
    errorText: {
      textAlign: 'center',
      marginTop: 80,
      fontSize: fontScale(16),
      fontFamily: 'Inter-Medium',
      fontWeight: '500',
    },
    creditCard: {
      marginTop: spacing.xs,
      marginBottom: spacing.md,
      borderRadius: theme.roundness || radius.md,
      borderWidth: 1,
      elevation: 0,
    },
    creditCardContent: {
      paddingVertical: spacing.md,
      paddingHorizontal: spacing.md,
    },
    cardMidRow: {
      marginBottom: spacing.lg,
    },
    cardBalanceLabel: {
      fontSize: fontScale(12),
      fontFamily: 'Inter-Medium',
      fontWeight: '500',
      textTransform: 'uppercase',
      letterSpacing: 0.8,
      marginBottom: spacing.xs,
    },
    cardBalance: {
      fontSize: fontScale(28),
      fontFamily: 'Inter-SemiBold',
      fontWeight: '600',
      letterSpacing: -0.3,
      fontVariant: ['tabular-nums'],
    },
    cardBottomRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'flex-end',
      gap: spacing.sm,
    },
    cardInfoCol: {
      flex: 1,
      marginRight: spacing.sm,
    },
    cardHolderLabel: {
      fontSize: fontScale(12),
      fontFamily: 'Inter-Medium',
      fontWeight: '500',
      textTransform: 'uppercase',
      letterSpacing: 0.6,
      marginBottom: 2,
    },
    cardLabelRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      marginBottom: 2,
    },
    archivedBadge: {
      paddingHorizontal: 6,
      paddingVertical: 2,
      borderRadius: 6,
    },
    archivedBadgeText: {
      fontSize: fontScale(10),
      fontFamily: 'Inter-Medium',
      fontWeight: '500',
    },
    cardHolderName: {
      fontSize: fontScale(15),
      fontFamily: 'Inter-Medium',
      fontWeight: '500',
      letterSpacing: -0.1,
    },
    headerActions: {
      flexDirection: 'row',
      gap: spacing.sm,
      alignItems: 'center',
    },
    actionIconBtn: {
      margin: 0,
      borderRadius: radius.md,
      width: 44,
      height: 44,
    },
    cashFlowSummaryRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 12,
      marginBottom: spacing.lg,
    },
    cashFlowCapsule: {
      flex: 1,
      minWidth: 140,
      flexDirection: 'row',
      alignItems: 'center',
      padding: 12,
      borderRadius: theme.roundness || radius.md,
      borderWidth: 1,
      gap: 10,
    },
    flowIconBox: {
      width: 30,
      height: 30,
      borderRadius: 10,
      justifyContent: 'center',
      alignItems: 'center',
    },
    flowTextCol: {
      flex: 1,
    },
    flowLabel: {
      fontSize: fontScale(12),
      fontFamily: 'Inter-Regular',
      fontWeight: '400',
      marginBottom: 2,
    },
    flowAmount: {
      fontSize: fontScale(14),
      fontFamily: 'Inter-SemiBold',
      fontWeight: '600',
      letterSpacing: -0.2,
      fontVariant: ['tabular-nums'],
    },
    chartSection: {
      marginBottom: spacing.lg,
    },
    chartHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      flexWrap: 'wrap',
      gap: spacing.sm,
      marginBottom: 12,
      paddingHorizontal: spacing.xs,
    },
    chartTitleBox: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
    },
    chartTitle: {
      fontSize: fontScale(14),
      fontFamily: 'Inter-Medium',
      fontWeight: '500',
      letterSpacing: -0.1,
    },
    chartBadge: {
      paddingHorizontal: spacing.sm,
      paddingVertical: spacing.xs,
      borderRadius: radius.sm,
      borderWidth: 1,
    },
    chartBadgeText: {
      fontSize: fontScale(12),
      fontFamily: 'Inter-Medium',
      fontWeight: '500',
      fontVariant: ['tabular-nums'],
    },
    chartCard: {
      borderRadius: theme.roundness || radius.md,
      borderWidth: 1,
      elevation: 0,
      position: 'relative',
    },
    chartCardContent: {
      paddingVertical: spacing.md,
      paddingHorizontal: 10,
    },
    chartGridLines: {
      position: 'absolute',
      top: spacing.md,
      left: 10,
      right: 10,
      height: 56,
      justifyContent: 'space-between',
      opacity: 0.15,
      pointerEvents: 'none',
    },
    gridLine: {
      borderWidth: 0.5,
      height: 0,
      width: '100%',
    },
    chartBarsContainer: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'flex-end',
      height: 84,
      paddingHorizontal: 10,
    },
    chartBarCol: {
      alignItems: 'center',
      flex: 1,
    },
    chartBarTrack: {
      height: 56,
      width: 6,
      borderRadius: radius.full,
      backgroundColor: theme.colors.surfaceVariant,
      justifyContent: 'flex-end',
      overflow: 'hidden',
      marginBottom: spacing.sm,
    },
    chartBarFill: {
      width: '100%',
      borderRadius: radius.full,
    },
    chartDayLabel: {
      fontSize: fontScale(12),
      fontFamily: 'Inter-Medium',
      fontWeight: '500',
      letterSpacing: 0.3,
    },
    sectionTitle: {
      fontSize: fontScale(14),
      fontFamily: 'Inter-Medium',
      fontWeight: '500',
      textTransform: 'uppercase',
      letterSpacing: 0.8,
      marginBottom: spacing.sm,
      paddingLeft: spacing.xs,
    },
    sectionHeader: {
      minHeight: 32,
      paddingTop: 12,
      paddingBottom: spacing.xs,
      paddingHorizontal: spacing.xs,
      justifyContent: 'center',
    },
    sectionHeaderText: {
      fontSize: fontScale(12),
      fontFamily: 'Inter-Medium',
      fontWeight: '500',
      textTransform: 'uppercase',
      letterSpacing: 0.6,
    },
    emptyTransactions: {
      alignItems: 'center',
      padding: 40,
      marginTop: 20,
    },
    emptyTextText: {
      fontSize: fontScale(14),
      fontFamily: 'Inter-Medium',
      fontWeight: '500',
      marginTop: 10,
    },
  });
