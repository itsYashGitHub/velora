import { Redirect, Stack } from "expo-router";
import { useAuth } from "@/lib/auth";

export default function AppLayout() {
  const { status } = useAuth();

  if (status === "unauthenticated") {
    return <Redirect href="/login" />;
  }

  return <Stack screenOptions={{ headerShown: false }} />;
}
