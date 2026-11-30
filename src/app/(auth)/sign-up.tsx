import { Stack } from 'expo-router';
import { AuthFlow } from '@/features/auth/AuthFlow';

// Web parity: /auth register tab — same card opened on the register flow
// (user-type selection first, like the web AuthModal).
export default function SignUpScreen() {
  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <AuthFlow initialTab="register" />
    </>
  );
}
