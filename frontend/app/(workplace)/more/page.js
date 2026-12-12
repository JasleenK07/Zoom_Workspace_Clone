"use client";

import Link from "next/link";
import {
  CalendarNavIcon,
  MeetingsIcon,
  NotesBadgeIcon,
  RecordingsBadgeIcon,
  SettingsIcon,
  SummariesBadgeIcon,
} from "../../../components/Icons";

const WORKSPACE_APPS = [
  {
    href: "/meetings",
    title: "Meetings",
    desc: "View upcoming and recent meetings and copy invitations.",
    status: "Active",
    icon: MeetingsIcon,
  },
  {
    href: "/calendar",
    title: "Calendar",
    desc: "Browse dates and review your daily meeting schedule.",
    status: "Active",
    icon: CalendarNavIcon,
  },
  {
    href: "/recordings",
    title: "Recordings",
    desc: "Cloud and local meeting recording library.",
    status: "Preview",
    icon: RecordingsBadgeIcon,
  },
  {
    href: "/summaries",
    title: "Summaries",
    desc: "Automated meeting recaps and follow-up items.",
    status: "Preview",
    icon: SummariesBadgeIcon,
  },
  {
    href: "/notes",
    title: "My Notes",
    desc: "Collaborative notes and meeting agendas.",
    status: "Preview",
    icon: NotesBadgeIcon,
  },
  {
    href: "/settings",
    title: "Settings",
    desc: "Configure display name, time format, and media defaults.",
    status: "Active",
    icon: SettingsIcon,
  },
];

export default function MorePage() {
  return (
    <div className="zw-page-pad">
      <div className="zw-page-header">
        <div>
          <h1>More Workspace Apps</h1>
          <p className="zw-page-sub">
            Access Zoom Workplace tools and feature previews.
          </p>
        </div>
      </div>

      <div className="zw-apps-grid">
        {WORKSPACE_APPS.map((app) => {
          const Icon = app.icon;
          return (
            <Link key={app.href} href={app.href} className="zw-app-card">
              <div className="zw-app-card-top">
                <span className="zw-app-icon">
                  <Icon />
                </span>
                <span className={`zw-pill ${app.status === "Active" ? "zw-pill-live" : "zw-pill-scheduled"}`}>
                  {app.status}
                </span>
              </div>
              <strong>{app.title}</strong>
              <p>{app.desc}</p>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
