"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  fmtCode,
  formatMeetingTime,
  link,
  toLocalDateKey,
} from "../../lib/api";
import { useWorkplace } from "../../lib/workplace";
import {
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CopyIcon,
  EmptyUmbrellaIllustration,
  JoinPlusTileIcon,
  NotesBadgeIcon,
  RecordingsBadgeIcon,
  ScheduleTileIcon,
  SmallCalendarIcon,
  SummariesBadgeIcon,
  VideoCameraTileIcon,
} from "../../components/Icons";

export default function HomePage() {
  const router = useRouter();
  const {
    settings,
    upcoming,
    allMeetings,
    meetingsLoading,
    meetingsError,
    loadMeetings,
    setActiveModal,
    startInstantMeeting,
    instantBusy,
    launchMeeting,
    copyText,
  } = useWorkplace();

  const [mounted, setMounted] = useState(false);
  const [now, setNow] = useState(null);
  const [selectedDate, setSelectedDate] = useState(null);
  const [showNewMenu, setShowNewMenu] = useState(false);
  const [showCardMenu, setShowCardMenu] = useState(false);
  const [showDatePicker, setShowDatePicker] = useState(false);

  const newMenuRef = useRef(null);
  const cardMenuRef = useRef(null);

  useEffect(() => {
    const initial = new Date();
    setNow(initial);
    setSelectedDate(initial);
    setMounted(true);
    const timer = setInterval(() => setNow(new Date()), 15000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const handleOutside = (e) => {
      if (newMenuRef.current && !newMenuRef.current.contains(e.target)) {
        setShowNewMenu(false);
      }
      if (cardMenuRef.current && !cardMenuRef.current.contains(e.target)) {
        setShowCardMenu(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  const clockText = useMemo(() => {
    if (!mounted || !now) return "--:--";
    return now.toLocaleTimeString([], {
      hour: "numeric",
      minute: "2-digit",
      hour12: !settings.use24h,
    });
  }, [mounted, now, settings.use24h]);

  const dateText = useMemo(() => {
    if (!mounted || !now) return "\u00A0";
    return now.toLocaleDateString([], {
      weekday: "long",
      month: "long",
      day: "numeric",
    });
  }, [mounted, now]);

  const todayDayNum = mounted && now ? now.getDate() : "";
  const todayKey = mounted && now ? toLocalDateKey(now) : "";
  const selectedKey = mounted && selectedDate ? toLocalDateKey(selectedDate) : "";

  const selectedDateLabel = useMemo(() => {
    if (!mounted || !selectedDate) return "Today";
    const short = selectedDate.toLocaleDateString([], {
      month: "short",
      day: "numeric",
    });
    if (selectedKey === todayKey) return `Today, ${short}`;
    const weekday = selectedDate.toLocaleDateString([], { weekday: "short" });
    return `${weekday}, ${short}`;
  }, [mounted, selectedDate, selectedKey, todayKey]);

  const dayMeetings = useMemo(() => {
    if (!selectedKey) return [];
    return allMeetings
      .filter((m) => toLocalDateKey(m.scheduled_at) === selectedKey)
      .sort((a, b) => String(a.scheduled_at).localeCompare(String(b.scheduled_at)));
  }, [allMeetings, selectedKey]);

  const shiftDay = (delta) => {
    setSelectedDate((prev) => {
      const base = prev ? new Date(prev) : new Date();
      base.setDate(base.getDate() + delta);
      return base;
    });
  };

  return (
    <div className="zw-home-wrap">
      <section className="zw-home-hero">
        <div className="zw-clock">{clockText}</div>
        <div className="zw-date-sub">{dateText}</div>

        <div className="zw-primary-actions">
          <div className="zw-action-col" ref={newMenuRef}>
            <button
              type="button"
              className="zw-action-tile zw-tile-orange"
              onClick={startInstantMeeting}
              disabled={instantBusy}
              aria-label="New meeting"
            >
              <VideoCameraTileIcon />
            </button>
            <button
              type="button"
              className="zw-action-label-btn"
              onClick={() => setShowNewMenu((v) => !v)}
            >
              <span>{instantBusy ? "Starting..." : "New meeting"}</span>
              <ChevronDownIcon size={12} />
            </button>
            {showNewMenu && (
              <div className="zw-popover zw-action-pop">
                <button
                  type="button"
                  className="zw-pop-item"
                  onClick={() => {
                    setShowNewMenu(false);
                    startInstantMeeting();
                  }}
                >
                  <strong>Start instant meeting</strong>
                  <span>Create a live room immediately</span>
                </button>
                <button
                  type="button"
                  className="zw-pop-item"
                  onClick={() => {
                    setShowNewMenu(false);
                    setActiveModal("schedule");
                  }}
                >
                  <strong>Schedule a meeting</strong>
                  <span>Pick a future date and time</span>
                </button>
                <button
                  type="button"
                  className="zw-pop-item"
                  onClick={() => {
                    setShowNewMenu(false);
                    router.push("/meetings");
                  }}
                >
                  <strong>View all meetings</strong>
                  <span>Open upcoming and recent list</span>
                </button>
              </div>
            )}
          </div>

          <div className="zw-action-col">
            <button
              type="button"
              className="zw-action-tile zw-tile-blue"
              onClick={() => setActiveModal("join")}
              aria-label="Join meeting"
            >
              <JoinPlusTileIcon />
            </button>
            <button
              type="button"
              className="zw-action-label-btn"
              onClick={() => setActiveModal("join")}
            >
              <span>Join</span>
            </button>
          </div>

          <div className="zw-action-col">
            <button
              type="button"
              className="zw-action-tile zw-tile-blue"
              onClick={() => setActiveModal("schedule")}
              aria-label="Schedule meeting"
            >
              <ScheduleTileIcon day={todayDayNum} />
            </button>
            <button
              type="button"
              className="zw-action-label-btn"
              onClick={() => setActiveModal("schedule")}
            >
              <span>Schedule</span>
            </button>
          </div>
        </div>

        <div className="zw-secondary-actions">
          <Link href="/recordings" className="zw-secondary-pill">
            <span className="zw-sec-badge zw-badge-rose">
              <RecordingsBadgeIcon />
            </span>
            <span>Recordings</span>
          </Link>
          <Link href="/summaries" className="zw-secondary-pill">
            <span className="zw-sec-badge zw-badge-purple">
              <SummariesBadgeIcon />
            </span>
            <span>Summaries</span>
          </Link>
          <Link href="/notes" className="zw-secondary-pill">
            <span className="zw-sec-badge zw-badge-blue">
              <NotesBadgeIcon />
            </span>
            <span>My Notes</span>
          </Link>
        </div>

        <section className="zw-agenda-card" aria-label="Daily schedule">
          <div className="zw-agenda-head">
            <button
              type="button"
              className="zw-agenda-date-btn"
              onClick={() => setShowDatePicker((v) => !v)}
            >
              <span>{selectedDateLabel}</span>
              <ChevronDownIcon size={14} />
            </button>

            {showDatePicker && selectedKey && (
              <div className="zw-date-jump">
                <input
                  type="date"
                  className="zw-input"
                  value={selectedKey}
                  onChange={(e) => {
                    if (e.target.value) {
                      setSelectedDate(new Date(`${e.target.value}T12:00:00`));
                      setShowDatePicker(false);
                    }
                  }}
                />
              </div>
            )}
          </div>

          <div className="zw-agenda-toolbar">
            <div className="zw-agenda-nav">
              <button
                type="button"
                className="zw-today-btn"
                onClick={() => setSelectedDate(new Date())}
              >
                <SmallCalendarIcon />
                <span>Today</span>
              </button>
              <button
                type="button"
                className="zw-circle-nav"
                aria-label="Previous day"
                onClick={() => shiftDay(-1)}
              >
                <ChevronLeftIcon size={14} />
              </button>
              <button
                type="button"
                className="zw-circle-nav"
                aria-label="Next day"
                onClick={() => shiftDay(1)}
              >
                <ChevronRightIcon size={14} />
              </button>
            </div>

            <div className="zw-menu-anchor" ref={cardMenuRef}>
              <button
                type="button"
                className="zw-circle-nav"
                aria-label="Agenda options"
                onClick={() => setShowCardMenu((v) => !v)}
              >
                ⋯
              </button>
              {showCardMenu && (
                <div className="zw-popover zw-popover-right">
                  <button
                    type="button"
                    className="zw-pop-item"
                    onClick={() => {
                      setShowCardMenu(false);
                      setActiveModal("schedule");
                    }}
                  >
                    <strong>Schedule a meeting</strong>
                  </button>
                  <button
                    type="button"
                    className="zw-pop-item"
                    onClick={() => {
                      setShowCardMenu(false);
                      router.push("/meetings");
                    }}
                  >
                    <strong>View all meetings</strong>
                  </button>
                  <button
                    type="button"
                    className="zw-pop-item"
                    onClick={() => {
                      setShowCardMenu(false);
                      loadMeetings();
                    }}
                  >
                    <strong>Refresh schedule</strong>
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="zw-agenda-body">
            {!mounted || meetingsLoading ? (
              <div className="zw-skeleton-list">
                <div className="zw-skeleton-row" />
                <div className="zw-skeleton-row" />
              </div>
            ) : meetingsError ? (
              <div className="zw-error-box">
                <p>{meetingsError}</p>
                <button type="button" className="zw-btn zw-btn-ghost" onClick={loadMeetings}>
                  Retry
                </button>
              </div>
            ) : dayMeetings.length > 0 ? (
              <div className="zw-agenda-list">
                {dayMeetings.map((m) => (
                  <div className="zw-agenda-item" key={m.code}>
                    <div className="zw-agenda-item-main">
                      <div className="zw-agenda-time">
                        <span>{formatMeetingTime(m.scheduled_at, settings.use24h)}</span>
                        <small>{m.duration_min} min</small>
                      </div>
                      <div className="zw-agenda-info">
                        <div className="zw-agenda-title-row">
                          <strong>{m.title}</strong>
                          <span className={`zw-pill zw-pill-${m.status}`}>{m.status}</span>
                        </div>
                        <div className="zw-agenda-sub">ID: {fmtCode(m.code)}</div>
                      </div>
                    </div>
                    <div className="zw-agenda-actions">
                      <button
                        type="button"
                        className="zw-icon-mini"
                        title="Copy invite link"
                        aria-label={`Copy link for ${m.title}`}
                        onClick={() => copyText(link(m.code), "Invite link copied")}
                      >
                        <CopyIcon size={14} />
                      </button>
                      {m.status !== "ended" && (
                        <button
                          type="button"
                          className="zw-btn zw-btn-primary zw-btn-sm"
                          onClick={() => launchMeeting(m.code)}
                        >
                          {m.status === "live" ? "Join" : "Start"}
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="zw-agenda-empty">
                <EmptyUmbrellaIllustration />
                <p>No meetings scheduled.</p>
                <div className="zw-agenda-empty-links">
                  <button
                    type="button"
                    className="zw-text-link"
                    onClick={() => setActiveModal("schedule")}
                  >
                    Schedule a meeting
                  </button>
                  {upcoming.length > 0 && (
                    <>
                      <span>·</span>
                      <Link href="/meetings" className="zw-text-link">
                        {upcoming.length} upcoming on other dates
                      </Link>
                    </>
                  )}
                </div>
              </div>
            )}
          </div>
        </section>
      </section>
    </div>
  );
}
