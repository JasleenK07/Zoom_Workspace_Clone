"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  api,
  extractMeetingCode,
  fmtCode,
  formatInvitation,
  formatMeetingDate,
  link,
  toLocalDateKey,
} from "../lib/api";
import { useWorkplace } from "../lib/workplace";
import { CheckIcon, CopyIcon } from "./Icons";

function ModalFrame({ title, subtitle, onClose, children, footer, width = 460 }) {
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="zw-overlay" onClick={onClose} role="dialog" aria-modal="true" aria-label={title}>
      <div className="zw-modal" style={{ width: `min(${width}px, 92vw)` }} onClick={(e) => e.stopPropagation()}>
        <div className="zw-modal-head">
          <div>
            <h2>{title}</h2>
            {subtitle && <p className="zw-modal-sub">{subtitle}</p>}
          </div>
          <button type="button" className="zw-icon-close" onClick={onClose} aria-label="Close modal">
            ✕
          </button>
        </div>
        <div className="zw-modal-body">{children}</div>
        {footer && <div className="zw-modal-foot">{footer}</div>}
      </div>
    </div>
  );
}

export function WorkplaceModals() {
  const router = useRouter();
  const {
    activeModal,
    closeModal,
    settings,
    loadMeetings,
    scheduledResult,
    setScheduledResult,
    copyText,
  } = useWorkplace();

  const [joinInput, setJoinInput] = useState("");
  const [joinName, setJoinName] = useState(settings.displayName);
  const [joinBusy, setJoinBusy] = useState(false);
  const [joinErr, setJoinErr] = useState("");

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("10:00");
  const [duration, setDuration] = useState(30);
  const [schedBusy, setSchedBusy] = useState(false);
  const [schedErr, setSchedErr] = useState("");
  const [copiedInvite, setCopiedInvite] = useState(false);

  useEffect(() => {
    if (activeModal === "join") {
      setJoinInput("");
      setJoinName(settings.displayName || "");
      setJoinErr("");
    } else if (activeModal === "schedule") {
      const now = new Date();
      const nextHour = new Date(now.getTime() + 60 * 60 * 1000);
      setTitle("");
      setDescription("");
      setDate(toLocalDateKey(now));
      setTime(`${String(nextHour.getHours()).padStart(2, "0")}:00`);
      setDuration(settings.defaultDuration || 30);
      setSchedErr("");
      setCopiedInvite(false);
    }
  }, [activeModal, settings.displayName, settings.defaultDuration]);

  if (!activeModal) return null;

  const handleJoin = async (e) => {
    e.preventDefault();
    setJoinErr("");
    const code = extractMeetingCode(joinInput);
    const name = joinName.trim();
    if (!code || code.length !== 10) {
      setJoinErr("Enter a valid 10-digit Meeting ID or invite link.");
      return;
    }
    if (!name) {
      setJoinErr("Please enter your display name.");
      return;
    }
    setJoinBusy(true);
    try {
      const meeting = await api(`/api/meetings/${code}`);
      if (meeting.status === "ended") {
        setJoinErr("This meeting has already ended.");
        return;
      }
      sessionStorage.setItem("name", name);
      sessionStorage.removeItem("hostCode");
      closeModal();
      router.push(`/meeting/${code}`);
    } catch (err) {
      setJoinErr(err.message || "Meeting not found.");
    } finally {
      setJoinBusy(false);
    }
  };

  const handleSchedule = async (e) => {
    e.preventDefault();
    setSchedErr("");
    if (!title.trim()) {
      setSchedErr("Please enter a meeting topic.");
      return;
    }
    if (!date) {
      setSchedErr("Please select a date.");
      return;
    }
    setSchedBusy(true);
    try {
      const m = await api("/api/meetings/schedule", {
        method: "POST",
        body: {
          title: title.trim(),
          description: description.trim(),
          scheduled_at: `${date}T${time}`,
          duration_min: Number(duration) || 30,
        },
      });
      setScheduledResult(m);
      loadMeetings();
    } catch (err) {
      setSchedErr(err.message || "Failed to schedule meeting.");
    } finally {
      setSchedBusy(false);
    }
  };

  if (activeModal === "join") {
    return (
      <ModalFrame
        title="Join meeting"
        subtitle="Enter a 10-digit Meeting ID or paste a meeting invite link."
        onClose={closeModal}
        footer={
          <>
            <button type="button" className="zw-btn zw-btn-ghost" onClick={closeModal}>
              Cancel
            </button>
            <button type="submit" form="join-meeting-form" className="zw-btn zw-btn-primary" disabled={joinBusy}>
              {joinBusy ? "Checking..." : "Join"}
            </button>
          </>
        }
      >
        <form id="join-meeting-form" onSubmit={handleJoin}>
          <label className="zw-label" htmlFor="join-id">
            Meeting ID or invite link
          </label>
          <input
            id="join-id"
            className="zw-input"
            value={joinInput}
            onChange={(e) => setJoinInput(e.target.value)}
            placeholder="e.g. 219 517 2705 or https://.../meeting/2195172705"
            autoFocus
          />

          <label className="zw-label" htmlFor="join-name">
            Your name
          </label>
          <input
            id="join-name"
            className="zw-input"
            value={joinName}
            onChange={(e) => setJoinName(e.target.value)}
            placeholder="Your display name"
          />

          {joinErr && <div className="zw-form-err">{joinErr}</div>}
        </form>
      </ModalFrame>
    );
  }

  if (activeModal === "schedule" && !scheduledResult) {
    return (
      <ModalFrame
        title="Schedule meeting"
        subtitle="Set up a future meeting and generate a shareable invite link."
        onClose={closeModal}
        width={480}
        footer={
          <>
            <button type="button" className="zw-btn zw-btn-ghost" onClick={closeModal}>
              Cancel
            </button>
            <button type="submit" form="schedule-meeting-form" className="zw-btn zw-btn-primary" disabled={schedBusy}>
              {schedBusy ? "Saving..." : "Save"}
            </button>
          </>
        }
      >
        <form id="schedule-meeting-form" onSubmit={handleSchedule}>
          <label className="zw-label" htmlFor="sched-title">
            Topic
          </label>
          <input
            id="sched-title"
            className="zw-input"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Weekly Team Sync"
            autoFocus
          />

          <label className="zw-label" htmlFor="sched-desc">
            Description (optional)
          </label>
          <textarea
            id="sched-desc"
            className="zw-input"
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Agenda or notes for attendees"
          />

          <div className="zw-form-row">
            <div>
              <label className="zw-label" htmlFor="sched-date">
                Date
              </label>
              <input
                id="sched-date"
                type="date"
                className="zw-input"
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </div>
            <div>
              <label className="zw-label" htmlFor="sched-time">
                Time
              </label>
              <input
                id="sched-time"
                type="time"
                className="zw-input"
                value={time}
                onChange={(e) => setTime(e.target.value)}
              />
            </div>
          </div>

          <label className="zw-label" htmlFor="sched-dur">
            Duration
          </label>
          <select
            id="sched-dur"
            className="zw-input"
            value={duration}
            onChange={(e) => setDuration(Number(e.target.value))}
          >
            {[15, 30, 45, 60, 90, 120].map((d) => (
              <option key={d} value={d}>
                {d} minutes
              </option>
            ))}
          </select>

          {schedErr && <div className="zw-form-err">{schedErr}</div>}
        </form>
      </ModalFrame>
    );
  }

  if (activeModal === "schedule" && scheduledResult) {
    return (
      <ModalFrame
        title="Meeting scheduled"
        subtitle="Your meeting has been saved and is ready to share."
        onClose={closeModal}
        footer={
          <>
            <button
              type="button"
              className="zw-btn zw-btn-ghost"
              onClick={async () => {
                await copyText(
                  formatInvitation(scheduledResult, settings.use24h, settings.displayName),
                  "Invitation copied"
                );
                setCopiedInvite(true);
              }}
            >
              {copiedInvite ? <CheckIcon /> : <CopyIcon />}
              <span>{copiedInvite ? "Copied" : "Copy invitation"}</span>
            </button>
            <button type="button" className="zw-btn zw-btn-primary" onClick={closeModal}>
              Done
            </button>
          </>
        }
      >
        <div className="zw-sched-summary">
          <div className="zw-sched-title">{scheduledResult.title}</div>
          <div className="zw-sched-meta">
            {formatMeetingDate(scheduledResult.scheduled_at, settings.use24h)} · {scheduledResult.duration_min} min
          </div>
          <div className="zw-sched-meta">Meeting ID: {fmtCode(scheduledResult.code)}</div>
          <label className="zw-label" htmlFor="sched-link-ro">
            Invite link
          </label>
          <input
            id="sched-link-ro"
            className="zw-input"
            readOnly
            value={link(scheduledResult.code)}
            onFocus={(e) => e.target.select()}
          />
        </div>
      </ModalFrame>
    );
  }

  if (activeModal === "pricing") {
    return (
      <ModalFrame
        title="Zoom Workplace Plans"
        subtitle="Compare workspace tiers and meeting capabilities."
        onClose={closeModal}
        width={620}
        footer={
          <button type="button" className="zw-btn zw-btn-primary" onClick={closeModal}>
            Close
          </button>
        }
      >
        <div className="zw-pricing-grid">
          <div className="zw-plan-card">
            <div className="zw-plan-badge">Current Plan</div>
            <h3>Basic</h3>
            <div className="zw-plan-price">Free</div>
            <ul>
              <li>Meetings up to 40 minutes</li>
              <li>Instant and scheduled meetings</li>
              <li>Shareable invite links</li>
            </ul>
          </div>
          <div className="zw-plan-card zw-plan-featured">
            <div className="zw-plan-badge blue">Popular</div>
            <h3>Pro</h3>
            <div className="zw-plan-price">$13.33 / mo</div>
            <ul>
              <li>Extended meeting duration</li>
              <li>Cloud recording support</li>
              <li>Automated meeting summaries</li>
            </ul>
          </div>
        </div>
      </ModalFrame>
    );
  }

  if (activeModal === "download") {
    return (
      <ModalFrame
        title="Zoom Workplace Web Client"
        subtitle="You are using the Zoom Workplace web application."
        onClose={closeModal}
        footer={
          <button type="button" className="zw-btn zw-btn-primary" onClick={closeModal}>
            Got it
          </button>
        }
      >
        <p className="zw-muted-copy">
          All instant meetings, scheduling, and invitation links work directly in your browser without requiring a separate desktop installer.
        </p>
      </ModalFrame>
    );
  }

  if (activeModal === "admin") {
    return (
      <ModalFrame
        title="Admin Center"
        subtitle="Workspace account summary"
        onClose={closeModal}
        footer={
          <>
            <button type="button" className="zw-btn zw-btn-ghost" onClick={() => { closeModal(); router.push("/settings"); }}>
              Open Settings
            </button>
            <button type="button" className="zw-btn zw-btn-primary" onClick={closeModal}>
              Close
            </button>
          </>
        }
      >
        <div className="zw-info-list">
          <div><span>Workspace</span><strong>Zoom Workplace</strong></div>
          <div><span>Account</span><strong>{settings.displayName} ({settings.email})</strong></div>
          <div><span>Plan</span><strong>Basic (Free)</strong></div>
        </div>
      </ModalFrame>
    );
  }

  return null;
}
