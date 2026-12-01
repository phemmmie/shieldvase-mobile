import { Stack } from 'expo-router';
import { SmeShell } from '@/features/sme/SmeLayout';

// Web parity: app/(dashboard)/sme — every SME page renders inside the same
// shell (collapsible sidebar + dynamic content), matching the web layout.
export default function SmeLayout() {
  return (
    <SmeShell>
      <Stack screenOptions={{ headerShown: false }} />
    </SmeShell>
  );
}
