import { Redirect } from 'expo-router';

// Web parity: app/(dashboard)/admin/settings/page.tsx renders RolesPage —
// /admin/settings lands on Admin Roles & Permissions.
export default function AdminSettingsIndex() {
  return <Redirect href="/admin/settings/roles" />;
}
