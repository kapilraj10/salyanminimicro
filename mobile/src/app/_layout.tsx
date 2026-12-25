import { DriverAlerts } from "@/components/DriverAlerts";
import { useEffect, useState } from "react";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Mukta_400Regular,
  Mukta_500Medium,
  Mukta_600SemiBold,
  Mukta_700Bold,
  Mukta_800ExtraBold,
  useFonts,
} from "@expo-google-fonts/mukta";
import { useAuthStore } from "@/store/auth";
import { BrandMark, Loading } from "@/components/ui";
import { colors, fonts } from "@/theme";

export default function RootLayout() {
  const [queryClient] = useState(
    () => new QueryClient({ defaultOptions: { queries: { retry: 1, staleTime: 30_000 } } }),
  );
  const hydrated = useAuthStore((s) => s.hydrated);
  const [fontsLoaded, fontError] = useFonts({
    [fonts.regular]: Mukta_400Regular,
    [fonts.medium]: Mukta_500Medium,
    [fonts.semiBold]: Mukta_600SemiBold,
    [fonts.bold]: Mukta_700Bold,
    [fonts.extraBold]: Mukta_800ExtraBold,
  });

  useEffect(() => {
    void useAuthStore.getState().hydrate();
  }, []);

  if (fontError) throw fontError;
  if (!hydrated || !fontsLoaded) return <Loading label="Starting…" />;

  return (
    <QueryClientProvider client={queryClient}>
      <StatusBar style="light" />
      <DriverAlerts />
      <Stack
        screenOptions={{
          headerTransparent: false,
          headerStyle: { backgroundColor: colors.primary },
          headerTintColor: colors.white,
          headerTitleStyle: { color: colors.white, fontFamily: fonts.bold },
          headerLeft: () => <BrandMark />,
          headerBackButtonDisplayMode: "minimal",
          contentStyle: { backgroundColor: colors.surface },
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="documents" options={{ title: "My Vehicle Documents" }} />
        <Stack.Screen name="driver-trips" options={{ title: "My Trips" }} />
        <Stack.Screen name="search" options={{ title: "Available trips" }} />
        <Stack.Screen name="book/[id]" options={{ title: "Choose seats" }} />
        <Stack.Screen name="payment/[id]" options={{ title: "Payment" }} />
        <Stack.Screen name="ticket/[id]" options={{ title: "Ticket" }} />
        <Stack.Screen name="login" options={{ title: "Log in", presentation: "modal" }} />
        <Stack.Screen name="register" options={{ title: "Create account", presentation: "modal" }} />
      </Stack>
    </QueryClientProvider>
  );
}
