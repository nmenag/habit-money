import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Button, Divider, Switch, Text, useTheme } from 'react-native-paper';
import { BottomSheet } from '../../../shared/components/BottomSheet';
import { useTranslation } from '../../../store/useStore';
import { AppTheme, featureColors, radius, spacing } from '../../../theme/theme';
import { fontScale } from '../../../utils/responsive';
import { BackupService } from '../backup.service';
import {
  BackupErrorCode,
  BackupFrequencyHours,
  BackupServiceState,
  DriveBackupFile,
} from '../types';

const addAlpha = (color: string, opacity: number): string => {
  if (color && color.startsWith('#')) {
    const hex = color.replace('#', '');
    const alpha = Math.round(opacity * 255)
      .toString(16)
      .padStart(2, '0');
    return `#${hex}${alpha}`;
  }
  return color;
};

const formatDateTime = (iso: string | null, language: string): string => {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(language === 'es' ? 'es-ES' : 'en-US', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
};

export const CloudBackupSection: React.FC = () => {
  const theme = useTheme<AppTheme>();
  const { t, language } = useTranslation();

  const [state, setState] = useState<BackupServiceState | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [frequencySheetVisible, setFrequencySheetVisible] = useState(false);
  const [passphraseSheetVisible, setPassphraseSheetVisible] = useState(false);
  const [passphraseInput, setPassphraseInput] = useState('');
  const [restoreSheetVisible, setRestoreSheetVisible] = useState(false);
  const [loadingBackups, setLoadingBackups] = useState(false);
  const [remoteBackups, setRemoteBackups] = useState<DriveBackupFile[]>([]);
  const [pendingRestoreFile, setPendingRestoreFile] =
    useState<DriveBackupFile | null>(null);
  const [restorePassphraseSheetVisible, setRestorePassphraseSheetVisible] =
    useState(false);
  const [restorePassphraseInput, setRestorePassphraseInput] = useState('');

  useEffect(() => {
    let mounted = true;
    BackupService.getState().then((initialState) => {
      if (mounted) {
        setState(initialState);
      }
    });
    const unsubscribe = BackupService.subscribe((nextState) => {
      if (mounted) {
        setState(nextState);
      }
    });
    return () => {
      mounted = false;
      unsubscribe();
    };
  }, []);

  const getErrorMessage = useCallback(
    (code?: BackupErrorCode | null, fallback?: string | null): string => {
      switch (code) {
        case 'OFFLINE':
          return t('backupErrorOffline');
        case 'AUTH_REQUIRED':
        case 'TOKEN_REVOKED':
          return t('backupErrorAuth');
        case 'QUOTA_EXCEEDED':
          return t('backupErrorQuota');
        case 'RATE_LIMITED':
          return t('backupErrorRateLimit');
        case 'CONFIG_MISSING':
          return t('backupErrorConfig');
        case 'CHECKSUM_MISMATCH':
          return t('backupErrorChecksum');
        case 'DECRYPTION_FAILED':
          return t('backupErrorDecrypt');
        default:
          return fallback || t('backupErrorGeneric');
      }
    },
    [t],
  );

  const handleConnect = useCallback(async () => {
    setConnecting(true);
    try {
      const result = await BackupService.connectGoogleDrive();
      if (result.status === 'success') {
        Haptics.notificationAsync(
          Haptics.NotificationFeedbackType.Success,
        ).catch(() => {});
      } else if (
        result.status === 'failed' &&
        result.errorCode !== 'AUTH_CANCELLED'
      ) {
        Alert.alert(
          t('error'),
          getErrorMessage(result.errorCode, result.errorMessage),
        );
      }
    } catch (error) {
      const errCode = (error as { code?: BackupErrorCode })?.code;
      if (errCode !== 'AUTH_CANCELLED') {
        Alert.alert(
          t('error'),
          getErrorMessage(
            errCode,
            error instanceof Error ? error.message : null,
          ),
        );
      }
    } finally {
      setConnecting(false);
    }
  }, [getErrorMessage, t]);

  const handleDisconnect = useCallback(() => {
    Alert.alert(
      t('googleDriveDisconnectConfirmTitle'),
      t('googleDriveDisconnectConfirmDesc'),
      [
        { text: t('cancel'), style: 'cancel' },
        {
          text: t('googleDriveDisconnect'),
          style: 'destructive',
          onPress: async () => {
            await BackupService.disconnectGoogleDrive();
          },
        },
      ],
    );
  }, [t]);

  const handleManualBackup = useCallback(async () => {
    const result = await BackupService.runManualBackup();
    if (result.status === 'success') {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
        () => {},
      );
      Alert.alert(t('success'), t('backupSuccessMsg'));
    } else if (result.status === 'failed') {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(
        () => {},
      );
      Alert.alert(
        t('error'),
        getErrorMessage(result.errorCode, result.errorMessage),
      );
    }
  }, [getErrorMessage, t]);

  const handleOpenRestore = useCallback(async () => {
    setRestoreSheetVisible(true);
    setLoadingBackups(true);
    try {
      const files = await BackupService.listRemoteBackups();
      setRemoteBackups(files);
    } catch (error) {
      setRestoreSheetVisible(false);
      const errCode = (error as { code?: BackupErrorCode })?.code;
      Alert.alert(
        t('error'),
        getErrorMessage(errCode, error instanceof Error ? error.message : null),
      );
    } finally {
      setLoadingBackups(false);
    }
  }, [getErrorMessage, t]);

  const executeRestore = useCallback(
    async (file: DriveBackupFile, passphrase?: string | null) => {
      const result = await BackupService.restoreFromGoogleDrive(
        file.id,
        passphrase,
      );
      if (result.status === 'success') {
        Haptics.notificationAsync(
          Haptics.NotificationFeedbackType.Success,
        ).catch(() => {});
        Alert.alert(t('success'), t('restoreSuccess'));
      } else if (result.status === 'failed') {
        if (result.errorCode === 'PASSPHRASE_REQUIRED') {
          setPendingRestoreFile(file);
          setRestorePassphraseInput('');
          setRestorePassphraseSheetVisible(true);
          return;
        }
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(
          () => {},
        );
        Alert.alert(
          t('error'),
          getErrorMessage(result.errorCode, result.errorMessage),
        );
      }
    },
    [getErrorMessage, t],
  );

  const confirmAndRestoreFile = useCallback(
    (file: DriveBackupFile) => {
      setRestoreSheetVisible(false);
      const formattedDate = formatDateTime(file.createdTime, language);
      Alert.alert(
        t('restoreDriveConfirmTitle'),
        t('restoreDriveConfirmDesc', { date: formattedDate }),
        [
          { text: t('cancel'), style: 'cancel' },
          {
            text: t('restoreAction'),
            style: 'destructive',
            onPress: () => {
              void executeRestore(file);
            },
          },
        ],
      );
    },
    [executeRestore, language, t],
  );

  const frequencyLabel = (hours: BackupFrequencyHours): string => {
    if (hours === 12) return t('backupFrequency12h');
    if (hours === 168) return t('backupFrequencyWeekly');
    return t('backupFrequency24h');
  };

  if (!state) return null;

  const { connection, settings, activeOperation } = state;
  const isBusy = activeOperation !== 'idle' || connecting;
  const styles = createStyles(theme);

  const statusText = (() => {
    if (activeOperation === 'backing_up') return t('backupStatusSyncing');
    if (activeOperation === 'restoring') return t('backupStatusRestoring');
    if (settings.lastBackupErrorCode) {
      return getErrorMessage(
        settings.lastBackupErrorCode,
        settings.lastBackupError,
      );
    }
    if (settings.pendingChanges) return t('backupStatusPending');
    if (settings.lastSuccessfulBackupAt) return t('backupStatusUpToDate');
    return t('lastBackupNever');
  })();

  const statusColor = settings.lastBackupErrorCode
    ? theme.colors.error
    : settings.pendingChanges
      ? theme.colors.warning
      : theme.colors.income;

  return (
    <View style={styles.section}>
      <Text
        style={[styles.sectionTitle, { color: theme.colors.onSurfaceVariant }]}
      >
        {t('cloudBackupSectionTitle')}
      </Text>
      <View style={styles.card}>
        <TouchableOpacity
          activeOpacity={0.7}
          style={styles.rowItem}
          disabled={isBusy}
          onPress={connection.isConnected ? handleDisconnect : handleConnect}
          accessibilityRole="button"
          accessibilityLabel={
            connection.isConnected
              ? t('googleDriveDisconnect')
              : t('googleDriveConnect')
          }
        >
          <View
            style={[
              styles.iconBox,
              {
                backgroundColor: addAlpha(featureColors.backup, 0.07),
                borderColor: addAlpha(featureColors.backup, 0.17),
              },
            ]}
          >
            <Ionicons
              name="logo-google"
              size={20}
              color={featureColors.backup}
            />
          </View>
          <View style={styles.rowText}>
            <Text style={[styles.rowTitle, { color: theme.colors.onSurface }]}>
              {connection.isConnected
                ? connection.account?.email || t('googleDrive')
                : t('googleDriveConnect')}
            </Text>
            <Text
              style={[styles.rowSub, { color: theme.colors.onSurfaceVariant }]}
            >
              {connection.isConnected
                ? t('googleDriveConnected')
                : t('googleDriveConnectDesc')}
            </Text>
          </View>
          {connecting ? (
            <ActivityIndicator size="small" color={theme.colors.primary} />
          ) : (
            <View
              style={[
                styles.badge,
                {
                  backgroundColor: connection.isConnected
                    ? theme.colors.incomeContainer
                    : theme.colors.outlineVariant,
                },
              ]}
            >
              <Text
                style={[
                  styles.badgeText,
                  {
                    color: connection.isConnected
                      ? theme.colors.income
                      : theme.colors.onSurfaceVariant,
                  },
                ]}
              >
                {connection.isConnected
                  ? t('googleDriveDisconnect')
                  : t('googleDriveNotConnected')}
              </Text>
            </View>
          )}
        </TouchableOpacity>

        {connection.isConnected && (
          <>
            <Divider style={styles.divider} />

            <View style={styles.rowItem}>
              <View
                style={[
                  styles.iconBox,
                  {
                    backgroundColor: addAlpha(theme.colors.primary, 0.07),
                    borderColor: addAlpha(theme.colors.primary, 0.17),
                  },
                ]}
              >
                <Ionicons
                  name="cloud-upload-outline"
                  size={20}
                  color={theme.colors.primary}
                />
              </View>
              <View style={styles.rowText}>
                <Text
                  style={[styles.rowTitle, { color: theme.colors.onSurface }]}
                >
                  {t('autoBackup')}
                </Text>
                <Text
                  style={[
                    styles.rowSub,
                    { color: theme.colors.onSurfaceVariant },
                  ]}
                >
                  {t('autoBackupDesc')}
                </Text>
              </View>
              <Switch
                value={settings.autoBackupEnabled}
                disabled={isBusy}
                onValueChange={(val) => {
                  void BackupService.setAutoBackupEnabled(val);
                }}
                color={theme.colors.primary}
              />
            </View>

            <Divider style={styles.divider} />

            <TouchableOpacity
              activeOpacity={0.7}
              style={styles.rowItem}
              disabled={isBusy}
              onPress={() => setFrequencySheetVisible(true)}
              accessibilityRole="button"
            >
              <View
                style={[
                  styles.iconBox,
                  {
                    backgroundColor: addAlpha(featureColors.analytics, 0.07),
                    borderColor: addAlpha(featureColors.analytics, 0.17),
                  },
                ]}
              >
                <Ionicons
                  name="time-outline"
                  size={20}
                  color={featureColors.analytics}
                />
              </View>
              <View style={styles.rowText}>
                <Text
                  style={[styles.rowTitle, { color: theme.colors.onSurface }]}
                >
                  {t('backupFrequency')}
                </Text>
                <Text
                  style={[
                    styles.rowSub,
                    { color: theme.colors.onSurfaceVariant },
                  ]}
                >
                  {frequencyLabel(settings.frequencyHours)}
                </Text>
              </View>
              <Ionicons
                name="chevron-down"
                size={16}
                color={theme.colors.onSurfaceVariant}
              />
            </TouchableOpacity>

            <Divider style={styles.divider} />

            <TouchableOpacity
              activeOpacity={0.7}
              style={styles.rowItem}
              disabled={isBusy}
              onPress={() => {
                setPassphraseInput('');
                setPassphraseSheetVisible(true);
              }}
              accessibilityRole="button"
            >
              <View
                style={[
                  styles.iconBox,
                  {
                    backgroundColor: addAlpha(featureColors.goals, 0.07),
                    borderColor: addAlpha(featureColors.goals, 0.17),
                  },
                ]}
              >
                <Ionicons
                  name="key-outline"
                  size={20}
                  color={featureColors.goals}
                />
              </View>
              <View style={styles.rowText}>
                <Text
                  style={[styles.rowTitle, { color: theme.colors.onSurface }]}
                >
                  {t('backupEncryption')}
                </Text>
                <Text
                  style={[
                    styles.rowSub,
                    { color: theme.colors.onSurfaceVariant },
                  ]}
                >
                  {settings.encryptionEnabled
                    ? t('backupEncryptionEnabled')
                    : t('backupEncryptionDisabled')}
                </Text>
              </View>
              <Ionicons
                name="chevron-forward"
                size={16}
                color={theme.colors.onSurfaceVariant}
              />
            </TouchableOpacity>

            <Divider style={styles.divider} />

            <View style={styles.rowItem}>
              <View
                style={[
                  styles.iconBox,
                  {
                    backgroundColor: addAlpha(statusColor, 0.08),
                    borderColor: addAlpha(statusColor, 0.2),
                  },
                ]}
              >
                {activeOperation !== 'idle' ? (
                  <ActivityIndicator size="small" color={statusColor} />
                ) : (
                  <Ionicons
                    name={
                      settings.lastBackupErrorCode
                        ? 'alert-circle-outline'
                        : 'checkmark-circle-outline'
                    }
                    size={20}
                    color={statusColor}
                  />
                )}
              </View>
              <View style={styles.rowText}>
                <Text
                  style={[styles.rowTitle, { color: theme.colors.onSurface }]}
                >
                  {t('lastBackupLabel')}:{' '}
                  {settings.lastSuccessfulBackupAt
                    ? formatDateTime(settings.lastSuccessfulBackupAt, language)
                    : t('lastBackupNever')}
                </Text>
                <Text style={[styles.rowSub, { color: statusColor }]}>
                  {statusText}
                </Text>
              </View>
            </View>

            <Divider style={styles.divider} />

            <TouchableOpacity
              activeOpacity={0.7}
              style={styles.rowItem}
              disabled={isBusy}
              onPress={handleManualBackup}
              accessibilityRole="button"
              accessibilityLabel={t('backupNow')}
            >
              <View
                style={[
                  styles.iconBox,
                  {
                    backgroundColor: addAlpha(featureColors.backup, 0.07),
                    borderColor: addAlpha(featureColors.backup, 0.17),
                  },
                ]}
              >
                <Ionicons
                  name="sync-outline"
                  size={20}
                  color={featureColors.backup}
                />
              </View>
              <View style={styles.rowText}>
                <Text
                  style={[styles.rowTitle, { color: theme.colors.onSurface }]}
                >
                  {t('backupNow')}
                </Text>
              </View>
              <Ionicons
                name="chevron-forward"
                size={16}
                color={theme.colors.onSurfaceVariant}
              />
            </TouchableOpacity>

            <Divider style={styles.divider} />

            <TouchableOpacity
              activeOpacity={0.7}
              style={styles.rowItem}
              disabled={isBusy}
              onPress={handleOpenRestore}
              accessibilityRole="button"
              accessibilityLabel={t('restoreFromDrive')}
            >
              <View
                style={[
                  styles.iconBox,
                  {
                    backgroundColor: addAlpha(featureColors.restore, 0.07),
                    borderColor: addAlpha(featureColors.restore, 0.17),
                  },
                ]}
              >
                <Ionicons
                  name="cloud-download-outline"
                  size={20}
                  color={featureColors.restore}
                />
              </View>
              <View style={styles.rowText}>
                <Text
                  style={[styles.rowTitle, { color: theme.colors.onSurface }]}
                >
                  {t('restoreFromDrive')}
                </Text>
                <Text
                  style={[
                    styles.rowSub,
                    { color: theme.colors.onSurfaceVariant },
                  ]}
                >
                  {t('restoreFromDriveDesc')}
                </Text>
              </View>
              <Ionicons
                name="chevron-forward"
                size={16}
                color={theme.colors.onSurfaceVariant}
              />
            </TouchableOpacity>
          </>
        )}
      </View>

      <BottomSheet
        visible={frequencySheetVisible}
        onClose={() => setFrequencySheetVisible(false)}
        title={t('backupFrequency')}
      >
        {([12, 24, 168] as BackupFrequencyHours[]).map((hours) => {
          const selected = settings.frequencyHours === hours;
          return (
            <TouchableOpacity
              key={hours}
              activeOpacity={0.7}
              onPress={() => {
                void BackupService.setBackupFrequency(hours);
                setFrequencySheetVisible(false);
              }}
              style={[
                styles.sheetItem,
                {
                  borderColor: selected
                    ? theme.colors.primary
                    : theme.colors.outlineVariant,
                  backgroundColor: selected
                    ? addAlpha(theme.colors.primary, 0.08)
                    : 'transparent',
                },
              ]}
            >
              <Text
                style={[
                  styles.sheetItemText,
                  { color: theme.colors.onSurface },
                ]}
              >
                {frequencyLabel(hours)}
              </Text>
              {selected && (
                <Ionicons
                  name="checkmark"
                  size={18}
                  color={theme.colors.primary}
                />
              )}
            </TouchableOpacity>
          );
        })}
      </BottomSheet>

      <BottomSheet
        visible={passphraseSheetVisible}
        onClose={() => setPassphraseSheetVisible(false)}
        title={t('backupEncryption')}
      >
        <Text
          style={[styles.sheetDesc, { color: theme.colors.onSurfaceVariant }]}
        >
          {t('backupEncryptionDesc')}
        </Text>
        <TextInput
          value={passphraseInput}
          onChangeText={setPassphraseInput}
          placeholder={t('backupPassphrasePlaceholder')}
          placeholderTextColor={theme.colors.onSurfaceVariant}
          secureTextEntry
          style={[
            styles.textInput,
            {
              color: theme.colors.onSurface,
              borderColor: theme.colors.outlineVariant,
              backgroundColor: theme.colors.background,
            },
          ]}
        />
        <Button
          mode="contained"
          disabled={passphraseInput.trim().length < 4}
          onPress={async () => {
            await BackupService.setEncryptionPassphrase(passphraseInput);
            setPassphraseSheetVisible(false);
          }}
          style={styles.sheetButton}
        >
          {t('backupPassphraseSave')}
        </Button>
        {settings.encryptionEnabled && (
          <Button
            mode="outlined"
            onPress={async () => {
              await BackupService.setEncryptionPassphrase(null);
              setPassphraseSheetVisible(false);
            }}
            style={styles.sheetButton}
          >
            {t('backupPassphraseClear')}
          </Button>
        )}
      </BottomSheet>

      <BottomSheet
        visible={restoreSheetVisible}
        onClose={() => setRestoreSheetVisible(false)}
        title={t('restoreFromDrive')}
      >
        {loadingBackups ? (
          <View style={styles.centeredBox}>
            <ActivityIndicator size="small" color={theme.colors.primary} />
            <Text
              style={[
                styles.sheetDesc,
                { color: theme.colors.onSurfaceVariant, marginTop: spacing.sm },
              ]}
            >
              {t('loadingBackups')}
            </Text>
          </View>
        ) : remoteBackups.length === 0 ? (
          <Text
            style={[styles.sheetDesc, { color: theme.colors.onSurfaceVariant }]}
          >
            {t('restoreDriveEmpty')}
          </Text>
        ) : (
          remoteBackups.map((file, index) => (
            <TouchableOpacity
              key={file.id}
              activeOpacity={0.7}
              onPress={() => confirmAndRestoreFile(file)}
              style={[
                styles.sheetItem,
                { borderColor: theme.colors.outlineVariant },
              ]}
            >
              <View style={styles.rowText}>
                <Text
                  style={[
                    styles.sheetItemText,
                    { color: theme.colors.onSurface },
                  ]}
                >
                  {formatDateTime(file.createdTime, language)}
                </Text>
                <View style={styles.badgeRow}>
                  <View
                    style={[
                      styles.smallBadge,
                      {
                        backgroundColor:
                          index === 0
                            ? theme.colors.incomeContainer
                            : theme.colors.outlineVariant,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.badgeText,
                        {
                          color:
                            index === 0
                              ? theme.colors.income
                              : theme.colors.onSurfaceVariant,
                        },
                      ]}
                    >
                      {index === 0
                        ? t('restoreDriveLatestBadge')
                        : t('restoreDrivePreviousBadge')}
                    </Text>
                  </View>
                  {file.encrypted && (
                    <View
                      style={[
                        styles.smallBadge,
                        { backgroundColor: theme.colors.warningContainer },
                      ]}
                    >
                      <Text
                        style={[
                          styles.badgeText,
                          { color: theme.colors.warning },
                        ]}
                      >
                        {t('restoreDriveEncryptedBadge')}
                      </Text>
                    </View>
                  )}
                </View>
              </View>
              <Ionicons
                name="chevron-forward"
                size={16}
                color={theme.colors.onSurfaceVariant}
              />
            </TouchableOpacity>
          ))
        )}
      </BottomSheet>

      <BottomSheet
        visible={restorePassphraseSheetVisible}
        onClose={() => setRestorePassphraseSheetVisible(false)}
        title={t('backupPassphraseRequiredTitle')}
      >
        <Text
          style={[styles.sheetDesc, { color: theme.colors.onSurfaceVariant }]}
        >
          {t('backupPassphraseRequiredDesc')}
        </Text>
        <TextInput
          value={restorePassphraseInput}
          onChangeText={setRestorePassphraseInput}
          placeholder={t('backupPassphrasePlaceholder')}
          placeholderTextColor={theme.colors.onSurfaceVariant}
          secureTextEntry
          style={[
            styles.textInput,
            {
              color: theme.colors.onSurface,
              borderColor: theme.colors.outlineVariant,
              backgroundColor: theme.colors.background,
            },
          ]}
        />
        <Button
          mode="contained"
          disabled={restorePassphraseInput.trim().length === 0}
          onPress={async () => {
            const target = pendingRestoreFile;
            setRestorePassphraseSheetVisible(false);
            if (target) {
              await executeRestore(target, restorePassphraseInput);
            }
          }}
          style={styles.sheetButton}
        >
          {t('restoreAction')}
        </Button>
      </BottomSheet>
    </View>
  );
};

const createStyles = (theme: AppTheme) =>
  StyleSheet.create({
    section: {
      marginBottom: spacing.xl,
    },
    sectionTitle: {
      ...theme.fonts.labelMedium,
      textTransform: 'uppercase',
      letterSpacing: 1,
      marginBottom: spacing.sm,
      marginLeft: spacing.xs,
    },
    card: {
      borderRadius: radius.xl,
      backgroundColor: theme.colors.elevation.level1,
      overflow: 'hidden',
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: theme.dark ? 0.2 : 0.02,
      shadowRadius: 8,
      elevation: 1,
    },
    rowItem: {
      flexDirection: 'row',
      alignItems: 'center',
      minHeight: 56,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm + 4,
    },
    iconBox: {
      width: 44,
      height: 44,
      borderRadius: radius.lg,
      borderWidth: 1,
      justifyContent: 'center',
      alignItems: 'center',
      marginRight: spacing.md,
    },
    rowText: {
      flex: 1,
      justifyContent: 'center',
    },
    rowTitle: {
      ...theme.fonts.titleMedium,
      fontSize: fontScale(14),
    },
    rowSub: {
      ...theme.fonts.bodySmall,
      fontSize: fontScale(11),
      marginTop: spacing.xs,
    },
    badge: {
      borderRadius: radius.full,
      paddingHorizontal: spacing.sm,
      paddingVertical: spacing.xs,
    },
    smallBadge: {
      borderRadius: radius.full,
      paddingHorizontal: spacing.sm,
      paddingVertical: 2,
    },
    badgeRow: {
      flexDirection: 'row',
      gap: spacing.xs,
      marginTop: spacing.xs,
    },
    badgeText: {
      ...theme.fonts.labelMedium,
      fontSize: fontScale(11),
    },
    divider: {
      backgroundColor: theme.colors.outlineVariant,
      marginLeft: 44 + spacing.md + spacing.md,
    },
    sheetItem: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingVertical: spacing.md,
      paddingHorizontal: spacing.md,
      borderRadius: radius.xl,
      borderWidth: 1,
      marginBottom: spacing.sm,
      minHeight: 48,
    },
    sheetItemText: {
      ...theme.fonts.titleSmall,
      fontSize: fontScale(14),
    },
    sheetDesc: {
      ...theme.fonts.bodyMedium,
      marginBottom: spacing.md,
    },
    textInput: {
      borderWidth: 1,
      borderRadius: radius.md,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm + 4,
      marginBottom: spacing.md,
      ...theme.fonts.bodyLarge,
    },
    sheetButton: {
      marginBottom: spacing.sm,
    },
    centeredBox: {
      alignItems: 'center',
      paddingVertical: spacing.lg,
    },
  });
