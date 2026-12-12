"use client";

import { useEffect, useState } from "react";
import {
  fmtCode,
  formatInvitation,
  formatMeetingDate,
  link,
} from "../../../lib/api";
import { useWorkplace } from "../../../lib/workplace";
import {
  CopyIcon,
  SearchIcon,
  SmallCalendarIcon,
} from "../../../components/Icons";

export default function MeetingsPage() {
  const {
    settings,
    upcoming,
    recent,
    meetingsLoading,
    meetingsError,
    loadMeetings,
    setActiveModal,
    startInstantMeeting,
    instantBusy,
    launchMeeting,
    copyText,
  } = useWorkplace();

  const [tab, setTab] = useState("upcoming");
  const [filter, setFilter] = useState("");
  const [selectedCode, setSelectedCode] = useState(null);

  const activeList = tab === "upcoming" ? upcoming : recent;

  const filteredList = activeList.filter((m) => {
    const q = filter.trim().toLowerCase();
    if (!q) return true;
    return (
      m.title.toLowerCase().includes(q) ||
      m.code.includes(q.replace(/\s+/g, "")) ||
      (m.description || "").toLowerCase().includes(q)
    );
  });

  useEffect(() => {
    if (!filteredList.length) {
      setSelectedCode(null);
      return;
    }
    if (!selectedCode || !filteredList.some((m) => m.code === selectedCode)) {
      setSelectedCode(filteredList[0].code);
    }
  }, [filteredList, selectedCode]);

  const selectedMeeting =
    filteredList.find((m) => m.code === selectedCode) || null;

  return (
    <div className="zw-page-pad">
      <div className="zw-page-header">
        <div>
          <h1>Meetings</h1>
          <p className="zw-page-sub">
            Manage upcoming scheduled meetings, review recent sessions, or start an instant call.
          </p>
        </div>
        <div className="zw-page-header-actions">
          <button
            type="button"
            className="zw-btn zw-btn-ghost"
            onClick={() => setActiveModal("join")}
          >
            Join with ID
          </button>
          <button
            type="button"
            className="zw-btn zw-btn-ghost"
            onClick={() => setActiveModal("schedule")}
          >
            + Schedule
          </button>
          <button
            type="button"
            className="zw-btn zw-btn-primary"
            onClick={startInstantMeeting}
            disabled={instantBusy}
          >
            {instantBusy ? "Starting..." : "New Meeting"}
          </button>
        </div>
      </div>

      <div className="zw-meetings-toolbar">
        <div className="zw-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={tab === "upcoming"}
            className={`zw-tab ${tab === "upcoming" ? "active" : ""}`}
            onClick={() => setTab("upcoming")}
          >
            Upcoming <span className="zw-tab-count">{upcoming.length}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "recent"}
            className={`zw-tab ${tab === "recent" ? "active" : ""}`}
            onClick={() => setTab("recent")}
          >
            Recent <span className="zw-tab-count">{recent.length}</span>
          </button>
        </div>

        <div className="zw-inline-tools">
          <div className="zw-filter-box">
            <SearchIcon size={14} />
            <input
              type="search"
              placeholder="Filter by topic or ID..."
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            />
          </div>
          <button type="button" className="zw-btn zw-btn-ghost zw-btn-sm" onClick={loadMeetings}>
            Refresh
          </button>
        </div>
      </div>

      {meetingsLoading ? (
        <div className="zw-panel-card">
          <div className="zw-skeleton-list">
            <div className="zw-skeleton-row" />
            <div className="zw-skeleton-row" />
            <div className="zw-skeleton-row" />
          </div>
        </div>
      ) : meetingsError ? (
        <div className="zw-panel-card zw-error-box">
          <p>{meetingsError}</p>
          <button type="button" className="zw-btn zw-btn-primary" onClick={loadMeetings}>
            Retry
          </button>
        </div>
      ) : filteredList.length === 0 ? (
        <div className="zw-panel-card zw-empty-panel">
          <SmallCalendarIcon />
          <h3>
            {filter.trim()
              ? "No matching meetings"
              : tab === "upcoming"
                ? "No upcoming meetings"
                : "No recent meetings yet"}
          </h3>
          <p>
            {filter.trim()
              ? `No ${tab} meetings matched "${filter}".`
              : tab === "upcoming"
                ? "Schedule a meeting to see it listed here with its invite link."
                : "Instant and past meetings will appear here."}
          </p>
          <button
            type="button"
            className="zw-btn zw-btn-primary"
            onClick={() => setActiveModal("schedule")}
          >
            Schedule a meeting
          </button>
        </div>
      ) : (
        <div className="zw-meetings-split">
          <div className="zw-meetings-list zw-panel-card">
            {filteredList.map((m) => (
              <div
                key={m.id}
                role="button"
                tabIndex={0}
                className={`zw-meeting-row ${selectedCode === m.code ? "selected" : ""}`}
                onClick={() => setSelectedCode(m.code)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") setSelectedCode(m.code);
                }}
              >
                <div className="zw-meeting-row-main">
                  <div className="zw-agenda-title-row">
                    <strong>{m.title}</strong>
                    <span className={`zw-pill zw-pill-${m.status}`}>{m.status}</span>
                  </div>
                  <div className="zw-meeting-row-meta">
                    {formatMeetingDate(m.scheduled_at, settings.use24h)} · {m.duration_min} min
                  </div>
                  <div className="zw-meeting-row-id">Meeting ID: {fmtCode(m.code)}</div>
                </div>

                {m.status !== "ended" && (
                  <button
                    type="button"
                    className="zw-btn zw-btn-primary zw-btn-sm"
                    onClick={(e) => {
                      e.stopPropagation();
                      launchMeeting(m.code);
                    }}
                  >
                    {m.status === "live" ? "Join" : "Start"}
                  </button>
                )}
              </div>
            ))}
          </div>

          {selectedMeeting && (
            <div className="zw-meeting-detail zw-panel-card">
              <div className="zw-detail-top">
                <div>
                  <span className={`zw-pill zw-pill-${selectedMeeting.status}`}>
                    {selectedMeeting.status}
                  </span>
                  <h2>{selectedMeeting.title}</h2>
                </div>
              </div>

              <div className="zw-detail-grid">
                <div>
                  <label>Time</label>
                  <span>
                    {formatMeetingDate(selectedMeeting.scheduled_at, settings.use24h)} (
                    {selectedMeeting.duration_min} min)
                  </span>
                </div>
                <div>
                  <label>Meeting ID</label>
                  <span>{fmtCode(selectedMeeting.code)}</span>
                </div>
                <div>
                  <label>Type</label>
                  <span>{selectedMeeting.is_instant ? "Instant meeting" : "Scheduled meeting"}</span>
                </div>
                <div>
                  <label>Description</label>
                  <span>{selectedMeeting.description || "No description provided."}</span>
                </div>
                <div>
                  <label>Invite link</label>
                  <div className="zw-copy-link-row">
                    <input
                      readOnly
                      className="zw-input"
                      value={link(selectedMeeting.code)}
                      onFocus={(e) => e.target.select()}
                    />
                  </div>
                </div>
              </div>

              <div className="zw-detail-actions">
                {selectedMeeting.status !== "ended" && (
                  <button
                    type="button"
                    className="zw-btn zw-btn-primary"
                    onClick={() => launchMeeting(selectedMeeting.code)}
                  >
                    {selectedMeeting.status === "live" ? "Join Meeting" : "Start Meeting"}
                  </button>
                )}
                <button
                  type="button"
                  className="zw-btn zw-btn-ghost"
                  onClick={() =>
                    copyText(
                      formatInvitation(selectedMeeting, settings.use24h, settings.displayName),
                      "Invitation copied"
                    )
                  }
                >
                  <CopyIcon size={14} />
                  <span>Copy Invitation</span>
                </button>
                <button
                  type="button"
                  className="zw-btn zw-btn-ghost"
                  onClick={() => copyText(link(selectedMeeting.code), "Invite link copied")}
                >
                  Copy Link
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
