import { Stack } from 'expo-router';
import { VendorShell } from '@/features/vendor/VendorLayout';

// Web parity: app/(dashboard)/vendor — every vendor page renders inside the
// same shell (collapsible sidebar + dynamic content), matching the web layout.
export default function VendorLayout() {
  return (
    <VendorShell>
      <Stack screenOptions={{ headerShown: false }} />
    </VendorShell>
  );
}
