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

// Web parity: components/vendor/VendorSidebar.tsx + VendorLayout.tsx. Same
// behaviour as the SME shell — persistent collapsible rail on wide screens,
// slide-over drawer on phones. Every /vendor/* route renders inside
// VendorShell so URLs, the sidebar, and the dynamic content area match the
// web vendor dashboard.

const SIDEBAR_W = 264;
const SIDEBAR_COLLAPSED_W = 76;
const WIDE_BREAKPOINT = 900;

export type VendorMenuItem = {
  title: string;
  icon: keyof typeof Ionicons.glyphMap;
  href: string;
  description: string;
};

// Verbatim from web VendorSidebar menuItems (icons mapped to Ionicons).
export const VENDOR_MENU: VendorMenuItem[] = [
  { title: 'Dashboard', icon: 'grid-outline', href: '/vendor/dashboard', description: 'Overview and insights' },
  { title: 'Product Management', icon: 'cube-outline', href: '/vendor/product-management', description: 'Manage your product catalog' },
  { title: 'My Storefront', icon: 'globe-outline', href: '/vendor/storefront', description: 'Your public branded page' },
  { title: 'Refer & Earn', icon: 'gift-outline', href: '/vendor/refer-earn', description: 'Referral links, wallet & rewards' },
  { title: 'Group Buy', icon: 'people-outline', href: '/vendor/group-buy', description: 'Create group buy deals' },
  { title: 'Price Lock', icon: 'lock-closed-outline', href: '/vendor/price-lock', description: 'Create price lock deals' },
  { title: 'Inventory', icon: 'server-outline', href: '/vendor/inventory', description: 'Manage your products' },
  { title: 'Product Categories', icon: 'pricetags-outline', href: '/vendor/product-categories', description: 'Browse product types' },
  { title: 'Shipping Partners', icon: 'people-circle-outline', href: '/vendor/shipping-partners', description: 'Delivery collaborations' },
  { title: 'RFQ Management', icon: 'list-outline', href: '/vendor/rfq', description: 'Handle quote requests' },
  { title: 'Analytics', icon: 'trending-up-outline', href: '/vendor/analytics', description: 'View sales performance' },
  { title: 'Orders', icon: 'cart-outline', href: '/vendor/orders', description: 'Process shipments' },
  { title: 'Invoices', icon: 'cash-outline', href: '/vendor/invoices', description: 'Transaction records' },
  { title: 'Settlements', icon: 'wallet-outline', href: '/vendor/settlements', description: 'Track your payouts' },
  { title: 'Messages', icon: 'chatbox-outline', href: '/vendor/messages', description: 'Chat with admin' },
  { title: 'Settings', icon: 'settings-outline', href: '/vendor/settings', description: 'Account settings' },
];

const isActiveHref = (pathname: string, href: string) =>
  pathname === href || pathname.startsWith(`${href}/`);

const titleForPath = (pathname: string) => {
  const item = [...VENDOR_MENU]
    .sort((a, b) => b.href.length - a.href.length)
    .find((i) => isActiveHref(pathname, i.href));
  return item?.title ?? 'Vendor Dashboard';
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

  const handleSignOut = async () => {
    await signOut();
    onNavigate?.();
    router.replace('/(auth)/sign-in' as any);
  };

  return (
    <View style={styles.sidebar}>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingVertical: spacing.md, paddingHorizontal: collapsed ? spacing.sm : spacing.md }}
        showsVerticalScrollIndicator={false}
      >
        {VENDOR_MENU.map((item) => {
          const active = isActiveHref(pathname, item.href);
          return (
            <Pressable
              key={item.href}
              onPress={() => {
                router.push(item.href as any);
                onNavigate?.();
              }}
              style={[
                styles.navItem,
                active && styles.navItemActive,
                collapsed && { justifyContent: 'center', paddingHorizontal: 0 },
              ]}
            >
              <View style={[styles.navIconWrap, active && styles.navIconWrapActive]}>
                <Ionicons
                  name={item.icon}
                  size={18}
                  color={active ? colors.textOnPrimary : colors.textMuted}
                />
              </View>
              {!collapsed && (
                <View style={{ flex: 1 }}>
                  <Text style={[styles.navTitle, active && { color: colors.textOnPrimary }]}>
                    {item.title}
                  </Text>
                  <Text style={[styles.navDesc, active && { color: colors.textOnPrimary }]} numberOfLines={1}>
                    {item.description}
                  </Text>
                </View>
              )}
              {!collapsed && active && (
                <Ionicons name="chevron-forward" size={14} color={colors.textOnPrimary} />
              )}
            </Pressable>
          );
        })}
      </ScrollView>

      {/* "Need Help?" card — web parity (links to /contact on web) */}
      <View style={{ padding: collapsed ? spacing.sm : spacing.md }}>
        {collapsed ? (
          <Pressable
            style={styles.helpIconOnly}
            onPress={() => {
              router.push('/contact' as any);
              onNavigate?.();
            }}
          >
            <Ionicons name="help-circle-outline" size={20} color={colors.primary} />
          </Pressable>
        ) : (
          <View style={styles.helpCard}>
            <Text style={styles.helpTitle}>Need Help?</Text>
            <Text style={styles.helpText}>
              Get help with managing your vendor account
            </Text>
            <Pressable
              onPress={() => {
                router.push('/contact' as any);
                onNavigate?.();
              }}
              style={styles.helpLink}
            >
              <Text style={styles.helpLinkText}>Contact Support</Text>
              <Ionicons name="chevron-forward" size={12} color={colors.primary} />
            </Pressable>
          </View>
        )}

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
 * Shared vendor dashboard shell — renders the sidebar (persistent +
 * collapsible on wide screens, slide-over drawer on phones) around the
 * route content. Mount inside src/app/vendor/_layout.tsx.
 */
export function VendorShell({ children }: { children: React.ReactNode }) {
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
              <Text style={styles.drawerTitle}>Vendor Dashboard</Text>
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
  navItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: 10,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.md,
    marginBottom: 4,
  },
  navItemActive: { backgroundColor: colors.primary },
  navIconWrap: {
    width: 34,
    height: 34,
    borderRadius: radius.md,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  navIconWrapActive: { backgroundColor: 'rgba(255,255,255,0.2)' },
  navTitle: { ...typography.bodyStrong, fontSize: 14, color: colors.text },
  navDesc: { ...typography.caption, color: colors.textMuted },
  helpIconOnly: {
    alignItems: 'center',
    padding: spacing.sm,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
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
    width: Math.min(300, SIDEBAR_W),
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
  helpCard: {
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
    padding: spacing.md,
  },
  helpTitle: { ...typography.bodyStrong, color: colors.text },
  helpText: { ...typography.caption, color: colors.textMuted, marginTop: 4 },
  helpLink: { flexDirection: 'row', alignItems: 'center', marginTop: spacing.sm },
  helpLinkText: { ...typography.caption, color: colors.primary, fontWeight: '600' },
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
