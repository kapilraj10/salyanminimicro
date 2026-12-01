import { useState } from "react";
import { FlatList, Modal, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Ionicons from "@expo/vector-icons/Ionicons";
import { placeLabel } from "@/lib/format";
import { colors, fonts, radius, space } from "@/theme";

/** A tappable field that opens a searchable list of places. */
export function PlacePicker({
  label,
  value,
  places,
  onChange,
  icon,
}: {
  label: string;
  value: string;
  places: string[];
  onChange: (place: string) => void;
  icon: keyof typeof Ionicons.glyphMap;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const filtered = places.filter((p) => placeLabel(p).toLowerCase().includes(query.trim().toLowerCase()));

  const close = () => {
    setOpen(false);
    setQuery("");
  };

  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${value ? placeLabel(value) : "not chosen"}`}
        style={({ pressed }) => [styles.field, pressed && { backgroundColor: colors.tint }]}
      >
        <Ionicons name={icon} size={20} color={colors.primary} />
        <View style={{ flex: 1 }}>
          <Text style={styles.label}>{label}</Text>
          <Text style={[styles.value, !value && { color: colors.subtle }]} numberOfLines={1}>
            {value ? placeLabel(value) : "Choose place"}
          </Text>
        </View>
        <Ionicons name="chevron-down" size={18} color={colors.subtle} />
      </Pressable>

      <Modal visible={open} animationType="slide" presentationStyle="pageSheet" onRequestClose={close}>
        <SafeAreaView style={{ flex: 1, backgroundColor: colors.white }} edges={["top", "bottom"]}>
          <View style={styles.sheetHeader}>
            <Text style={styles.sheetTitle}>{label}</Text>
            <Pressable onPress={close} hitSlop={12} accessibilityRole="button" accessibilityLabel="Close">
              <Ionicons name="close" size={26} color={colors.heading} />
            </Pressable>
          </View>
          <View style={styles.searchBox}>
            <Ionicons name="search" size={18} color={colors.subtle} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Search places"
              placeholderTextColor={colors.subtle}
              style={{ flex: 1, fontSize: 16, fontFamily: fonts.regular, color: colors.heading, paddingVertical: 10 }}
              autoFocus
            />
          </View>
          <FlatList
            data={filtered}
            keyExtractor={(p) => p}
            keyboardShouldPersistTaps="handled"
            ListEmptyComponent={<Text style={styles.empty}>No matching places</Text>}
            renderItem={({ item }) => (
              <Pressable
                onPress={() => {
                  onChange(item);
                  close();
                }}
                style={({ pressed }) => [styles.option, pressed && { backgroundColor: colors.tint }]}
              >
                <Ionicons name="location-outline" size={20} color={colors.primary} />
                <Text style={styles.optionText}>{placeLabel(item)}</Text>
                {item === value && <Ionicons name="checkmark" size={20} color={colors.primary} />}
              </Pressable>
            )}
          />
        </SafeAreaView>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  field: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    borderWidth: 1.5,
    borderColor: colors.field,
    borderRadius: radius.md,
    paddingHorizontal: space.md,
    paddingVertical: 10,
    backgroundColor: colors.white,
  },
  label: { fontSize: 16, color: colors.subtle, fontFamily: fonts.medium },
  value: { fontSize: 17, color: colors.heading, fontFamily: fonts.bold },
  sheetHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", padding: space.lg },
  sheetTitle: { fontSize: 20, fontFamily: fonts.extraBold, color: colors.heading },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    marginHorizontal: space.lg,
    marginBottom: space.sm,
    paddingHorizontal: space.md,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
  },
  option: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    paddingHorizontal: space.lg,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: colors.lineSoft,
  },
  optionText: { flex: 1, fontSize: 16, fontFamily: fonts.regular, color: colors.heading },
  empty: { textAlign: "center", color: colors.subtle, fontSize: 16, fontFamily: fonts.regular, padding: space.xl },
});
