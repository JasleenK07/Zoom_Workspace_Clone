"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { fmtCode, formatMeetingDate } from "../lib/api";
import { useWorkplace } from "../lib/workplace";
import {
  BellIcon,
  CalendarNavIcon,
  ChatIcon,
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ContactsIcon,
  HistoryIcon,
  HomeIcon,
  MeetingsIcon,
  MoreIcon,
  SearchIcon,
  SettingsIcon,
  ZoomLogo,
} from "./Icons";
import { WorkplaceModals } from "./MeetingModals";

const NAV_ITEMS = [
  { href: "/", label: "Home", icon: HomeIcon, match: (p) => p === "/" },
  { href: "/meetings", label: "Meetings", icon: MeetingsIcon, match: (p) => p.startsWith("/meetings") },
  { href: "/chat", label: "Chat", icon: ChatIcon, match: (p) => p.startsWith("/chat") },
  { href: "/calendar", label: "Calendar", icon: CalendarNavIcon, match: (p) => p.startsWith("/calendar") },
  { href: "/contacts", label: "Contacts", icon: ContactsIcon, match: (p) => p.startsWith("/contacts") },
  {
    href: "/more",
    label: "More",
    icon: MoreIcon,
    match: (p) =>
      p.startsWith("/more") ||
      p.startsWith("/recordings") ||
      p.startsWith("/summaries") ||
      p.startsWith("/notes"),
  },
];

const STATUS_META = {
  available: { label: "Available", color: "#16a34a" },
  away: { label: "Away", color: "#f59e0b" },
  dnd: { label: "Do not disturb", color: "#dc2626" },
};

export function WorkplaceShell({ children }) {
  const pathname = usePathname();
  const router = useRouter();
  const {
    authUser,
    authReady,
    logout,
    settings,
    updateSettings,
    upcoming,
    recent,
    allMeetings,
    loadMeetings,
    setActiveModal,
    launchMeeting,
    toast,
    showToast,
  } = useWorkplace();

  const [openMenu, setOpenMenu] = useState(null);
  const [searchQuery, setSearchQuery] = useState("");
  const searchInputRef = useRef(null);
  const headerRef = useRef(null);

  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchInputRef.current?.focus();
        setOpenMenu("search");
      } else if (e.key === "Escape") {
        setOpenMenu(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    const onPointerDown = (e) => {
      if (headerRef.current && !headerRef.current.contains(e.target)) {
        setOpenMenu(null);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, []);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return allMeetings.slice(0, 5);
    return allMeetings
      .filter(
        (m) =>
          m.title.toLowerCase().includes(q) ||
          m.code.includes(q.replace(/\s+/g, "")) ||
          (m.description || "").toLowerCase().includes(q)
      )
      .slice(0, 6);
  }, [allMeetings, searchQuery]);

  const initials = useMemo(() => {
    const parts = (settings.displayName || "U").trim().split(/\s+/);
    return (
      parts
        .slice(0, 2)
        .map((p) => p[0]?.toUpperCase() || "")
        .join("") || "U"
    );
  }, [settings.displayName]);

  if (!authReady || !authUser) {
    return (
      <div className="zw-auth-loading">
        <ZoomLogo />
        <span>Loading workspace...</span>
      </div>
    );
  }

  const statusMeta = STATUS_META[settings.status] || STATUS_META.available;

  const toggleMenu = (name) => {
    setOpenMenu((prev) => (prev === name ? null : name));
  };

  return (
    <div className="zw-shell">
      <header className="zw-topbar" ref={headerRef}>
        <div className="zw-topbar-left">
          <Link href="/" className="zw-brand-link" onClick={() => setOpenMenu(null)}>
            <ZoomLogo />
          </Link>

          <nav className="zw-top-links" aria-label="Product links">
            <div className="zw-menu-anchor">
              <button
                type="button"
                className={`zw-top-link-btn ${openMenu === "discover" ? "active" : ""}`}
                onClick={() => toggleMenu("discover")}
              >
                <span>Discover products</span>
                <ChevronDownIcon size={12} />
              </button>
              {openMenu === "discover" && (
                <div className="zw-popover zw-popover-left">
                  <div className="zw-popover-title">Zoom Workplace</div>
                  <Link href="/meetings" className="zw-pop-item" onClick={() => setOpenMenu(null)}>
                    <strong>Meetings</strong>
                    <span>Schedule, join, and host instant calls</span>
                  </Link>
                  <Link href="/calendar" className="zw-pop-item" onClick={() => setOpenMenu(null)}>
                    <strong>Calendar</strong>
                    <span>View daily and upcoming meeting schedules</span>
                  </Link>
                  <Link href="/chat" className="zw-pop-item" onClick={() => setOpenMenu(null)}>
                    <strong>Team Chat</strong>
                    <span>Channels and direct messaging</span>
                  </Link>
                  <Link href="/summaries" className="zw-pop-item" onClick={() => setOpenMenu(null)}>
                    <strong>Meeting Summaries</strong>
                    <span>Recaps and follow-up notes</span>
                  </Link>
                </div>
              )}
            </div>

            <button
              type="button"
              className="zw-top-link-btn"
              onClick={() => {
                setOpenMenu(null);
                setActiveModal("pricing");
              }}
            >
              Pricing
            </button>
          </nav>
        </div>

        <div className="zw-topbar-center">
          <div className="zw-history-btns">
            <button
              type="button"
              className="zw-icon-btn"
              title="Back"
              aria-label="Go back"
              onClick={() => router.back()}
            >
              <ChevronLeftIcon />
            </button>
            <button
              type="button"
              className="zw-icon-btn"
              title="Forward"
              aria-label="Go forward"
              onClick={() => router.forward()}
            >
              <ChevronRightIcon />
            </button>
            <div className="zw-menu-anchor">
              <button
                type="button"
                className={`zw-icon-btn ${openMenu === "history" ? "active" : ""}`}
                title="Recent meetings"
                aria-label="Recent meetings"
                onClick={() => toggleMenu("history")}
              >
                <HistoryIcon />
              </button>
              {openMenu === "history" && (
                <div className="zw-popover zw-popover-center">
                  <div className="zw-popover-title">Recent meetings</div>
                  {recent.length ? (
                    recent.slice(0, 5).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        className="zw-pop-item"
                        onClick={() => {
                          setOpenMenu(null);
                          if (m.status === "ended") {
                            router.push("/meetings?tab=recent");
                          } else {
                            launchMeeting(m.code);
                          }
                        }}
                      >
                        <strong>{m.title}</strong>
                        <span>
                          {formatMeetingDate(m.scheduled_at, settings.use24h)} · {fmtCode(m.code)}
                        </span>
                      </button>
                    ))
                  ) : (
                    <div className="zw-pop-empty">No recent meetings found.</div>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="zw-search-wrap">
            <SearchIcon size={15} />
            <input
              ref={searchInputRef}
              type="search"
              className="zw-search-input"
              placeholder="Search (Ctrl+K)"
              aria-label="Search meetings"
              value={searchQuery}
              onFocus={() => setOpenMenu("search")}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setOpenMenu("search");
              }}
            />
            {openMenu === "search" && (
              <div className="zw-popover zw-search-popover">
                <div className="zw-popover-title">
                  {searchQuery.trim() ? "Matching meetings" : "Quick jump to meetings"}
                </div>
                {searchResults.length ? (
                  searchResults.map((m) => (
                    <button
                      key={m.code}
                      type="button"
                      className="zw-pop-item"
                      onClick={() => {
                        setOpenMenu(null);
                        setSearchQuery("");
                        if (m.status === "ended") {
                          router.push("/meetings?tab=recent");
                        } else {
                          launchMeeting(m.code);
                        }
                      }}
                    >
                      <div className="zw-pop-row">
                        <strong>{m.title}</strong>
                        <span className={`zw-pill zw-pill-${m.status}`}>{m.status}</span>
                      </div>
                      <span>
                        {formatMeetingDate(m.scheduled_at, settings.use24h)} · ID {fmtCode(m.code)}
                      </span>
                    </button>
                  ))
                ) : (
                  <div className="zw-pop-empty">No meetings match &ldquo;{searchQuery}&rdquo;.</div>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="zw-topbar-right">
          <button
            type="button"
            className="zw-top-link-btn zw-hide-md"
            onClick={() => {
              setOpenMenu(null);
              setActiveModal("admin");
            }}
          >
            Admin Center
          </button>
          <button
            type="button"
            className="zw-pill-btn zw-pill-outline zw-hide-sm"
            onClick={() => {
              setOpenMenu(null);
              setActiveModal("download");
            }}
          >
            Download
          </button>
          <button
            type="button"
            className="zw-pill-btn zw-pill-blue"
            onClick={() => {
              setOpenMenu(null);
              setActiveModal("pricing");
            }}
          >
            Upgrade
          </button>

          <div className="zw-menu-anchor">
            <button
              type="button"
              className={`zw-icon-btn zw-bell-btn ${openMenu === "notifications" ? "active" : ""}`}
              aria-label="Notifications"
              onClick={() => toggleMenu("notifications")}
            >
              <BellIcon />
              {upcoming.length > 0 && <span className="zw-bell-badge">{upcoming.length}</span>}
            </button>
            {openMenu === "notifications" && (
              <div className="zw-popover zw-popover-right">
                <div className="zw-popover-head-row">
                  <span className="zw-popover-title">Notifications</span>
                  <button
                    type="button"
                    className="zw-text-link"
                    onClick={() => {
                      loadMeetings();
                      showToast("Meetings refreshed");
                    }}
                  >
                    Refresh
                  </button>
                </div>
                {upcoming.length ? (
                  upcoming.slice(0, 4).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      className="zw-pop-item"
                      onClick={() => {
                        setOpenMenu(null);
                        router.push("/meetings");
                      }}
                    >
                      <strong>Upcoming: {m.title}</strong>
                      <span>
                        {formatMeetingDate(m.scheduled_at, settings.use24h)} · {m.duration_min} min
                      </span>
                    </button>
                  ))
                ) : (
                  <div className="zw-pop-empty">You are all caught up. No upcoming notifications.</div>
                )}
              </div>
            )}
          </div>

          <div className="zw-menu-anchor">
            <button
              type="button"
              className="zw-avatar-btn"
              aria-label="Account profile menu"
              onClick={() => toggleMenu("profile")}
            >
              <span className="zw-avatar">{initials}</span>
              <span className="zw-status-dot" style={{ backgroundColor: statusMeta.color }} />
            </button>
            {openMenu === "profile" && (
              <div className="zw-popover zw-popover-right zw-profile-pop">
                <div className="zw-profile-head">
                  <div className="zw-avatar zw-avatar-lg">{initials}</div>
                  <div>
                    <div className="zw-profile-name">{settings.displayName}</div>
                    <div className="zw-profile-email">{settings.email}</div>
                    <span className="zw-plan-tag">BASIC</span>
                  </div>
                </div>

                <div className="zw-pop-divider" />
                <div className="zw-popover-title">Status</div>
                <div className="zw-status-list">
                  {Object.entries(STATUS_META).map(([key, meta]) => (
                    <button
                      key={key}
                      type="button"
                      className={`zw-status-opt ${settings.status === key ? "active" : ""}`}
                      onClick={() => updateSettings({ status: key })}
                    >
                      <span className="zw-status-circle" style={{ backgroundColor: meta.color }} />
                      <span>{meta.label}</span>
                    </button>
                  ))}
                </div>

                <div className="zw-pop-divider" />
                <Link
                  href="/settings"
                  className="zw-pop-action"
                  onClick={() => setOpenMenu(null)}
                >
                  Settings & preferences
                </Link>
                <Link
                  href="/meetings"
                  className="zw-pop-action"
                  onClick={() => setOpenMenu(null)}
                >
                  My meetings
                </Link>
                <button
                  type="button"
                  className="zw-pop-action zw-pop-danger"
                  onClick={() => {
                    setOpenMenu(null);
                    logout();
                  }}
                >
                  Sign out
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      <div className="zw-body">
        <aside className="zw-sidebar" aria-label="Workspace navigation">
          <div className="zw-sidebar-top">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = item.match(pathname);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`zw-nav-item ${active ? "active" : ""}`}
                >
                  <span className="zw-nav-icon">
                    <Icon active={active} />
                  </span>
                  <span className="zw-nav-label">{item.label}</span>
                </Link>
              );
            })}
          </div>

          <div className="zw-sidebar-bottom">
            <Link
              href="/settings"
              className={`zw-nav-item ${pathname.startsWith("/settings") ? "active" : ""}`}
            >
              <span className="zw-nav-icon">
                <SettingsIcon active={pathname.startsWith("/settings")} />
              </span>
              <span className="zw-nav-label">Settings</span>
            </Link>
          </div>
        </aside>

        <main className="zw-canvas">{children}</main>
      </div>

      <WorkplaceModals />

      {toast && (
        <div className={`zw-toast zw-toast-${toast.tone}`} role="status">
          {toast.message}
        </div>
      )}
    </div>
  );
}
