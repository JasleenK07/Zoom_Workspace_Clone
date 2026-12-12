"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { api, extractMeetingCode, getToken, setToken } from "../../lib/api";
import { ZoomLogo } from "../../components/Icons";

const DEMO_EMAIL = "demo@zoom.local";
const DEMO_PASSWORD = "ZoomDemo123";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState(DEMO_EMAIL);
  const [password, setPassword] = useState(DEMO_PASSWORD);
  const [showPass, setShowPass] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [guestCode, setGuestCode] = useState("");
  const [guestError, setGuestError] = useState("");

  useEffect(() => {
    if (getToken()) {
      api("/api/auth/me")
        .then(() => router.replace("/"))
        .catch(() => {});
    }
  }, [router]);

  const signIn = async (loginEmail, loginPassword) => {
    setError("");
    if (!loginEmail.trim() || !loginPassword) {
      setError("Please enter your email address and password.");
      return;
    }
    setBusy(true);
    try {
      const res = await api("/api/auth/login", {
        method: "POST",
        body: { email: loginEmail.trim(), password: loginPassword },
      });
      setToken(res.access_token);
      sessionStorage.setItem("name", res.user.name);
      router.replace("/");
    } catch (err) {
      setError(err.message || "Sign in failed.");
    } finally {
      setBusy(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    signIn(email, password);
  };

  const useDemoAccount = () => {
    setEmail(DEMO_EMAIL);
    setPassword(DEMO_PASSWORD);
    signIn(DEMO_EMAIL, DEMO_PASSWORD);
  };

  const handleGuestJoin = async (e) => {
    e.preventDefault();
    setGuestError("");
    const code = extractMeetingCode(guestCode);
    if (!code || code.length !== 10) {
      setGuestError("Enter a valid 10-digit Meeting ID or invite link.");
      return;
    }
    try {
      const m = await api(`/api/meetings/${code}`);
      if (m.status === "ended") {
        setGuestError("This meeting has already ended.");
        return;
      }
      sessionStorage.removeItem("hostCode");
      router.push(`/meeting/${code}`);
    } catch (err) {
      setGuestError(err.message || "Meeting not found.");
    }
  };

  return (
    <div className="zw-auth-page">
      <header className="zw-auth-header">
        <ZoomLogo />
        <Link href="/register" className="zw-text-link" style={{ fontSize: 14 }}>
          Sign up free
        </Link>
      </header>

      <main className="zw-auth-main">
        <div className="zw-auth-card">
          <h1>Sign In</h1>
          <p className="zw-auth-sub">Sign in to manage meetings, schedules, and your workspace.</p>

          <div className="zw-demo-account">
            <div>
              <strong>Try the demo workspace</strong>
              <span>{DEMO_EMAIL} · {DEMO_PASSWORD}</span>
            </div>
            <button type="button" className="zw-btn zw-btn-primary" onClick={useDemoAccount} disabled={busy}>
              Use demo account
            </button>
          </div>

          <form onSubmit={handleSubmit}>
            <label className="zw-label" htmlFor="login-email">
              Email address
            </label>
            <input
              id="login-email"
              type="email"
              className="zw-input"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@company.com"
              autoComplete="email"
              autoFocus
            />

            <label className="zw-label" htmlFor="login-password">
              Password
            </label>
            <div className="zw-password-wrap">
              <input
                id="login-password"
                type={showPass ? "text" : "password"}
                className="zw-input"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                autoComplete="current-password"
              />
              <button
                type="button"
                className="zw-pass-toggle"
                onClick={() => setShowPass((v) => !v)}
                aria-label={showPass ? "Hide password" : "Show password"}
              >
                {showPass ? "Hide" : "Show"}
              </button>
            </div>

            {error && <div className="zw-form-err">{error}</div>}

            <button
              type="submit"
              className="zw-btn zw-btn-primary zw-auth-submit"
              disabled={busy}
            >
              {busy ? "Signing in..." : "Sign In"}
            </button>
          </form>

          <div className="zw-auth-footer">
            New to Zoom Workplace? <Link href="/register" className="zw-text-link">Create an account</Link>
          </div>

          <div className="zw-auth-divider">
            <span>or join a meeting as a guest</span>
          </div>

          <form onSubmit={handleGuestJoin} className="zw-guest-join-form">
            <input
              className="zw-input"
              value={guestCode}
              onChange={(e) => setGuestCode(e.target.value)}
              placeholder="Meeting ID or invitation link"
              aria-label="Meeting ID or invitation link"
            />
            <button type="submit" className="zw-btn zw-btn-ghost">
              Join
            </button>
          </form>
          {guestError && <div className="zw-form-err">{guestError}</div>}
        </div>
      </main>
    </div>
  );
}
