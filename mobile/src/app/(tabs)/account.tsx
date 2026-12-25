import { Alert, Linking, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import Ionicons from "@expo/vector-icons/Ionicons";
import { get, type Settings } from "@/lib/api";
import { formatPhone } from "@/lib/format";
import { Button, Card, Row, styles as ui } from "@/components/ui";
import { useAuthStore } from "@/store/auth";
import { colors, fonts, radius, space } from "@/theme";

const FALLBACK_PHONE = "9857822922";

export default function AccountScreen() {
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const qc = useQueryClient();
  const settings = useQuery({ queryKey: ["settings"], queryFn: () => get<Settings>("/settings") });
  const contact = settings.data?.contact;
  const phone = contact?.phone || FALLBACK_PHONE;
  const cancellation = settings.data?.policies.cancellation;
  const website = normalizeWebsite(contact?.website);

  const openLink = (url: string) => {
    void Linking.openURL(url).catch(() => {
      Alert.alert("Unable to open link", "Please try again later.");
    });
  };

  const openSection = (section: string) => openLink(`${website}/#${section}`);

  const confirmLogout = () =>
    Alert.alert("Log out?", undefined, [
      { text: "Stay", style: "cancel" },
      {
        text: "Log out",
        style: "destructive",
        onPress: () => {
          void logout();
          qc.removeQueries({ queryKey: ["my-bookings"] });
          qc.removeQueries({ queryKey: ["booking"] });
        },
      },
    ]);

  const requestAccountDeletion = () =>
    Alert.alert(
      "Request account deletion",
      `Call ${formatPhone(phone)} to ask support to delete your account. Your account will not be deleted automatically.`,
      [
        { text: "Cancel", style: "cancel" },
        { text: "Call support", onPress: () => openLink(`tel:${phone}`) },
      ],
    );

  return (
    <ScrollView style={ui.screen} contentContainerStyle={ui.content}>
      {user ? (
        <Card>
          <View style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
            <View
              style={{
                width: 52,
                height: 52,
                borderRadius: radius.pill,
                backgroundColor: colors.tint,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Text style={{ fontSize: 22, fontFamily: fonts.extraBold, color: colors.primary }}>{user.name.charAt(0).toUpperCase()}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={ui.h2}>{user.name}</Text>
              <Text style={ui.muted}>{formatPhone(user.phone)}</Text>
            </View>
          </View>
          {user.email && <Row label="Email" value={user.email} />}
          {user.role === "DRIVER" && <Button title="My Trips" icon="bus-outline" onPress={() => router.push("/driver-trips")} />}
          {user.role === "DRIVER" && <Button title="My Vehicle Documents" icon="documents-outline" onPress={() => router.push("/documents")} />}
          <Button title="Log out" variant="outline" icon="log-out-outline" onPress={confirmLogout} />
        </Card>
      ) : (
        <Card>
          <Text style={ui.h2}>Welcome</Text>
          <Text style={{ color: colors.body, fontFamily: fonts.regular, fontSize: 16 }}>Log in to book seats and keep your tickets on this phone.</Text>
          <Button title="Log in" icon="log-in-outline" onPress={() => router.push("/login")} />
          <Button title="Create account" variant="outline" onPress={() => router.push("/register")} />
        </Card>
      )}

      <Card>
        <Text style={ui.h2}>Help & support</Text>
        <Text style={{ color: colors.body, fontFamily: fonts.regular, fontSize: 16 }}>Questions about a booking or payment? Call us.</Text>
        <Button title={`Call ${formatPhone(phone)}`} variant="outline" icon="call" onPress={() => void Linking.openURL(`tel:${phone}`)} />
        {!!contact?.altPhone && (
          <Button
            title={`Call ${formatPhone(contact.altPhone)}`}
            variant="outline"
            icon="call-outline"
            onPress={() => void Linking.openURL(`tel:${contact.altPhone}`)}
          />
        )}
        {!!contact?.email && <Row label="Email" value={contact.email} />}
        {!!settings.data?.company.address && <Row label="Address" value={settings.data.company.address} />}
        <AccountLink icon="help-circle-outline" label="FAQ" onPress={() => openSection("faq")} />
        <AccountLink icon="call-outline" label="Contact us" onPress={() => openSection("contact")} />
        <AccountLink
          icon="chatbox-ellipses-outline"
          label="Feedback"
          onPress={() =>
            openLink(
              contact?.email
                ? `mailto:${contact.email}?subject=${encodeURIComponent("Feedback")}`
                : `${website}/#contact`,
            )
          }
        />
      </Card>

      <Card style={{ gap: 0, paddingVertical: space.sm }}>
        <Text style={[ui.h2, { marginHorizontal: space.lg, marginBottom: space.sm }]}>About & policies</Text>
        <AccountLink icon="information-circle-outline" label="About us" onPress={() => openSection("about")} />
        <AccountLink icon="shield-checkmark-outline" label="Privacy policy" onPress={() => openSection("privacy")} />
        <AccountLink icon="document-text-outline" label="Terms & conditions" onPress={() => openSection("terms")} />
      </Card>

      {user && (
        <Card style={{ gap: space.sm, borderColor: colors.helpLine }}>
          <Text style={ui.h2}>Delete account</Text>
          <Text style={ui.muted}>Contact support to request account deletion.</Text>
          <AccountLink icon="trash-outline" label="Request account deletion" onPress={requestAccountDeletion} danger />
        </Card>
      )}

      {!!cancellation && (
        <Card>
          <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
            <Ionicons name="document-text-outline" size={20} color={colors.primary} />
            <Text style={ui.h2}>Cancellation policy</Text>
          </View>
          <Text style={{ color: colors.body, fontFamily: fonts.regular, fontSize: 16, lineHeight: 24 }}>{cancellation}</Text>
        </Card>
      )}
    </ScrollView>
  );
}

function AccountLink({
  icon,
  label,
  onPress,
  danger = false,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  danger?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.accountLink, pressed && { backgroundColor: colors.surface }]}
    >
      <Ionicons name={icon} size={20} color={danger ? colors.danger : colors.primary} />
      <Text style={[styles.accountLinkText, danger && { color: colors.danger }]}>{label}</Text>
      <Ionicons name="chevron-forward" size={18} color={colors.subtle} />
    </Pressable>
  );
}

function normalizeWebsite(value?: string) {
  const website = value?.trim() || "https://salyanminimicro.com.np";
  return (/^https?:\/\//i.test(website) ? website : `https://${website}`).replace(/\/+$/, "");
}

const styles = StyleSheet.create({
  accountLink: {
    minHeight: 52,
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    paddingHorizontal: space.lg,
    borderTopWidth: 1,
    borderTopColor: colors.lineSoft,
  },
  accountLinkText: {
    flex: 1,
    color: colors.body,
    fontFamily: fonts.medium,
    fontSize: 16,
  },
});
