"use client";

import { Suspense, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BarChart3,
  LogIn,
  LogOut,
  Map,
  Smartphone,
  Users,
} from "lucide-react";
import type { EmergencyAlert } from "@/lib/types";
import styles from "./AppShell.module.css";

export interface AppShellProps {
  children: ReactNode;
  activeGateId?: string;
  activeAlert?: EmergencyAlert | null;
  authenticated?: boolean;
  hideNavigation?: boolean;
  surface?: "default" | "kartu";
  bareMain?: boolean;
}

function BrandMark() {
  return (
    <svg
      viewBox="0 0 32 32"
      className={styles.brandIcon}
      aria-hidden="true"
    >
      <rect width="32" height="32" rx="8" fill="#0F6B70" />
      <path d="M5 25 13.5 10l4.5 7 3-4L27 25z" fill="#FFFFFF" />
      <path
        d="M10 25c2.5-2 5-2 6.5-4.5"
        fill="none"
        stroke="#0F6B70"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeDasharray="2 2.5"
      />
    </svg>
  );
}

function getNavItems(
  pathname: string,
  activeGateId: string,
  hasAlertBadge: boolean
) {
  return [
    {
      key: "papan",
      label: "Papan",
      href: `/papan/${activeGateId}`,
      active: pathname.startsWith("/papan"),
      icon: Map,
      hasBadge: hasAlertBadge,
    },
    {
      key: "rombongan",
      label: "Rombongan",
      href: `/rombongan/${activeGateId}`,
      active: pathname.startsWith("/rombongan"),
      icon: Users,
      hasBadge: false,
    },
    {
      key: "kartu",
      label: "Kartu",
      href: "/kartu",
      active: pathname.startsWith("/k/") || pathname === "/kartu",
      icon: Smartphone,
      hasBadge: false,
    },
    {
      key: "dampak",
      label: "Dampak",
      href: "/dampak",
      active: pathname.startsWith("/dampak"),
      icon: BarChart3,
      hasBadge: false,
    },
  ];
}

function SidebarNavLinks({
  activeGateId,
  hasAlertBadge,
}: {
  activeGateId: string;
  hasAlertBadge: boolean;
}) {
  const pathname = usePathname();
  const navItems = getNavItems(pathname, activeGateId, hasAlertBadge);

  return (
    <nav className={styles.sideNav} aria-label="Rute aplikasi">
      {navItems.map((item) => {
        const Icon = item.icon;
        return (
          <Link
            key={item.key}
            href={item.href}
            className={[styles.navLink, item.active ? styles.navActive : ""]
              .filter(Boolean)
              .join(" ")}
            aria-current={item.active ? "page" : undefined}
          >
            <Icon size={18} strokeWidth={2} aria-hidden="true" />
            <span>{item.label}</span>
            {item.hasBadge ? (
              <span
                className={`${styles.dotBadge} ${styles.sideBadge}`}
                role="status"
                aria-label="ada pesan darurat"
              />
            ) : null}
          </Link>
        );
      })}
    </nav>
  );
}

function BottomNavLinks({
  activeGateId,
  hasAlertBadge,
}: {
  activeGateId: string;
  hasAlertBadge: boolean;
}) {
  const pathname = usePathname();
  const navItems = getNavItems(pathname, activeGateId, hasAlertBadge);

  return (
    <nav className={`${styles.bottomNav} no-print`} aria-label="Rute aplikasi">
      {navItems.map((item) => {
        const Icon = item.icon;
        return (
          <Link
            key={item.key}
            href={item.href}
            className={[
              styles.bottomLink,
              item.active ? styles.bottomActive : "",
            ]
              .filter(Boolean)
              .join(" ")}
            aria-current={item.active ? "page" : undefined}
          >
            <Icon size={22} strokeWidth={2} aria-hidden="true" />
            <span>{item.label}</span>
            {item.hasBadge ? (
              <span
                className={`${styles.dotBadge} ${styles.bottomDot}`}
                role="status"
                aria-label="ada pesan darurat"
              />
            ) : null}
          </Link>
        );
      })}
    </nav>
  );
}

function AuthAction({
  authenticated,
  fullWidth = false,
}: {
  authenticated: boolean;
  fullWidth?: boolean;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [loggingOut, setLoggingOut] = useState(false);

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      router.push("/masuk");
      router.refresh();
    } finally {
      setLoggingOut(false);
    }
  }

  const cls = [styles.authAction, fullWidth ? styles.authFull : ""]
    .filter(Boolean)
    .join(" ");

  if (authenticated) {
    return (
      <button
        type="button"
        onClick={handleLogout}
        disabled={loggingOut}
        className={cls}
      >
        <LogOut size={16} strokeWidth={2} aria-hidden="true" />
        <span>{loggingOut ? "Keluar…" : "Keluar"}</span>
      </button>
    );
  }

  if (pathname.startsWith("/masuk")) return null;

  return (
    <Link href="/masuk" className={cls}>
      <LogIn size={16} strokeWidth={2} aria-hidden="true" />
      <span>Masuk</span>
    </Link>
  );
}

export function AppShell({
  children,
  activeGateId = "SMR",
  activeAlert = null,
  authenticated = false,
  hideNavigation = false,
  surface = "default",
  bareMain = false,
}: AppShellProps) {
  const hasAlertBadge = Boolean(activeAlert && !activeAlert.acked);

  return (
    <div
      className={[
        styles.shell,
        !hideNavigation ? styles.shellWithSidebar : "",
        surface === "kartu" ? styles.shellKartu : "",
      ]
        .filter(Boolean)
        .join(" ")}
    >
      {!hideNavigation ? (
        <aside className={`${styles.sidebar} no-print`} aria-label="Navigasi samping">
          <Link href={`/papan/${activeGateId}`} className={styles.sideBrand}>
            <BrandMark />
            <span className={styles.brandName}>JagaJalur</span>
          </Link>

          <Suspense
            fallback={<nav className={styles.sideNav} aria-label="Rute aplikasi" />}
          >
            <SidebarNavLinks
              activeGateId={activeGateId}
              hasAlertBadge={hasAlertBadge}
            />
          </Suspense>

          <div className={styles.sideFoot}>
            <Suspense fallback={null}>
              <AuthAction authenticated={authenticated} fullWidth />
            </Suspense>
          </div>
        </aside>
      ) : null}

      <div className={styles.contentCol}>
        <header className={`${styles.topBar} no-print`}>
          <Link href={`/papan/${activeGateId}`} className={styles.brand}>
            <BrandMark />
            <span className={styles.brandName}>JagaJalur</span>
          </Link>

          <Suspense fallback={null}>
            <AuthAction authenticated={authenticated} />
          </Suspense>
        </header>

        {activeAlert && !activeAlert.acked ? (
          <div className={`${styles.emergencyBanner} no-print`} role="alert">
            <p className={styles.emergencyText}>
              <span className={styles.emergencyTag}>
                {activeAlert.isSimulated ? "SIMULASI · " : ""}bukan kanal
                peringatan resmi PVMBG
              </span>
              <strong>
                Rekomendasi {activeAlert.volcanoShort} berubah{" "}
                {activeAlert.sentAtWib} WIB.
              </strong>{" "}
              Keputusan sebelumnya gugur. {activeAlert.shortSummary}
            </p>
            <Link
              href={`/a/${activeAlert.code}`}
              className={styles.emergencyAction}
            >
              Buka pesan
            </Link>
          </div>
        ) : null}

        {bareMain ? (
          <div id="main-content" className={styles.bareMain}>
            {children}
          </div>
        ) : (
          <main id="main-content" className={styles.main}>
            {children}
          </main>
        )}

        {!hideNavigation ? (
          <Suspense
            fallback={
              <nav
                className={`${styles.bottomNav} no-print`}
                aria-label="Rute aplikasi"
              />
            }
          >
            <BottomNavLinks
              activeGateId={activeGateId}
              hasAlertBadge={hasAlertBadge}
            />
          </Suspense>
        ) : null}
      </div>
    </div>
  );
}
