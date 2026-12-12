"use client";

import { useEffect, useState } from "react";
import { API } from "../../../lib/api";
import { useWorkplace } from "../../../lib/workplace";

export default function SettingsPage() {
  const {
    authUser,
    logout,
    settings,
    updateSettings,
    resetSettings,
    meetingsError,
    loadMeetings,
    showToast,
  } = useWorkplace();

  const [nameInput, setNameInput] = useState(settings.displayName);

  useEffect(() => {
    setNameInput(settings.displayName);
  }, [settings.displayName]);

  const saveName = (e) => {
    e.preventDefault();
    const cleaned = nameInput.trim() || authUser?.name || "User";
    setNameInput(cleaned);
    updateSettings({ displayName: cleaned });
    showToast("Display name saved", "success");
  };

  return (
    <div className="zw-page-pad">
      <div className="zw-page-header">
        <div>
          <h1>Settings</h1>
          <p className="zw-page-sub">
            Configure your Zoom Workplace meeting, audio, and display preferences.
          </p>
        </div>
        <div className="zw-page-header-actions">
          <button
            type="button"
            className="zw-btn zw-btn-ghost"
            onClick={() => {
              resetSettings();
              setNameInput(authUser?.name || "");
              showToast("Settings restored to defaults");
            }}
          >
            Restore Defaults
          </button>
          <button type="button" className="zw-btn zw-btn-ghost" onClick={logout}>
            Sign Out
          </button>
        </div>
      </div>

      <div className="zw-settings-grid">
        <section className="zw-panel-card">
          <h2>General & Profile</h2>
          <form onSubmit={saveName} className="zw-setting-block">
            <label className="zw-label" htmlFor="set-name">
              Default display name
            </label>
            <div className="zw-inline-save">
              <input
                id="set-name"
                className="zw-input"
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
              />
              <button type="submit" className="zw-btn zw-btn-primary zw-btn-sm">
                Save
              </button>
            </div>
          </form>

          <div className="zw-setting-row">
            <div>
              <strong>Use 24-hour time</strong>
              <small>Applies to the Home clock, Calendar, and meeting lists</small>
            </div>
            <input
              type="checkbox"
              checked={settings.use24h}
              onChange={(e) => {
                updateSettings({ use24h: e.target.checked });
                showToast("Time format updated");
              }}
            />
          </div>

          <div className="zw-setting-row">
            <div>
              <strong>Default scheduled duration</strong>
              <small>Pre-selected length when opening Schedule Meeting</small>
            </div>
            <select
              className="zw-input zw-select-sm"
              value={settings.defaultDuration}
              onChange={(e) => {
                updateSettings({ defaultDuration: Number(e.target.value) });
                showToast("Default duration updated");
              }}
            >
              {[15, 30, 45, 60, 90, 120].map((d) => (
                <option key={d} value={d}>
                  {d} min
                </option>
              ))}
            </select>
          </div>
        </section>

        <section className="zw-panel-card">
          <h2>Audio & Video</h2>
          <div className="zw-setting-row">
            <div>
              <strong>Mute microphone when joining</strong>
              <small>Start with your microphone muted in the meeting lobby</small>
            </div>
            <input
              type="checkbox"
              checked={settings.muteOnJoin}
              onChange={(e) => updateSettings({ muteOnJoin: e.target.checked })}
            />
          </div>

          <div className="zw-setting-row">
            <div>
              <strong>Turn off video when joining</strong>
              <small>Start with your camera off when entering a meeting</small>
            </div>
            <input
              type="checkbox"
              checked={settings.videoOffOnJoin}
              onChange={(e) => updateSettings({ videoOffOnJoin: e.target.checked })}
            />
          </div>

          <div className="zw-setting-row">
            <div>
              <strong>Mirror my video</strong>
              <small>Flip your self-view video horizontally inside the room</small>
            </div>
            <input
              type="checkbox"
              checked={settings.mirrorVideo}
              onChange={(e) => updateSettings({ mirrorVideo: e.target.checked })}
            />
          </div>
        </section>

        <section className="zw-panel-card">
          <h2>Account & Connection</h2>
          <div className="zw-info-list">
            <div>
              <span>Signed in as</span>
              <strong>{authUser?.name}</strong>
            </div>
            <div>
              <span>Email</span>
              <strong>{authUser?.email}</strong>
            </div>
            <div>
              <span>Service URL</span>
              <code>{API}</code>
            </div>
            <div>
              <span>Connection</span>
              <strong style={{ color: meetingsError ? "#dc2626" : "#16a34a" }}>
                {meetingsError ? "Disconnected" : "Connected"}
              </strong>
            </div>
          </div>
          <div style={{ marginTop: 14 }}>
            <button type="button" className="zw-btn zw-btn-ghost zw-btn-sm" onClick={loadMeetings}>
              Test Connection
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
