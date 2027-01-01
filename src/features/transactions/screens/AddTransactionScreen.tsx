import { router, useLocalSearchParams, Stack } from 'expo-router';
import React, {
  useMemo,
  useState,
  useCallback,
  useEffect,
  useRef,
} from 'react';
import {
  Alert,
  ScrollView,
  StyleSheet,
  View,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  LayoutAnimation,
  useWindowDimensions,
  TextInput as RNTextInput,
  Keyboard,
} from 'react-native';
import { useHeaderHeight } from '@react-navigation/elements';
import { Text, useTheme } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialCommunityIcons, Ionicons } from '@expo/vector-icons';
import { format, isToday, isYesterday } from 'date-fns';
import { enUS, es } from 'date-fns/locale';
import { DatePickerModal } from 'react-native-paper-dates';

import {
  TransactionType,
  useStore,
  useTranslation,
  Budget,
} from '../../../store/useStore';
import { getLocalISOString } from '../../../utils/dateUtils';
import {
  CurrencyInputError,
  formatAmountForInput,
  getCurrencyPrecision,
  processCurrencyInput,
} from '../../../utils/currency';
import { getValidCategoryIcon } from '../../../constants';
import { AppTheme } from '../../../theme/theme';
import { getMonthRange, isInRange } from '../../../utils/dateFilters';
import {
  calculateAdjustmentDifference,
  canConvertAdjustmentTo,
  getAdjustmentSignedAmount,
  isAdjustmentTransaction,
  LEGACY_ADJUSTMENT_NOTES,
  roundCurrency,
} from '../../../utils/transactionUtils';
import { BottomSheet } from '../../../shared/components';
import { useSubmissionLock } from '../../../shared/hooks/useSubmissionLock';
import { useModalRouteLock } from '../../../utils/navigationUtils';
import { ExpenseFormFields } from '../components/ExpenseFormFields';
import { IncomeFormFields } from '../components/IncomeFormFields';
import { TransferFormFields } from '../components/TransferFormFields';

const addAlpha = (color: string, opacity: number): string => {
  if (!color) return 'transparent';
  if (color.startsWith('rgb')) {
    const match = color.match(/\d+/g);
    if (match && match.length >= 3) {
      return `rgba(${match[0]}, ${match[1]}, ${match[2]}, ${opacity})`;
    }
  }
  if (color.startsWith('hsla')) {
    return color;
  }
  let hex = color.replace('#', '');
  if (hex.length === 3) {
    hex = hex
      .split('')
      .map((char) => char + char)
      .join('');
  }
  if (hex.length === 6) {
    const r = parseInt(hex.substring(0, 2), 16);
    const g = parseInt(hex.substring(2, 4), 16);
    const b = parseInt(hex.substring(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${opacity})`;
  }
  return color;
};

interface CustomSegmentedControlProps {
  type: TransactionType;
  setType: (type: TransactionType) => void;
  categories: any[];
  setSelectedCategory: (id: string) => void;
}

const CustomSegmentedControl: React.FC<CustomSegmentedControlProps> =
  React.memo(({ type, setType, categories, setSelectedCategory }) => {
    const { width } = useWindowDimensions();
    const theme = useTheme<AppTheme>();
    const { t } = useTranslation();

    const containerWidth = Math.min(width, 600);
    const tabWidth = (containerWidth - 32 - 8) / 3;

    const getColors = () => {
      switch (type) {
        case 'expense':
          return {
            bg: theme.colors.expenseContainer,
            text: theme.colors.error,
          };
        case 'income':
          return {
            bg: theme.colors.incomeContainer,
            text: theme.colors.income,
          };
        case 'transfer':
          return {
            bg: theme.colors.transferContainer,
            text: theme.colors.primary,
          };
        default:
          return {
            bg: theme.colors.surfaceSubtle,
            text: theme.colors.onSurface,
          };
      }
    };

    const activeColors = getColors();

    const handleSelectType = (newType: TransactionType) => {
      LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
      setType(newType);

      const newAvailable = categories.filter(
        (c) => !c.isArchived && c.type === newType,
      );
      if (newAvailable.length > 0) {
        setSelectedCategory(newAvailable[0].id);
      } else {
        setSelectedCategory('');
      }
    };

    return (
      <View
        style={[
          styles.tabContainer,
          { backgroundColor: theme.colors.surfaceVariant },
        ]}
      >
        <View
          style={[
            styles.tabIndicator,
            {
              width: tabWidth,
              backgroundColor: activeColors.bg,
              transform: [
                {
                  translateX:
                    type === 'expense'
                      ? 4
                      : type === 'income'
                        ? tabWidth + 4
                        : tabWidth * 2 + 4,
                },
              ],
            },
          ]}
        />

        <TouchableOpacity
          style={styles.tabButton}
          onPress={() => handleSelectType('expense')}
          activeOpacity={0.8}
          accessibilityRole="tab"
          accessibilityState={{ selected: type === 'expense' }}
          accessibilityLabel={t('expense') || 'Expense'}
          accessibilityHint={
            t('switchToExpenseHint' as any) ||
            'Switches transaction type to expense'
          }
        >
          <Text
            style={[
              styles.tabText,
              { color: theme.colors.onSurfaceVariant },
              type === 'expense' && {
                color: activeColors.text,
                fontFamily: 'Inter-Medium',
                fontWeight: '500',
              },
            ]}
          >
            {t('expense')}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.tabButton}
          onPress={() => handleSelectType('income')}
          activeOpacity={0.8}
          accessibilityRole="tab"
          accessibilityState={{ selected: type === 'income' }}
          accessibilityLabel={t('income') || 'Income'}
          accessibilityHint={
            t('switchToIncomeHint' as any) ||
            'Switches transaction type to income'
          }
        >
          <Text
            style={[
              styles.tabText,
              { color: theme.colors.onSurfaceVariant },
              type === 'income' && {
                color: activeColors.text,
                fontFamily: 'Inter-Medium',
                fontWeight: '500',
              },
            ]}
          >
            {t('income')}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.tabButton}
          onPress={() => handleSelectType('transfer')}
          activeOpacity={0.8}
          accessibilityRole="tab"
          accessibilityState={{ selected: type === 'transfer' }}
          accessibilityLabel={t('transfer') || 'Transfer'}
          accessibilityHint={
            t('switchToTransferHint' as any) ||
            'Switches transaction type to transfer'
          }
        >
          <Text
            style={[
              styles.tabText,
              { color: theme.colors.onSurfaceVariant },
              type === 'transfer' && {
                color: activeColors.text,
                fontFamily: 'Inter-Medium',
                fontWeight: '500',
              },
            ]}
          >
            {t('transfer')}
          </Text>
        </TouchableOpacity>
      </View>
    );
  });
CustomSegmentedControl.displayName = 'CustomSegmentedControl';

export const AddTransactionScreen = () => {
  const params = useLocalSearchParams<{
    transaction?: string;
    isEditing?: string;
    accountId?: string;
  }>();

  const editingTransaction = useMemo(() => {
    if (params.transaction) {
      try {
        return JSON.parse(params.transaction);
      } catch {
        return null;
      }
    }
    return null;
  }, [params.transaction]);

  const isEditing = params.isEditing === 'true';

  const accounts = useStore((state) => state.accounts);
  const categories = useStore((state) => state.categories);
  const budgets = useStore((state) => state.budgets);
  const transactions = useStore((state) => state.transactions);
  const addTransaction = useStore((state) => state.addTransaction);
  const editTransaction = useStore((state) => state.editTransaction);
  const convertAdjustmentTransaction = useStore(
    (state) => state.convertAdjustmentTransaction,
  );
  const deleteTransaction = useStore((state) => state.deleteTransaction);
  const formatCurrency = useStore((state) => state.formatCurrency);
  const currency = useStore((state) => state.currency);
  const currencyPrecisions = useStore((state) => state.currencyPrecisions);
  const cycleStartDay = useStore((state) => state.cycleStartDay);

  const { t, language, translateName } = useTranslation();
  const theme = useTheme<AppTheme>();
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();

  const isOriginalAdjustment = useMemo(
    () =>
      Boolean(
        isEditing &&
        editingTransaction &&
        isAdjustmentTransaction(editingTransaction),
      ),
    [isEditing, editingTransaction],
  );

  const [type, setType] = useState<TransactionType>(() => {
    if (editingTransaction && isAdjustmentTransaction(editingTransaction)) {
      return 'adjustment';
    }
    return editingTransaction?.type || 'expense';
  });

  const isConvertingAdjustment =
    isOriginalAdjustment && (type === 'expense' || type === 'income');

  const [adjustmentSign, setAdjustmentSign] = useState<'positive' | 'negative'>(
    () => {
      if (editingTransaction && isAdjustmentTransaction(editingTransaction)) {
        return getAdjustmentSignedAmount(editingTransaction) < 0
          ? 'negative'
          : 'positive';
      }
      return 'positive';
    },
  );

  const canConvertToExpense = useMemo(
    () => Boolean(isOriginalAdjustment),
    [isOriginalAdjustment],
  );

  const canConvertToIncome = useMemo(
    () => Boolean(isOriginalAdjustment),
    [isOriginalAdjustment],
  );
  const activeAccounts = useMemo(() => {
    return accounts.filter((a) => !a.isArchived);
  }, [accounts]);

  const selectableAccounts = useMemo(() => {
    if (!isEditing || !editingTransaction) {
      return activeAccounts;
    }
    return accounts.filter(
      (a) =>
        !a.isArchived ||
        a.id === editingTransaction.accountId ||
        a.id === editingTransaction.toAccountId,
    );
  }, [accounts, activeAccounts, isEditing, editingTransaction]);

  const [selectedAccount, setSelectedAccount] = useState(
    editingTransaction?.accountId ||
      params.accountId ||
      activeAccounts[0]?.id ||
      accounts[0]?.id ||
      '',
  );

  const activeCurrency = useMemo(() => {
    const acc = accounts.find((a) => a.id === selectedAccount);
    return acc?.currency || currency;
  }, [accounts, selectedAccount, currency]);

  const currencyPrecision = getCurrencyPrecision(
    activeCurrency,
    currencyPrecisions,
  );

  const [amount, setAmount] = useState(
    editingTransaction ? Math.abs(Number(editingTransaction.amount)) : 0,
  );
  const [displayAmount, setDisplayAmount] = useState(() => {
    if (!editingTransaction) return '';
    return formatAmountForInput(
      Math.abs(Number(editingTransaction.amount)),
      activeCurrency,
      language,
      { customPrecisions: currencyPrecisions },
    );
  });
  const [amountError, setAmountError] = useState<CurrencyInputError | null>(
    null,
  );
  const [note, setNote] = useState(editingTransaction?.note || '');

  const availableCategories = useMemo(() => {
    return categories.filter(
      (c) =>
        c.type === type &&
        (!c.isArchived ||
          (isEditing && c.id === editingTransaction?.categoryId)),
    );
  }, [categories, type, isEditing, editingTransaction]);

  const [selectedCategory, setSelectedCategory] = useState(
    editingTransaction?.categoryId || availableCategories[0]?.id || '',
  );
  const [selectedBudget, setSelectedBudget] = useState<string>(
    editingTransaction?.budgetId ?? '',
  );
  const [selectedToAccount, setSelectedToAccount] = useState(
    editingTransaction?.toAccountId ||
      activeAccounts.find((a) => a.id !== selectedAccount)?.id ||
      accounts.find((a) => a.id !== selectedAccount)?.id ||
      '',
  );

  const [selectedDate, setSelectedDate] = useState<Date>(
    editingTransaction ? new Date(editingTransaction.date) : new Date(),
  );

  useEffect(() => {
    if (!editingTransaction) return;
    const isAdj = isAdjustmentTransaction(editingTransaction);
    const nextType: TransactionType = isAdj
      ? 'adjustment'
      : editingTransaction.type || 'expense';
    setType(nextType);

    const signedAmt = isAdj
      ? getAdjustmentSignedAmount(editingTransaction)
      : Number(editingTransaction.amount);
    setAdjustmentSign(signedAmt < 0 ? 'negative' : 'positive');

    const nextAccountId =
      editingTransaction.accountId || params.accountId || accounts[0]?.id || '';
    const nextCurrency =
      accounts.find((a) => a.id === nextAccountId)?.currency || currency;
    const absAmt = Math.abs(Number(editingTransaction.amount));
    setAmount(absAmt);
    setDisplayAmount(
      formatAmountForInput(absAmt, nextCurrency, language, {
        customPrecisions: currencyPrecisions,
      }),
    );
    setAmountError(null);
    setNote(editingTransaction.note || '');
    setSelectedAccount(nextAccountId);
    setSelectedCategory(editingTransaction.categoryId || '');
    setSelectedBudget(editingTransaction.budgetId ?? '');
    setSelectedToAccount(
      editingTransaction.toAccountId ||
        accounts.find((a) => a.id !== editingTransaction.accountId)?.id ||
        '',
    );
    setSelectedDate(new Date(editingTransaction.date));
  }, [params.transaction]);
  const [datePickerOpen, setDatePickerOpen] = useState(false);
  const [isKeyboardOpen, setIsKeyboardOpen] = useState(false);

  const [categorySheetOpen, setCategorySheetOpen] = useState(false);
  const [accountSheetOpen, setAccountSheetOpen] = useState(false);
  const [targetAccountType, setTargetAccountType] = useState<'from' | 'to'>(
    'from',
  );
  const [budgetSheetOpen, setBudgetSheetOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [isAmountFocused, setIsAmountFocused] = useState(false);

  const scrollViewRef = useRef<ScrollView>(null);
  const noteScrollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const draftIdRef = useRef(
    `${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 9)}`,
  );
  const duplicateIdRef = useRef(
    `${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 9)}`,
  );
  const { isSubmitting, runLocked } = useSubmissionLock();
  useModalRouteLock('/add-transaction');

  useEffect(() => {
    return () => {
      if (noteScrollTimerRef.current) {
        clearTimeout(noteScrollTimerRef.current);
      }
    };
  }, []);

  const handleGoBack = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/');
    }
  }, []);

  useEffect(() => {
    const showSubscription = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow',
      () => {
        LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
        setIsKeyboardOpen(true);
      },
    );
    const hideSubscription = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide',
      () => {
        LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
        setIsKeyboardOpen(false);
      },
    );

    return () => {
      showSubscription.remove();
      hideSubscription.remove();
    };
  }, []);

  const handleNoteFocus = () => {
    if (noteScrollTimerRef.current) {
      clearTimeout(noteScrollTimerRef.current);
    }
    noteScrollTimerRef.current = setTimeout(() => {
      scrollViewRef.current?.scrollToEnd({ animated: true });
    }, 150);
  };

  const activeColors = useMemo(() => {
    switch (type) {
      case 'expense':
        return {
          bg: theme.colors.expenseSurface,
          border: theme.colors.expenseBorder,
          badgeBg: theme.colors.expenseContainer,
          text: theme.colors.error,
          badgeText: theme.colors.error,
        };
      case 'income':
        return {
          bg: theme.colors.incomeSurface,
          border: theme.colors.incomeBorder,
          badgeBg: theme.colors.incomeContainer,
          text: theme.colors.income,
          badgeText: theme.colors.income,
        };
      case 'transfer':
        return {
          bg: theme.colors.transferSurface,
          border: theme.colors.transferBorder,
          badgeBg: theme.colors.transferContainer,
          text: theme.colors.primary,
          badgeText: theme.colors.primary,
        };
      case 'adjustment':
        return adjustmentSign === 'negative'
          ? {
              bg: theme.colors.expenseSurface,
              border: theme.colors.expenseBorder,
              badgeBg: theme.colors.expenseContainer,
              text: theme.colors.error,
              badgeText: theme.colors.error,
            }
          : {
              bg: theme.colors.incomeSurface,
              border: theme.colors.incomeBorder,
              badgeBg: theme.colors.incomeContainer,
              text: theme.colors.income,
              badgeText: theme.colors.income,
            };
    }
  }, [type, adjustmentSign, theme]);

  const openAccountSheet = (targetType: 'from' | 'to') => {
    setTargetAccountType(targetType);
    setAccountSheetOpen(true);
  };

  const handleSelectConversionAction = useCallback(
    (action: 'adjustment' | 'expense' | 'income') => {
      if (!isOriginalAdjustment || !editingTransaction) return;

      if (action === 'adjustment') {
        LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
        setType('adjustment');
        return;
      }

      LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
      setType(action);
      setAdjustmentSign(action === 'expense' ? 'negative' : 'positive');
      setSelectedAccount(editingTransaction.accountId);
      if (amount <= 0) {
        const preservedAbs = Math.abs(
          getAdjustmentSignedAmount(editingTransaction),
        );
        const editAccCurrency =
          accounts.find((a) => a.id === editingTransaction.accountId)
            ?.currency || currency;
        setAmount(preservedAbs);
        setDisplayAmount(
          formatAmountForInput(preservedAbs, editAccCurrency, language, {
            customPrecisions: currencyPrecisions,
          }),
        );
        setAmountError(null);
      }

      const matchingCats = categories.filter(
        (c) => !c.isArchived && c.type === action,
      );
      if (
        !selectedCategory ||
        !matchingCats.some((c) => c.id === selectedCategory)
      ) {
        setSelectedCategory(matchingCats[0]?.id || '');
      }

      if (note && LEGACY_ADJUSTMENT_NOTES.includes(note.trim())) {
        setNote('');
      }
    },
    [
      isOriginalAdjustment,
      editingTransaction,
      amount,
      categories,
      selectedCategory,
      note,
      accounts,
      currency,
      language,
    ],
  );

  useEffect(() => {
    if (type === 'expense' && selectedCategory) {
      const matchingBudget = budgets.find(
        (b) => b.categoryId === selectedCategory,
      );
      if (matchingBudget) {
        setSelectedBudget(matchingBudget.id);
      } else {
        setSelectedBudget('');
      }
    } else {
      setSelectedBudget('');
    }
  }, [selectedCategory, type, budgets]);

  useEffect(() => {
    if (type === 'transfer') {
      if (!selectedToAccount || selectedToAccount === selectedAccount) {
        const fallback = accounts.find((a) => a.id !== selectedAccount);
        if (fallback) {
          setSelectedToAccount(fallback.id);
        }
      }
    }
  }, [type, selectedAccount, selectedToAccount, accounts]);

  const handleSave = () => {
    if (!amount || isNaN(amount) || amount <= 0) {
      Alert.alert(t('error'), t('enterValidAmount'));
      return;
    }
    if (!selectedAccount) {
      Alert.alert(t('error'), t('selectAccount'));
      return;
    }
    if (type === 'transfer' && !selectedToAccount) {
      Alert.alert(t('error'), t('selectToAccount'));
      return;
    }
    if (type === 'transfer' && selectedAccount === selectedToAccount) {
      Alert.alert(t('error'), t('selectDifferentAccountForTransfer'));
      return;
    }

    if (isConvertingAdjustment && editingTransaction) {
      const targetType = type as 'income' | 'expense';
      if (!selectedCategory) {
        Alert.alert(t('error'), t('selectCategory'));
        return;
      }

      void runLocked(() => {
        convertAdjustmentTransaction({
          id: editingTransaction.id,
          targetType,
          categoryId: selectedCategory,
          budgetId: targetType === 'expense' ? selectedBudget || null : null,
          date: getLocalISOString(selectedDate),
          note,
          amount: Math.abs(amount),
          accountId: selectedAccount,
        });
        handleGoBack();
      }, true);
      return;
    }

    const isSpecialType = type === 'transfer' || type === 'adjustment';
    const finalAmount =
      type === 'adjustment'
        ? adjustmentSign === 'negative'
          ? -Math.abs(amount)
          : Math.abs(amount)
        : amount;
    const finalNote =
      type === 'adjustment' ? note.trim() || t('balanceAdjustment') : note;

    void runLocked(() => {
      if (isEditing && editingTransaction) {
        editTransaction({
          id: editingTransaction.id,
          type,
          amount: finalAmount,
          categoryId: isSpecialType ? null : selectedCategory || null,
          accountId: selectedAccount,
          budgetId: isSpecialType ? null : selectedBudget || null,
          date: getLocalISOString(selectedDate),
          note: finalNote,
          toAccountId: type === 'transfer' ? selectedToAccount : null,
        });
      } else {
        addTransaction({
          id: draftIdRef.current,
          idempotencyKey: draftIdRef.current,
          type,
          amount: finalAmount,
          categoryId: isSpecialType ? null : selectedCategory || null,
          accountId: selectedAccount,
          budgetId: isSpecialType ? null : selectedBudget || null,
          date: getLocalISOString(selectedDate),
          note: finalNote,
          toAccountId: type === 'transfer' ? selectedToAccount : null,
        });
      }

      handleGoBack();
    }, true);
  };

  const handleDelete = () => {
    Alert.alert(t('deleteTransaction'), t('confirmDeleteTx'), [
      { text: t('cancel'), style: 'cancel' },
      {
        text: t('delete'),
        style: 'destructive',
        onPress: () => {
          void runLocked(() => {
            if (editingTransaction) {
              deleteTransaction(
                editingTransaction.id,
                editingTransaction.accountId,
                editingTransaction.amount,
                editingTransaction.type,
              );
            }
            handleGoBack();
          }, true);
        },
      },
    ]);
  };

  const handleDuplicate = () => {
    if (!amount || isNaN(amount) || amount <= 0) {
      Alert.alert(t('error'), t('enterValidAmount'));
      return;
    }
    if (!selectedAccount) {
      Alert.alert(t('error'), t('selectAccount'));
      return;
    }
    if (type === 'transfer' && !selectedToAccount) {
      Alert.alert(t('error'), t('selectToAccount'));
      return;
    }
    if (type === 'transfer' && selectedAccount === selectedToAccount) {
      Alert.alert(t('error'), t('selectDifferentAccountForTransfer'));
      return;
    }

    const isSpecialType = type === 'transfer' || type === 'adjustment';
    const finalAmount =
      type === 'adjustment'
        ? adjustmentSign === 'negative'
          ? -Math.abs(amount)
          : Math.abs(amount)
        : amount;

    void runLocked(() => {
      addTransaction({
        id: duplicateIdRef.current,
        idempotencyKey: duplicateIdRef.current,
        type,
        amount: finalAmount,
        categoryId: isSpecialType ? null : selectedCategory || null,
        accountId: selectedAccount,
        budgetId: isSpecialType ? null : selectedBudget || null,
        date: getLocalISOString(),
        note: note ? `${note} (${t('duplicate')})` : t('duplicate'),
        toAccountId: type === 'transfer' ? selectedToAccount : null,
      });

      handleGoBack();
    }, true);
  };

  useEffect(() => {
    setAmountError(null);
    if (amount > 0) {
      setDisplayAmount(
        formatAmountForInput(amount, activeCurrency, language, {
          customPrecisions: currencyPrecisions,
        }),
      );
    }
  }, [activeCurrency, currencyPrecisions]);

  const onConfirmDate = useCallback((params: { date: Date | undefined }) => {
    setDatePickerOpen(false);
    if (params.date) {
      setSelectedDate(params.date);
    }
  }, []);

  const onDismissDatePicker = useCallback(() => {
    setDatePickerOpen(false);
  }, []);

  const formattedDateText = useMemo(() => {
    const locale = language === 'es' ? es : enUS;
    if (isToday(selectedDate)) {
      return t('today');
    }
    if (isYesterday(selectedDate)) {
      return t('yesterday');
    }
    return format(selectedDate, 'EEEE, MMM d', { locale });
  }, [selectedDate, language, t]);

  const getAccountIcon = (accType?: string) => {
    switch (accType) {
      case 'credit':
        return 'credit-card-outline';
      case 'cash':
        return 'wallet-outline';
      default:
        return 'bank-outline';
    }
  };

  const budgetUsages = useMemo(() => {
    const map: Record<
      string,
      { spent: number; progress: number; remaining: number }
    > = {};

    const currentMonthRange = getMonthRange(cycleStartDay);
    const expenses = transactions.filter(
      (t) => t.type === 'expense' && !isAdjustmentTransaction(t),
    );

    for (const bud of budgets) {
      const spent = expenses
        .filter((t) => {
          const matchesBudget = t.budgetId === bud.id;
          const matchesCategory =
            bud.categoryId && t.categoryId === bud.categoryId;
          const isCurrentMonth = isInRange(t.date, currentMonthRange);
          return (matchesBudget || matchesCategory) && isCurrentMonth;
        })
        .reduce((sum, t) => sum + t.amount, 0);

      const progress = bud.amount > 0 ? Math.min(spent / bud.amount, 1) : 0;
      const remaining = Math.max(bud.amount - spent, 0);
      map[bud.id] = { spent, progress, remaining };
    }

    return map;
  }, [transactions, budgets, cycleStartDay]);

  const getBudgetUsage = useCallback(
    (bud: Budget) => {
      return budgetUsages[bud.id] || { spent: 0, progress: 0, remaining: 0 };
    },
    [budgetUsages],
  );

  const selectedCategoryObj = useMemo(() => {
    return categories.find((c) => c.id === selectedCategory);
  }, [categories, selectedCategory]);

  const selectedAccountObj = useMemo(() => {
    return accounts.find((a) => a.id === selectedAccount);
  }, [accounts, selectedAccount]);

  const selectedToAccountObj = useMemo(() => {
    return accounts.find((a) => a.id === selectedToAccount);
  }, [accounts, selectedToAccount]);

  const selectedBudgetObj = useMemo(() => {
    return budgets.find((b) => b.id === selectedBudget);
  }, [budgets, selectedBudget]);

  const currentBudgetUsage = useMemo(() => {
    if (selectedBudgetObj) {
      return getBudgetUsage(selectedBudgetObj);
    }
    return { spent: 0, progress: 0, remaining: 0 };
  }, [selectedBudgetObj, getBudgetUsage]);

  const baseBalanceBeforeAdjustment = useMemo(() => {
    const currBal = selectedAccountObj?.currentBalance ?? 0;
    if (
      isEditing &&
      editingTransaction &&
      isAdjustmentTransaction(editingTransaction) &&
      selectedAccount === editingTransaction.accountId
    ) {
      return roundCurrency(
        currBal - getAdjustmentSignedAmount(editingTransaction),
        activeCurrency,
        currencyPrecisions,
      );
    }
    return currBal;
  }, [
    isEditing,
    editingTransaction,
    selectedAccount,
    selectedAccountObj,
    activeCurrency,
    currencyPrecisions,
  ]);

  const resultingAdjustedBalance = useMemo(() => {
    const signedDiff =
      adjustmentSign === 'negative' ? -Math.abs(amount) : Math.abs(amount);
    return roundCurrency(
      baseBalanceBeforeAdjustment + signedDiff,
      activeCurrency,
      currencyPrecisions,
    );
  }, [
    adjustmentSign,
    amount,
    baseBalanceBeforeAdjustment,
    activeCurrency,
    currencyPrecisions,
  ]);

  const [displayReconcileBalance, setDisplayReconcileBalance] = useState(() =>
    formatAmountForInput(resultingAdjustedBalance, activeCurrency, language, {
      allowNegative: true,
      customPrecisions: currencyPrecisions,
    }),
  );

  useEffect(() => {
    setDisplayReconcileBalance(
      formatAmountForInput(resultingAdjustedBalance, activeCurrency, language, {
        allowNegative: true,
        customPrecisions: currencyPrecisions,
      }),
    );
  }, [params.transaction, selectedAccount, currencyPrecisions]);

  const handleNewBalanceReconcileChange = useCallback(
    (text: string) => {
      const result = processCurrencyInput(
        text,
        displayReconcileBalance,
        activeCurrency,
        language,
        { allowNegative: true, customPrecisions: currencyPrecisions },
      );
      setDisplayReconcileBalance(result.displayValue);
      setAmountError(result.isValid ? null : (result.errorReason ?? null));
      if (!result.isValid) {
        return;
      }
      const diff = calculateAdjustmentDifference(
        result.numericValue,
        baseBalanceBeforeAdjustment,
        activeCurrency,
        currencyPrecisions,
      );
      setAdjustmentSign(diff < 0 ? 'negative' : 'positive');
      const absDiff = Math.abs(diff);
      setAmount(absDiff);
      setDisplayAmount(
        absDiff === 0
          ? ''
          : formatAmountForInput(absDiff, activeCurrency, language, {
              customPrecisions: currencyPrecisions,
            }),
      );
    },
    [
      baseBalanceBeforeAdjustment,
      displayReconcileBalance,
      activeCurrency,
      language,
      currencyPrecisions,
    ],
  );

  return (
    <KeyboardAvoidingView
      behavior="padding"
      style={[styles.container, { backgroundColor: theme.colors.background }]}
      keyboardVerticalOffset={headerHeight}
    >
      <Stack.Screen
        options={{
          title:
            type === 'adjustment'
              ? isEditing
                ? t('editAdjustment')
                : t('adjustBalance')
              : isEditing
                ? t('editTransaction')
                : t('addTransaction'),
          headerLeft: !router.canGoBack()
            ? () => (
                <TouchableOpacity
                  onPress={handleGoBack}
                  style={{ padding: 8, marginLeft: -8 }}
                  activeOpacity={0.7}
                  accessibilityRole="button"
                  accessibilityLabel={t('cancel') || 'Cancel'}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Ionicons
                    name="close"
                    size={24}
                    color={theme.colors.onSurface}
                  />
                </TouchableOpacity>
              )
            : undefined,
          headerRight: () =>
            isEditing ? (
              <TouchableOpacity
                onPress={() => setMenuOpen(true)}
                style={{ padding: 8, marginRight: -8 }}
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityLabel={
                  t('transactionOptions') || 'Transaction options'
                }
                accessibilityHint={
                  t('openMenuHint' as any) || 'Opens options menu'
                }
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Ionicons
                  name="ellipsis-horizontal"
                  size={22}
                  color={theme.colors.onSurface}
                />
              </TouchableOpacity>
            ) : null,
        }}
      />
      <ScrollView
        ref={scrollViewRef}
        style={{ flex: 1 }}
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingBottom: insets.bottom + 200,
            maxWidth: 600,
            width: '100%',
            alignSelf: 'center',
          },
        ]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
      >
        {isOriginalAdjustment && (
          <View
            style={[
              styles.compactRowCard,
              {
                backgroundColor: theme.colors.surface,
                borderColor: theme.colors.outlineVariant,
                borderWidth: 1,
                flexDirection: 'column',
                alignItems: 'stretch',
                gap: 10,
                marginBottom: 16,
              },
            ]}
          >
            <Text
              variant="labelSmall"
              style={{
                color: theme.colors.onSurfaceVariant,
                fontFamily: 'Inter-SemiBold',
                fontWeight: '600',
                letterSpacing: 1.2,
                textTransform: 'uppercase',
              }}
            >
              {t('convertAdjustmentTitle')}
            </Text>

            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              <TouchableOpacity
                style={[
                  {
                    paddingHorizontal: 12,
                    paddingVertical: 10,
                    borderRadius: 12,
                    borderWidth: 1,
                    borderColor:
                      type === 'adjustment'
                        ? theme.colors.primary
                        : theme.colors.outlineVariant,
                    backgroundColor:
                      type === 'adjustment'
                        ? theme.colors.incomeContainer
                        : theme.colors.elevation.level1,
                  },
                ]}
                onPress={() => handleSelectConversionAction('adjustment')}
                activeOpacity={0.8}
                accessibilityRole="button"
                accessibilityState={{ selected: type === 'adjustment' }}
                accessibilityLabel={t('keepAsAdjustment')}
              >
                <Text
                  style={{
                    fontSize: 12,
                    fontFamily: 'Inter-SemiBold',
                    fontWeight: '600',
                    color:
                      type === 'adjustment'
                        ? theme.colors.income
                        : theme.colors.onSurface,
                  }}
                >
                  {t('keepAsAdjustment')}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  {
                    paddingHorizontal: 12,
                    paddingVertical: 10,
                    borderRadius: 12,
                    borderWidth: 1,
                    opacity: canConvertToExpense ? 1 : 0.4,
                    borderColor:
                      type === 'expense'
                        ? theme.colors.error
                        : theme.colors.outlineVariant,
                    backgroundColor:
                      type === 'expense'
                        ? theme.colors.expenseContainer
                        : theme.colors.elevation.level1,
                  },
                ]}
                disabled={!canConvertToExpense}
                onPress={() => handleSelectConversionAction('expense')}
                activeOpacity={0.8}
                accessibilityRole="button"
                accessibilityState={{
                  selected: type === 'expense',
                  disabled: !canConvertToExpense,
                }}
                accessibilityLabel={t('convertToExpense')}
              >
                <Text
                  style={{
                    fontSize: 12,
                    fontFamily: 'Inter-SemiBold',
                    fontWeight: '600',
                    color:
                      type === 'expense'
                        ? theme.colors.error
                        : theme.colors.onSurface,
                  }}
                >
                  {t('convertToExpense')}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  {
                    paddingHorizontal: 12,
                    paddingVertical: 10,
                    borderRadius: 12,
                    borderWidth: 1,
                    opacity: canConvertToIncome ? 1 : 0.4,
                    borderColor:
                      type === 'income'
                        ? theme.colors.income
                        : theme.colors.outlineVariant,
                    backgroundColor:
                      type === 'income'
                        ? theme.colors.incomeContainer
                        : theme.colors.elevation.level1,
                  },
                ]}
                disabled={!canConvertToIncome}
                onPress={() => handleSelectConversionAction('income')}
                activeOpacity={0.8}
                accessibilityRole="button"
                accessibilityState={{
                  selected: type === 'income',
                  disabled: !canConvertToIncome,
                }}
                accessibilityLabel={t('convertToIncome')}
              >
                <Text
                  style={{
                    fontSize: 12,
                    fontFamily: 'Inter-SemiBold',
                    fontWeight: '600',
                    color:
                      type === 'income'
                        ? theme.colors.income
                        : theme.colors.onSurface,
                  }}
                >
                  {t('convertToIncome')}
                </Text>
              </TouchableOpacity>
            </View>

            {isConvertingAdjustment && (
              <Text
                variant="bodySmall"
                style={{
                  color: theme.colors.onSurfaceVariant,
                  fontSize: 11,
                }}
              >
                {t('convertAdjustmentLockedHint')}
              </Text>
            )}
          </View>
        )}

        {!isOriginalAdjustment ? (
          <CustomSegmentedControl
            type={type}
            setType={setType}
            categories={categories}
            setSelectedCategory={setSelectedCategory}
          />
        ) : type === 'adjustment' ? (
          <View
            style={[
              styles.tabContainer,
              { backgroundColor: theme.colors.surfaceVariant },
            ]}
          >
            <TouchableOpacity
              style={[
                styles.tabButton,
                {
                  borderRadius: 20,
                  backgroundColor:
                    adjustmentSign === 'positive'
                      ? activeColors.badgeBg
                      : 'transparent',
                },
              ]}
              onPress={() => {
                setAdjustmentSign('positive');
                const nextBal = roundCurrency(
                  baseBalanceBeforeAdjustment + Math.abs(amount),
                  activeCurrency,
                  currencyPrecisions,
                );
                setDisplayReconcileBalance(
                  formatAmountForInput(nextBal, activeCurrency, language, {
                    allowNegative: true,
                    customPrecisions: currencyPrecisions,
                  }),
                );
              }}
              activeOpacity={0.8}
              accessibilityRole="tab"
              accessibilityState={{ selected: adjustmentSign === 'positive' }}
              accessibilityLabel={t('positiveAdjustment')}
            >
              <Text
                style={[
                  styles.tabText,
                  {
                    color:
                      adjustmentSign === 'positive'
                        ? activeColors.text
                        : theme.colors.onSurfaceVariant,
                  },
                ]}
              >
                + {t('positiveAdjustment')}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                styles.tabButton,
                {
                  borderRadius: 20,
                  backgroundColor:
                    adjustmentSign === 'negative'
                      ? activeColors.badgeBg
                      : 'transparent',
                },
              ]}
              onPress={() => {
                setAdjustmentSign('negative');
                const nextBal = roundCurrency(
                  baseBalanceBeforeAdjustment - Math.abs(amount),
                  activeCurrency,
                  currencyPrecisions,
                );
                setDisplayReconcileBalance(
                  formatAmountForInput(nextBal, activeCurrency, language, {
                    allowNegative: true,
                    customPrecisions: currencyPrecisions,
                  }),
                );
              }}
              activeOpacity={0.8}
              accessibilityRole="tab"
              accessibilityState={{ selected: adjustmentSign === 'negative' }}
              accessibilityLabel={t('negativeAdjustment')}
            >
              <Text
                style={[
                  styles.tabText,
                  {
                    color:
                      adjustmentSign === 'negative'
                        ? activeColors.text
                        : theme.colors.onSurfaceVariant,
                  },
                ]}
              >
                - {t('negativeAdjustment')}
              </Text>
            </TouchableOpacity>
          </View>
        ) : null}

        <View
          style={[
            styles.amountHeroCard,
            {
              backgroundColor: activeColors.bg,
              borderColor: activeColors.border,
              borderWidth: 1.5,
              paddingVertical: isKeyboardOpen ? 8 : 16,
              marginBottom: isKeyboardOpen ? 8 : 16,
            },
          ]}
        >
          <Text
            variant="labelSmall"
            style={[
              styles.amountLabel,
              {
                color: activeColors.text,
                opacity: 0.8,
                marginBottom: isKeyboardOpen ? 4 : 8,
              },
            ]}
          >
            {(type === 'adjustment'
              ? t('adjustmentDifference')
              : t('amount')
            ).toUpperCase()}
          </Text>

          <View style={styles.amountInputContainer}>
            <View
              style={[
                styles.currencyBadge,
                {
                  backgroundColor: activeColors.badgeBg,
                  borderColor: activeColors.text,
                  borderWidth: 1,
                },
              ]}
            >
              <Text style={[styles.currencyText, { color: activeColors.text }]}>
                {type === 'adjustment'
                  ? `${adjustmentSign === 'negative' ? '-' : '+'}${activeCurrency}`
                  : activeCurrency}
              </Text>
            </View>

            <View style={styles.amountInputWrapper}>
              <RNTextInput
                value={displayAmount}
                onChangeText={(text) => {
                  const result = processCurrencyInput(
                    text,
                    displayAmount,
                    activeCurrency,
                    language,
                    { customPrecisions: currencyPrecisions },
                  );
                  setDisplayAmount(result.displayValue);
                  setAmount(result.numericValue);
                  setAmountError(
                    result.isValid ? null : (result.errorReason ?? null),
                  );
                  if (type === 'adjustment') {
                    const signedDiff =
                      adjustmentSign === 'negative'
                        ? -result.numericValue
                        : result.numericValue;
                    const nextBal = roundCurrency(
                      baseBalanceBeforeAdjustment + signedDiff,
                      activeCurrency,
                      currencyPrecisions,
                    );
                    setDisplayReconcileBalance(
                      formatAmountForInput(nextBal, activeCurrency, language, {
                        allowNegative: true,
                        customPrecisions: currencyPrecisions,
                      }),
                    );
                  }
                }}
                editable={true}
                keyboardType={
                  currencyPrecision > 0 ? 'decimal-pad' : 'number-pad'
                }
                placeholder={isAmountFocused ? '' : '0'}
                placeholderTextColor={theme.colors.outlineVariant}
                accessibilityLabel={t('amount') || 'Amount'}
                accessibilityHint={
                  t('amountInputHint' as any) || 'Enter the transaction value'
                }
                style={[
                  styles.amountTextInputCentered,
                  {
                    color: activeColors.text,
                    fontSize: isKeyboardOpen ? 26 : 36,
                  },
                ]}
                selectionColor={activeColors.text}
                textAlign="center"
                onFocus={() => setIsAmountFocused(true)}
                onBlur={() => setIsAmountFocused(false)}
              />
            </View>

            <View style={styles.spacer} />

            {amount > 0 && (
              <TouchableOpacity
                onPress={() => {
                  setDisplayAmount('');
                  setAmount(0);
                  setAmountError(null);
                  if (type === 'adjustment') {
                    setDisplayReconcileBalance(
                      formatAmountForInput(
                        baseBalanceBeforeAdjustment,
                        activeCurrency,
                        language,
                        {
                          allowNegative: true,
                          customPrecisions: currencyPrecisions,
                        },
                      ),
                    );
                  }
                }}
                style={styles.amountClearBtn}
                accessibilityRole="button"
                accessibilityLabel={t('clearAmount' as any) || 'Clear amount'}
                accessibilityHint={
                  t('clearAmountHint' as any) ||
                  'Resets the transaction amount to zero'
                }
                hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
              >
                <Ionicons
                  name="close-circle"
                  size={24}
                  color={addAlpha(activeColors.text, 0.53)}
                />
              </TouchableOpacity>
            )}
          </View>
          {amountError && (
            <Text
              variant="labelSmall"
              style={{
                color: activeColors.text,
                marginTop: 6,
                textAlign: 'center',
              }}
            >
              {amountError === 'decimals_not_allowed'
                ? t('decimalsNotAllowed')
                : t('maxDecimalsExceeded').replace(
                    '{{count}}',
                    String(currencyPrecision),
                  )}
            </Text>
          )}
        </View>

        {type === 'expense' && (
          <ExpenseFormFields
            theme={theme}
            styles={styles}
            t={t}
            translateName={translateName}
            formatCurrency={formatCurrency}
            getAccountIcon={getAccountIcon}
            selectedAccountObj={selectedAccountObj}
            openAccountSheet={openAccountSheet}
            selectedCategoryObj={selectedCategoryObj}
            setCategorySheetOpen={setCategorySheetOpen}
            selectedBudgetObj={selectedBudgetObj}
            setBudgetSheetOpen={setBudgetSheetOpen}
            budgets={budgets}
            categories={categories}
            currentBudgetUsage={currentBudgetUsage}
          />
        )}

        {type === 'income' && (
          <IncomeFormFields
            theme={theme}
            styles={styles}
            t={t}
            translateName={translateName}
            formatCurrency={formatCurrency}
            getAccountIcon={getAccountIcon}
            selectedAccountObj={selectedAccountObj}
            openAccountSheet={openAccountSheet}
            selectedCategoryObj={selectedCategoryObj}
            setCategorySheetOpen={setCategorySheetOpen}
          />
        )}

        {type === 'transfer' && (
          <TransferFormFields
            theme={theme}
            styles={styles}
            t={t}
            translateName={translateName}
            formatCurrency={formatCurrency}
            getAccountIcon={getAccountIcon}
            selectedAccountObj={selectedAccountObj}
            selectedToAccountObj={selectedToAccountObj}
            openAccountSheet={openAccountSheet}
            onSwapAccounts={() => {
              const prev = selectedAccount;
              setSelectedAccount(selectedToAccount);
              setSelectedToAccount(prev);
            }}
          />
        )}

        {type === 'adjustment' && (
          <View style={{ gap: 12 }}>
            <TouchableOpacity
              style={[
                styles.compactRowCard,
                {
                  backgroundColor: theme.colors.surface,
                  borderColor: theme.colors.outlineVariant,
                  borderWidth: 1,
                },
              ]}
              onPress={() => openAccountSheet('from')}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityLabel={`${t('accounts')}: ${selectedAccountObj ? translateName(selectedAccountObj.name) : ''}`}
            >
              <View style={styles.selectorCardLeft}>
                <View
                  style={[
                    styles.selectorIconBg,
                    {
                      backgroundColor:
                        selectedAccountObj?.color || theme.colors.primary,
                    },
                  ]}
                >
                  <MaterialCommunityIcons
                    name={getAccountIcon(selectedAccountObj?.type)}
                    size={20}
                    color="#fff"
                  />
                </View>
                <View style={styles.selectorCardTextCol}>
                  <Text
                    variant="labelSmall"
                    style={[
                      styles.selectorCardLabel,
                      { color: theme.colors.onSurfaceVariant },
                    ]}
                  >
                    {t('accounts').toUpperCase()}
                  </Text>
                  <Text
                    variant="bodyMedium"
                    style={[
                      styles.selectorCardValue,
                      { color: theme.colors.onSurface },
                    ]}
                  >
                    {selectedAccountObj
                      ? translateName(selectedAccountObj.name)
                      : t('selectAccount')}
                  </Text>
                </View>
              </View>
              <Ionicons
                name="chevron-forward"
                size={18}
                color={theme.colors.onSurfaceVariant}
              />
            </TouchableOpacity>

            <View
              style={[
                styles.compactRowCard,
                {
                  backgroundColor: theme.colors.surface,
                  borderColor: theme.colors.outlineVariant,
                  borderWidth: 1,
                  flexDirection: 'column',
                  alignItems: 'stretch',
                  gap: 10,
                },
              ]}
            >
              <View
                style={{
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <Text
                  variant="labelSmall"
                  style={{ color: theme.colors.onSurfaceVariant }}
                >
                  {t('currentBalanceLabel')}
                </Text>
                <Text
                  variant="bodyMedium"
                  style={{
                    color: theme.colors.onSurface,
                    fontFamily: 'Inter-SemiBold',
                    fontWeight: '600',
                  }}
                >
                  {formatCurrency(
                    baseBalanceBeforeAdjustment,
                    selectedAccountObj?.currency,
                  )}
                </Text>
              </View>
              <View
                style={{
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <Text
                  variant="labelSmall"
                  style={{ color: theme.colors.onSurfaceVariant }}
                >
                  {t('newActualBalance')}
                </Text>
                <RNTextInput
                  value={displayReconcileBalance}
                  onChangeText={handleNewBalanceReconcileChange}
                  keyboardType={
                    currencyPrecision > 0 ? 'decimal-pad' : 'number-pad'
                  }
                  accessibilityLabel={t('newActualBalance')}
                  style={{
                    color: theme.colors.primary,
                    fontFamily: 'Inter-SemiBold',
                    fontWeight: '600',
                    fontSize: 15,
                    textAlign: 'right',
                    minWidth: 100,
                    paddingVertical: 4,
                  }}
                />
              </View>
            </View>
          </View>
        )}

        <TouchableOpacity
          style={[
            styles.compactRowCard,
            {
              backgroundColor: theme.colors.surface,
              borderColor: theme.colors.outlineVariant,
              borderWidth: 1,
              marginTop: 16,
            },
          ]}
          onPress={() => setDatePickerOpen(true)}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel={`${t('date') || 'Date'}: ${formattedDateText}`}
          accessibilityHint={
            t('changeDateHint' as any) || 'Double tap to open calendar selector'
          }
        >
          <View style={styles.selectorCardLeft}>
            <View
              style={[
                styles.selectorIconBg,
                { backgroundColor: addAlpha(theme.colors.primary, 0.08) },
              ]}
            >
              <Ionicons
                name="calendar-outline"
                size={20}
                color={theme.colors.primary}
              />
            </View>
            <View style={styles.selectorCardTextCol}>
              <Text
                variant="labelSmall"
                style={[
                  styles.selectorCardLabel,
                  { color: theme.colors.onSurfaceVariant },
                ]}
              >
                {t('date').toUpperCase()}
              </Text>
              <Text
                variant="bodyMedium"
                style={[
                  styles.selectorCardValue,
                  { color: theme.colors.onSurface },
                ]}
              >
                {formattedDateText}
              </Text>
            </View>
          </View>
          <Ionicons
            name="chevron-forward"
            size={18}
            color={theme.colors.onSurfaceVariant}
          />
        </TouchableOpacity>

        <View
          style={[
            styles.notesCard,
            {
              backgroundColor: theme.colors.surface,
              borderColor: theme.colors.outlineVariant,
              borderWidth: 1,
              marginTop: 12,
            },
          ]}
        >
          <MaterialCommunityIcons
            name="pencil-outline"
            size={18}
            color={theme.colors.onSurfaceVariant}
            style={{ marginRight: 8 }}
          />
          <RNTextInput
            value={note}
            onChangeText={setNote}
            placeholder={t('notePlaceholder') || 'Add a note...'}
            placeholderTextColor={addAlpha(theme.colors.onSurfaceVariant, 0.44)}
            accessibilityLabel={t('notePlaceholder') || 'Notes'}
            accessibilityHint={
              t('notesInputHint' as any) ||
              'Optional text description of this transaction'
            }
            style={[
              styles.notesInput,
              { color: theme.colors.onSurface, maxHeight: 100 },
            ]}
            multiline={true}
            numberOfLines={3}
            maxLength={150}
            blurOnSubmit={false}
            onFocus={handleNoteFocus}
          />
        </View>
      </ScrollView>

      <DatePickerModal
        locale={language === 'es' ? 'es' : 'en'}
        mode="single"
        visible={datePickerOpen}
        onDismiss={onDismissDatePicker}
        date={selectedDate}
        onConfirm={onConfirmDate}
      />

      <BottomSheet
        visible={categorySheetOpen}
        onClose={() => setCategorySheetOpen(false)}
        title={t('categories') || 'Select Category'}
      >
        <View style={styles.modalGrid}>
          {availableCategories.map((cat) => {
            const isSelected = selectedCategory === cat.id;
            const catColor = cat.color || theme.colors.primary;
            return (
              <TouchableOpacity
                key={cat.id}
                style={[
                  styles.modalGridItem,
                  isSelected && {
                    backgroundColor: theme.dark
                      ? addAlpha(catColor, 0.12)
                      : addAlpha(catColor, 0.06),
                  },
                ]}
                onPress={() => {
                  setSelectedCategory(cat.id);
                  setCategorySheetOpen(false);
                }}
                accessibilityRole="button"
                accessibilityState={{ selected: isSelected }}
                accessibilityLabel={translateName(cat.name)}
                accessibilityHint={
                  t('selectCategoryHint' as any) ||
                  'Sets the transaction category to ' + translateName(cat.name)
                }
              >
                <View
                  style={[styles.modalGridIcon, { backgroundColor: catColor }]}
                >
                  <MaterialCommunityIcons
                    name={getValidCategoryIcon(cat.icon) as any}
                    size={24}
                    color="#fff"
                  />
                </View>
                <Text
                  variant="labelSmall"
                  style={{
                    fontFamily: isSelected ? 'Inter-Medium' : 'Inter-Regular',
                    fontWeight: isSelected ? '500' : '400',
                    color: theme.colors.onSurface,
                    marginTop: 6,
                    textAlign: 'center',
                  }}
                >
                  {translateName(cat.name)}
                  {cat.isArchived ? ` (${t('archived')})` : ''}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </BottomSheet>

      <BottomSheet
        visible={accountSheetOpen}
        onClose={() => setAccountSheetOpen(false)}
        title={
          type === 'income'
            ? t('depositTo')
            : targetAccountType === 'from'
              ? t('withdrawFrom')
              : t('depositTo')
        }
      >
        {selectableAccounts.map((acc) => {
          const isSelected =
            targetAccountType === 'from'
              ? selectedAccount === acc.id
              : selectedToAccount === acc.id;
          const accColor = acc.color || theme.colors.primary;
          return (
            <TouchableOpacity
              key={acc.id}
              style={[
                styles.modalListItem,
                { borderColor: theme.colors.outlineVariant },
                isSelected && {
                  backgroundColor: theme.dark
                    ? addAlpha(accColor, 0.16)
                    : addAlpha(accColor, 0.08),
                },
              ]}
              onPress={() => {
                if (targetAccountType === 'from') {
                  if (type === 'transfer' && acc.id === selectedToAccount) {
                    setSelectedToAccount(selectedAccount);
                  }
                  setSelectedAccount(acc.id);
                } else {
                  if (type === 'transfer' && acc.id === selectedAccount) {
                    setSelectedAccount(selectedToAccount);
                  }
                  setSelectedToAccount(acc.id);
                }
                setAccountSheetOpen(false);
              }}
              accessibilityRole="button"
              accessibilityState={{ selected: isSelected }}
              accessibilityLabel={`${translateName(acc.name)}, ${acc.type.toUpperCase()}, ${t('balance' as any) || 'balance'}: ${formatCurrency(acc.currentBalance, acc.currency)}`}
              accessibilityHint={
                t('selectAccountHint' as any) || 'Selects this account'
              }
            >
              <View style={styles.modalListItemLeft}>
                <View
                  style={[styles.selectorIconBg, { backgroundColor: accColor }]}
                >
                  <MaterialCommunityIcons
                    name={getAccountIcon(acc.type)}
                    size={18}
                    color="#fff"
                  />
                </View>
                <View style={{ marginLeft: 12 }}>
                  <Text
                    variant="bodyMedium"
                    style={{
                      fontFamily: 'Inter-Medium',
                      fontWeight: '500',
                      color: theme.colors.onSurface,
                    }}
                  >
                    {translateName(acc.name)}
                  </Text>
                  <Text
                    variant="labelSmall"
                    style={{ color: theme.colors.onSurfaceVariant }}
                  >
                    {acc.type.toUpperCase()}
                    {acc.isArchived ? ` · ${t('archived')}` : ''}
                  </Text>
                </View>
              </View>
              <View style={styles.modalListItemRight}>
                <Text
                  variant="bodyMedium"
                  style={{
                    fontFamily: 'Inter-Medium',
                    fontWeight: '500',
                    color: theme.colors.onSurface,
                    marginRight: 12,
                  }}
                >
                  {formatCurrency(acc.currentBalance, acc.currency)}
                </Text>
                <View
                  style={[
                    styles.radioOuter,
                    {
                      borderColor: isSelected
                        ? theme.colors.primary
                        : theme.colors.outlineVariant,
                    },
                  ]}
                >
                  {isSelected && (
                    <View
                      style={[
                        styles.radioInner,
                        { backgroundColor: theme.colors.primary },
                      ]}
                    />
                  )}
                </View>
              </View>
            </TouchableOpacity>
          );
        })}
      </BottomSheet>

      <BottomSheet
        visible={budgetSheetOpen}
        onClose={() => setBudgetSheetOpen(false)}
        title={t('budgets') || 'Select Budget'}
      >
        <TouchableOpacity
          style={[
            styles.modalListItem,
            { borderColor: theme.colors.outlineVariant },
            selectedBudget === '' && {
              backgroundColor: theme.dark
                ? addAlpha(theme.colors.outline, 0.16)
                : addAlpha(theme.colors.outline, 0.08),
            },
          ]}
          onPress={() => {
            setSelectedBudget('');
            setBudgetSheetOpen(false);
          }}
          accessibilityRole="button"
          accessibilityState={{ selected: selectedBudget === '' }}
          accessibilityLabel={t('noBudget') || 'No budget'}
          accessibilityHint={
            t('clearBudgetHint' as any) || 'Clears the budget association'
          }
        >
          <View style={styles.modalListItemLeft}>
            <View
              style={[
                styles.selectorIconBg,
                { backgroundColor: theme.colors.outline },
              ]}
            >
              <MaterialCommunityIcons
                name="slash-forward"
                size={18}
                color="#fff"
              />
            </View>
            <Text
              variant="bodyMedium"
              style={{
                fontFamily: 'Inter-Medium',
                fontWeight: '500',
                color: theme.colors.onSurface,
                marginLeft: 12,
              }}
            >
              {t('noBudget')}
            </Text>
          </View>
          <View
            style={[
              styles.radioOuter,
              {
                borderColor:
                  selectedBudget === ''
                    ? theme.colors.primary
                    : theme.colors.outlineVariant,
              },
            ]}
          >
            {selectedBudget === '' && (
              <View
                style={[
                  styles.radioInner,
                  { backgroundColor: theme.colors.primary },
                ]}
              />
            )}
          </View>
        </TouchableOpacity>

        {budgets.map((bud) => {
          const isSelected = selectedBudget === bud.id;
          const budColor = bud.color || theme.colors.primary;
          const usage = getBudgetUsage(bud);
          const cat = categories.find((c) => c.id === bud.categoryId);
          return (
            <TouchableOpacity
              key={bud.id}
              style={[
                styles.modalListItemCol,
                { borderColor: theme.colors.outlineVariant },
                isSelected && {
                  backgroundColor: theme.dark
                    ? addAlpha(budColor, 0.16)
                    : addAlpha(budColor, 0.08),
                },
              ]}
              onPress={() => {
                setSelectedBudget(bud.id);
                setBudgetSheetOpen(false);
              }}
              accessibilityRole="button"
              accessibilityState={{ selected: isSelected }}
              accessibilityLabel={`${translateName(bud.name || cat?.name || t('budgets'))}, ${formatCurrency(usage.spent)} of ${formatCurrency(bud.amount)} spent`}
              accessibilityHint={
                t('selectBudgetHint' as any) || 'Selects this budget'
              }
            >
              <View style={styles.modalListItemRow}>
                <View style={styles.modalListItemLeft}>
                  <View
                    style={[
                      styles.selectorIconBg,
                      { backgroundColor: budColor },
                    ]}
                  >
                    <MaterialCommunityIcons
                      name="wallet-outline"
                      size={18}
                      color="#fff"
                    />
                  </View>
                  <View style={{ marginLeft: 12 }}>
                    <Text
                      variant="bodyMedium"
                      style={{
                        fontFamily: 'Inter-Medium',
                        fontWeight: '500',
                        color: theme.colors.onSurface,
                      }}
                    >
                      {translateName(bud.name || cat?.name || t('budgets'))}
                    </Text>
                    <Text
                      variant="labelSmall"
                      style={{ color: theme.colors.onSurfaceVariant }}
                    >
                      {formatCurrency(usage.spent)} of{' '}
                      {formatCurrency(bud.amount)} spent
                    </Text>
                  </View>
                </View>
                <View
                  style={[
                    styles.radioOuter,
                    {
                      borderColor: isSelected
                        ? theme.colors.primary
                        : theme.colors.outlineVariant,
                    },
                  ]}
                >
                  {isSelected && (
                    <View
                      style={[
                        styles.radioInner,
                        { backgroundColor: theme.colors.primary },
                      ]}
                    />
                  )}
                </View>
              </View>

              <View
                style={[
                  styles.budgetProgressContainer,
                  { marginTop: 8, paddingHorizontal: 4 },
                ]}
              >
                <View
                  style={[
                    styles.budgetProgressBarBg,
                    { backgroundColor: theme.colors.outlineVariant },
                  ]}
                >
                  <View
                    style={[
                      styles.budgetProgressBarFill,
                      {
                        backgroundColor: budColor,
                        width: `${usage.progress * 100}%`,
                      },
                    ]}
                  />
                </View>
                <Text
                  variant="labelSmall"
                  style={[
                    styles.budgetPercentText,
                    { color: theme.colors.onSurfaceVariant },
                  ]}
                >
                  {Math.round(usage.progress * 100)}%
                </Text>
              </View>
            </TouchableOpacity>
          );
        })}
      </BottomSheet>

      <BottomSheet
        visible={menuOpen}
        onClose={() => setMenuOpen(false)}
        title={t('transactionOptions') || 'Transaction Options'}
      >
        <View style={styles.menuContainer}>
          <TouchableOpacity
            style={styles.menuItem}
            onPress={() => {
              setMenuOpen(false);
              handleDuplicate();
            }}
            accessibilityRole="button"
            accessibilityLabel={t('duplicate') || 'Duplicate transaction'}
            accessibilityHint={
              t('duplicateHint' as any) ||
              'Creates an identical copy of this transaction'
            }
          >
            <Ionicons
              name="duplicate-outline"
              size={22}
              color={theme.colors.primary}
              style={{ marginRight: 16 }}
            />
            <Text
              variant="bodyLarge"
              style={[styles.menuItemText, { color: theme.colors.onSurface }]}
            >
              {t('duplicate')}
            </Text>
          </TouchableOpacity>

          <View
            style={[
              styles.menuDivider,
              { backgroundColor: theme.colors.outlineVariant },
            ]}
          />

          <TouchableOpacity
            style={styles.menuItem}
            onPress={() => {
              setMenuOpen(false);
              handleDelete();
            }}
            accessibilityRole="button"
            accessibilityLabel={t('delete') || 'Delete transaction'}
            accessibilityHint={
              t('deleteHint' as any) || 'Deletes this transaction permanently'
            }
          >
            <Ionicons
              name="trash-outline"
              size={22}
              color={theme.colors.error}
              style={{ marginRight: 16 }}
            />
            <Text
              variant="bodyLarge"
              style={[styles.menuItemText, { color: theme.colors.error }]}
            >
              {t('delete')}
            </Text>
          </TouchableOpacity>
        </View>
      </BottomSheet>

      <View
        style={[
          styles.bottomBarContainer,
          {
            backgroundColor: theme.dark
              ? 'rgba(10, 17, 15, 0.95)'
              : 'rgba(248, 250, 252, 0.95)',
            borderColor: theme.colors.outlineVariant,
            paddingBottom: isKeyboardOpen
              ? 12
              : Math.max(insets.bottom + 24, 48),
            maxWidth: 600,
            width: '100%',
            alignSelf: 'center',
          },
        ]}
      >
        <View style={styles.actionButtonsCol}>
          <TouchableOpacity
            style={[
              styles.primaryActionBtn,
              {
                backgroundColor: theme.colors.primary,
                opacity: isSubmitting ? 0.6 : 1,
              },
            ]}
            onPress={handleSave}
            disabled={isSubmitting}
            activeOpacity={0.85}
            accessibilityRole="button"
            accessibilityLabel={
              isConvertingAdjustment
                ? type === 'expense'
                  ? t('convertToExpense')
                  : t('convertToIncome')
                : isEditing
                  ? t('update')
                  : t('saveTransaction')
            }
            accessibilityHint={
              t('saveTransactionHint' as any) ||
              'Saves changes and records transaction'
            }
          >
            <Text
              variant="labelLarge"
              style={[
                styles.primaryActionBtnText,
                { color: theme.colors.onPrimary },
              ]}
            >
              {isConvertingAdjustment
                ? type === 'expense'
                  ? t('convertToExpense')
                  : t('convertToIncome')
                : isEditing
                  ? t('update')
                  : t('saveTransaction')}
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    flexGrow: 1,
  },

  tabContainer: {
    flexDirection: 'row',
    height: 48,
    borderRadius: 24,
    padding: 4,
    alignItems: 'center',
    position: 'relative',
    marginBottom: 16,
  },
  tabIndicator: {
    position: 'absolute',
    height: 40,
    borderRadius: 20,
    top: 4,
  },
  tabButton: {
    flex: 1,
    height: '100%',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 2,
  },
  tabText: {
    fontFamily: 'Inter-Medium',
    fontSize: 14,
    fontWeight: '500',
  },

  amountHeroCard: {
    borderRadius: 20,
    paddingVertical: 16,
    paddingHorizontal: 16,
    alignItems: 'center',
    marginBottom: 16,
    elevation: 0,
  },
  amountLabel: {
    fontFamily: 'Inter-Medium',
    fontWeight: '500',
    letterSpacing: 1.5,
    fontSize: 10,
    marginBottom: 8,
  },
  amountInputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    width: '100%',
    paddingHorizontal: 12,
  },
  currencyBadge: {
    width: 56,
    height: 32,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },
  currencyText: {
    fontFamily: 'Inter-Medium',
    fontSize: 14,
    fontWeight: '500',
  },
  amountInputWrapper: {
    flex: 1,
    justifyContent: 'center',
  },
  spacer: {
    width: 56,
  },
  amountTextInputCentered: {
    fontFamily: 'Inter-SemiBold',
    fontSize: 36,
    fontWeight: '600',
    padding: 0,
    letterSpacing: -0.5,
  },
  amountClearBtn: {
    padding: 4,
    position: 'absolute',
    right: 12,
  },

  selectorCard: {
    borderRadius: 16,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    elevation: 0,
  },
  selectorCardLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  selectorIconBg: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  selectorCardTextCol: {
    marginLeft: 12,
    flex: 1,
    justifyContent: 'center',
  },
  selectorCardLabel: {
    fontFamily: 'Inter-Medium',
    fontSize: 10,
    fontWeight: '500',
    letterSpacing: 1.5,
  },
  selectorCardValue: {
    fontFamily: 'Inter-Medium',
    fontSize: 15,
    fontWeight: '500',
    marginTop: 2,
  },
  selectorCardRight: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  selectorCardBalance: {
    fontFamily: 'Inter-Medium',
    fontSize: 14,
    fontWeight: '500',
    marginRight: 8,
  },

  transferAccountsGroup: {
    marginTop: 8,
  },

  budgetCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
  },
  budgetUsageText: {
    fontFamily: 'Inter-Regular',
    fontSize: 12,
    fontWeight: '400',
    marginRight: 6,
  },
  budgetProgressContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 12,
    width: '100%',
  },
  budgetProgressBarBg: {
    flex: 1,
    height: 4,
    borderRadius: 2,
    overflow: 'hidden',
  },
  budgetProgressBarFill: {
    height: '100%',
    borderRadius: 2,
  },
  budgetPercentText: {
    fontFamily: 'Inter-Regular',
    fontSize: 11,
    fontWeight: '400',
    marginLeft: 10,
    width: 32,
    textAlign: 'right',
  },

  compactRowCard: {
    borderRadius: 16,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    elevation: 0,
  },

  notesCard: {
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    elevation: 0,
  },
  notesInput: {
    flex: 1,
    fontFamily: 'Inter-Regular',
    fontSize: 14,
    padding: 0,
    fontWeight: '400',
  },

  modalGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    paddingVertical: 8,
  },
  modalGridItem: {
    width: '30%',
    aspectRatio: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 16,
    padding: 8,
  },
  modalGridIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 0,
  },
  modalListItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    paddingHorizontal: 12,
    borderRadius: 16,
    borderWidth: 1,
    marginBottom: 10,
  },
  modalListItemLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  modalListItemRight: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  radioOuter: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    justifyContent: 'center',
    alignItems: 'center',
  },
  radioInner: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  modalListItemCol: {
    flexDirection: 'column',
    paddingVertical: 14,
    paddingHorizontal: 12,
    borderRadius: 16,
    borderWidth: 1,
    marginBottom: 10,
  },
  modalListItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
  },

  bottomBarContainer: {
    paddingHorizontal: 16,
    paddingTop: 12,
    borderTopWidth: 1,
    elevation: 0,
  },
  actionButtonsCol: {
    flexDirection: 'column',
    gap: 8,
  },
  primaryActionBtn: {
    height: 52,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 0,
    width: '100%',
  },
  primaryActionBtnText: {
    fontFamily: 'Inter-Medium',
    fontWeight: '500',
    fontSize: 16,
  },
  menuContainer: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 24,
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 18,
    paddingHorizontal: 16,
    borderRadius: 16,
    marginVertical: 2,
  },
  menuIconBg: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 16,
  },
  menuItemText: {
    fontFamily: 'Inter-Medium',
    fontWeight: '500',
    fontSize: 16,
  },
  menuDivider: {
    height: 1,
    marginVertical: 12,
    opacity: 0.6,
  },
  selectorAccentBar: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: 6,
    borderTopLeftRadius: 16,
    borderBottomLeftRadius: 16,
  },
  chevronCircle: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 8,
  },
});
