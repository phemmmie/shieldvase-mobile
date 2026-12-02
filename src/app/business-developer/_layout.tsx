import { Stack } from 'expo-router';
import { BizDevShell } from '@/features/bizdev/BizDevLayout';

// Web parity: app/(dashboard)/business-developer — every bizdev page renders
// inside the same shell (collapsible sidebar + dynamic content).
export default function BizDevLayout() {
  return (
    <BizDevShell>
      <Stack screenOptions={{ headerShown: false }} />
    </BizDevShell>
  );
}
