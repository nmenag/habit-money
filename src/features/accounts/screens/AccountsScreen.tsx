import { Ionicons } from '@expo/vector-icons';
import { router, Stack } from 'expo-router';
import { safePush } from '../../../utils/navigationUtils';
import React, { useCallback, useMemo, useState } from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import DraggableFlatList, {
  RenderItemParams,
  ScaleDecorator,
} from 'react-native-draggable-flatlist';
import { Card, FAB, Text, useTheme } from 'react-native-paper';
import Animated, {
  FadeIn,
  FadeInUp,
  useReducedMotion,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AccountCard } from '../components/AccountCard';
import { BannerAdComponent } from '../../../shared/components/BannerAdComponent';
import { Account, useStore, useTranslation } from '../../../store/useStore';
import { AppTheme } from '../../../theme/theme';
import { fontScale } from '../../../utils/responsive';
import { isAdjustmentTransaction } from '../../../utils/transactionUtils';

export const AccountsScreen = () => {
  const accounts = useStore((s) => s.accounts);
  const transactions = useStore((s) => s.transactions);
  const formatCurrency = useStore((s) => s.formatCurrency);
  const updateAccountsOrder = useStore((s) => s.updateAccountsOrder);
  const unarchiveAccount = useStore((s) => s.unarchiveAccount);
  const dashboardReport = useStore((s) => s.dashboardReport);

  const { t, translateName } = useTranslation();
  const theme = useTheme<AppTheme>();
  const styles = defaultStyles(theme);
  const insets = useSafeAreaInsets();
  const reducedMotion = useReducedMotion();
  const [showArchived, setShowArchived] = useState(false);

  const activeAccounts = useMemo(() => {
    return accounts
      .filter((a) => !a.isArchived)
      .sort((a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0));
  }, [accounts]);

  const archivedAccounts = useMemo(() => {
    return accounts
      .filter((a) => Boolean(a.isArchived))
      .sort((a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0));
  }, [accounts]);

  const totalBalance = useMemo(() => {
    return activeAccounts.reduce((acc, a) => acc + (a.currentBalance || 0), 0);
  }, [activeAccounts]);

  const { monthlyIncome, monthlyExpenses } = useMemo(() => {
    const inc = dashboardReport?.currentMonth
      ? dashboardReport.currentMonth.income
      : null;
    const exp = dashboardReport?.currentMonth
      ? dashboardReport.currentMonth.expenses
      : null;
    const now = new Date();
    const currentMonthPrefix = now.toISOString().substring(0, 7);

    const monthTxs = transactions.filter((t) =>
      t.date.startsWith(currentMonthPrefix),
    );
    const actualInc =
      inc !== null
        ? inc
        : monthTxs
            .filter((t) => t.type === 'income' && !isAdjustmentTransaction(t))
            .reduce((s, t) => s + t.amount, 0);
    const actualExp =
      exp !== null
        ? exp
        : monthTxs
            .filter((t) => t.type === 'expense' && !isAdjustmentTransaction(t))
            .reduce((s, t) => s + t.amount, 0);

    return {
      monthlyIncome: actualInc,
      monthlyExpenses: actualExp,
    };
  }, [dashboardReport, transactions]);

  const handleAccountPress = useCallback((accountId: string) => {
    safePush({
      pathname: '/account-detail',
      params: { accountId },
    });
  }, []);

  const handleAddAccount = () => {
    safePush('/add-account');
  };

  const aiInsight = useMemo(() => {
    if (activeAccounts.length === 0) {
      return {
        text: t('accountsEmptyInsight'),
        icon: 'information-circle-outline',
        color: theme.colors.outline,
        bgColor: theme.colors.surfaceVariant,
      };
    }

    if (totalBalance < 0) {
      return {
        text: t('netWorthNegativeInsight'),
        icon: 'warning-outline',
        color: theme.colors.error,
        bgColor: theme.colors.errorContainer,
      };
    }

    if (monthlyIncome > monthlyExpenses && monthlyExpenses > 0) {
      const savingsRate = Math.round(
        ((monthlyIncome - monthlyExpenses) / monthlyIncome) * 100,
      );
      return {
        text: t('healthySavingsInsight', { savingsRate }),
        icon: 'checkmark-circle-outline',
        color: theme.colors.primary,
        bgColor: theme.colors.incomeContainer,
      };
    }

    return null;
  }, [activeAccounts, monthlyExpenses, monthlyIncome, totalBalance, theme, t]);

  const renderItem = useCallback(
    ({ item, drag, isActive }: RenderItemParams<Account>) => (
      <ScaleDecorator>
        <AccountCard
          account={item}
          onPress={() => handleAccountPress(item.id)}
          onLongPress={drag}
          isActive={isActive}
        />
      </ScaleDecorator>
    ),
    [handleAccountPress],
  );

  const HeaderComponent = useMemo(() => {
    const defaultCurrencyCode = activeAccounts[0]?.currency || 'USD';

    return (
      <View>
        <Animated.View
          entering={reducedMotion ? undefined : FadeInUp.duration(300)}
        >
          <Card
            style={[
              styles.totalCard,
              {
                backgroundColor: theme.colors.surface,
                borderColor: theme.colors.outlineVariant,
              },
            ]}
            mode="contained"
          >
            <Card.Content style={styles.totalContent}>
              <View style={styles.totalTopRow}>
                <View
                  style={[
                    styles.totalIconCircle,
                    {
                      backgroundColor: `${theme.colors.primary}12`,
                      borderColor: `${theme.colors.primary}2B`,
                      borderWidth: 1,
                    },
                  ]}
                >
                  <Ionicons
                    name="wallet-outline"
                    size={22}
                    color={theme.colors.primary}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text
                    style={[
                      styles.totalLabel,
                      { color: theme.colors.onSurfaceVariant },
                    ]}
                  >
                    {t('totalBalance')}
                  </Text>
                  <Text
                    style={[
                      styles.totalAmount,
                      {
                        color:
                          totalBalance < 0
                            ? theme.colors.error
                            : theme.colors.onSurface,
                      },
                    ]}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                  >
                    {formatCurrency(totalBalance, defaultCurrencyCode)}
                  </Text>
                </View>
              </View>
            </Card.Content>
          </Card>
        </Animated.View>

        {aiInsight && (
          <Animated.View
            entering={
              reducedMotion ? undefined : FadeInUp.delay(150).duration(300)
            }
          >
            <View
              style={[
                styles.recommendationBox,
                {
                  backgroundColor: aiInsight.bgColor,
                  borderColor: `${aiInsight.color}2B`,
                },
              ]}
            >
              <Ionicons
                name={aiInsight.icon as any}
                size={16}
                color={aiInsight.color}
                style={{ marginRight: 10 }}
              />
              <Text
                style={[
                  styles.recommendationText,
                  { color: theme.colors.onSurface },
                ]}
              >
                {aiInsight.text}
              </Text>
            </View>
          </Animated.View>
        )}

        {activeAccounts.length > 1 && (
          <View style={styles.dragHelpRow}>
            <Ionicons
              name="reorder-two-outline"
              size={15}
              color={theme.colors.outline}
              style={{ marginRight: 6 }}
            />
            <Text
              style={[styles.dragHelpText, { color: theme.colors.outline }]}
            >
              {t('holdAndDragToReorder')}
            </Text>
          </View>
        )}
      </View>
    );
  }, [
    activeAccounts,
    monthlyIncome,
    totalBalance,
    aiInsight,
    reducedMotion,
    theme,
    t,
    formatCurrency,
    styles,
  ]);

  const FooterComponent = useMemo(() => {
    if (archivedAccounts.length === 0) return null;

    return (
      <View style={styles.archivedSection}>
        <TouchableOpacity
          onPress={() => setShowArchived((prev) => !prev)}
          style={[
            styles.archivedToggle,
            {
              backgroundColor: theme.colors.surfaceVariant,
              borderColor: theme.colors.outlineVariant,
            },
          ]}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityState={{ expanded: showArchived }}
          accessibilityLabel={`${t('archivedAccounts')} (${archivedAccounts.length})`}
        >
          <View style={styles.archivedToggleLeft}>
            <Ionicons
              name="archive-outline"
              size={18}
              color={theme.colors.onSurfaceVariant}
              style={{ marginRight: 8 }}
            />
            <Text
              style={[
                styles.archivedToggleTitle,
                { color: theme.colors.onSurface },
              ]}
            >
              {t('archivedAccounts')}
            </Text>
            <View
              style={[
                styles.archivedCountBadge,
                { backgroundColor: theme.colors.outlineVariant },
              ]}
            >
              <Text
                style={[
                  styles.archivedCountText,
                  { color: theme.colors.onSurfaceVariant },
                ]}
              >
                {archivedAccounts.length}
              </Text>
            </View>
          </View>
          <Ionicons
            name={showArchived ? 'chevron-up' : 'chevron-down'}
            size={18}
            color={theme.colors.onSurfaceVariant}
          />
        </TouchableOpacity>

        {showArchived &&
          archivedAccounts.map((acc) => (
            <Card
              key={acc.id}
              style={[
                styles.archivedCard,
                {
                  backgroundColor: theme.colors.surface,
                  borderColor: theme.colors.outlineVariant,
                },
              ]}
              mode="contained"
              onPress={() => handleAccountPress(acc.id)}
              accessibilityRole="button"
              accessibilityLabel={`${translateName(acc.name)}, ${t('archived')}, ${formatCurrency(acc.currentBalance, acc.currency)}`}
            >
              <View style={styles.archivedRow}>
                <View style={styles.archivedInfo}>
                  <Text
                    style={[
                      styles.archivedName,
                      { color: theme.colors.onSurfaceVariant },
                    ]}
                    numberOfLines={1}
                  >
                    {translateName(acc.name)}
                  </Text>
                  <View style={styles.archivedMetaRow}>
                    <View
                      style={[
                        styles.archivedPill,
                        { backgroundColor: theme.colors.surfaceVariant },
                      ]}
                    >
                      <Text
                        style={[
                          styles.archivedPillText,
                          { color: theme.colors.onSurfaceVariant },
                        ]}
                      >
                        {t('archived')}
                      </Text>
                    </View>
                    <Text
                      style={[
                        styles.archivedBalance,
                        { color: theme.colors.onSurfaceVariant },
                      ]}
                    >
                      {formatCurrency(acc.currentBalance, acc.currency)}
                    </Text>
                  </View>
                </View>
                <TouchableOpacity
                  onPress={() => unarchiveAccount(acc.id)}
                  style={styles.unarchiveBtn}
                  activeOpacity={0.7}
                  hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                  accessibilityRole="button"
                  accessibilityLabel={`${t('unarchive')} ${translateName(acc.name)}`}
                >
                  <Ionicons
                    name="arrow-undo-outline"
                    size={20}
                    color={theme.colors.primary}
                  />
                </TouchableOpacity>
              </View>
            </Card>
          ))}
      </View>
    );
  }, [
    archivedAccounts,
    showArchived,
    theme,
    t,
    translateName,
    formatCurrency,
    handleAccountPress,
    unarchiveAccount,
    styles,
  ]);

  return (
    <View
      style={[styles.container, { backgroundColor: theme.colors.background }]}
    >
      <Stack.Screen
        options={{
          headerShown: true,
          title: t('accounts'),
          headerLeft: () => (
            <TouchableOpacity
              onPress={() => router.back()}
              style={styles.headerBtn}
              activeOpacity={0.7}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              accessibilityRole="button"
              accessibilityLabel={t('back')}
            >
              <Ionicons
                name="arrow-back"
                size={24}
                color={theme.colors.onSurface}
              />
            </TouchableOpacity>
          ),
        }}
      />
      <DraggableFlatList
        data={activeAccounts}
        keyExtractor={(item) => item.id}
        onDragEnd={({ data }) =>
          updateAccountsOrder([...data, ...archivedAccounts])
        }
        containerStyle={styles.listContainer}
        style={styles.list}
        autoscrollThreshold={80}
        autoscrollSpeed={150}
        dragItemOverflow={true}
        contentContainerStyle={[
          styles.listContent,
          { paddingBottom: insets.bottom + 200 },
        ]}
        ListHeaderComponent={HeaderComponent}
        ListFooterComponent={FooterComponent}
        renderItem={renderItem}
        ListEmptyComponent={
          <Animated.View
            entering={reducedMotion ? undefined : FadeIn.duration(400)}
            style={styles.empty}
          >
            <View
              style={[
                styles.emptyIconCircle,
                {
                  backgroundColor: theme.colors.outlineVariant,
                },
              ]}
            >
              <Ionicons
                name="wallet-outline"
                size={32}
                color={theme.colors.outline}
              />
            </View>
            <Text
              style={[styles.emptyTitle, { color: theme.colors.onSurface }]}
            >
              {t('noAccountsDefined')}
            </Text>
            <Text
              style={[styles.emptySubtitle, { color: theme.colors.outline }]}
            >
              {t('noAccountsSubtitleText')}
            </Text>
          </Animated.View>
        }
      />

      <BannerAdComponent />

      <FAB
        icon="plus"
        style={[
          styles.fab,
          {
            bottom: (insets.bottom || 0) + 120,
            backgroundColor: theme.colors.primary,
          },
        ]}
        color="#fff"
        onPress={handleAddAccount}
        accessibilityLabel={t('addAccount')}
        accessibilityRole="button"
      />
    </View>
  );
};

const defaultStyles = (theme: AppTheme) =>
  StyleSheet.create({
    container: {
      flex: 1,
    },
    headerBtn: {
      padding: 8,
      minWidth: 44,
      minHeight: 44,
      justifyContent: 'center',
      alignItems: 'center',
    },
    listContainer: {
      flex: 1,
    },
    list: {
      flex: 1,
    },
    listContent: {
      paddingHorizontal: 16,
      paddingTop: 16,
    },
    totalCard: {
      borderRadius: theme.roundness ? theme.roundness * 1.5 : 20,
      borderWidth: 1,
      marginBottom: 12,
      overflow: 'hidden',
    },
    totalContent: {
      padding: 16,
    },
    totalTopRow: {
      flexDirection: 'row',
      alignItems: 'center',
      marginBottom: 16,
    },
    totalIconCircle: {
      width: 44,
      height: 44,
      borderRadius: 14,
      justifyContent: 'center',
      alignItems: 'center',
      marginRight: 12,
    },
    totalLabel: {
      fontSize: fontScale(12),
      fontFamily: 'Inter-Medium',
      fontWeight: '500',
      marginBottom: 2,
    },
    totalAmount: {
      fontSize: fontScale(24),
      fontFamily: 'Inter-SemiBold',
      fontWeight: '600',
    },
    recommendationBox: {
      flexDirection: 'row',
      alignItems: 'center',
      padding: 12,
      borderRadius: theme.roundness || 12,
      borderWidth: 1,
      marginBottom: 12,
    },
    recommendationText: {
      flex: 1,
      fontSize: fontScale(12),
      fontFamily: 'Inter-Medium',
      fontWeight: '500',
      lineHeight: fontScale(16),
    },
    dragHelpRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 12,
    },
    dragHelpText: {
      fontSize: fontScale(11),
      fontFamily: 'Inter-Regular',
    },
    empty: {
      alignItems: 'center',
      paddingTop: 48,
      paddingHorizontal: 24,
    },
    emptyIconCircle: {
      width: 64,
      height: 64,
      borderRadius: 32,
      justifyContent: 'center',
      alignItems: 'center',
      marginBottom: 16,
    },
    emptyTitle: {
      fontSize: fontScale(16),
      fontFamily: 'Inter-SemiBold',
      fontWeight: '600',
      marginBottom: 6,
    },
    emptySubtitle: {
      fontSize: fontScale(13),
      fontFamily: 'Inter-Regular',
      textAlign: 'center',
    },
    fab: {
      position: 'absolute',
      right: 16,
      borderRadius: 16,
    },
    archivedSection: {
      marginTop: 12,
      gap: 8,
    },
    archivedToggle: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      minHeight: 44,
      paddingHorizontal: 14,
      paddingVertical: 10,
      borderRadius: 12,
      borderWidth: 1,
    },
    archivedToggleLeft: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    archivedToggleTitle: {
      fontSize: fontScale(13),
      fontFamily: 'Inter-Medium',
      fontWeight: '500',
    },
    archivedCountBadge: {
      marginLeft: 8,
      paddingHorizontal: 7,
      paddingVertical: 2,
      borderRadius: 10,
    },
    archivedCountText: {
      fontSize: fontScale(11),
      fontFamily: 'Inter-SemiBold',
      fontWeight: '600',
    },
    archivedCard: {
      borderRadius: theme.roundness || 12,
      borderWidth: 1,
      opacity: 0.78,
    },
    archivedRow: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingVertical: 10,
      paddingHorizontal: 14,
    },
    archivedInfo: {
      flex: 1,
      marginRight: 8,
    },
    archivedName: {
      fontSize: fontScale(14),
      fontFamily: 'Inter-Medium',
      fontWeight: '500',
      marginBottom: 4,
    },
    archivedMetaRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    archivedPill: {
      paddingHorizontal: 6,
      paddingVertical: 2,
      borderRadius: 6,
    },
    archivedPillText: {
      fontSize: fontScale(10),
      fontFamily: 'Inter-Medium',
      fontWeight: '500',
    },
    archivedBalance: {
      fontSize: fontScale(13),
      fontFamily: 'Inter-Medium',
      fontWeight: '500',
    },
    unarchiveBtn: {
      width: 44,
      height: 44,
      justifyContent: 'center',
      alignItems: 'center',
    },
  });
