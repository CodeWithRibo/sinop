import { SymbolView } from 'expo-symbols';
import Slider from '@react-native-community/slider';
import { LinearGradient } from 'expo-linear-gradient';
import * as ImagePicker from 'expo-image-picker';
import { useMemo, useState } from 'react';
import { useSQLiteContext } from 'expo-sqlite';
import {
  Image,
  Modal,
  Pressable,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppButton } from '@/components/app-button';
import { AccountPreviewCard } from '@/components/account-preview-card';
import { useDesignSystem } from '@/components/design-system-provider';
import { SegmentedControl } from '@/components/segmented-control';
import { useToast } from '@/components/toast-provider';
import { accountIconOptions, getAccountIconImageUri } from '@/constants/account-icons';
import { accountTemplateLogos } from '@/constants/account-template-logos';
import { persistAccountIcon } from '@/utils/account-icon-storage';
import {
  createAccount,
  createAccountFromTemplate,
  updateAccount,
  useAccountTemplates,
  type AccountIcon,
  type AccountSummary,
  type AccountTemplate,
  type AccountTemplateGroup,
  type AccountType,
} from '@/db';

const accountTypes = [
  { label: 'Cash', value: 'Cash' },
  { label: 'E-Wallet', value: 'E-Wallet' },
  { label: 'Savings', value: 'Savings' },
  { label: 'Bank', value: 'Bank' },
] as const;

const iconOptions = accountIconOptions;

const colorPalette = [
  '#4C8060', '#F59E0B', '#EF4444', '#6366F1', '#EC4899',
  '#0EA5E9', '#8B5CF6', '#F97316', '#06B6D4', '#A855F7',
  '#E11D48', '#64748B', '#D97706', '#3B82F6', '#7C3AED',
  '#14B8A6', '#F43F5E',
];

const templateGroups: AccountTemplateGroup[] = [
  'Digital banks & wallets',
  'Traditional banks',
  'Cash',
];

function foregroundFor(background: string): string {
  const hex = background.replace('#', '');
  const channels = [0, 2, 4].map((offset) => parseInt(hex.slice(offset, offset + 2), 16) / 255);
  const luminance = channels
    .map((channel) => (channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4))
    .reduce((sum, channel, index) => sum + channel * [0.2126, 0.7152, 0.0722][index], 0);
  return luminance > 0.42 ? '#17251B' : '#FFFFFF';
}

function colorFromHsb(hue: number, saturation: number, brightness: number): string {
  const chroma = brightness * saturation;
  const hueSection = hue / 60;
  const secondary = chroma * (1 - Math.abs((hueSection % 2) - 1));
  const match = brightness - chroma;
  const channels =
    hueSection < 1 ? [chroma, secondary, 0] :
      hueSection < 2 ? [secondary, chroma, 0] :
        hueSection < 3 ? [0, chroma, secondary] :
          hueSection < 4 ? [0, secondary, chroma] :
            hueSection < 5 ? [secondary, 0, chroma] : [chroma, 0, secondary];
  return `#${channels.map((channel) =>
    Math.round((channel + match) * 255).toString(16).padStart(2, '0')
  ).join('').toUpperCase()}`;
}

function hsbFromColor(color: string): [number, number, number] {
  const hex = color.replace('#', '');
  const red = parseInt(hex.slice(0, 2), 16) / 255;
  const green = parseInt(hex.slice(2, 4), 16) / 255;
  const blue = parseInt(hex.slice(4, 6), 16) / 255;
  const max = Math.max(red, green, blue);
  const min = Math.min(red, green, blue);
  const delta = max - min;
  let hue = 0;
  if (delta !== 0) {
    if (max === red) hue = 60 * (((green - blue) / delta) % 6);
    else if (max === green) hue = 60 * ((blue - red) / delta + 2);
    else hue = 60 * ((red - green) / delta + 4);
  }
  if (hue < 0) hue += 360;
  return [hue, max === 0 ? 0 : delta / max, max];
}

function formatOpeningBalanceInput(value: string): string {
  const isNegative = value.trimStart().startsWith('-');
  const sanitized = value.replace(/[^\d.]/g, '');
  const decimalIndex = sanitized.indexOf('.');
  const integerPart = (decimalIndex === -1 ? sanitized : sanitized.slice(0, decimalIndex))
    .replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const sign = isNegative ? '-' : '';
  if (decimalIndex === -1) return `${sign}${integerPart}`;
  const fraction = sanitized.slice(decimalIndex + 1).replace(/\./g, '').slice(0, 2);
  return `${sign}${integerPart || '0'}.${fraction}`;
}

function templateInitials(name: string): string {
  const words = name.trim().split(/\s+/);
  return words.length === 1 ? words[0].slice(0, 2).toUpperCase() : words.map((word) => word[0]).join('').slice(0, 3).toUpperCase();
}

function TemplateLogo({
  template,
  size = 52,
  backgroundColor,
}: {
  template: AccountTemplate;
  size?: number;
  backgroundColor: string;
}) {
  const image = accountTemplateLogos[template.id];
  return (
    <View
      accessibilityLabel={`${template.name} logo placeholder`}
      style={[
        styles.templateLogo,
        { width: size, height: size, backgroundColor },
      ]}>
      {image ? (
        <Image source={image} resizeMode="contain" style={styles.templateLogoImage} />
      ) : (
        <Text
          adjustsFontSizeToFit
          numberOfLines={1}
          style={[styles.templateLogoText, { color: foregroundFor(backgroundColor) }]}>
          {templateInitials(template.name)}
        </Text>
      )}
    </View>
  );
}

export function AddAccountModal({ visible, onClose, account = null }: {
  visible: boolean;
  onClose: () => void;
  account?: AccountSummary | null;
}) {
  const db = useSQLiteContext();
  const { tokens } = useDesignSystem();
  const { showToast } = useToast();
  const templates = useAccountTemplates();
  const insets = useSafeAreaInsets();
  const [templateId, setTemplateId] = useState<string | null>(account?.templateId ?? null);
  const [styleMode, setStyleMode] = useState<'template' | 'custom'>('template');
  const [templateSearch, setTemplateSearch] = useState('');
  const [name, setName] = useState(account?.name ?? '');
  const [type, setType] = useState<AccountType>(account?.type ?? 'Cash');
  const [openingBalance, setOpeningBalance] = useState(
    account ? formatOpeningBalanceInput((account.balanceCents / 100).toFixed(2)) : ''
  );
  const [selectedColor, setSelectedColor] = useState(
    account?.bgColor ?? colorPalette[0]
  );
  const [customColor, setCustomColor] = useState(account?.bgColor ?? colorPalette[0]);
  const [colorPickerVisible, setColorPickerVisible] = useState(false);
  const [pickerHsb, setPickerHsb] = useState<[number, number, number]>(() =>
    hsbFromColor(account?.bgColor ?? colorPalette[0])
  );
  const [pickerHex, setPickerHex] = useState(account?.bgColor ?? colorPalette[0]);
  const [icon, setIcon] = useState<AccountIcon>(account?.icon ?? 'account_balance_wallet');
  const [customIconSelected, setCustomIconSelected] = useState(false);
  const [styleExpanded, setStyleExpanded] = useState(!account);
  const [saving, setSaving] = useState(false);
  const [pickingIcon, setPickingIcon] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedTemplate = templates.data?.find((template) => template.id === templateId) ?? null;
  const filteredTemplates = useMemo(() => {
    const query = templateSearch.trim().toLocaleLowerCase();
    return (templates.data ?? []).filter((template) =>
      !query ||
      `${template.name} ${template.type} ${template.group}`.toLocaleLowerCase().includes(query)
    );
  }, [templateSearch, templates.data]);
  const amountValue = openingBalance.trim()
    ? Number(openingBalance.trim().replace(/,/g, ''))
    : 0;
  const openingBalanceCents = Math.round(amountValue * 100);
  const canSave =
    name.trim().length > 0 &&
    Number.isFinite(amountValue) &&
    (account !== null || amountValue >= 0) &&
    Number.isSafeInteger(openingBalanceCents) &&
    /^#[0-9A-Fa-f]{6}$/.test(customColor) &&
    !saving &&
    !pickingIcon;
  const usingTemplateStyle =
    !!selectedTemplate && styleMode === 'template' && !customIconSelected;
  const activeColor = usingTemplateStyle ? selectedTemplate.bgColor : selectedColor;
  const activeIcon = usingTemplateStyle
    ? selectedTemplate.icon
    : icon;
  const activeImageUri =
    usingTemplateStyle ? null : getAccountIconImageUri(icon);
  const activeIconOption = iconOptions.find((option) => option.value === activeIcon) ?? iconOptions[0];
  const previewAmount = new Intl.NumberFormat('en-PH', {
    style: 'currency',
    currency: 'PHP',
    minimumFractionDigits: 2,
  }).format(Number.isFinite(amountValue) ? amountValue : 0);

  const close = () => {
    if (!saving) onClose();
  };

  const pickCustomIcon = async () => {
    setPickingIcon(true);
    setError(null);
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.85,
        base64: Platform.OS === 'web',
      });
      if (result.canceled) return;
      const asset = result.assets[0];
      if (!asset?.uri) throw new Error('The selected image could not be opened.');

      const iconUri = await persistAccountIcon(asset.uri, asset.base64, asset.mimeType);
      setIcon(`image:${iconUri}`);
      setCustomIconSelected(true);
    } catch (pickerError) {
      setError(pickerError instanceof Error ? pickerError.message : String(pickerError));
    } finally {
      setPickingIcon(false);
    }
  };

  const openColorPicker = () => {
    setPickerHex(customColor);
    setPickerHsb(hsbFromColor(customColor));
    setColorPickerVisible(true);
  };
  const applyPickerColor = () => {
    if (!/^#[0-9A-Fa-f]{6}$/.test(pickerHex)) return;
    setCustomColor(pickerHex.toUpperCase());
    setSelectedColor(pickerHex.toUpperCase());
    setCustomIconSelected(true);
    setColorPickerVisible(false);
  };
  const changePickerChannel = (channel: 0 | 1 | 2, value: number) => {
    const next = [...pickerHsb] as [number, number, number];
    next[channel] = value;
    setPickerHsb(next);
    setPickerHex(colorFromHsb(...next));
  };
  const channelGradient = (channel: 0 | 1 | 2) => {
    const [hue, saturation, brightness] = pickerHsb;
    if (channel === 0) {
      return Array.from({ length: 7 }, (_, index) =>
        colorFromHsb(index * 60, saturation, brightness)
      ) as [string, string, ...string[]];
    }
    if (channel === 1) {
      return [
        colorFromHsb(hue, 0, brightness),
        colorFromHsb(hue, 1, brightness),
      ] as [string, string, ...string[]];
    }
    return [
      colorFromHsb(hue, saturation, 0),
      colorFromHsb(hue, saturation, 1),
    ] as [string, string, ...string[]];
  };

  const selectTemplate = (template: AccountTemplate) => {
    setTemplateId(template.id);
    setStyleMode('template');
    setName(template.name);
    setType(template.type);
    setIcon(template.icon);
    setCustomIconSelected(false);
  };

  const save = async () => {
    if (!canSave) return;
    setSaving(true);
    setError(null);
    try {
      const keepTemplateStyle = usingTemplateStyle && !customIconSelected;
      const bgColor = keepTemplateStyle ? selectedTemplate.bgColor : customColor;
      const textColor =
        keepTemplateStyle
          ? selectedTemplate.textColor
          : foregroundFor(bgColor);
      if (account) {
        await updateAccount(db, account.id, {
          name: name.trim(),
          type,
          openingBalanceCents,
          bgColor: keepTemplateStyle ? selectedTemplate.bgColor : customColor,
          textColor: keepTemplateStyle
            ? selectedTemplate.textColor
            : foregroundFor(customColor),
          icon: keepTemplateStyle ? selectedTemplate.icon : icon,
          templateId: keepTemplateStyle ? account.templateId : null,
        });
      } else if (templateId) {
        await createAccountFromTemplate(db, templateId, {
          name: name.trim(),
          type,
          openingBalanceCents,
          bgColor,
          textColor,
          icon: styleMode === 'template' ? selectedTemplate?.icon ?? activeIcon : icon,
          accountTemplateId: keepTemplateStyle ? templateId : null,
        });
      } else {
        await createAccount(db, {
          name: name.trim(),
          type,
          openingBalanceCents,
          bgColor: customColor,
          textColor: foregroundFor(customColor),
          icon,
        });
      }
      showToast(account ? 'Account updated.' : 'Account added.');
      onClose();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : String(saveError));
      showToast('Could not save account.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      animationType="slide"
      onRequestClose={close}
      transparent
      visible={visible}
      statusBarTranslucent>
      <View style={styles.overlay}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close add account form"
          onPress={close}
          style={styles.backdrop}
        />
        <View
          style={[
            styles.sheet,
            {
              backgroundColor: tokens.bgCard,
              borderColor: tokens.border,
              paddingBottom: Math.max(insets.bottom, 20),
            },
          ]}>
          <View style={[styles.handle, { backgroundColor: tokens.border }]} />
          <View style={styles.headingRow}>
            <View>
              <Text style={[styles.eyebrow, { color: tokens.textMuted }]}>YOUR MONEY, ORGANIZED</Text>
              <Text style={[styles.heading, { color: tokens.textPrimary }]}>
                {account ? 'Edit account' : 'Add account'}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close"
              onPress={close}
              style={[styles.closeButton, { backgroundColor: tokens.bgElevated }]}>
              <Text style={[styles.closeText, { color: tokens.textMuted }]}>×</Text>
            </Pressable>
          </View>

          <ScrollView
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            style={styles.formScroll}
            contentContainerStyle={styles.formContent}>
            <AccountPreviewCard
              account={{ bgColor: activeColor }}
              accountName={name.trim() || 'Account preview'}
              balance={previewAmount}
              icon={
                usingTemplateStyle ? (
                  <TemplateLogo
                    template={selectedTemplate}
                    size={46}
                    backgroundColor="rgba(255,255,255,0.16)"
                  />
                ) : activeImageUri ? (
                  <Image source={{ uri: activeImageUri }} style={styles.customIconImage} />
                ) : (
                  <SymbolView
                    name={activeIconOption.symbol}
                    tintColor="#FFFFFF"
                    size={21}
                  />
                )
              }
            />

            <View style={[styles.formPanel, { backgroundColor: tokens.bgApp, borderColor: tokens.border }]}>
              <Text style={[styles.fieldLabel, { color: tokens.textMuted }]}>ACCOUNT TYPE</Text>
              <SegmentedControl options={accountTypes} value={type} onValueChange={setType} />

              <Text style={[styles.fieldLabel, { color: tokens.textMuted }]}>ACCOUNT NAME</Text>
              <TextInput
                accessibilityLabel="Account name"
                maxLength={32}
                onChangeText={setName}
                placeholder="e.g. BPI, GCash, Cash"
                placeholderTextColor={tokens.textMuted}
                style={[
                  styles.textInput,
                  { backgroundColor: tokens.bgElevated, borderColor: tokens.border, color: tokens.textPrimary },
                ]}
                value={name}
              />

              {!account ? (
                <>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ expanded: styleExpanded }}
                    onPress={() => setStyleExpanded((expanded) => !expanded)}
                    style={[styles.styleToggle, { backgroundColor: tokens.bgElevated, borderColor: tokens.border }]}>
                    <View
                      style={[
                        styles.styleIcon,
                        {
                          backgroundColor: usingTemplateStyle
                            ? tokens.bgApp
                            : `${activeColor}25`,
                        },
                      ]}>
                      {usingTemplateStyle ? (
                        <TemplateLogo
                          template={selectedTemplate}
                          size={46}
                          backgroundColor={tokens.bgApp}
                        />
                      ) : activeImageUri ? (
                        <Image source={{ uri: activeImageUri }} style={styles.customIconImage} />
                      ) : (
                        <SymbolView name={activeIconOption.symbol} tintColor={activeColor} size={20} />
                      )}
                    </View>
                    <View style={styles.styleCopy}>
                      <Text style={[styles.styleTitle, { color: tokens.textPrimary }]}>Account style</Text>
                      <Text style={[styles.styleDescription, { color: tokens.textMuted }]}>
                        {selectedTemplate && styleMode === 'template' ? `${selectedTemplate.name} template` : 'Icon and card color'}
                      </Text>
                    </View>
                    <Text style={[styles.editLabel, { color: tokens.accentPrimary }]}>
                      {styleExpanded ? 'Done' : 'Edit'}
                    </Text>
                    <SymbolView
                      name={{
                        ios: styleExpanded ? 'chevron.up' : 'chevron.down',
                        android: styleExpanded ? 'expand_less' : 'expand_more',
                        web: styleExpanded ? 'expand_less' : 'expand_more',
                      }}
                      tintColor={tokens.textMuted}
                      size={18}
                    />
                  </Pressable>

                  {styleExpanded ? (
                    <View style={[styles.customizer, { borderColor: tokens.border }]}>
                      <Text style={[styles.fieldLabel, { color: tokens.textMuted }]}>STYLE</Text>
                      <SegmentedControl
                        options={[
                          { label: 'Template', value: 'template' },
                          { label: 'Custom', value: 'custom' },
                        ]}
                        value={styleMode}
                        onValueChange={(value) => setStyleMode(value)}
                      />

                      {styleMode === 'template' ? (
                        <View style={styles.templateSection}>
                          <View style={styles.sectionHeading}>
                            <Text style={[styles.fieldLabel, { color: tokens.textMuted }]}>BANK OR WALLET</Text>
                            <Text style={[styles.countText, { color: tokens.textMuted }]}>
                              {filteredTemplates.length} templates available
                            </Text>
                          </View>
                          <View style={[styles.searchWrap, { backgroundColor: tokens.bgElevated, borderColor: tokens.border }]}>
                            <SymbolView
                              name={{ ios: 'magnifyingglass', android: 'search', web: 'search' }}
                              tintColor={tokens.textMuted}
                              size={18}
                            />
                            <TextInput
                              accessibilityLabel="Search bank and wallet templates"
                              onChangeText={setTemplateSearch}
                              placeholder="Name, type or group"
                              placeholderTextColor={tokens.textMuted}
                              style={[styles.searchInput, { color: tokens.textPrimary }]}
                              value={templateSearch}
                            />
                            {templateSearch ? (
                              <Pressable accessibilityRole="button" onPress={() => setTemplateSearch('')}>
                                <Text style={[styles.clearSearch, { color: tokens.textMuted }]}>×</Text>
                              </Pressable>
                            ) : null}
                          </View>
                          {templates.error ? (
                            <Text accessibilityRole="alert" style={[styles.error, { color: tokens.statusExpense }]}>
                              {templates.error.message}
                            </Text>
                          ) : templateGroups.map((group) => {
                            const groupTemplates = filteredTemplates.filter((item) => item.group === group);
                            if (!groupTemplates.length) return null;
                            return (
                              <View key={group} style={styles.templateGroup}>
                                <Text style={[styles.groupTitle, { color: tokens.textPrimary }]}>{group}</Text>
                                <View style={styles.templateGrid}>
                                  {groupTemplates.map((template) => {
                                    const selected = template.id === templateId;
                                    return (
                                      <Pressable
                                        key={template.id}
                                        accessibilityRole="button"
                                        accessibilityState={{ selected }}
                                        onPress={() => selectTemplate(template)}
                                        style={[
                                          styles.templateTile,
                                          {
                                            backgroundColor: tokens.bgElevated,
                                            borderColor: selected ? tokens.accentPrimary : tokens.border,
                                          },
                                        ]}>
                                        <TemplateLogo
                                          template={template}
                                          size={42}
                                          backgroundColor={tokens.bgApp}
                                        />
                                        <Text numberOfLines={2} style={[styles.templateName, { color: tokens.textPrimary }]}>
                                          {template.name}
                                        </Text>
                                        <Text numberOfLines={1} style={[styles.templateType, { color: tokens.textMuted }]}>
                                          {template.type}
                                        </Text>
                                      </Pressable>
                                    );
                                  })}
                                </View>
                              </View>
                            );
                          })}
                          {!templates.loading && !filteredTemplates.length ? (
                            <Text style={[styles.emptyCopy, { color: tokens.textMuted }]}>
                              No matching accounts. Switch to Custom to create your own.
                            </Text>
                          ) : null}
                        </View>
                      ) : (
                        <>
                          <Pressable
                            accessibilityRole="button"
                            disabled={pickingIcon}
                            onPress={() => void pickCustomIcon()}
                            style={[
                              styles.uploadIconButton,
                              { backgroundColor: tokens.bgElevated, borderColor: tokens.border },
                            ]}>
                            {icon.startsWith('image:') ? (
                              <Image
                                source={{ uri: icon.slice('image:'.length) }}
                                style={styles.uploadedIconPreview}
                              />
                            ) : (
                              <SymbolView
                                name={{ ios: 'photo', android: 'image', web: 'image' }}
                                tintColor={tokens.textMuted}
                                size={20}
                              />
                            )}
                            <Text style={[styles.uploadIconText, { color: tokens.textPrimary }]}>
                              {pickingIcon ? 'Opening photos…' : icon.startsWith('image:') ? 'Change custom icon' : 'Upload custom icon'}
                            </Text>
                          </Pressable>
                          <Text style={[styles.fieldLabel, { color: tokens.textMuted }]}>PRESET ICON</Text>
                          <View style={[styles.iconGrid, styles.presetIconGrid]}>
                            {iconOptions.map((option) => (
                              <Pressable
                                key={option.value}
                                accessibilityRole="button"
                                accessibilityLabel={`Choose ${option.label} icon`}
                                accessibilityState={{ selected: icon === option.value }}
                                onPress={() => {
                                  setIcon(option.value);
                                  setCustomIconSelected(true);
                                }}
                                style={[
                                  styles.iconChoice,
                                  {
                                    backgroundColor: icon === option.value
                                      ? `${tokens.accentPrimary}24`
                                      : tokens.bgElevated,
                                    borderColor: icon === option.value ? tokens.accentPrimary : tokens.border,
                                  },
                                ]}>
                                <SymbolView
                                  name={option.symbol}
                                  tintColor={icon === option.value ? tokens.accentPrimary : tokens.textMuted}
                                  size={23}
                                />
                                {icon === option.value ? (
                                  <View style={[styles.iconSelectedBadge, { backgroundColor: tokens.accentPrimary }]}>
                                    <SymbolView
                                      name={{ ios: 'checkmark', android: 'check', web: 'check' }}
                                      tintColor={tokens.bgApp}
                                      size={9}
                                    />
                                  </View>
                                ) : null}
                              </Pressable>
                            ))}
                          </View>
                          <Text style={[styles.fieldLabel, { color: tokens.textMuted }]}>CARD COLOR</Text>
                          <View style={styles.colorGrid}>
                            {colorPalette.map((color) => (
                              <Pressable
                                key={color}
                                accessibilityRole="button"
                                accessibilityLabel={`Choose card color ${color}`}
                                accessibilityState={{ selected: selectedColor === color && customColor === color }}
                                onPress={() => {
                                  setSelectedColor(color);
                                  setCustomColor(color);
                                  setCustomIconSelected(true);
                                }}
                                style={[
                                  styles.colorChoice,
                                  {
                                    backgroundColor: color,
                                    borderColor: selectedColor === color && customColor === color ? '#FFFFFF' : 'transparent',
                                  },
                                ]}>
                                {selectedColor === color && customColor === color ? (
                                  <SymbolView
                                    name={{ ios: 'checkmark', android: 'check', web: 'check' }}
                                    tintColor={foregroundFor(color)}
                                    size={20}
                                  />
                                ) : null}
                              </Pressable>
                            ))}
                            <Pressable
                              accessibilityRole="button"
                              accessibilityLabel="Choose a custom account color"
                              accessibilityState={{
                                selected: !colorPalette.includes(customColor.toUpperCase()),
                              }}
                              onPress={openColorPicker}
                              style={[
                                styles.customColorChoice,
                                {
                                  backgroundColor: customColor,
                                  borderColor: !colorPalette.includes(customColor.toUpperCase())
                                    ? '#FFFFFF'
                                    : tokens.border,
                                },
                              ]}>
                              <SymbolView
                                name={
                                  !colorPalette.includes(customColor.toUpperCase())
                                    ? { ios: 'checkmark', android: 'check', web: 'check' }
                                    : { ios: 'slider.horizontal.3', android: 'tune', web: 'tune' }
                                }
                                tintColor={foregroundFor(customColor)}
                                size={16}
                              />
                              <Text style={[styles.customColorChoiceText, { color: foregroundFor(customColor) }]}>
                                Custom color
                              </Text>
                            </Pressable>
                          </View>
                        </>
                      )}
                    </View>
                  ) : null}
                </>
              ) : (
                <>
                  <Text style={[styles.fieldLabel, { color: tokens.textMuted }]}>PRESET ICON</Text>
                  <Pressable
                    accessibilityRole="button"
                    disabled={pickingIcon}
                    onPress={() => void pickCustomIcon()}
                    style={[
                      styles.uploadIconButton,
                      { backgroundColor: tokens.bgElevated, borderColor: tokens.border },
                    ]}>
                    {icon.startsWith('image:') ? (
                      <Image source={{ uri: icon.slice('image:'.length) }} style={styles.uploadedIconPreview} />
                    ) : (
                      <SymbolView name={{ ios: 'photo', android: 'image', web: 'image' }} tintColor={tokens.textMuted} size={20} />
                    )}
                    <Text style={[styles.uploadIconText, { color: tokens.textPrimary }]}>
                      {pickingIcon ? 'Opening photos…' : icon.startsWith('image:') ? 'Change custom icon' : 'Upload custom icon'}
                    </Text>
                  </Pressable>
                  <View style={[styles.iconGrid, styles.presetIconGrid]}>
                    {iconOptions.slice(0, 10).map((option) => (
                      <Pressable
                        key={option.value}
                        accessibilityRole="button"
                        accessibilityLabel={`Choose ${option.label} icon`}
                        accessibilityState={{ selected: icon === option.value }}
                        onPress={() => {
                          setIcon(option.value);
                          setCustomIconSelected(true);
                        }}
                        style={[
                          styles.iconChoice,
                          {
                            backgroundColor: tokens.bgElevated,
                            borderColor: icon === option.value ? tokens.accentPrimary : tokens.border,
                          },
                        ]}>
                        <SymbolView
                          name={option.symbol}
                          tintColor={icon === option.value ? tokens.accentPrimary : tokens.textMuted}
                          size={21}
                        />
                      </Pressable>
                    ))}
                  </View>
                  <Text style={[styles.fieldLabel, { color: tokens.textMuted }]}>CARD COLOR</Text>
                  <View style={styles.colorGrid}>
                    {colorPalette.map((color) => (
                      <Pressable
                        key={color}
                        accessibilityRole="button"
                        accessibilityLabel={`Choose card color ${color}`}
                        accessibilityState={{ selected: customColor === color }}
                        onPress={() => {
                          setCustomColor(color);
                          setSelectedColor(color);
                          setCustomIconSelected(true);
                        }}
                        style={[
                          styles.colorChoice,
                          {
                            backgroundColor: color,
                            borderColor: customColor === color ? tokens.textPrimary : 'transparent',
                          },
                        ]}>
                        {customColor === color ? (
                          <SymbolView name={{ ios: 'checkmark', android: 'check', web: 'check' }} tintColor={foregroundFor(color)} size={20} />
                        ) : null}
                      </Pressable>
                    ))}
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Choose a custom account color"
                      onPress={openColorPicker}
                      style={[
                        styles.customColorChoice,
                        { backgroundColor: customColor, borderColor: tokens.border },
                      ]}>
                      <SymbolView
                        name={{ ios: 'slider.horizontal.3', android: 'tune', web: 'tune' }}
                        tintColor={foregroundFor(customColor)}
                        size={18}
                      />
                      <Text style={[styles.customColorChoiceText, { color: foregroundFor(customColor) }]}>
                        Custom color
                      </Text>
                    </Pressable>
                  </View>
                </>
              )}

              <Text style={[styles.fieldLabel, { color: tokens.textMuted }]}>ACCOUNT CURRENCY</Text>
              <View style={[styles.currencyCard, { backgroundColor: tokens.bgElevated, borderColor: tokens.border }]}>
                <View>
                  <Text style={[styles.currencyTitle, { color: tokens.textPrimary }]}>PHP</Text>
                  <Text style={[styles.currencySubtitle, { color: tokens.textMuted }]}>Philippine Peso</Text>
                </View>
                <Text style={[styles.currencyMark, { color: tokens.accentPrimary }]}>₱</Text>
              </View>

              <Text style={[styles.fieldLabel, { color: tokens.textMuted }]}>
                {account ? 'CURRENT BALANCE' : 'STARTING BALANCE'}
              </Text>
              <View style={[styles.amountInputWrap, { backgroundColor: tokens.bgElevated, borderColor: tokens.border }]}>
                <Text style={[styles.currencyPrefix, { color: tokens.accentPrimary }]}>₱</Text>
                <TextInput
                  accessibilityLabel="Opening balance in Philippine pesos"
                  keyboardType="decimal-pad"
                  onChangeText={(value) => setOpeningBalance(formatOpeningBalanceInput(value))}
                  placeholder="0.00"
                  placeholderTextColor={tokens.textMuted}
                  style={[styles.amountInput, { color: tokens.textPrimary }]}
                  value={openingBalance}
                />
              </View>
              <Text style={[styles.helpText, { color: tokens.textMuted }]}>
                Your account starts with this balance before recorded transactions.
              </Text>
            </View>
          </ScrollView>

          {error ? (
            <Text accessibilityRole="alert" style={[styles.error, { color: tokens.statusExpense }]}>
              {error}
            </Text>
          ) : null}
          <AppButton disabled={!canSave} onPress={save} style={styles.saveButton}>
            {saving ? 'Saving…' : account ? 'Save changes' : 'Save account'}
          </AppButton>
        </View>
        <Modal
          animationType="fade"
          onRequestClose={() => setColorPickerVisible(false)}
          transparent
          visible={colorPickerVisible}
          statusBarTranslucent>
          <View style={styles.colorModalOverlay}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close custom color picker"
              onPress={() => setColorPickerVisible(false)}
              style={StyleSheet.absoluteFill}
            />
            <View style={[styles.colorModal, { backgroundColor: tokens.bgCard, borderColor: tokens.border }]}>
              <Text style={[styles.colorModalTitle, { color: tokens.textPrimary }]}>
                Custom account color
              </Text>
              <Text style={[styles.colorModalDescription, { color: tokens.textMuted }]}>
                Fine-tune the hue, saturation and brightness.
              </Text>
              <View style={styles.colorPreviewRow}>
                <View style={[styles.largeColorSwatch, { backgroundColor: pickerHex }]} />
                <View style={styles.hexInputGroup}>
                  <Text style={[styles.fieldLabel, { color: tokens.textMuted }]}>HEX</Text>
                  <TextInput
                    accessibilityLabel="Custom color hex value"
                    autoCapitalize="characters"
                    maxLength={7}
                    onChangeText={(value) => {
                      const normalized = value.startsWith('#') ? value : `#${value}`;
                      setPickerHex(normalized);
                      if (/^#[0-9A-Fa-f]{6}$/.test(normalized)) {
                        setPickerHsb(hsbFromColor(normalized));
                      }
                    }}
                    style={[styles.hexInput, { backgroundColor: tokens.bgApp, borderColor: tokens.border, color: tokens.textPrimary }]}
                    value={pickerHex}
                  />
                </View>
              </View>
              {([
                { label: 'Hue', channel: 0 as const, value: pickerHsb[0], max: 360, suffix: '°' },
                { label: 'Saturation', channel: 1 as const, value: pickerHsb[1] * 100, max: 100, suffix: '%' },
                { label: 'Brightness', channel: 2 as const, value: pickerHsb[2] * 100, max: 100, suffix: '%' },
              ]).map(({ label, channel, value, max, suffix }) => (
                <View key={label} style={styles.sliderBlock}>
                  <View style={styles.sliderHeading}>
                    <Text style={[styles.sliderLabel, { color: tokens.textPrimary }]}>{label}</Text>
                    <Text style={[styles.sliderValue, { color: tokens.textMuted }]}>
                      {Math.round(value)}{suffix}
                    </Text>
                  </View>
                  <View style={[styles.sliderTrack, { backgroundColor: tokens.bgElevated }]}>
                    <LinearGradient
                      pointerEvents="none"
                      colors={channelGradient(channel)}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 0 }}
                      style={styles.sliderGradient}
                    />
                    <Slider
                      accessibilityLabel={`${label} color control`}
                      minimumValue={0}
                      maximumValue={max}
                      step={channel === 0 ? 1 : 0.01}
                      value={value}
                      onValueChange={(nextValue) => {
                  changePickerChannel(
                    channel,
                    channel === 0 ? nextValue : nextValue / 100
                  );
                      }}
                      minimumTrackTintColor="transparent"
                      maximumTrackTintColor="transparent"
                      thumbTintColor="#FFFFFF"
                      tapToSeek
                      style={styles.nativeSlider}
                    />
                  </View>
                </View>
              ))}
              <View style={styles.colorModalActions}>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setColorPickerVisible(false)}
                  style={[styles.colorCancel, { backgroundColor: tokens.bgApp, borderColor: tokens.border }]}>
                  <Text style={[styles.colorCancelText, { color: tokens.textPrimary }]}>Cancel</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  disabled={!/^#[0-9A-Fa-f]{6}$/.test(pickerHex)}
                  onPress={applyPickerColor}
                  style={[styles.colorApply, { backgroundColor: pickerHex, opacity: /^#[0-9A-Fa-f]{6}$/.test(pickerHex) ? 1 : 0.5 }]}>
                  <Text style={[styles.colorApplyText, { color: foregroundFor(pickerHex) }]}>Use Color</Text>
                </Pressable>
              </View>
            </View>
          </View>
        </Modal>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0, 0, 0, 0.56)' },
  backdrop: { ...StyleSheet.absoluteFill },
  sheet: {
    maxHeight: '94%',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderWidth: 1,
    paddingHorizontal: 18,
    paddingTop: 10,
  },
  handle: { width: 38, height: 4, borderRadius: 2, alignSelf: 'center', marginBottom: 14 },
  headingRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  eyebrow: { fontSize: 10, fontWeight: '700', letterSpacing: 1.1, marginBottom: 4 },
  heading: { fontSize: 23, fontWeight: '700' },
  closeButton: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  closeText: { fontSize: 25, lineHeight: 28 },
  formScroll: { flexGrow: 0, marginTop: 6 },
  formContent: { gap: 14, paddingBottom: 18 },
  customIconImage: { width: 30, height: 30, borderRadius: 8 },
  formPanel: { gap: 10, borderWidth: 1, borderRadius: 24, padding: 16 },
  fieldLabel: { marginTop: 4, fontSize: 10, fontWeight: '700', letterSpacing: 1 },
  textInput: { minHeight: 50, borderRadius: 15, borderWidth: 1, paddingHorizontal: 14, fontSize: 15 },
  styleToggle: { minHeight: 72, flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderRadius: 18, padding: 11 },
  styleIcon: { width: 46, height: 46, alignItems: 'center', justifyContent: 'center', borderRadius: 15 },
  styleCopy: { flex: 1, gap: 4 },
  styleTitle: { fontSize: 14, fontWeight: '700' },
  styleDescription: { fontSize: 11 },
  editLabel: { fontSize: 12, fontWeight: '700' },
  customizer: { gap: 12, borderWidth: 1, borderRadius: 18, padding: 12 },
  templateSection: { gap: 14 },
  sectionHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  countText: { fontSize: 11 },
  searchWrap: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 9, borderWidth: 1, borderRadius: 15, paddingHorizontal: 12 },
  searchInput: { flex: 1, minHeight: 44, fontSize: 14 },
  clearSearch: { fontSize: 22, paddingHorizontal: 3 },
  templateGroup: { gap: 7 },
  groupTitle: { fontSize: 13, fontWeight: '700' },
  templateGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  templateTile: { width: '30.5%', minHeight: 108, alignItems: 'center', justifyContent: 'center', gap: 5, borderWidth: 1.5, borderRadius: 18, paddingHorizontal: 4, paddingVertical: 7 },
  templateLogo: { alignItems: 'center', justifyContent: 'center', borderRadius: 14, borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)', overflow: 'hidden' },
  templateLogoImage: { width: '100%', height: '100%', borderRadius: 14 },
  templateLogoText: { fontSize: 14, fontWeight: '900', letterSpacing: -0.5 },
  templateName: { width: '100%', minHeight: 10, textAlign: 'center', textAlignVertical: 'center', fontSize: 12, fontWeight: '800' },
  templateType: { fontSize: 9 },
  emptyCopy: { fontSize: 12, lineHeight: 17 },
  iconGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  presetIconGrid: { justifyContent: 'space-between', alignContent: 'center', alignItems: 'center' },
  uploadIconButton: { minHeight: 54, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, borderWidth: 1, borderRadius: 15, paddingHorizontal: 12 },
  uploadedIconPreview: { width: 30, height: 30, borderRadius: 8 },
  uploadIconText: { fontSize: 13, fontWeight: '600' },
  iconChoice: { width: '17%', aspectRatio: 1, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderRadius: 16, position: 'relative', padding: 0 },
  iconSelectedBadge: { position: 'absolute', top: 3, right: 3, width: 15, height: 15, alignItems: 'center', justifyContent: 'center', borderRadius: 8 },
  colorHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  colorValue: { fontSize: 11, fontWeight: '700', letterSpacing: 0.4 },
  colorGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 8 },
  colorChoice: { width: '17%', height: 40, borderWidth: 2.5, borderRadius: 13, alignItems: 'center', justifyContent: 'center', elevation: 1 },
  customColorChoice: { width: '52%', minHeight: 40, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderWidth: 2, borderRadius: 15, paddingHorizontal: 10 },
  customColorChoiceText: { fontSize: 12, fontWeight: '700' },
  customColorButton: { minHeight: 54, flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderRadius: 16, paddingHorizontal: 14 },
  customColorButtonText: { flex: 1, fontSize: 13, fontWeight: '600' },
  customColorSwatch: { width: 26, height: 26, borderRadius: 9, borderWidth: 2, borderColor: 'rgba(255,255,255,0.28)' },
  colorModalOverlay: { flex: 1, justifyContent: 'center', paddingHorizontal: 18, backgroundColor: 'rgba(0,0,0,0.66)' },
  colorModal: { borderWidth: 1, borderRadius: 28, padding: 20, gap: 18 },
  colorModalTitle: { fontSize: 21, fontWeight: '800' },
  colorModalDescription: { marginTop: -12, fontSize: 13, lineHeight: 19 },
  colorPreviewRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  largeColorSwatch: { width: 76, height: 76, borderRadius: 23, borderWidth: 1, borderColor: 'rgba(255,255,255,0.16)' },
  hexInputGroup: { flex: 1, gap: 6 },
  hexInput: { height: 52, borderWidth: 1, borderRadius: 15, paddingHorizontal: 13, fontSize: 18, fontWeight: '700' },
  sliderBlock: { gap: 8 },
  sliderHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sliderLabel: { fontSize: 14, fontWeight: '700' },
  sliderValue: { fontSize: 13, fontWeight: '600' },
  sliderTrack: { height: 40, justifyContent: 'center', borderRadius: 999, overflow: 'visible' },
  sliderGradient: { ...StyleSheet.absoluteFill, borderRadius: 999 },
  nativeSlider: { width: '100%', height: 40, zIndex: 1 },
  colorModalActions: { flexDirection: 'row', gap: 12, marginTop: 2 },
  colorCancel: { flex: 1, minHeight: 54, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderRadius: 17 },
  colorCancelText: { fontSize: 14, fontWeight: '700' },
  colorApply: { flex: 1.35, minHeight: 54, alignItems: 'center', justifyContent: 'center', borderRadius: 17 },
  colorApplyText: { fontSize: 14, fontWeight: '800' },
  currencyCard: { minHeight: 62, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderWidth: 1, borderRadius: 16, paddingHorizontal: 14 },
  currencyTitle: { fontSize: 15, fontWeight: '700' },
  currencySubtitle: { fontSize: 11, marginTop: 3 },
  currencyMark: { fontSize: 27, fontWeight: '700' },
  amountInputWrap: { minHeight: 56, flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderRadius: 16, paddingHorizontal: 15 },
  currencyPrefix: { fontSize: 22, fontWeight: '800', marginRight: 10 },
  amountInput: { flex: 1, paddingVertical: 10, fontSize: 21, fontWeight: '700' },
  helpText: { fontSize: 11, lineHeight: 16 },
  error: { fontSize: 13, marginBottom: 8 },
  saveButton: { minHeight: 52 },
});
