"use client";

import Link from "next/link";
import { useWorkplace } from "../../../lib/workplace";

export default function ContactsPage() {
  const { settings, startInstantMeeting, instantBusy } = useWorkplace();

  return (
    <div className="zw-page-pad">
      <div className="zw-page-header">
        <div>
          <h1>Contacts</h1>
          <p className="zw-page-sub">
            Your signed-in profile and quick meeting invite options.
          </p>
        </div>
        <Link href="/meetings" className="zw-btn zw-btn-ghost">
          Go to Meetings
        </Link>
      </div>

      <div className="zw-panel-card zw-contact-card">
        <div className="zw-contact-row">
          <div className="zw-avatar zw-avatar-lg">
            {(settings.displayName || "U").slice(0, 2).toUpperCase()}
          </div>
          <div className="zw-contact-meta">
            <strong>{settings.displayName} (You)</strong>
            <span>{settings.email} · Account Host</span>
          </div>
          <button
            type="button"
            className="zw-btn zw-btn-primary zw-btn-sm"
            onClick={startInstantMeeting}
            disabled={instantBusy}
          >
            {instantBusy ? "Starting..." : "Meet Now"}
          </button>
        </div>
      </div>

      <div className="zw-placeholder-card" style={{ marginTop: 16 }}>
        <span className="zw-placeholder-badge">Preview</span>
        <h2>Company Directory Unavailable</h2>
        <p className="zw-placeholder-desc">
          A shared organization contact directory is not enabled in this workspace. To invite others, start or schedule a meeting and share the Meeting ID or invitation link.
        </p>
      </div>
    </div>
  );
}
