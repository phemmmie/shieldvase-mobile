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
import { useAuth } from '@/features/auth/AuthContext';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, radius, shadows, spacing, typography } from '@/theme';

// Web parity: components/sme/SmeSidebar.tsx + SmeLayout.tsx. On web the
// sidebar is fixed on desktop and becomes a slide-over Sheet on mobile —
// mirrored here as a persistent (collapsible) rail on wide screens and a
// drawer on phones. Every /sme/* route renders inside SmeShell so URLs,
// the sidebar, and the dynamic content area behave exactly like the web
// dashboard.

export type SmeMenuItem = {
  title: string;
  icon: keyof typeof Ionicons.glyphMap;
  href: string;
  description: string;
};

// Verbatim from web SmeSidebar menuItems (icons mapped to Ionicons).
export const SME_MENU: SmeMenuItem[] = [
  { title: 'Dashboard', icon: 'bar-chart-outline', href: '/sme/dashboard', description: 'Overview and insights' },
  { title: 'Orders', icon: 'cube-outline', href: '/sme/orders', description: 'Manage your orders' },
  { title: 'RFQ', icon: 'document-text-outline', href: '/sme/rfq', description: 'Request for quotes' },
  { title: 'Track Shipments', icon: 'car-outline', href: '/sme/shipments', description: 'Track your deliveries' },
  { title: 'Saved Products', icon: 'heart-outline', href: '/sme/saved', description: 'View saved items' },
  { title: 'Group Buy', icon: 'people-outline', href: '/sme/group-buy', description: 'Join group buy deals' },
  { title: 'Price Lock', icon: 'lock-closed-outline', href: '/sme/price-lock', description: 'Lock product prices' },
  { title: 'Invoices', icon: 'document-text-outline', href: '/sme/invoices', description: 'Transaction invoices' },
  { title: 'Credit Facility', icon: 'card-outline', href: '/sme/credit', description: 'Access credit' },
  { title: 'Rewards', icon: 'gift-outline', href: '/sme/rewards', description: 'Points & benefits' },
  { title: 'Settings', icon: 'settings-outline', href: '/sme/settings', description: 'Account settings' },
  { title: 'Contact Support', icon: 'help-circle-outline', href: '/sme/support', description: 'Get help & track requests' },
];

const WIDE_BREAKPOINT = 900;
const SIDEBAR_W = 272;
const SIDEBAR_COLLAPSED_W = 76;

const isActiveHref = (pathname: string, href: string) =>
  pathname === href || pathname.startsWith(href + '/');

const titleForPath = (pathname: string) => {
  if (isActiveHref(pathname, '/sme/dashboard')) return 'SME Dashboard';
  const item = [...SME_MENU]
    .sort((a, b) => b.href.length - a.href.length)
    .find((i) => isActiveHref(pathname, i.href));
  return item?.title ?? 'SME Dashboard';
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
        {SME_MENU.map((item) => {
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
                <>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text
                      style={[styles.navTitle, active && { color: colors.textOnPrimary }]}
                      numberOfLines={1}
                    >
                      {item.title}
                    </Text>
                    <Text
                      style={[styles.navDesc, active && { color: 'rgba(255,255,255,0.8)' }]}
                      numberOfLines={1}
                    >
                      {item.description}
                    </Text>
                  </View>
                  <Ionicons
                    name="chevron-forward"
                    size={16}
                    color={active ? colors.textOnPrimary : colors.textFaint}
                  />
                </>
              )}
            </Pressable>
          );
        })}
      </ScrollView>

      {/* "Need Help?" card — web parity */}
      <View style={{ padding: collapsed ? spacing.sm : spacing.md }}>
        {collapsed ? (
          <Pressable
            style={styles.helpIconOnly}
            onPress={() => {
              router.push('/sme/support' as any);
              onNavigate?.();
            }}
          >
            <Ionicons name="help-circle-outline" size={20} color={colors.primary} />
          </Pressable>
        ) : (
          <View style={styles.helpCard}>
            <Text style={styles.helpTitle}>Need Help?</Text>
            <Text style={styles.helpText}>
              Contact our support team for assistance with your account
            </Text>
            <Pressable
              onPress={() => {
                router.push('/sme/support' as any);
                onNavigate?.();
              }}
              style={styles.helpLink}
            >
              <Text style={styles.helpLinkText}>Contact Support</Text>
              <Ionicons name="chevron-forward" size={12} color={colors.primary} />
            </Pressable>
          </View>
        )}

        {/* Sign out — lives in the top-nav user menu on web; the
            sidebar is the right home for it on mobile. */}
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
 * Shared SME dashboard shell — renders the sidebar (persistent + collapsible
 * on wide screens, slide-over drawer on phones) around the route content.
 * Mount inside src/app/sme/_layout.tsx.
 */
export function SmeShell({ children }: { children: React.ReactNode }) {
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
        {/* Top bar — hamburger on mobile, collapse toggle on wide screens */}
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

      {/* Mobile drawer — web parity: Sheet side="left" */}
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
              <Text style={styles.drawerTitle}>SME Dashboard</Text>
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
  helpText: { ...typography.caption, color: colors.textMuted, marginTop: 2 },
  helpLink: { flexDirection: 'row', alignItems: 'center', gap: 2, marginTop: spacing.sm },
  helpLinkText: { ...typography.captionStrong, color: colors.primary },
  helpIconOnly: {
    width: 44,
    height: 44,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
  },
});
