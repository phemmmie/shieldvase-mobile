import { Stack } from 'expo-router';
import { AuthFlow } from '@/features/auth/AuthFlow';

// Web parity: /auth — one page containing the auth card (Login ⇄ Register
// ⇄ user-type ⇄ success). Rendered as a full page, not a modal.
export default function SignInScreen() {
  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <AuthFlow initialTab="login" />
    </>
  );
}
