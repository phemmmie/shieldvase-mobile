# ShieldVase Web → Mobile Page Parity Plan

Source of truth: `shieldvase-marketplace` (web). The mobile app copies each web
page's content, structure, copy, and style — adapted only for mobile/tablet
responsiveness, touch usability, and Expo Router navigation.

Workflow: one page (or tightly-coupled page group) at a time → user review →
next page. Checkboxes track review sign-off.

---

## Phase 0 — Foundation (done)

- [x] Home `/` — mirrors web homepage section-for-section (through `53d6b0a`)
- [x] App header — tricolor gradient, logo, search pill, cart/bell badges
- [x] Category rail — mirrors `MainNavbar` (navy, dynamic categories)
- [x] OTA pipeline — `fallbackToCacheTimeout` + in-app "Check for updates"

## Phase 1 — Catalog & discovery (MainNavbar destinations)

Core commerce flow — highest traffic after home.

| # | Web page | Mobile route | Status |
|---|----------|--------------|--------|
| 1.1 | `/[categorySlug]` — category product grid | `category/[slug]` | exists — needs parity review |
| 1.2 | `/[categorySlug]/[productSlug]` — product detail | `product/[slug]` | exists — needs parity review |
| 1.3 | Search results UX | `search` | exists — needs parity review |
| 1.4 | `/store/[vendorSlug]` — vendor storefront | `store/[slug]` | exists — needs parity review |

## Phase 2 — TopNavbar pages

| # | Web page | Mobile route | Status |
|---|----------|--------------|--------|
| 2.1 | `/prices` + `/prices/[material]/[city]` — price index/lookup | `prices` + `prices/[material]/[city]` | done (`214fdfd`) |
| 2.2 | `/podcast` + `/podcast/[slug]` | `podcast` + `podcast/[slug]` | done (`05c8247`) |
| 2.3 | `/about` | `about` | done (`375490c`) |
| 2.4 | `/contact` | `contact` | done (prior session) |
| 2.5 | `/logistics-hub` | `logistics-hub` | done (prior session) |
| 2.6 | `/rfq` — marketing RFQ entry | `rfq/new`, `rfqs` tab | exists — compare vs web entry page |

## Phase 3 — Footer pages

| # | Web page | Mobile route | Status |
|---|----------|--------------|--------|
| 3.1 | `/faq` | `faq` | done (prior session) |
| 3.2 | `/services` | `services` | done (prior session) |
| 3.3 | `/guides` + `/guides/[slug]` | `guides` + `guides/[slug]` | done (prior session) |
| 3.4 | `/rewards-and-benefits` | `rewards` | partial — compare marketing vs dashboard versions |
| 3.5 | `/privacy-policy` | `privacy-policy` | done (prior session) |
| 3.6 | `/terms-and-conditions` | `terms-and-conditions` | done (prior session) |
| 3.7 | `/whatsapp-bot` | `whatsapp-bot` | done (prior session) |

## Phase 4 — Commerce flow

Web has no `/cart` or `/checkout` routes — cart is a drawer/modal pattern.
Verify web cart UI before mobile parity pass.

| # | Web page | Mobile route | Status |
|---|----------|--------------|--------|
| 4.1 | Cart drawer/flow (web) | `cart` tab | exists — review vs web cart UX |
| 4.2 | Checkout flow | `checkout` | exists — needs parity review |
| 4.3 | `/orders` — order list | `orders` tab | exists — needs parity review |
| 4.4 | Order detail | `order/[id]` | exists — needs parity review |
| 4.5 | `/order-success/[orderId]` | `order-success/[orderId]` | done (`bf1deb1`) |
| 4.6 | `/payment-callback/[id]`, `/payment/return`, `/payment-error` | `payment-callback/[ref]` | exists — needs parity review |

## Phase 5 — Deals

| # | Web page | Mobile route | Status |
|---|----------|--------------|--------|
| 5.1 | `/deals/[dealType]/[slug]` — deal landing | `deals/group-buy/[slug]`, `deals/price-lock/[slug]` | exists — needs parity review |
| 5.2 | `/group-buy` — marketing page | `group-buy` | done (`3b0c41a`) |
| 5.3 | `/price-lock` — marketing page | `price-lock` | done (`3b0c41a`) |
| 5.4 | `/quote/[slug]` — shared quote | `quote/[slug]` | done (prior session) |
| 5.5 | Join flows | `deals/join/*` | mobile adaptation — review |

## Phase 6 — SME (buyer) dashboard (done)

Web `/sme/*` — the "user dashboard". Ported as `sme/*` stack screens reached
from an SME hub card on the `account` tab (gated on `userType === 'sme'`).
Shipped in OTA `299ba495-ce42-486f-b56e-c8f5c2be7d77` (commit `90d77e4`).

| # | Web page | Mobile route | Status |
|---|----------|--------------|--------|
| 6.1 | `/sme/dashboard` — overview | `sme` hub + `account` card | done |
| 6.2 | `/sme/orders` | `orders` tab | covered — review |
| 6.3 | `/sme/group-buy` — my group buys | `deals` hub | partial — review |
| 6.4 | `/sme/price-lock` — my price locks | `deals` hub | partial — review |
| 6.5 | `/sme/rfq` — my RFQs | `rfqs` tab, `rfq/[id]` | exists — review |
| 6.6 | `/sme/quotations` | `sme/quotations` → redirects to `/rfq` | done |
| 6.7 | `/sme/invoices` | `sme/invoices` | done |
| 6.8 | `/sme/reports` | `sme/reports` (CSV export) | done |
| 6.9 | `/sme/rewards` | `rewards` | exists — review |
| 6.10 | `/sme/saved` | `saved` | exists — review |
| 6.11 | `/sme/shipments` | `sme/shipments` | done |
| 6.12 | `/sme/credit` | `sme/credit` (Coming Soon placeholder) | done |
| 6.13 | `/sme/support` | `sme/support` | done (`e0cb806`) |
| 6.14 | `/sme/settings` + `/sme/settings/profile` | `sme/settings` (+ `addresses`, `address-form`) | done |

## Dashboards & landers (ported on request)

- `/vendor/*` — vendor dashboard (16 screens) — done (`4bd6930`, OTA `d199682a`)
- `/business-developer/*` — bizdev dashboard (15 screens) — done (`7c7c155`, OTA `7f86a0e2`)
- `/bizdev/register` — invitation-gated self-registration — done (`57d71ea`)
- SEO landers: `/agriculture/poultry`, `/agriculture/chicken-feed`,
  `/agriculture/fish-feed`, `/metals/mild-steel` — done (`fc92877`).
  (Web only has these 4 — the "20 agriculture landers" estimate was
  wrong; `/construction-materials` and `/building-in-nigeria-from-abroad`
  don't exist as routes.)

## Admin panel (in progress — phased port, 69 web routes)

Done:
- Phase 1 (`3abf1ba`, OTA `e0a0cccd`): `admin/index` hub (platform stats +
  30-day change), `admin/orders`, `admin/vendors`
- Phase 2 (`625501a`, OTA `c0a103c1`): `admin/suspended-vendors`,
  `admin/messages`, `admin/contact-submissions`
- Phase 3 (`eb6f548`, OTA `d45d32fa`): `admin/logistics` (partners),
  `admin/deals` (settlements via `admin_deal_transactions` RPC)
- Phase 4 (`1be5f09`, OTA `675539c1`): payments suite + order disputes —
  `admin/payments` (dashboard hub), `admin/payments/processing`,
  `admin/payments/refunds`, `admin/payments/history`,
  `admin/payments/charges` (charges & remittances),
  `admin/payments/reconciliation` (vendor ledger / item breakdown /
  settlements / gateway sync tabs), `admin/payments/deals`
  (Group Buy & Price Lock payouts), `admin/disputes`
- Phase 5 (`d0fb99e`, OTA `07c09c42`): catalog admin + order actions —
  `admin/unified-products` (4 tabs: active/pending/deactivated/vendor-
  listed, `v_unified_product_pricing` view, category/brand joins, approve
  & deactivate/reactivate & `marketplace_visible` toggles, delete),
  `admin/products` (vendor_products directory), `admin/media` (S3 media
  library: product images + static prefixes + raw browser, delete +
  sign-upload via `s3-media-manager` edge fn, `expo-document-picker`
  uploads), `admin/faq` (faq_categories + faq_items CRUD, icon picker,
  visibility toggles), `admin/guides` (list/new/edit via shared
  `src/features/admin/GuideForm.tsx`), `admin/orders` row actions
  (order-edit sheet for tracking/carrier/delivery fields + notify sheet
  inserting `notifications` for buyer `/sme/orders` / vendor
  `/vendor/orders` — mirrors web's OrderEditDialog/OrderNotifyDialog)

Data layer: `src/features/admin/queries.ts` — `useAdminStats`,
`useAdminOrders`, `useAdminVendors`, `useSuspendedVendors`,
`useAdminConversations`/`useAdminThread`, `useAdminContactSubmissions`,
`useAdminLogisticsCompanies`, `useAdminDealTransactions`,
`usePaymentProcessingStats`, `useAdminTransactions`, `useAdminRefunds`,
`useAdminTransactionHistory`, `useAdminRevenueMetrics`,
`useChargeReconciliation`, `useCustomChargeBreakdown`, `useRemittances`/
`useRecordRemittance`, `useVendorLedger`/`useItemLedger`,
`useAdminSettlements`/`useSettlementOrders`/`useSettlementPreview`/
`useReconciliationMutations`, `useVendorOrders`, `useDealTransactions`,
`useDealVendorLedger`, `useDealSettlements`/`useDealSettlementParticipants`/
`useDealSettlementPreview`/`useDealSettlementMutations`,
`useGatewayReconSummary`/`useGatewayTransactions`/
`useOrdersMissingAtGateway`/`useGatewaySync`, `useAdminDisputes`/
`useDisputeMutations`, `useAdminUnifiedProducts`,
`useAdminVendorListings`, `useAdminGuides`, `useAdminFaqs`,
`s3MediaInvoke`, `useRealtimeTable`.

Shared admin-payments UI: `src/features/admin/payments.tsx` —
`PaymentStatCard`, `SearchInput`, `ChipRow`, `RowLine`, `SheetModal`
(bottom-sheet), `StatusPill`, `AdminErrorBox`/`friendlyReconError`,
`VendorRevenueBreakdown`, `ProcessingList`, `RefundsList`, `HistoryList`,
`exportCsvFile` (expo-file-system + expo-sharing).

- Phase 6 (`87c26ec`): logistics tracking/issues (mock-parity — web ships placeholder
  data), bizdev admin — `admin/bizdev` (invitations, `send-bizdev-invitation`
  edge fn, profiles, activity), `admin/bizdev/monitoring` (onboarding
  monitor w/ geo-match, order ops via paginated `order_status_history`,
  360 field activity), `admin/bizdev/analytics` (per-bizdev vendor/product
  stats + geo flags), `admin/bizdev/vendors` (all connections);
  analytics — `admin/analytics/revenue` (metrics, trend, category
  breakdown, top products/vendors, CSV export), `admin/analytics/engagement`
  (DAU/MAU, retention, feature engagement, abandoned carts),
  `admin/analytics/vendors` (fulfillment, satisfaction, comparison);
  `admin/reports` (customer metrics + order fulfillment);
  `admin/activity` + `admin/activity-orders` (shared `ActivityLogView`,
  conflict/fault counters) + `admin/phone-lookup` (NG number → identity +
  issues + paginated events + reference lookup); `admin/team`
  (team_members editor, publish/draft/archive, photo upload via
  expo-document-picker); `admin/data-protection` (bizdev_field_permissions
  matrix, bizdev_access_log, site_settings privacy notice);
  `admin/data-migration` (construction seeder, ported constructionProducts
  data); bot-ops — `admin/bot-ops` (RPC KPIs, daily events, error
  categories, paginated users), `admin/bot-ops/conversations`
  (summaries + transcript sheet), `admin/bot-ops/errors` (fingerprints +
  issues, status/severity/assign/notes mutations),
  `admin/bot-ops/intents` (intent stats)

Phase-6 data layer: `src/features/admin/` — `paginated.ts`
(`usePaginatedQuery`), `bizdev.ts`, `analytics.ts`, `activity.ts`,
`botops.ts`, `team.ts`, `dataProtection.ts`, `geo.ts` (haversine geo-match
vs Nigeria state centroids), `activityEvents.ts` (bot event phrase map,
NG phone normaliser, `logActivity` via `log_admin_activity` RPC),
`charts.tsx` (hand-rolled bars — no chart lib), `Pagination.tsx`,
`ActivityLogView.tsx`, `data/constructionProducts.ts`;
`src/utils/time.ts` (`formatTs`, `timeAgo` — no date-fns dep).

Remaining (~20 routes), suggested order:
- Phase 7: products taxonomy (categories/brands/cities/import-export),
  settings (order charges/profile/roles/security), SME admin
  (all SMEs + performance monitoring), podcast episodes, rewards +
  rewards management, RFQ management, storefronts, location optimisation,
  deal management pages, order-status views (active/canceled/completed —
  may fold into `admin/orders`)

Key RPCs/tables: `admin_deal_transactions`, `admin_get_deal_settlement_preview`,
`admin_create_deal_settlement`, `admin_mark_deal_settlement_paid`,
`admin_cancel_deal_settlement`, `admin_gateway_recon_summary`,
`admin_orders_missing_at_gateway`, `gateway_transactions`,
`order_charge_rules`, `vendor_settlements`.

## Still out of scope

- `/s/[code]`, `/v/[code]` — share shortlinks; handle via deep-link
  resolution later

## Shipped beyond the original scope

- `/calculators` hub + `/calculators/cement`, `/calculators/blocks`,
  `/calculators/building-cost` — verbatim ports incl. `blocks.ts` /
  `concrete.ts` calc libs (`678ff83`). Ported because `/prices` linked to
  the web calculators page.

## External-link audit (done, `678ff83`)

Every `shieldvase.io/**` reference was audited. All *navigation* links now
route internally (`router.push`): home podcast cards → `/podcast/[slug]`,
home contact card → `/contact`, podcast "Load More" → `/guides`,
`/prices` calculators link → `/calculators`, `/prices` podcast rows →
`/podcast/[slug]` (added `slug` to the `useLatestPodcasts` select).

Remaining references are legitimate externals, kept intentionally:
`mailto:` (support@/info@shieldvase.io), the `ABOUT_IMAGE` hosted asset,
WhatsApp `wa.me` links, share-message URLs (`/product/[slug]`,
`/store/[slug]`), and `env.siteUrl` consumers (referral links,
`emailRedirectTo`, deal share links).

## Notes for each page pass

- Copy web text verbatim — including headings, CTAs, empty states.
- Preserve Supabase queries/contracts; reuse existing mobile query hooks
  where the data model already exists.
- Mobile adaptations allowed: horizontal rails instead of grids,
  accordions instead of multi-column layouts, bottom sheets instead of
  modals, `ScreenColumn` max-width on tablets.
- Do not invent screens, links, or content not present on the web page.
- After each page: `npx tsc --noEmit` + `npx expo lint` clean, commit,
  push, then user review before the next page.
