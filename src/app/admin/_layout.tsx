import { Stack } from 'expo-router';
import { AdminShell } from '@/features/admin/AdminLayout';

// Web parity: app/(dashboard)/admin — every admin page renders inside the same
// shell (collapsible grouped sidebar + dynamic content).
export default function AdminLayout() {
  return (
    <AdminShell>
      <Stack screenOptions={{ headerShown: false }} />
    </AdminShell>
  );
}
