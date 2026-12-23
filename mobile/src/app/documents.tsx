import { useEffect } from "react";
import { Alert, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useAuthStore } from "@/store/auth";
import { api, errorMessage, get, post } from "@/lib/api";
import {
  dateFields,
  dualDate,
  kinds,
  nepaliKinds,
  stamp,
  statusLabel,
  type Fleet,
  type Notice,
  type Kind,
  type Revision,
} from "@/lib/renewals";
import { Card, Button, ErrorBanner, Loading, styles as ui } from "@/components/ui";
import { colors } from "@/theme";

async function openFile(id: string) {
  try {
    const web = Platform.OS === "web";
    const res = await api.get("/renewals/files/" + id, { responseType: web ? "blob" : "arraybuffer" });
    const mime = String(res.headers["content-type"]).split(";")[0];
    const name = "document-" + id + "." + mime.split("/")[1];
    if (web) {
      const a = document.createElement("a");
      a.download = name;
      a.href = URL.createObjectURL(res.data);
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 30000);
      return;
    }
    const { File, Paths } = await import("expo-file-system");
    const { shareAsync } = await import("expo-sharing");
    const file = new File(Paths.cache, name);
    file.write(new Uint8Array(res.data));
    try {
      await shareAsync(file.uri, { mimeType: mime });
    } finally {
      if (file.exists) file.delete();
    }
  } catch {
    Alert.alert("Document unavailable", "Refresh the vehicle list and try again.");
  }
}

const tones = { VALID: "#127341", UPCOMING: "#965100", EXPIRED: "#B42318" };
const names = { VALID: "Valid", UPCOMING: "Expiring soon", EXPIRED: "Expired" };

export default function Documents() {
  const user = useAuthStore((s) => s.user);
  if (user?.role !== "DRIVER")
    return (
      <View style={ui.content}>
        <Text style={ui.h2}>Sign in with your driver account.</Text>
      </View>
    );
  return <Inbox key={user.id} driverId={user.id} />;
}

function Inbox({ driverId }: { driverId: string }) {
  const { id, notice } = useLocalSearchParams<{ id?: string; notice?: string }>();
  const client = useQueryClient();
  const key = ["driver", driverId];
  const fleet = useQuery({
    queryKey: [...key, "fleet"],
    queryFn: () => get<Fleet>("/renewals"),
    refetchInterval: 30000,
    staleTime: 0,
  });
  const notices = useQuery({
    queryKey: [...key, "notifications"],
    queryFn: () => get<Notice[]>("/renewals/notifications"),
    refetchInterval: 30000,
  });
  const push = useQuery<string>({ queryKey: ["push", driverId], enabled: false });
  const car = fleet.data?.vehicles.find((v) => v.documents.some((d) => d.id === id));
  const doc = car?.documents.find((d) => d.id === id);
  const history = useQuery({
    queryKey: [...key, "history", id],
    queryFn: () => get<Revision[]>("/renewals/documents/" + id + "/history"),
    enabled: !!doc,
  });
  const unread = notices.data?.some((n) => n.id === notice && n.documentId === id && !n.readAt);
  useEffect(() => {
    if (!unread || !notice || !doc) return;
    void post("/renewals/notifications/" + notice + "/read")
      .then(() => client.invalidateQueries({ queryKey: ["driver", driverId, "notifications"] }))
      .catch(() => {});
  }, [unread, notice, doc, driverId, client]);
  if (fleet.isLoading) return <Loading />;
  const refresh = () => void client.invalidateQueries({ queryKey: key });
  if (fleet.error || !fleet.data)
    return (
      <View style={ui.content}>
        <ErrorBanner message={errorMessage(fleet.error)} />
        <Button title="Retry" onPress={refresh} />
      </View>
    );
  return (
    <ScrollView
      style={ui.screen}
      contentContainerStyle={ui.content}
      refreshControl={<RefreshControl refreshing={fleet.isRefetching} onRefresh={refresh} />}
    >
      {id && <Button title="All vehicles" variant="outline" onPress={() => router.replace("/documents")} />}
      {id && !doc && <ErrorBanner message="Document unavailable. Check your vehicle assignment." />}
      {!id && !fleet.data.vehicles.length && (
        <Card>
          <Text style={ui.h2}>No assigned vehicles</Text>
          <Text style={ui.muted}>Ask your administrator to assign your vehicle.</Text>
        </Card>
      )}
      {!id &&
        fleet.data.vehicles.map((v) => (
          <Card key={v.id}>
            <View style={s.line}>
              <Ionicons name="bus-outline" size={24} color={colors.primary} />
              <Text style={ui.h2}>{v.plateNumber}</Text>
            </View>
            {(Object.keys(kinds) as Kind[]).map((kind) => {
              const d = v.documents.find((item) => item.kind === kind);
              return (
                <Pressable
                  key={kind}
                  disabled={!d}
                  accessibilityRole="button"
                  style={s.row}
                  onPress={() => d && router.push({ pathname: "/documents", params: { id: d.id } })}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={s.title}>
                      {kinds[kind]} · {nepaliKinds[kind]}
                    </Text>
                    {d ? (
                      <>
                        <Text style={ui.muted}>{dualDate(d.expiry)}</Text>
                        <Text style={[s.title, { color: tones[d.status] }]}>
                          {names[d.status]} · {statusLabel(d)}
                        </Text>
                      </>
                    ) : (
                      <Text style={ui.muted}>No record yet</Text>
                    )}
                  </View>
                  {!!d && <Ionicons name="chevron-forward" size={20} color={colors.primary} />}
                </Pressable>
              );
            })}
          </Card>
        ))}
      {doc && car && (
        <Card>
          <Text style={ui.h2}>
            {car.plateNumber} · {kinds[doc.kind]}
          </Text>
          <Text style={[s.title, { color: tones[doc.status] }]}>
            {names[doc.status]} · {statusLabel(doc)}
          </Text>
          <Text style={s.title}>{doc.number}</Text>
          {(Object.keys(dateFields) as (keyof typeof dateFields)[]).map((k) => (
            <View key={k}>
              <Text style={ui.muted}>{dateFields[k]}</Text>
              <Text style={s.title}>{dualDate(doc[k])}</Text>
            </View>
          ))}
          {!!doc.remarks && <Text style={ui.muted}>{doc.remarks}</Text>}
          {!!doc.fileId && <Button title="Open document" onPress={() => void openFile(doc.fileId!)} />}
        </Card>
      )}
      <View style={s.line}>
        <Ionicons name="notifications-outline" size={22} color={colors.primary} />
        <Text style={ui.h2}>Notification history</Text>
      </View>
      {!!push.data && <Text style={ui.muted}>{push.data}</Text>}
      {notices.error ? (
        <ErrorBanner message={errorMessage(notices.error)} />
      ) : (
        <Card>
          {!notices.data?.some((n) => !id || n.documentId === id) && <Text style={ui.muted}>No reminders yet.</Text>}
          {notices.data
            ?.filter((n) => !id || n.documentId === id)
            .map((n) => (
              <Pressable
                key={n.id}
                accessibilityRole="button"
                onPress={() => router.push({ pathname: "/documents", params: { id: n.documentId, notice: n.id } })}
                style={s.row}
              >
                <View style={{ flex: 1 }}>
                  <Text style={s.title}>{n.title}</Text>
                  <Text style={ui.muted}>{n.message}</Text>
                  <Text style={{ color: colors.primary }}>
                    {stamp(n.createdAt)} · {n.readAt ? "Read" : "Unread"}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={20} color={colors.primary} />
              </Pressable>
            ))}
        </Card>
      )}
      {doc && (
        <Card>
          <Text style={ui.h2}>Renewal history</Text>
          {history.error && <ErrorBanner message={errorMessage(history.error)} />}
          {history.data?.map((r) => (
            <View key={r.id}>
              <Text style={s.title}>
                {r.action} · {stamp(r.createdAt)}
              </Text>
              <Text style={ui.muted}>
                {r.snapshot.number} · {dualDate(r.snapshot.expiry)}
              </Text>
            </View>
          ))}
        </Card>
      )}
    </ScrollView>
  );
}
const s = StyleSheet.create({
  line: { flexDirection: "row", gap: 8, alignItems: "center" },
  title: { color: colors.heading, fontSize: 16, fontWeight: "700" },
  row: {
    flexDirection: "row",
    gap: 8,
    alignItems: "center",
    borderTopWidth: 1,
    borderTopColor: colors.line,
    paddingTop: 14,
    minHeight: 52,
  },
});
