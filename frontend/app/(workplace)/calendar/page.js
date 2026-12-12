"use client";

import { useEffect, useMemo, useState } from "react";
import {
  fmtCode,
  formatMeetingTime,
  link,
  toLocalDateKey,
} from "../../../lib/api";
import { useWorkplace } from "../../../lib/workplace";
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  CopyIcon,
  EmptyUmbrellaIllustration,
} from "../../../components/Icons";

export default function CalendarPage() {
  const {
    settings,
    allMeetings,
    meetingsLoading,
    meetingsError,
    loadMeetings,
    setActiveModal,
    launchMeeting,
    copyText,
  } = useWorkplace();

  const [mounted, setMounted] = useState(false);
  const [selectedDate, setSelectedDate] = useState(null);
  const [todayKey, setTodayKey] = useState("");

  useEffect(() => {
    const now = new Date();
    setSelectedDate(now);
    setTodayKey(toLocalDateKey(now));
    setMounted(true);
  }, []);

  const weekDays = useMemo(() => {
    if (!mounted || !selectedDate) return [];
    const start = new Date(selectedDate);
    start.setDate(selectedDate.getDate() - selectedDate.getDay());
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      return d;
    });
  }, [mounted, selectedDate]);

  const selectedKey = mounted && selectedDate ? toLocalDateKey(selectedDate) : "";

  const countsByDay = useMemo(() => {
    const map = {};
    for (const m of allMeetings) {
      const k = toLocalDateKey(m.scheduled_at);
      if (k) map[k] = (map[k] || 0) + 1;
    }
    return map;
  }, [allMeetings]);

  const dayMeetings = useMemo(() => {
    if (!selectedKey) return [];
    return allMeetings
      .filter((m) => toLocalDateKey(m.scheduled_at) === selectedKey)
      .sort((a, b) => String(a.scheduled_at).localeCompare(String(b.scheduled_at)));
  }, [allMeetings, selectedKey]);

  const shiftWeek = (delta) => {
    setSelectedDate((prev) => {
      const d = prev ? new Date(prev) : new Date();
      d.setDate(d.getDate() + delta * 7);
      return d;
    });
  };

  return (
    <div className="zw-page-pad">
      <div className="zw-page-header">
        <div>
          <h1>Calendar</h1>
          <p className="zw-page-sub">
            {mounted && selectedDate
              ? `${selectedDate.toLocaleDateString([], { month: "long", year: "numeric" })} · Scheduled and recent meetings`
              : "Scheduled and recent meetings"}
          </p>
        </div>
        <div className="zw-page-header-actions">
          <button
            type="button"
            className="zw-btn zw-btn-ghost"
            onClick={() => setSelectedDate(new Date())}
          >
            Today
          </button>
          <button
            type="button"
            className="zw-circle-nav"
            aria-label="Previous week"
            onClick={() => shiftWeek(-1)}
          >
            <ChevronLeftIcon size={15} />
          </button>
          <button
            type="button"
            className="zw-circle-nav"
            aria-label="Next week"
            onClick={() => shiftWeek(1)}
          >
            <ChevronRightIcon size={15} />
          </button>
          <button
            type="button"
            className="zw-btn zw-btn-primary"
            onClick={() => setActiveModal("schedule")}
          >
            + Schedule
          </button>
        </div>
      </div>

      {mounted && (
        <div className="zw-week-strip">
          {weekDays.map((d) => {
            const key = toLocalDateKey(d);
            const active = key === selectedKey;
            const isToday = key === todayKey;
            const count = countsByDay[key] || 0;
            return (
              <button
                key={key}
                type="button"
                className={`zw-week-day ${active ? "active" : ""} ${isToday ? "today" : ""}`}
                onClick={() => setSelectedDate(d)}
              >
                <span className="zw-week-dow">
                  {d.toLocaleDateString([], { weekday: "short" })}
                </span>
                <span className="zw-week-num">{d.getDate()}</span>
                <span className="zw-week-dot-row">
                  {count > 0 && <span className="zw-week-badge">{count} mtg</span>}
                </span>
              </button>
            );
          })}
        </div>
      )}

      <div className="zw-panel-card zw-cal-agenda">
        <div className="zw-cal-agenda-head">
          <h2>
            {mounted && selectedDate
              ? selectedDate.toLocaleDateString([], {
                  weekday: "long",
                  month: "long",
                  day: "numeric",
                })
              : "Schedule"}
          </h2>
          <span className="zw-muted-copy">{dayMeetings.length} meeting(s)</span>
        </div>

        {!mounted || meetingsLoading ? (
          <div className="zw-skeleton-list">
            <div className="zw-skeleton-row" />
            <div className="zw-skeleton-row" />
          </div>
        ) : meetingsError ? (
          <div className="zw-error-box">
            <p>{meetingsError}</p>
            <button type="button" className="zw-btn zw-btn-primary" onClick={loadMeetings}>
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
                    <div className="zw-agenda-sub">
                      ID: {fmtCode(m.code)} {m.description ? `· ${m.description}` : ""}
                    </div>
                  </div>
                </div>
                <div className="zw-agenda-actions">
                  <button
                    type="button"
                    className="zw-icon-mini"
                    title="Copy invite link"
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
            <p>No meetings scheduled for this day.</p>
            <button
              type="button"
              className="zw-btn zw-btn-ghost"
              onClick={() => setActiveModal("schedule")}
            >
              Schedule a meeting
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
