import { useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, Text } from "react-native";
import { router } from "expo-router";
import { useMutation } from "@tanstack/react-query";
import { errorMessage, post, type AuthResult } from "@/lib/api";
import { Button, ErrorBanner, Field, styles as ui } from "@/components/ui";
import { useAuthStore } from "@/store/auth";
import { colors, fonts } from "@/theme";

export default function LoginScreen() {
  const login = useAuthStore((s) => s.login);
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: () => post<AuthResult>("/auth/login", { identifier: identifier.trim(), password }),
    onSuccess: async ({ token, user }) => {
      await login(token, user);
      router.back();
    },
  });

  const submit = () => {
    if (!identifier.trim() || !password) return setFormError("Enter your mobile number (or email) and password.");
    setFormError(null);
    mutation.mutate();
  };

  return (
    <KeyboardAvoidingView style={ui.screen} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView contentContainerStyle={ui.content} keyboardShouldPersistTaps="handled">
        <Text style={ui.h1}>Welcome back</Text>
        <Text style={{ color: colors.body, fontFamily: fonts.regular, fontSize: 16 }}>Log in to book seats and see your tickets.</Text>
        <Field
          label="Mobile number or email"
          value={identifier}
          onChangeText={setIdentifier}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="username"
          textContentType="username"
          placeholder="98XXXXXXXX"
          returnKeyType="next"
        />
        <Field
          label="Password"
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoComplete="current-password"
          textContentType="password"
          returnKeyType="go"
          onSubmitEditing={submit}
        />
        <ErrorBanner message={formError ?? (mutation.error ? errorMessage(mutation.error) : null)} />
        <Button title="Log in" loading={mutation.isPending} onPress={submit} />
        <Button title="New here? Create an account" variant="ghost" onPress={() => router.replace("/register")} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
