import { useEffect } from "react";
import { AppState, Platform } from "react-native";
import { router } from "expo-router";
import Constants from "expo-constants";
import { useQueryClient } from "@tanstack/react-query";
import { API_URL } from "@/lib/api";
import { useAuthStore } from "@/store/auth";
import type { NotificationResponse } from "expo-notifications";

export function DriverAlerts() {
  const user = useAuthStore((s) => s.user);
  const token = useAuthStore((s) => s.token);
  const client = useQueryClient();
  useEffect(() => {
    if (user?.role !== "DRIVER" || !token || Platform.OS === "web") return;
    let disposed = false,
      device = "",
      registering = false;
    const subs: { remove: () => void }[] = [];
    const refresh = () => void client.invalidateQueries({ queryKey: ["driver", user.id] });
    const update = async (pushToken: string, active: boolean) => {
      const res = await fetch(API_URL + "/renewals/devices", {
        method: "POST",
        headers: {
          Authorization: "Bearer " + token,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ token: pushToken, active }),
      });
      if (!res.ok) throw Error("Device registration failed");
    };
    const open = (response: NotificationResponse | null) => {
      const data = response?.notification.request.content.data;
      if (!disposed && typeof data?.documentId === "string" && typeof data.noticeId === "string") {
        refresh();
        router.push({ pathname: "/documents", params: { id: data.documentId, notice: data.noticeId } });
      }
    };
    async function setup() {
      const N = await import("expo-notifications");
      if (disposed) return;
      N.setNotificationHandler({
        handleNotification: async () => ({
          shouldPlaySound: true,
          shouldSetBadge: false,
          shouldShowBanner: true,
          shouldShowList: true,
        }),
      });
      subs.push(
        N.addNotificationReceivedListener(refresh),
        N.addNotificationResponseReceivedListener((r) => {
          open(r);
          N.clearLastNotificationResponse();
        }),
      );
      const response = N.getLastNotificationResponse();
      if (response) {
        open(response);
        N.clearLastNotificationResponse();
      }
      if (Platform.OS === "android")
        await N.setNotificationChannelAsync("renewals", {
          name: "Vehicle renewals",
          importance: N.AndroidImportance.HIGH,
        });
      if (disposed) return;
      async function register(prompt = false) {
        if (registering || disposed) return;
        registering = true;
        try {
          let perm = await N.getPermissionsAsync();
          if (prompt && !perm.granted && perm.canAskAgain) perm = await N.requestPermissionsAsync();
          if (!perm.granted) {
            if (device) await update(device, false);
            client.setQueryData(["push", user!.id], "Notifications off · enable in phone settings");
            return;
          }
          const projectId = Constants.easConfig?.projectId ?? Constants.expoConfig?.extra?.eas?.projectId;
          const push = (await N.getExpoPushTokenAsync({ projectId })).data;
          if (disposed) return;
          if (device && device !== push) await update(device, false);
          device = push;
          await update(push, true);
          if (disposed) await update(push, false);
          else client.setQueryData(["push", user!.id], "Device registered");
        } catch {
          client.setQueryData(["push", user!.id], "Push unavailable · check the in-app inbox");
        } finally {
          registering = false;
        }
      }
      subs.push(
        N.addPushTokenListener(() => void register()),
        AppState.addEventListener("change", (s) => {
          if (s === "active") {
            refresh();
            void register();
          }
        }),
      );
      await register(true);
    }
    void setup().catch(() => client.setQueryData(["push", user.id], "Push unavailable · check the in-app inbox"));
    return () => {
      disposed = true;
      subs.forEach((s) => s.remove());
      if (device) void update(device, false).catch(() => {});
      client.removeQueries({ queryKey: ["driver", user.id] });
      client.removeQueries({ queryKey: ["push", user.id] });
    };
  }, [client, user, token]);
  return null;
}
