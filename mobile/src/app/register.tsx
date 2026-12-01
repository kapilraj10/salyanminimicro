import { useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, Text } from "react-native";
import { router } from "expo-router";
import { useMutation } from "@tanstack/react-query";
import { errorMessage, post, type AuthResult } from "@/lib/api";
import { isValidPhone } from "@/lib/format";
import { Button, ErrorBanner, Field, styles as ui } from "@/components/ui";
import { useAuthStore } from "@/store/auth";
import { colors, fonts } from "@/theme";

type Errors = Partial<Record<"name" | "phone" | "email" | "password", string>>;

export default function RegisterScreen() {
  const login = useAuthStore((s) => s.login);
  const [form, setForm] = useState({ name: "", phone: "", email: "", password: "" });
  const [errors, setErrors] = useState<Errors>({});
  const set = (key: keyof typeof form) => (value: string) => setForm((f) => ({ ...f, [key]: value }));

  const mutation = useMutation({
    mutationFn: () =>
      post<AuthResult>("/auth/register", {
        name: form.name.trim(),
        phone: form.phone.trim(),
        email: form.email.trim() || undefined,
        password: form.password,
      }),
    onSuccess: async ({ token, user }) => {
      await login(token, user);
      router.back();
    },
  });

  const submit = () => {
    const next: Errors = {};
    if (form.name.trim().length < 2) next.name = "Name is too short";
    if (!isValidPhone(form.phone)) next.phone = "Enter a valid 10-digit mobile number starting with 9";
    if (form.email.trim() && !/^\S+@\S+\.\S+$/.test(form.email.trim())) next.email = "Enter a valid email";
    if (form.password.length < 6) next.password = "Password must be at least 6 characters";
    setErrors(next);
    if (!Object.keys(next).length) mutation.mutate();
  };

  return (
    <KeyboardAvoidingView style={ui.screen} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView contentContainerStyle={ui.content} keyboardShouldPersistTaps="handled">
        <Text style={ui.h1}>Create your account</Text>
        <Text style={{ color: colors.body, fontFamily: fonts.regular, fontSize: 16 }}>It takes a minute. Your tickets will be saved to your account.</Text>
        <Field label="Full name" value={form.name} onChangeText={set("name")} error={errors.name} autoComplete="name" textContentType="name" />
        <Field
          label="Mobile number"
          value={form.phone}
          onChangeText={(v) => set("phone")(v.replace(/\D/g, "").slice(0, 10))}
          error={errors.phone}
          keyboardType="phone-pad"
          autoComplete="tel"
          textContentType="telephoneNumber"
          placeholder="98XXXXXXXX"
        />
        <Field
          label="Email (optional)"
          value={form.email}
          onChangeText={set("email")}
          error={errors.email}
          keyboardType="email-address"
          autoCapitalize="none"
          autoComplete="email"
          textContentType="emailAddress"
        />
        <Field
          label="Password"
          value={form.password}
          onChangeText={set("password")}
          error={errors.password}
          secureTextEntry
          autoComplete="new-password"
          textContentType="newPassword"
          onSubmitEditing={submit}
        />
        <ErrorBanner message={mutation.error ? errorMessage(mutation.error) : null} />
        <Button title="Create account" loading={mutation.isPending} onPress={submit} />
        <Button title="Already have an account? Log in" variant="ghost" onPress={() => router.replace("/login")} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
