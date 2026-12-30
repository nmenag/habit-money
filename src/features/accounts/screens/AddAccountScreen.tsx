import { Ionicons } from '@expo/vector-icons';
import { useHeaderHeight } from '@react-navigation/elements';
import { router, useLocalSearchParams, Stack } from 'expo-router';
import React, { useMemo, useRef, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  View,
} from 'react-native';
import { Button, Text, TextInput, useTheme } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BannerAdComponent } from '../../../shared/components/BannerAdComponent';
import { BottomSheet } from '../../../shared/components/BottomSheet';
import { useSubmissionLock } from '../../../shared/hooks/useSubmissionLock';
import { useModalRouteLock } from '../../../utils/navigationUtils';
import { COLORS } from '../../../constants';
import {
  Account,
  AccountType,
  useStore,
  useTranslation,
} from '../../../store/useStore';
import { AppTheme } from '../../../theme/theme';
import { formatNumber } from '../../../utils/formatters';
import { getContrastTextColor } from '../../../utils/colorUtils';

export const AddAccountScreen = () => {
  const params = useLocalSearchParams<{ account?: string }>();

  const editingAccount = useMemo(() => {
    if (params.account) {
      try {
        return JSON.parse(params.account) as Account;
      } catch {
        return undefined;
      }
    }
    return undefined;
  }, [params.account]);

  const isEditing = !!editingAccount;

  const addAccount = useStore((state) => state.addAccount);
  const editAccount = useStore((state) => state.editAccount);
  const deleteAccount = useStore((state) => state.deleteAccount);
  const archiveAccount = useStore((state) => state.archiveAccount);
  const unarchiveAccount = useStore((state) => state.unarchiveAccount);
  const currency = useStore((state) => state.currency);
  const accounts = useStore((state) => state.accounts);
  const { t, language, translateName } = useTranslation();
  const theme = useTheme<AppTheme>();
  const styles = defaultStyles(theme);
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();
  const { isSubmitting, runLocked } = useSubmissionLock();
  useModalRouteLock('/add-account');
  const draftIdRef = useRef(
    `${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 9)}`,
  );

  const isDecimalCurrency =
    currency !== 'COP' &&
    currency !== 'CLP' &&
    currency !== 'PYG' &&
    currency !== 'XAF';

  const formatBalanceForInput = (val: number): string => {
    const isNegative = val < 0;
    const absVal = Math.abs(val);
    if (!isDecimalCurrency) {
      const formatted = formatNumber(absVal, language);
      return isNegative && absVal > 0 ? `-${formatted}` : formatted;
    }
    const decimalSep = language === 'es' ? ',' : '.';
    const thousandSep = language === 'es' ? '.' : ',';
    const parts = absVal.toString().split('.');
    const formattedInt = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, thousandSep);
    const decimalPart = parts[1] ? parts[1].substring(0, 2) : '';
    const combined = decimalPart
      ? `${formattedInt}${decimalSep}${decimalPart}`
      : formattedInt;
    return isNegative && absVal > 0 ? `-${combined}` : combined;
  };

  const [menuOpen, setMenuOpen] = useState(false);
  const [name, setName] = useState(
    editingAccount ? translateName(editingAccount.name) : '',
  );
  const [type, setType] = useState<AccountType>(editingAccount?.type || 'cash');
  const [displayBalance, setDisplayBalance] = useState(
    editingAccount ? formatBalanceForInput(editingAccount.currentBalance) : '',
  );
  const [balance, setBalance] = useState(editingAccount?.currentBalance || 0);
  const [color, setColor] = useState(editingAccount?.color || COLORS[0]);

  const isNameValid = name.trim().length >= 2;
  const saveButtonTextColor = isNameValid
    ? getContrastTextColor(color)
    : theme.colors.onSurfaceVariant;

  const handleSave = () => {
    if (!name.trim()) {
      Alert.alert(t('error'), t('enterAccountName'));
      return;
    }

    const finalBalance = balance;

    void runLocked(() => {
      if (isEditing && editingAccount) {
        editAccount(
          {
            ...editingAccount,
            name: name.trim(),
            type: type,
            color: color,
            currency: currency,
            currentBalance: finalBalance,
          },
          t('balanceAdjustment'),
        );
      } else {
        addAccount({
          id: draftIdRef.current,
          name: name.trim(),
          type: type,
          initialBalance: finalBalance,
          currentBalance: finalBalance,
          color: color,
          currency: currency,
          displayOrder: 0,
        });
      }

      router.back();
    }, true);
  };

  const handleBalanceChange = (text: string) => {
    const isNegative = text.trim().startsWith('-');
    const thousandSep = language === 'es' ? '.' : ',';
    const decimalSep = language === 'es' ? ',' : '.';

    if (!isDecimalCurrency) {
      const onlyDigits = text.replace(/\D/g, '');
      if (onlyDigits === '') {
        setDisplayBalance(isNegative ? '-' : '');
        setBalance(0);
        return;
      }
      const num = parseInt(onlyDigits, 10);
      setBalance(isNegative ? -num : num);
      const formatted = onlyDigits.replace(
        /\B(?=(\d{3})+(?!\d))/g,
        thousandSep,
      );
      setDisplayBalance(isNegative ? `-${formatted}` : formatted);
      return;
    }

    let processedText = text;
    if (language === 'es') {
      if (/\.\d{1,2}$/.test(processedText)) {
        processedText = processedText.replace(/\.(\d{1,2})$/, ',$1');
      } else if (processedText.endsWith('.')) {
        processedText = processedText.slice(0, -1) + ',';
      }
    }

    const cleanText = processedText.replace(/[^0-9.,]/g, '');
    if (cleanText === '') {
      setDisplayBalance(isNegative ? '-' : '');
      setBalance(0);
      return;
    }

    const firstSepIdx = cleanText.indexOf(decimalSep);
    let formatted: string;
    if (firstSepIdx === -1) {
      formatted = cleanText
        .replace(/\D/g, '')
        .replace(/\B(?=(\d{3})+(?!\d))/g, thousandSep);
    } else {
      const integerPart = cleanText
        .substring(0, firstSepIdx)
        .replace(/\D/g, '');
      const decimalPart = cleanText
        .substring(firstSepIdx + 1)
        .replace(/\D/g, '')
        .substring(0, 2);
      const formattedInt = integerPart.replace(
        /\B(?=(\d{3})+(?!\d))/g,
        thousandSep,
      );
      formatted = `${formattedInt}${decimalSep}${decimalPart}`;
    }

    const numericString = formatted
      .split(thousandSep)
      .join('')
      .replace(decimalSep, '.');
    const parsed = parseFloat(numericString);
    const signedVal = isNaN(parsed) ? 0 : isNegative ? -parsed : parsed;

    setBalance(signedVal);
    setDisplayBalance(isNegative && formatted ? `-${formatted}` : formatted);
  };

  const handleDelete = () => {
    if (!editingAccount) return;
    const activeAccountsCount = accounts.filter((a) => !a.isArchived).length;
    if (!editingAccount.isArchived && activeAccountsCount <= 1) {
      Alert.alert(t('error'), t('cannotDeleteLastAccount'));
      return;
    }

    Alert.alert(
      t('deleteAccount'),
      t('deleteAccountConfirm', { name: translateName(editingAccount.name) }),
      [
        { text: t('cancel'), style: 'cancel' },
        {
          text: t('delete'),
          style: 'destructive',
          onPress: () => {
            void runLocked(() => {
              deleteAccount(editingAccount.id);
              router.replace('/accounts');
            }, true);
          },
        },
      ],
    );
  };

  const handleArchiveToggle = () => {
    if (!editingAccount) return;
    if (editingAccount.isArchived) {
      void runLocked(() => {
        unarchiveAccount(editingAccount.id);
        router.back();
      }, true);
      return;
    }

    const activeAccountsCount = accounts.filter((a) => !a.isArchived).length;
    if (activeAccountsCount <= 1) {
      Alert.alert(t('error'), t('cannotArchiveLastAccount'));
      return;
    }

    Alert.alert(
      t('archiveAccount'),
      t('archiveAccountConfirm', { name: translateName(editingAccount.name) }),
      [
        { text: t('cancel'), style: 'cancel' },
        {
          text: t('archive'),
          onPress: () => {
            void runLocked(() => {
              archiveAccount(editingAccount.id);
              router.back();
            }, true);
          },
        },
      ],
    );
  };

  return (
    <KeyboardAvoidingView
      behavior="padding"
      style={[styles.container, { backgroundColor: theme.colors.background }]}
      keyboardVerticalOffset={headerHeight}
    >
      <Stack.Screen
        options={{
          title: isEditing ? t('editAccount') : t('addAccount'),
          headerRight: () =>
            isEditing ? (
              <TouchableOpacity
                onPress={() => setMenuOpen(true)}
                style={{ padding: 8, marginRight: -8 }}
                activeOpacity={0.7}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                accessibilityRole="button"
                accessibilityLabel={t('accountOptions')}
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
        contentContainerStyle={[
          styles.content,
          { paddingBottom: Math.max(insets.bottom, 20) + 120 },
        ]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.formSection}>
          <View style={styles.fieldContainer}>
            <Text style={[styles.fieldLabel, { color: theme.colors.outline }]}>
              {t('accountName')}
            </Text>
            <TextInput
              value={name}
              onChangeText={setName}
              mode="outlined"
              style={styles.inputField}
              placeholder={t('accountNamePlaceholder')}
              outlineColor={theme.colors.outlineVariant}
              activeOutlineColor={theme.colors.primary}
              textColor={theme.colors.onSurface}
              placeholderTextColor={theme.colors.outline}
              maxLength={40}
            />
            {name.length > 0 && !isNameValid && (
              <Text
                style={{
                  color: theme.colors.error,
                  fontSize: 11,
                  marginTop: 4,
                  fontWeight: '600',
                }}
              >
                {t('nameMinLengthError')}
              </Text>
            )}
          </View>

          <View style={styles.fieldContainer}>
            <Text style={[styles.fieldLabel, { color: theme.colors.outline }]}>
              {t('type') || 'ACCOUNT TYPE'}
            </Text>
            <View style={styles.typeSelectorRow}>
              <TouchableOpacity
                activeOpacity={0.8}
                style={[
                  styles.typeCard,
                  type === 'cash' && styles.typeCardActive,
                  {
                    backgroundColor: theme.colors.surface,
                    borderColor:
                      type === 'cash'
                        ? theme.colors.primary
                        : theme.dark
                          ? '#11221D'
                          : '#E2E8F0',
                  },
                ]}
                onPress={() => setType('cash')}
              >
                <Ionicons
                  name="cash-outline"
                  size={20}
                  color={
                    type === 'cash'
                      ? theme.colors.primary
                      : theme.colors.outline
                  }
                />
                <Text
                  style={[
                    styles.typeText,
                    type === 'cash' && {
                      color: theme.colors.primary,
                      fontWeight: '800',
                    },
                  ]}
                >
                  {t('cash')}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                activeOpacity={0.8}
                style={[
                  styles.typeCard,
                  type === 'bank' && styles.typeCardActive,
                  {
                    backgroundColor: theme.colors.surface,
                    borderColor:
                      type === 'bank'
                        ? theme.colors.primary
                        : theme.dark
                          ? '#11221D'
                          : '#E2E8F0',
                  },
                ]}
                onPress={() => setType('bank')}
              >
                <Ionicons
                  name="business-outline"
                  size={20}
                  color={
                    type === 'bank'
                      ? theme.colors.primary
                      : theme.colors.outline
                  }
                />
                <Text
                  style={[
                    styles.typeText,
                    type === 'bank' && {
                      color: theme.colors.primary,
                      fontWeight: '800',
                    },
                  ]}
                >
                  {t('bank')}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                activeOpacity={0.8}
                style={[
                  styles.typeCard,
                  type === 'credit' && styles.typeCardActive,
                  {
                    backgroundColor: theme.colors.surface,
                    borderColor:
                      type === 'credit'
                        ? theme.colors.primary
                        : theme.dark
                          ? '#11221D'
                          : '#E2E8F0',
                  },
                ]}
                onPress={() => setType('credit')}
              >
                <Ionicons
                  name="card-outline"
                  size={20}
                  color={
                    type === 'credit'
                      ? theme.colors.primary
                      : theme.colors.outline
                  }
                />
                <Text
                  style={[
                    styles.typeText,
                    type === 'credit' && {
                      color: theme.colors.primary,
                      fontWeight: '800',
                    },
                  ]}
                >
                  {t('credit')}
                </Text>
              </TouchableOpacity>
            </View>
          </View>

          <View style={styles.fieldContainer}>
            <Text style={[styles.fieldLabel, { color: theme.colors.outline }]}>
              {isEditing
                ? t('currentBalanceLabel' as any) || 'CURRENT BALANCE'
                : t('initialBalance' as any) || 'STARTING BALANCE'}
            </Text>
            <TextInput
              value={displayBalance}
              onChangeText={handleBalanceChange}
              mode="outlined"
              keyboardType="numeric"
              style={styles.inputField}
              outlineColor={theme.colors.outlineVariant}
              activeOutlineColor={theme.colors.primary}
              textColor={theme.colors.onSurface}
              placeholder="0"
              placeholderTextColor={theme.colors.outline}
              left={<TextInput.Affix text={`${currency} `} />}
            />
          </View>

          <View style={styles.fieldContainer}>
            <Text style={[styles.fieldLabel, { color: theme.colors.outline }]}>
              {t('color')}
            </Text>
            <View style={styles.colorPaletteRow}>
              {COLORS.map((c) => {
                const isActiveColor = color === c;
                return (
                  <TouchableOpacity
                    key={c}
                    activeOpacity={0.8}
                    style={[
                      styles.colorCircle,
                      {
                        backgroundColor: c,
                        borderColor: isActiveColor
                          ? theme.colors.primary
                          : theme.colors.outlineVariant,
                        borderWidth: isActiveColor ? 3.5 : 1,
                      },
                    ]}
                    onPress={() => setColor(c)}
                  >
                    {isActiveColor && (
                      <Ionicons
                        name="checkmark"
                        size={18}
                        color={getContrastTextColor(c)}
                      />
                    )}
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        </View>

        <Button
          mode="contained"
          onPress={handleSave}
          disabled={!isNameValid || isSubmitting}
          loading={isSubmitting}
          textColor={saveButtonTextColor}
          style={[
            styles.saveBtn,
            {
              backgroundColor: isNameValid
                ? color
                : theme.colors.outlineVariant,
            },
          ]}
          contentStyle={styles.btnContent}
          labelStyle={[styles.btnLabel, { color: saveButtonTextColor }]}
        >
          {isEditing ? t('updateAccount') : t('saveAccount')}
        </Button>
      </ScrollView>

      <BannerAdComponent />

      <BottomSheet
        visible={menuOpen}
        onClose={() => setMenuOpen(false)}
        title={t('accountOptions')}
      >
        <View style={styles.menuContainer}>
          <TouchableOpacity
            style={styles.menuItem}
            onPress={() => {
              setMenuOpen(false);
              handleArchiveToggle();
            }}
            accessibilityRole="button"
            accessibilityLabel={
              editingAccount?.isArchived ? t('unarchive') : t('archive')
            }
          >
            <Ionicons
              name={
                editingAccount?.isArchived
                  ? 'arrow-undo-outline'
                  : 'archive-outline'
              }
              size={22}
              color={theme.colors.onSurface}
              style={{ marginRight: 16 }}
            />
            <Text
              style={[styles.menuItemText, { color: theme.colors.onSurface }]}
            >
              {editingAccount?.isArchived ? t('unarchive') : t('archive')}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.menuItem}
            onPress={() => {
              setMenuOpen(false);
              handleDelete();
            }}
            accessibilityRole="button"
            accessibilityLabel={t('delete') || 'Delete account'}
          >
            <Ionicons
              name="trash-outline"
              size={22}
              color={theme.colors.error}
              style={{ marginRight: 16 }}
            />
            <Text style={[styles.menuItemText, { color: theme.colors.error }]}>
              {t('delete')}
            </Text>
          </TouchableOpacity>
        </View>
      </BottomSheet>
    </KeyboardAvoidingView>
  );
};

const defaultStyles = (theme: AppTheme) =>
  StyleSheet.create({
    container: {
      flex: 1,
    },
    headerBar: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 12,
      paddingBottom: 16,
      borderBottomWidth: 1,
      borderBottomColor: theme.colors.outlineVariant,
    },
    backBtn: {
      width: 40,
      height: 40,
      borderRadius: 12,
      justifyContent: 'center',
      alignItems: 'center',
    },
    headerTitle: {
      fontSize: 17,
      fontWeight: '800',
      letterSpacing: -0.2,
    },
    content: {
      padding: 16,
    },
    formSection: {
      gap: 20,
      marginBottom: 28,
    },
    fieldContainer: {
      gap: 8,
    },
    fieldLabel: {
      fontSize: 10,
      fontWeight: '900',
      letterSpacing: 1.5,
      paddingLeft: 4,
    },
    inputField: {
      fontSize: 15,
      fontWeight: '700',
      backgroundColor: 'transparent',
    },
    typeSelectorRow: {
      flexDirection: 'row',
      gap: 10,
    },
    typeCard: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: 12,
      borderRadius: 14,
      borderWidth: 1.5,
      gap: 8,
    },
    typeCardActive: {
      borderWidth: 2.2,
    },
    typeText: {
      fontSize: 13,
      fontWeight: '600',
    },
    colorPaletteRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 10,
      paddingTop: 4,
    },
    colorCircle: {
      width: 42,
      height: 42,
      borderRadius: 21,
      justifyContent: 'center',
      alignItems: 'center',
    },
    saveBtn: {
      borderRadius: 16,
      marginTop: 8,
    },
    btnContent: {
      height: 52,
    },
    btnLabel: {
      fontSize: 15,
      fontWeight: '800',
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
    menuItemText: {
      fontSize: 16,
      fontWeight: '600',
    },
  });
