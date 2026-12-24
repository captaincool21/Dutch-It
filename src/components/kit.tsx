import { SymbolView } from 'expo-symbols';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import Animated, {
  FadeInDown,
  FadeOut,
  LinearTransition,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { MaxContentWidth } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { formatMoney } from '@/lib/split';
import type { Diet } from '@/lib/types';

/* ------------------------------------------------------------------ icons */

// One name per idea, mapped to SF Symbols (iOS) and Material Symbols (Android, web).
const ICONS = {
  camera: { ios: 'camera.fill', android: 'photo_camera', web: 'photo_camera' },
  photo: { ios: 'photo.on.rectangle', android: 'image', web: 'image' },
  receipt: { ios: 'doc.text', android: 'receipt_long', web: 'receipt_long' },
  people: { ios: 'person.2.fill', android: 'group', web: 'group' },
  check: { ios: 'checkmark', android: 'check', web: 'check' },
  plus: { ios: 'plus', android: 'add', web: 'add' },
  trash: { ios: 'trash', android: 'delete', web: 'delete' },
  share: { ios: 'square.and.arrow.up', android: 'share', web: 'share' },
  warning: { ios: 'exclamationmark.triangle.fill', android: 'warning', web: 'warning' },
  ok: { ios: 'checkmark.circle.fill', android: 'check_circle', web: 'check_circle' },
  info: { ios: 'info.circle', android: 'info', web: 'info' },
  arrow: { ios: 'arrow.right', android: 'arrow_forward', web: 'arrow_forward' },
  phone: { ios: 'iphone', android: 'smartphone', web: 'smartphone' },
  drink: { ios: 'wineglass', android: 'local_bar', web: 'local_bar' },
  restart: { ios: 'arrow.counterclockwise', android: 'restart_alt', web: 'restart_alt' },
  split: { ios: 'divide', android: 'call_split', web: 'call_split' },
  pencil: { ios: 'pencil', android: 'edit', web: 'edit' },
  gift: { ios: 'gift', android: 'redeem', web: 'redeem' },
  wallet: { ios: 'creditcard', android: 'account_balance_wallet', web: 'account_balance_wallet' },
  chat: { ios: 'message', android: 'chat', web: 'chat' },
  chevronDown: { ios: 'chevron.down', android: 'expand_more', web: 'expand_more' },
  chevronUp: { ios: 'chevron.up', android: 'expand_less', web: 'expand_less' },
  home: { ios: 'house.fill', android: 'home', web: 'home' },
  person: { ios: 'person.fill', android: 'person', web: 'person' },
  history: { ios: 'clock.arrow.circlepath', android: 'history', web: 'history' },
  more: { ios: 'ellipsis', android: 'more_horiz', web: 'more_horiz' },
  search: { ios: 'magnifyingglass', android: 'search', web: 'search' },
  repeat: { ios: 'repeat', android: 'repeat', web: 'repeat' },
  chart: { ios: 'chart.bar.fill', android: 'bar_chart', web: 'bar_chart' },
  download: { ios: 'square.and.arrow.down', android: 'download', web: 'download' },
  upload: { ios: 'square.and.arrow.up', android: 'upload', web: 'upload' },
  card: { ios: 'creditcard.fill', android: 'credit_card', web: 'credit_card' },
  bank: { ios: 'building.columns', android: 'account_balance', web: 'account_balance' },
  cash: { ios: 'banknote', android: 'payments', web: 'payments' },
  chevronRight: { ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' },
  shield: { ios: 'lock.shield', android: 'shield', web: 'shield' },
  link: { ios: 'link', android: 'link', web: 'link' },
  sun: { ios: 'sun.max', android: 'light_mode', web: 'light_mode' },
  moon: { ios: 'moon', android: 'dark_mode', web: 'dark_mode' },
  everyone: { ios: 'person.3', android: 'groups', web: 'groups' },
} as const;

export type IconName = keyof typeof ICONS;

export function Icon({ name, size = 20, color }: { name: IconName; size?: number; color?: string }) {
  const theme = useTheme();
  return (
    <SymbolView name={ICONS[name]} size={size} tintColor={color ?? theme.text} style={{ width: size, height: size }} />
  );
}

/* ----------------------------------------------------------------- motion */

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);
const SPRING = { damping: 18, stiffness: 320, mass: 0.6 };

/** A Pressable that gently shrinks while held, then springs back. */
export function PressableScale({
  children,
  onPress,
  style,
  scaleTo = 0.97,
  disabled,
  ...rest
}: Omit<React.ComponentProps<typeof Pressable>, 'style' | 'children'> & {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  scaleTo?: number;
}) {
  const scale = useSharedValue(1);
  const animated = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));
  return (
    <AnimatedPressable
      {...rest}
      disabled={disabled}
      onPress={onPress}
      onPressIn={() => {
        scale.set(withSpring(scaleTo, SPRING));
      }}
      onPressOut={() => {
        scale.set(withSpring(1, SPRING));
      }}
      style={[style, animated]}>
      {children}
    </AnimatedPressable>
  );
}

/** Wraps a list entry so it slides in, fades out and lets the others move smoothly. */
export function Appear({
  children,
  index = 0,
  style,
}: {
  children: ReactNode;
  index?: number;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <Animated.View
      entering={FadeInDown.delay(Math.min(index, 8) * 45)
        .springify()
        .damping(18)}
      exiting={FadeOut.duration(150)}
      layout={LinearTransition.springify().damping(20)}
      style={style}>
      {children}
    </Animated.View>
  );
}

/** Counts smoothly from the previous value to the new one. */
export function useTweened(value: number, duration = 380): number {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    const start = from.current;
    if (start === value) return;
    const t0 = Date.now();
    let frame = 0;
    const tick = () => {
      const t = Math.min(1, (Date.now() - t0) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      const next = Math.round(start + (value - start) * eased);
      from.current = next;
      setShown(next);
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value, duration]);
  return shown;
}

/* ----------------------------------------------------------------- layout */

const STEPS = ['Bill', 'People', 'Items', 'Split'] as const;

export function Screen({
  children,
  footer,
  step,
  topInset,
  tab,
}: {
  children: ReactNode;
  footer?: ReactNode;
  step?: 1 | 2 | 3 | 4;
  /** For screens without a header. */
  topInset?: boolean;
  /** For screens above the tab bar, which already covers the bottom edge. */
  tab?: boolean;
}) {
  const theme = useTheme();
  return (
    <SafeAreaView
      edges={tab ? ['top'] : topInset ? ['top', 'bottom'] : ['bottom']}
      style={{ flex: 1, backgroundColor: theme.background }}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <View style={styles.inner}>
          {step ? <Steps current={step} /> : null}
          {children}
        </View>
      </ScrollView>
      {footer ? (
        <View style={[styles.footer, { borderTopColor: theme.border, backgroundColor: theme.card }]}>
          <View style={styles.inner}>{footer}</View>
        </View>
      ) : null}
    </SafeAreaView>
  );
}

/** Progress through the four screens of a split. */
export function Steps({ current }: { current: 1 | 2 | 3 | 4 }) {
  const theme = useTheme();
  return (
    <View style={styles.steps} accessibilityLabel={`Step ${current} of ${STEPS.length}: ${STEPS[current - 1]}`}>
      {STEPS.map((label, i) => {
        const n = i + 1;
        const done = n < current;
        const active = n === current;
        const on = done || active;
        return (
          <View key={label} style={styles.step}>
            <View
              style={[
                styles.stepBar,
                { backgroundColor: on ? theme.accent : theme.backgroundSelected, opacity: done ? 0.55 : 1 },
              ]}
            />
            <Text
              style={{
                fontSize: 12,
                fontWeight: active ? '700' : '500',
                color: active ? theme.accent : theme.textSecondary,
              }}>
              {label}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

/* ------------------------------------------------------------------- text */

export function T({
  children,
  variant = 'body',
  muted,
  style,
  numberOfLines,
}: {
  children: ReactNode;
  variant?: 'display' | 'title' | 'heading' | 'body' | 'small' | 'label';
  muted?: boolean;
  style?: StyleProp<TextStyle>;
  numberOfLines?: number;
}) {
  const theme = useTheme();
  return (
    <Text
      numberOfLines={numberOfLines}
      style={[styles[variant], { color: muted || variant === 'label' ? theme.textSecondary : theme.text }, style]}>
      {children}
    </Text>
  );
}

/** An amount that counts up or down smoothly when it changes. */
export function Money({
  value,
  currency,
  variant = 'body',
  muted,
  style,
}: {
  value: number;
  currency: string;
  variant?: 'display' | 'title' | 'heading' | 'body' | 'small';
  muted?: boolean;
  style?: StyleProp<TextStyle>;
}) {
  const shown = useTweened(value);
  return (
    <T variant={variant} muted={muted} style={[{ fontVariant: ['tabular-nums'] }, style]}>
      {formatMoney(shown, currency)}
    </T>
  );
}

export function SectionHeader({ title, subtitle, right }: { title: string; subtitle?: string; right?: ReactNode }) {
  return (
    <View style={{ gap: 2, marginTop: 8 }}>
      <Row style={{ justifyContent: 'space-between', flexWrap: 'nowrap' }}>
        <T variant="heading">{title}</T>
        {right}
      </Row>
      {subtitle ? (
        <T variant="small" muted>
          {subtitle}
        </T>
      ) : null}
    </View>
  );
}

/* ------------------------------------------------------------- containers */

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const theme = useTheme();
  return (
    <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }, style]}>{children}</View>
  );
}

export function Row({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.row, style]}>{children}</View>;
}

export function Divider() {
  const theme = useTheme();
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: theme.border, alignSelf: 'stretch' }} />;
}

export function Banner({ children, tone }: { children: ReactNode; tone: 'warn' | 'ok' | 'info' }) {
  const theme = useTheme();
  const color = tone === 'warn' ? theme.warn : tone === 'ok' ? theme.success : theme.textSecondary;
  const bg = tone === 'warn' ? theme.warnSoft : tone === 'ok' ? theme.successSoft : theme.backgroundElement;
  return (
    <View style={[styles.banner, { backgroundColor: bg }]}>
      <Icon name={tone === 'warn' ? 'warning' : tone === 'ok' ? 'ok' : 'info'} size={18} color={color} />
      <Text style={{ color, fontWeight: '600', fontSize: 14, lineHeight: 20, flexShrink: 1 }}>{children}</Text>
    </View>
  );
}

/* --------------------------------------------------------------- controls */

export function Button({
  title,
  onPress,
  kind = 'primary',
  icon,
  disabled,
  loading,
  small,
}: {
  title: string;
  onPress: () => void;
  kind?: 'primary' | 'secondary' | 'ghost';
  icon?: IconName;
  disabled?: boolean;
  loading?: boolean;
  small?: boolean;
}) {
  const theme = useTheme();
  const look = {
    primary: { bg: theme.accent, fg: theme.onAccent, border: theme.accent },
    secondary: { bg: theme.card, fg: theme.text, border: theme.border },
    ghost: { bg: 'transparent', fg: theme.accent, border: 'transparent' },
      }[kind];
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityState={{ disabled: !!(disabled || loading), busy: !!loading }}
      onPress={onPress}
      disabled={disabled || loading}
      style={[
        styles.button,
        small && styles.buttonSmall,
        { backgroundColor: look.bg, borderColor: look.border, opacity: disabled ? 0.4 : 1 },
      ]}>
      {loading ? (
        <ActivityIndicator color={look.fg} />
      ) : (
        <>
          {icon ? <Icon name={icon} size={small ? 16 : 20} color={look.fg} /> : null}
          <Text style={[styles.buttonText, small && { fontSize: 14 }, { color: look.fg }]}>{title}</Text>
        </>
      )}
    </PressableScale>
  );
}

export function IconButton({
  icon,
  label,
  onPress,
  tone = 'muted',
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  tone?: 'muted' | 'danger' | 'accent';
}) {
  const theme = useTheme();
  const color = tone === 'danger' ? theme.danger : tone === 'accent' ? theme.accent : theme.textSecondary;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={8}
      style={({ pressed }) => [
        styles.iconButton,
        { backgroundColor: pressed ? theme.backgroundElement : 'transparent' },
      ]}>
      <Icon name={icon} size={20} color={color} />
    </Pressable>
  );
}

export function Chip({
  label,
  selected,
  onPress,
  leading,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  leading?: ReactNode;
}) {
  const theme = useTheme();
  return (
    <PressableScale
      accessibilityRole="checkbox"
      accessibilityState={{ checked: selected }}
      onPress={onPress}
      scaleTo={0.94}
      style={[
        styles.chip,
        selected
          ? { backgroundColor: theme.accentSoft, borderColor: theme.accent }
          : { backgroundColor: theme.card, borderColor: theme.border },
      ]}>
      {leading}
      <Text style={{ color: selected ? theme.accent : theme.text, fontWeight: '600', fontSize: 14 }}>{label}</Text>
    </PressableScale>
  );
}

/** A row of mutually exclusive options, e.g. Food / Alcohol / Other. */
export function Segmented<V extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: V; label: string; icon?: IconName }[];
  value: V;
  onChange: (v: V) => void;
}) {
  const theme = useTheme();
  return (
    <View style={[styles.segmented, { backgroundColor: theme.backgroundElement }]} accessibilityRole="radiogroup">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <PressableScale
            key={o.value}
            scaleTo={0.95}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            onPress={() => onChange(o.value)}
            style={[styles.segment, on && { backgroundColor: theme.card, boxShadow: '0 1px 2px rgba(0,0,0,0.10)' }]}>
            {o.icon ? <Icon name={o.icon} size={14} color={on ? theme.accent : theme.textSecondary} /> : null}
            <Text
              style={{ fontSize: 13, fontWeight: on ? '700' : '500', color: on ? theme.text : theme.textSecondary }}>
              {o.label}
            </Text>
          </PressableScale>
        );
      })}
    </View>
  );
}

/** A square toggle showing the veg or non-veg mark. */
export function DietToggle({
  diet,
  selected,
  onPress,
}: {
  diet: Exclude<Diet, 'unknown'>;
  selected: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <PressableScale
      scaleTo={0.9}
      accessibilityRole="checkbox"
      accessibilityLabel={diet === 'veg' ? 'Veg' : 'Non-veg'}
      accessibilityState={{ checked: selected }}
      onPress={onPress}
      hitSlop={4}
      style={[
        styles.dietToggle,
        selected
          ? { backgroundColor: theme.accentSoft, borderColor: theme.accent }
          : { backgroundColor: theme.card, borderColor: theme.border },
      ]}>
      <DietMark diet={diet} size={14} />
    </PressableScale>
  );
}

export function Field(props: TextInputProps & { label?: string }) {
  const theme = useTheme();
  const { label, style, ...rest } = props;
  return (
    <View style={{ gap: 4, flexGrow: 1, flexShrink: 1 }}>
      {label ? <T variant="label">{label}</T> : null}
      <TextInput
        placeholderTextColor={theme.textSecondary}
        {...rest}
        style={[
          styles.input,
          { color: theme.text, borderColor: theme.border, backgroundColor: theme.background },
          style,
        ]}
      />
    </View>
  );
}

/** One tappable line in a list: something on the left, words, an amount on the right. */
export function ListRow({
  leading,
  title,
  subtitle,
  right,
  onPress,
}: {
  leading?: ReactNode;
  title: string;
  subtitle?: string;
  right?: ReactNode;
  onPress?: () => void;
}) {
  const theme = useTheme();
  const inner = (
    <>
      {leading}
      <View style={{ flex: 1, gap: 2 }}>
        <T style={{ fontWeight: '600' }} numberOfLines={1}>
          {title}
        </T>
        {subtitle ? (
          <T variant="small" muted numberOfLines={2}>
            {subtitle}
          </T>
        ) : null}
      </View>
      {right}
      {onPress ? <Icon name="chevronRight" size={18} color={theme.textSecondary} /> : null}
    </>
  );
  const style: ViewStyle = { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 };
  return onPress ? (
    <PressableScale scaleTo={0.99} accessibilityRole="button" onPress={onPress} style={style}>
      {inner}
    </PressableScale>
  ) : (
    <View style={style}>{inner}</View>
  );
}

/** A round icon used at the start of a list line. */
export function IconBadge({ name }: { name: IconName }) {
  const theme = useTheme();
  return (
    <View style={{ width: 36, height: 36, borderRadius: 10, backgroundColor: theme.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
      <Icon name={name} size={18} color={theme.accent} />
    </View>
  );
}

/* ----------------------------------------------------------------- badges */

// Pastels, easy to tell apart, with dark initials in both light and dark mode.
const AVATAR_COLORS = ['#B5DFC1', '#F5CDB8', '#C3D5F2', '#DFCBEE', '#F4DE9B', '#AFDEDD', '#F2C1D0', '#D3DDB0'];
const AVATAR_TEXT = '#0B2B26';

export function avatarColor(index: number) {
  return AVATAR_COLORS[((index % AVATAR_COLORS.length) + AVATAR_COLORS.length) % AVATAR_COLORS.length];
}

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
}

export function Avatar({
  name,
  index,
  size = 36,
  ring,
}: {
  name: string;
  index: number;
  size?: number;
  ring?: boolean;
}) {
  const theme = useTheme();
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: avatarColor(index),
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: ring ? 3 : 2,
        borderColor: ring ? theme.accent : theme.card,
      }}>
      <Text style={{ color: AVATAR_TEXT, fontWeight: '700', fontSize: size * 0.38 }}>{initials(name)}</Text>
    </View>
  );
}

/** Overlapping avatars, e.g. everyone sharing one dish. */
export function AvatarStack({ people, size = 22 }: { people: { name: string; index: number }[]; size?: number }) {
  return (
    <View style={{ flexDirection: 'row' }}>
      {people.map((p, i) => (
        <View key={`${p.index}`} style={{ marginLeft: i === 0 ? 0 : -size / 3 }}>
          <Avatar name={p.name} index={p.index} size={size} />
        </View>
      ))}
    </View>
  );
}

/** Everyone on the bill in a row, to pick one from. */
export function PeopleStrip({
  people,
  selectedId,
  onPick,
  caption,
  colorOf,
  role = 'radio',
}: {
  people: { id: string; name: string }[];
  selectedId?: string;
  onPick: (id: string) => void;
  /** Something small under each name, e.g. an amount. */
  caption?: (id: string) => ReactNode;
  /** Keeps each person's colour when only some people are shown. */
  colorOf?: (id: string) => number;
  role?: 'radio' | 'tab' | 'button';
}) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 14, paddingVertical: 2 }}>
      {people.map((p, index) => {
        const on = p.id === selectedId;
        return (
          <PressableScale
            key={p.id}
            scaleTo={0.92}
            accessibilityRole={role}
            accessibilityLabel={p.name}
            accessibilityState={role === 'radio' ? { checked: on } : { selected: on }}
            onPress={() => onPick(p.id)}
            style={{ alignItems: 'center', gap: 4, width: 76, opacity: selectedId && !on ? 0.7 : 1 }}>
            <Avatar name={p.name} index={colorOf?.(p.id) ?? index} size={46} ring={on} />
            <T variant="small" numberOfLines={1} style={{ fontWeight: on ? '700' : '500' }}>
              {p.name}
            </T>
            {caption?.(p.id)}
          </PressableScale>
        );
      })}
    </ScrollView>
  );
}

/** The veg / non-veg mark printed on Indian menus: a square with a dot or a triangle inside. */
export function DietMark({ diet, size = 14 }: { diet: Diet; size?: number }) {
  const theme = useTheme();
  if (diet === 'unknown') return null;
  const color = diet === 'veg' ? theme.veg : theme.nonveg;
  const inner = size * 0.5;
  return (
    <View
      accessibilityLabel={diet === 'veg' ? 'Vegetarian' : 'Non-vegetarian'}
      style={{
        width: size,
        height: size,
        borderWidth: 1.5,
        borderColor: color,
        borderRadius: 2,
        alignItems: 'center',
        justifyContent: 'center',
      }}>
      {diet === 'veg' ? (
        <View style={{ width: inner, height: inner, borderRadius: inner / 2, backgroundColor: color }} />
      ) : (
        <View
          style={{
            width: 0,
            height: 0,
            borderLeftWidth: inner / 2 + 0.5,
            borderRightWidth: inner / 2 + 0.5,
            borderBottomWidth: inner,
            borderLeftColor: 'transparent',
            borderRightColor: 'transparent',
            borderBottomColor: color,
          }}
        />
      )}
    </View>
  );
}

export function Tag({ label, icon, tone = 'muted' }: { label: string; icon?: IconName; tone?: 'muted' | 'accent' }) {
  const theme = useTheme();
  const color = tone === 'accent' ? theme.accent : theme.textSecondary;
  return (
    <View style={[styles.tag, { backgroundColor: tone === 'accent' ? theme.accentSoft : theme.backgroundElement }]}>
      {icon ? <Icon name={icon} size={12} color={color} /> : null}
      <Text style={{ color, fontSize: 12, fontWeight: '600' }}>{label}</Text>
    </View>
  );
}

/* ----------------------------------------------------------------- styles */

const styles = StyleSheet.create({
  scroll: { padding: 16, paddingBottom: 40, alignItems: 'center' },
  inner: { width: '100%', maxWidth: MaxContentWidth, gap: 12 },
  footer: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
  },
  steps: { flexDirection: 'row', gap: 6, marginBottom: 4 },
  step: { flex: 1, gap: 6 },
  stepBar: { height: 4, borderRadius: 2 },
  display: { fontSize: 32, fontWeight: '800', lineHeight: 38, letterSpacing: -0.5 },
  title: { fontSize: 24, fontWeight: '800', lineHeight: 30, letterSpacing: -0.3 },
  heading: { fontSize: 17, fontWeight: '700', lineHeight: 22 },
  body: { fontSize: 16, lineHeight: 22 },
  small: { fontSize: 13, lineHeight: 18 },
  label: { fontSize: 11, lineHeight: 14, fontWeight: '700', letterSpacing: 0.6, textTransform: 'uppercase' },
  card: {
    borderRadius: 18,
    padding: 16,
    gap: 12,
    borderWidth: StyleSheet.hairlineWidth,
    boxShadow: '0 1px 2px rgba(5, 31, 32, 0.05), 0 4px 16px rgba(5, 31, 32, 0.05)',
  },
  button: {
    flexDirection: 'row',
    gap: 8,
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 14,
    paddingHorizontal: 18,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 52,
  },
  buttonSmall: { minHeight: 38, paddingVertical: 8, paddingHorizontal: 12, borderRadius: 10 },
  buttonText: { fontSize: 16, fontWeight: '700' },
  iconButton: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 999,
    borderWidth: 1.5,
    paddingVertical: 7,
    paddingHorizontal: 12,
  },
  segmented: { flexDirection: 'row', borderRadius: 10, padding: 3, flex: 1 },
  segment: {
    flex: 1,
    flexDirection: 'row',
    gap: 4,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 7,
    borderRadius: 8,
  },
  dietToggle: {
    width: 38,
    height: 38,
    borderRadius: 10,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  input: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 11, fontSize: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  banner: { flexDirection: 'row', gap: 10, alignItems: 'flex-start', borderRadius: 12, padding: 12 },
  tag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
});
