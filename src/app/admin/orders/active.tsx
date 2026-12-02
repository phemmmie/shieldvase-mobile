import AdminOrdersScreen from '../orders';

// Web parity: views/admin/orders/ActiveOrdersPage.tsx — same table scoped to
// in-flight statuses ('pending','confirmed','processing','packed','in_transit'
// on web; 'shipped' added for the mobile status vocabulary).
const ACTIVE = ['pending', 'confirmed', 'processing', 'packed', 'in_transit', 'shipped'] as const;

export default function ActiveOrdersScreen() {
  return (
    <AdminOrdersScreen
      fixedStatuses={ACTIVE}
      title="Active Orders"
      subtitle="Manage and track ongoing orders"
    />
  );
}
