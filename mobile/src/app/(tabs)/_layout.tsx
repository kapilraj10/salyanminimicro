import { Tabs } from "expo-router";
import Ionicons from "@expo/vector-icons/Ionicons";
import { BrandMark } from "@/components/ui";
import { colors, fonts } from "@/theme";

export default function TabLayout() {
  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.subtle,
        tabBarLabelStyle: { fontFamily: fonts.medium, fontSize: 16 },
        tabBarStyle: { backgroundColor: colors.white, borderTopColor: colors.line },
        headerStyle: { backgroundColor: colors.primary },
        headerTintColor: colors.white,
        headerTitleStyle: { color: colors.white, fontFamily: fonts.extraBold },
        headerLeft: () => <BrandMark />,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "Book",
          headerShown: false,
          tabBarIcon: ({ color, size, focused }) => <Ionicons name={focused ? "bus" : "bus-outline"} size={size} color={color as string} />,
        }}
      />
      <Tabs.Screen
        name="tickets"
        options={{
          title: "My tickets",
          tabBarIcon: ({ color, size, focused }) => (
            <Ionicons name={focused ? "ticket" : "ticket-outline"} size={size} color={color as string} />
          ),
        }}
      />
      <Tabs.Screen
        name="account"
        options={{
          title: "Account",
          tabBarIcon: ({ color, size, focused }) => (
            <Ionicons name={focused ? "person-circle" : "person-circle-outline"} size={size} color={color as string} />
          ),
        }}
      />
    </Tabs>
  );
}
