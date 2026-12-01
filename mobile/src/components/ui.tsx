import type { ReactNode } from "react";
import {
  ActivityIndicator,
  Image,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { colors, fonts, radius, space } from "@/theme";

type ButtonProps = {
  title: string;
  onPress?: () => void;
  variant?: "primary" | "cta" | "outline" | "ghost";
  loading?: boolean;
  disabled?: boolean;
  icon?: keyof typeof Ionicons.glyphMap;
  style?: StyleProp<ViewStyle>;
};

export function BrandMark() {
  return (
    <Image
      source={require("../../assets/salyan_logo_HD_transparent.png")}
      accessibilityLabel="Salyan Mini Micro logo"
      resizeMode="contain"
      style={{ width: 36, height: 36, borderRadius: radius.pill, backgroundColor: colors.white }}
    />
  );
}

export function Button({ title, onPress, variant = "primary", loading, disabled, icon, style }: ButtonProps) {
  const fg = variant === "primary" ? colors.white : variant === "cta" ? colors.heading : colors.primary;
  const off = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!off, busy: !!loading }}
      onPress={onPress}
      disabled={off}
      style={({ pressed }) => [
        styles.button,
        variant === "primary" && { backgroundColor: pressed ? colors.primaryDark : colors.primary },
        variant === "cta" && { backgroundColor: pressed ? colors.ctaDark : colors.cta },
        variant === "outline" && [styles.outline, pressed && { backgroundColor: colors.tint }],
        variant === "ghost" && [styles.ghost, pressed && { opacity: 0.6 }],
        off && { opacity: 0.55 },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <>
          {icon && <Ionicons name={icon} size={18} color={fg} />}
          <Text style={[styles.buttonText, { color: fg }]}>{title}</Text>
        </>
      )}
    </Pressable>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function Field({ label, error, ...input }: TextInputProps & { label: string; error?: string | null }) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        placeholderTextColor={colors.subtle}
        {...input}
        accessibilityLabel={label}
        style={[styles.input, !!error && { borderColor: colors.danger }, input.style]}
      />
      {!!error && <Text style={styles.fieldError}>{error}</Text>}
    </View>
  );
}

export function ErrorBanner({ message }: { message?: string | null }) {
  if (!message) return null;
  return (
    <View style={styles.errorBanner} accessibilityRole="alert">
      <Ionicons name="alert-circle" size={18} color={colors.danger} />
      <Text style={styles.errorText}>{message}</Text>
    </View>
  );
}

export function Badge({ label, tone = "primary" }: { label: string; tone?: "primary" | "warn" | "success" | "muted" }) {
  const palette = {
    primary: [colors.tint, colors.primary],
    warn: [colors.help, colors.danger],
    success: [colors.successBg, colors.success],
    muted: [colors.lineSoft, colors.subtle],
  }[tone];
  return (
    <View style={[styles.badge, { backgroundColor: palette[0] }]}>
      <Text style={[styles.badgeText, { color: palette[1] }]}>{label}</Text>
    </View>
  );
}

export function Loading({ label = "Loading…" }: { label?: string }) {
  return (
    <View style={styles.center}>
      <ActivityIndicator size="large" color={colors.primary} />
      <Text style={styles.muted}>{label}</Text>
    </View>
  );
}

export function EmptyState({
  icon,
  title,
  message,
  action,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  message?: string;
  action?: ReactNode;
}) {
  return (
    <View style={styles.center}>
      <View style={styles.emptyIcon}>
        <Ionicons name={icon} size={32} color={colors.primary} />
      </View>
      <Text style={styles.emptyTitle}>{title}</Text>
      {!!message && <Text style={[styles.muted, { textAlign: "center" }]}>{message}</Text>}
      {action}
    </View>
  );
}

export function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={[styles.rowValue, strong && { fontSize: 18, fontFamily: fonts.extraBold, color: colors.primary }]}>{value}</Text>
    </View>
  );
}

export const styles = StyleSheet.create({
  button: {
    minHeight: 50,
    borderRadius: radius.md,
    paddingHorizontal: space.lg,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: space.sm,
  },
  outline: { borderWidth: 1.5, borderColor: colors.primary, backgroundColor: colors.white },
  ghost: { backgroundColor: "transparent", minHeight: 40 },
  buttonText: { fontSize: 16, fontFamily: fonts.bold },
  card: {
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    padding: space.lg,
    gap: space.md,
  },
  label: { fontSize: 16, fontFamily: fonts.medium, color: colors.body },
  input: {
    minHeight: 50,
    borderWidth: 1.5,
    borderColor: colors.field,
    borderRadius: radius.md,
    paddingHorizontal: space.md,
    fontSize: 16,
    fontFamily: fonts.regular,
    color: colors.heading,
    backgroundColor: colors.white,
  },
  fieldError: { color: colors.danger, fontSize: 16, fontFamily: fonts.regular },
  errorBanner: {
    flexDirection: "row",
    gap: space.sm,
    alignItems: "flex-start",
    backgroundColor: colors.dangerBg,
    borderRadius: radius.md,
    padding: space.md,
  },
  errorText: { color: colors.danger, flex: 1, fontSize: 16, fontFamily: fonts.regular },
  badge: { alignSelf: "flex-start", borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 3 },
  badgeText: { fontSize: 16, fontFamily: fonts.bold },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: space.md, padding: space.xl },
  muted: { color: colors.subtle, fontSize: 16, fontFamily: fonts.regular },
  emptyIcon: { backgroundColor: colors.tint, borderRadius: radius.pill, padding: space.lg },
  emptyTitle: { fontSize: 18, fontFamily: fonts.extraBold, color: colors.heading },
  row: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: space.md },
  rowLabel: { color: colors.subtle, fontSize: 16, fontFamily: fonts.regular },
  rowValue: { color: colors.heading, fontSize: 16, fontFamily: fonts.medium, flexShrink: 1, textAlign: "right" },
  h1: { fontSize: 24, fontFamily: fonts.extraBold, color: colors.heading },
  h2: { fontSize: 18, fontFamily: fonts.extraBold, color: colors.heading },
  screen: { flex: 1, backgroundColor: colors.surface },
  content: { padding: space.lg, gap: space.lg },
});
