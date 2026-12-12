"use client";

import Link from "next/link";
import { useWorkplace } from "../lib/workplace";

export function PlaceholderPage({ badge = "Preview", title, description, details = [] }) {
  const { setActiveModal, startInstantMeeting, instantBusy } = useWorkplace();

  return (
    <div className="zw-page-pad">
      <div className="zw-placeholder-card">
        <span className="zw-placeholder-badge">{badge}</span>
        <h1>{title}</h1>
        <p className="zw-placeholder-desc">{description}</p>

        {details.length > 0 && (
          <ul className="zw-placeholder-list">
            {details.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        )}

        <div className="zw-placeholder-actions">
          <Link href="/" className="zw-btn zw-btn-ghost">
            Back to Home
          </Link>
          <Link href="/meetings" className="zw-btn zw-btn-ghost">
            View Meetings
          </Link>
          <button
            type="button"
            className="zw-btn zw-btn-primary"
            onClick={startInstantMeeting}
            disabled={instantBusy}
          >
            {instantBusy ? "Starting..." : "New Meeting"}
          </button>
          <button
            type="button"
            className="zw-btn zw-btn-ghost"
            onClick={() => setActiveModal("schedule")}
          >
            Schedule Meeting
          </button>
        </div>
      </div>
    </div>
  );
}
