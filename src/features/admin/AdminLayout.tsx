import React, { useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import Animated, { FadeIn, SlideInLeft, SlideOutLeft } from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { useCanGoBack, usePathname, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '@/features/auth/AuthContext';
import { colors, radius, shadows, spacing, typography } from '@/theme';

// Web parity: components/admin/AdminSidebar.tsx + config/menuItems.tsx. The web
// sidebar is a set of expandable MenuGroups; mobile mirrors it — groups expand
// in the drawer, and the group containing the active route opens on its own.
// Persistent collapsible rail on wide screens, slide-over drawer on phones.

const SIDEBAR_W = 280;
const SIDEBAR_COLLAPSED_W = 76;
const WIDE_BREAKPOINT = 900;

export type AdminMenuLeaf = {
  title: string;
  icon: keyof typeof Ionicons.glyphMap;
  href: string;
  description: string;
};

export type AdminMenuGroup = {
  key: string;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  items: AdminMenuLeaf[];
};

// Groups verbatim from web menuItems (icons mapped to Ionicons). Leaves only
// include routes ported to mobile — new ones are appended per parity batch.
export const ADMIN_MENU: AdminMenuGroup[] = [
  {
    key: 'dashboard', label: 'Dashboard', icon: 'grid-outline',
    items: [
      { title: 'Overview', icon: 'speedometer-outline', href: '/admin', description: 'Platform KPIs' },
      { title: 'Reports & Insights', icon: 'bar-chart-outline', href: '/admin/reports', description: 'Cross-platform reports' },
    ],
  },
  {
    key: 'activity-security', label: 'Activity & Security', icon: 'pulse-outline',
    items: [
      { title: 'Activity Log', icon: 'clipboard-outline', href: '/admin/activity', description: 'Admin audit trail' },
      { title: 'Order Activity', icon: 'cube-outline', href: '/admin/activity-orders', description: 'Order event stream' },
      { title: 'Users / Phone Lookup', icon: 'search-outline', href: '/admin/phone-lookup', description: 'Find user by phone' },
      { title: 'Security Logs', icon: 'lock-closed-outline', href: '/admin/settings/security', description: 'Audit & alerts' },
    ],
  },
  {
    key: 'bot-ops', label: 'Bot Operations', icon: 'hardware-chip-outline',
    items: [
      { title: 'Overview', icon: 'pulse-outline', href: '/admin/bot-ops', description: 'Bot health & volume' },
      { title: 'Errors & Issues', icon: 'bug-outline', href: '/admin/bot-ops/errors', description: 'Bot error triage' },
      { title: 'Conversations', icon: 'chatbox-ellipses-outline', href: '/admin/bot-ops/conversations', description: 'Chat transcripts' },
      { title: 'Intents', icon: 'bulb-outline', href: '/admin/bot-ops/intents', description: 'Intent coverage' },
    ],
  },
  {
    key: 'products', label: 'Products Management', icon: 'cube-outline',
    items: [
      { title: 'Unified Products', icon: 'albums-outline', href: '/admin/unified-products', description: 'Master catalogue' },
      { title: 'Vendor Products', icon: 'list-outline', href: '/admin/products', description: 'Vendor listings' },
      { title: 'Categories', icon: 'pricetags-outline', href: '/admin/products/categories', description: 'Category tree' },
      { title: 'Cities', icon: 'business-outline', href: '/admin/products/cities', description: 'Delivery coverage' },
      { title: 'Brands', icon: 'storefront-outline', href: '/admin/products/brands', description: 'Product brands' },
      // skipped: Bulk Import/Export — web page is demo UI (mock stats, simulated export)
      { title: 'Media Library (S3)', icon: 'images-outline', href: '/admin/media', description: 'Product & static assets' },
    ],
  },
  {
    key: 'vendors', label: 'Vendors Management', icon: 'storefront-outline',
    items: [
      { title: 'All Vendors', icon: 'people-outline', href: '/admin/vendors', description: 'Vendor directory' },
      { title: 'Suspended Vendors', icon: 'person-remove-outline', href: '/admin/suspended-vendors', description: 'Suspensions & reinstatement' },
      { title: 'Storefronts', icon: 'storefront-outline', href: '/admin/storefronts', description: 'Approve & enquiries' },
    ],
  },
  {
    key: 'data-protection', label: 'Data Protection', icon: 'shield-checkmark-outline',
    items: [
      { title: 'Data Protection', icon: 'shield-checkmark-outline', href: '/admin/data-protection', description: 'Privacy requests' },
    ],
  },
  {
    key: 'smes', label: 'SMEs Management', icon: 'business-outline',
    items: [
      { title: 'All SMEs', icon: 'business-outline', href: '/admin/smes', description: 'SME directory' },
      { title: 'Performance Monitoring', icon: 'pulse-outline', href: '/admin/smes/performance', description: 'Growth & health' },
    ],
  },
  {
    key: 'orders', label: 'Orders & Transactions', icon: 'cart-outline',
    items: [
      { title: 'All Orders', icon: 'basket-outline', href: '/admin/orders', description: 'Full order directory' },
      { title: 'Active Orders', icon: 'basket-outline', href: '/admin/orders/active', description: 'Orders in flight' },
      { title: 'Completed Orders', icon: 'checkmark-circle-outline', href: '/admin/orders/completed', description: 'Delivered orders' },
      { title: 'Canceled Orders', icon: 'close-circle-outline', href: '/admin/orders/canceled', description: 'Cancelled & refunded' },
      { title: 'Disputes', icon: 'warning-outline', href: '/admin/disputes', description: 'Dispute resolution' },
    ],
  },
  {
    key: 'logistics', label: 'Logistics Network', icon: 'bus-outline',
    items: [
      { title: 'Logistics Companies', icon: 'bus-outline', href: '/admin/logistics', description: 'Registered companies' },
      { title: 'Partner Connections', icon: 'people-outline', href: '/admin/logistics/partners', description: 'By onboarding BizDev' },
      { title: 'Tracking & Routes', icon: 'navigate-outline', href: '/admin/logistics-tracking', description: 'Live deliveries' },
      { title: 'Issues & Complaints', icon: 'alert-circle-outline', href: '/admin/logistics-issues', description: 'Logistics escalations' },
      { title: 'Location Optimisation', icon: 'locate-outline', href: '/admin/location-optimisation', description: 'Matching coverage' },
    ],
  },
  {
    key: 'payments', label: 'Payments & Payouts', icon: 'card-outline',
    items: [
      { title: 'Overview', icon: 'stats-chart-outline', href: '/admin/payments', description: 'Payments dashboard' },
      { title: 'Payment Processing', icon: 'card-outline', href: '/admin/payments/processing', description: 'Charges in progress' },
      { title: 'Refunds & Chargebacks', icon: 'refresh-outline', href: '/admin/payments/refunds', description: 'Refund requests' },
      { title: 'Vendor Reconciliation', icon: 'wallet-outline', href: '/admin/payments/reconciliation', description: 'Vendor settlements' },
      { title: 'Deals Payouts', icon: 'people-outline', href: '/admin/payments/deals', description: 'GB/PL settlements' },
      { title: 'Charges & Remittances', icon: 'business-outline', href: '/admin/payments/charges', description: 'Platform charges' },
      { title: 'Transaction History', icon: 'receipt-outline', href: '/admin/payments/history', description: 'All transactions' },
    ],
  },
  {
    key: 'reports', label: 'Reports & Analytics', icon: 'analytics-outline',
    items: [
      { title: 'Revenue Reports', icon: 'bar-chart-outline', href: '/admin/analytics/revenue', description: 'Revenue breakdowns' },
      { title: 'User Engagement', icon: 'person-outline', href: '/admin/analytics/engagement', description: 'Feature usage' },
      { title: 'Vendor Performance', icon: 'star-outline', href: '/admin/analytics/vendors', description: 'Vendor comparisons' },
    ],
  },
  {
    key: 'deals', label: 'Deal Management', icon: 'pricetags-outline',
    items: [
      { title: 'Deal Settlements', icon: 'pricetags-outline', href: '/admin/deals', description: 'Payout eligibility' },
      { title: 'Group Buy Management', icon: 'cart-outline', href: '/admin/deals/group-buy', description: 'Deals & participants' },
      { title: 'Price Lock Management', icon: 'lock-closed-outline', href: '/admin/deals/price-lock', description: 'Deals & reservations' },
    ],
  },
  {
    key: 'settings', label: 'Settings & Permissions', icon: 'settings-outline',
    items: [
      { title: 'Profile', icon: 'person-outline', href: '/admin/settings/profile', description: 'Account & branding' },
      { title: 'Admin Roles', icon: 'shield-outline', href: '/admin/settings/roles', description: 'Roles & permissions' },
      { title: 'Order Charges', icon: 'receipt-outline', href: '/admin/settings/order-charges', description: 'Fees, VAT, rules' },
    ],
  },
  {
    key: 'podcast', label: 'Podcast', icon: 'mic-outline',
    items: [
      { title: 'Episodes', icon: 'list-outline', href: '/admin/podcast', description: 'All episodes' },
      { title: 'Add Episode', icon: 'add-circle-outline', href: '/admin/podcast/new', description: 'New episode' },
    ],
  },
  {
    key: 'faq', label: 'FAQ Management', icon: 'help-circle-outline',
    items: [{ title: 'FAQ Management', icon: 'help-circle-outline', href: '/admin/faq', description: 'Categories & Q&A' }],
  },
  {
    key: 'team', label: 'Team Profiles', icon: 'people-outline',
    items: [{ title: 'Team Profiles', icon: 'people-outline', href: '/admin/team', description: 'Public team page' }],
  },
  {
    key: 'guides', label: 'Guides Management', icon: 'book-outline',
    items: [
      { title: 'All Guides', icon: 'list-outline', href: '/admin/guides', description: 'Published & drafts' },
      { title: 'Add New Guide', icon: 'add-outline', href: '/admin/guides/new', description: 'Create a guide' },
    ],
  },
  {
    key: 'contact', label: 'Contact Management', icon: 'mail-outline',
    items: [
      { title: 'All Submissions', icon: 'chatbubble-outline', href: '/admin/contact-submissions', description: 'Contact form inbox' },
      { title: 'Vendor Messages', icon: 'chatbubbles-outline', href: '/admin/messages', description: 'Vendor conversations' },
    ],
  },
  {
    key: 'rfq', label: 'RFQ Management', icon: 'document-text-outline',
    items: [{ title: 'RFQ Management', icon: 'document-text-outline', href: '/admin/rfq', description: 'Assign & award RFQs' }],
  },
  {
    key: 'bizdev', label: 'BizDev Management', icon: 'briefcase-outline',
    items: [
      { title: 'All Business Developers', icon: 'people-outline', href: '/admin/bizdev', description: 'Manage & invite' },
      { title: 'Performance Analytics', icon: 'stats-chart-outline', href: '/admin/bizdev/analytics', description: 'BizDev KPIs' },
      { title: 'Vendor Connections', icon: 'link-outline', href: '/admin/bizdev/vendors', description: 'Assignments' },
      { title: 'Activity Monitor', icon: 'map-outline', href: '/admin/bizdev/monitoring', description: 'Field activity' },
    ],
  },
  {
    key: 'rewards', label: 'Rewards Management', icon: 'gift-outline',
    items: [{ title: 'Rewards', icon: 'gift-outline', href: '/admin/rewards', description: 'Referral & loyalty' }],
  },
];

const ALL_LEAVES = ADMIN_MENU.flatMap((g) => g.items);

const isActiveHref = (pathname: string, href: string) =>
  pathname === href || pathname.startsWith(`${href}/`);

const titleForPath = (pathname: string) => {
  const item = [...ALL_LEAVES]
    .sort((a, b) => b.href.length - a.href.length)
    .find((i) => isActiveHref(pathname, i.href));
  return item?.title ?? 'Admin';
};

function SidebarBody({
  collapsed,
  onNavigate,
}: {
  collapsed: boolean;
  onNavigate?: () => void;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const { signOut } = useAuth();
  // Web MenuGroup behaviour: the group holding the active route stays open.
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const isOpen = (key: string, hasActive: boolean) => open[key] ?? hasActive;

  const handleSignOut = async () => {
    await signOut();
    onNavigate?.();
    router.replace('/(auth)/sign-in' as any);
  };

  const go = (href: string) => {
    router.push(href as any);
    onNavigate?.();
  };

  return (
    <View style={styles.sidebar}>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingVertical: spacing.md, paddingHorizontal: collapsed ? spacing.sm : spacing.md }}
        showsVerticalScrollIndicator={false}
      >
        {ADMIN_MENU.map((group) => {
          const hasActive = group.items.some((i) => isActiveHref(pathname, i.href));
          const single = group.items.length === 1;
          const expanded = isOpen(group.key, hasActive);

          if (collapsed) {
            // Rail mode: group icon navigates to the group's first leaf.
            const first = group.items[0];
            return (
              <Pressable
                key={group.key}
                onPress={() => go(first.href)}
                style={[styles.navItem, hasActive && styles.navItemActive, { justifyContent: 'center', paddingHorizontal: 0 }]}
              >
                <View style={[styles.navIconWrap, hasActive && styles.navIconWrapActive]}>
                  <Ionicons name={group.icon} size={18} color={hasActive ? colors.textOnPrimary : colors.textMuted} />
                </View>
              </Pressable>
            );
          }

          return (
            <View key={group.key} style={{ marginBottom: 4 }}>
              <Pressable
                onPress={() =>
                  single ? go(group.items[0].href) : setOpen((o) => ({ ...o, [group.key]: !expanded }))
                }
                style={[styles.groupHeader, hasActive && !expanded && { opacity: 1 }]}
              >
                <Ionicons name={group.icon} size={17} color={hasActive ? colors.primary : colors.textMuted} />
                <Text style={[styles.groupLabel, hasActive && { color: colors.primary }]} numberOfLines={1}>
                  {group.label}
                </Text>
                {!single && (
                  <Ionicons name={expanded ? 'chevron-down' : 'chevron-forward'} size={14} color={colors.textMuted} />
                )}
              </Pressable>

              {(single || expanded) &&
                group.items.map((item) => {
                  const active = isActiveHref(pathname, item.href);
                  return (
                    <Pressable
                      key={item.href}
                      onPress={() => go(item.href)}
                      style={[styles.navItem, active && styles.navItemActive, !single && { marginLeft: spacing.sm }]}
                    >
                      <View style={[styles.navIconWrap, active && styles.navIconWrapActive]}>
                        <Ionicons
                          name={item.icon}
                          size={17}
                          color={active ? colors.textOnPrimary : colors.textMuted}
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.navTitle, active && { color: colors.textOnPrimary }]}>
                          {item.title}
                        </Text>
                        <Text style={[styles.navDesc, active && { color: colors.textOnPrimary }]} numberOfLines={1}>
                          {item.description}
                        </Text>
                      </View>
                      {active && <Ionicons name="chevron-forward" size={14} color={colors.textOnPrimary} />}
                    </Pressable>
                  );
                })}
            </View>
          );
        })}
      </ScrollView>

      <View style={{ padding: collapsed ? spacing.sm : spacing.md }}>
        <Pressable
          style={[styles.signOutRow, collapsed && { justifyContent: 'center', paddingHorizontal: 0 }]}
          onPress={handleSignOut}
        >
          <Ionicons name="log-out-outline" size={18} color={colors.destructive} />
          {!collapsed && <Text style={styles.signOutText}>Sign Out</Text>}
        </Pressable>
      </View>
    </View>
  );
}

/**
 * Admin dashboard shell — grouped expandable sidebar mirroring the web
 * AdminSidebar. Mount inside src/app/admin/_layout.tsx.
 */
export function AdminShell({ children }: { children: React.ReactNode }) {
  const insets = useSafeAreaInsets();
  const pathname = usePathname();
  const router = useRouter();
  const canGoBack = useCanGoBack();
  const { width } = useWindowDimensions();
  const wide = width >= WIDE_BREAKPOINT;
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);

  const title = useMemo(() => titleForPath(pathname), [pathname]);

  return (
    <View style={styles.shell}>
      {wide && (
        <View style={[styles.sidebarRail, { width: collapsed ? SIDEBAR_COLLAPSED_W : SIDEBAR_W }]}>
          <SidebarBody collapsed={collapsed} />
        </View>
      )}

      <View style={styles.content}>
        <View style={[styles.topBar, { paddingTop: insets.top + spacing.xs }]}>
          <Pressable
            onPress={() => (wide ? setCollapsed((c) => !c) : setDrawerOpen(true))}
            hitSlop={10}
            style={styles.menuButton}
          >
            <Ionicons name="menu" size={22} color={colors.text} />
          </Pressable>
          {canGoBack && (
            <Pressable onPress={() => router.back()} hitSlop={10} style={styles.menuButton}>
              <Ionicons name="chevron-back" size={22} color={colors.text} />
            </Pressable>
          )}
          <Text style={styles.topTitle} numberOfLines={1}>
            {title}
          </Text>
          {!wide && (
            <Pressable
              onPress={() => router.push('/(tabs)' as any)}
              hitSlop={10}
              style={styles.menuButton}
            >
              <Ionicons name="storefront-outline" size={20} color={colors.textMuted} />
            </Pressable>
          )}
        </View>

        <View style={{ flex: 1 }}>{children}</View>
      </View>

      <Modal
        visible={drawerOpen}
        transparent
        animationType="none"
        onRequestClose={() => setDrawerOpen(false)}
      >
        <View style={styles.drawerRoot}>
          <Animated.View entering={FadeIn.duration(150)} style={styles.drawerBackdrop}>
            <Pressable style={StyleSheet.absoluteFill} onPress={() => setDrawerOpen(false)} />
          </Animated.View>
          <Animated.View
            entering={SlideInLeft.duration(220)}
            exiting={SlideOutLeft.duration(180)}
            style={[styles.drawerPanel, { paddingTop: insets.top }]}
          >
            <View style={styles.drawerHeader}>
              <Text style={styles.drawerTitle}>Admin</Text>
              <Pressable onPress={() => setDrawerOpen(false)} hitSlop={10}>
                <Ionicons name="close" size={22} color={colors.text} />
              </Pressable>
            </View>
            <SidebarBody collapsed={false} onNavigate={() => setDrawerOpen(false)} />
          </Animated.View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  shell: { flex: 1, flexDirection: 'row', backgroundColor: colors.background },
  sidebarRail: {
    backgroundColor: colors.surface,
    borderRightWidth: 1,
    borderRightColor: colors.border,
  },
  sidebar: { flex: 1, backgroundColor: colors.surface },
  groupHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: 8,
    paddingHorizontal: spacing.xs,
  },
  groupLabel: { ...typography.caption, color: colors.textMuted, flex: 1, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.4 },
  navItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: 8,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.md,
    marginBottom: 2,
  },
  navItemActive: { backgroundColor: colors.primary },
  navIconWrap: {
    width: 32,
    height: 32,
    borderRadius: radius.md,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  navIconWrapActive: { backgroundColor: 'rgba(255,255,255,0.2)' },
  navTitle: { ...typography.bodyStrong, fontSize: 13, color: colors.text },
  navDesc: { ...typography.caption, fontSize: 11, color: colors.textMuted },
  content: { flex: 1, minWidth: 0 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.sm,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  menuButton: { padding: 6 },
  topTitle: { ...typography.h3, color: colors.text, flex: 1 },
  drawerRoot: { flex: 1, flexDirection: 'row' },
  drawerBackdrop: { ...(StyleSheet.absoluteFill as object), backgroundColor: 'rgba(0,0,0,0.5)' },
  drawerPanel: {
    width: Math.min(320, SIDEBAR_W),
    height: '100%',
    backgroundColor: colors.surface,
    ...shadows.raised,
  },
  drawerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  drawerTitle: { ...typography.h3, color: colors.text },
  signOutRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.sm,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  signOutText: { ...typography.bodyStrong, color: colors.destructive },
});
