"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { api, getToken, setToken } from "../../lib/api";
import { ZoomLogo } from "../../components/Icons";

export default function RegisterPage() {
  const router = useRouter();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (getToken()) {
      api("/api/auth/me")
        .then(() => router.replace("/"))
        .catch(() => {});
    }
  }, [router]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    const name = fullName.trim();
    const mail = email.trim();

    if (name.length < 2) {
      setError("Please enter your full name (at least 2 characters).");
      return;
    }
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(mail)) {
      setError("Please enter a valid email address.");
      return;
    }
    if (password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setBusy(true);
    try {
      const res = await api("/api/auth/register", {
        method: "POST",
        body: { full_name: name, email: mail, password },
      });
      setToken(res.access_token);
      sessionStorage.setItem("name", res.user.name);
      router.replace("/");
    } catch (err) {
      setError(err.message || "Unable to create account.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="zw-auth-page">
      <header className="zw-auth-header">
        <ZoomLogo />
        <Link href="/login" className="zw-text-link" style={{ fontSize: 14 }}>
          Sign In
        </Link>
      </header>

      <main className="zw-auth-main">
        <div className="zw-auth-card">
          <h1>Create Your Account</h1>
          <p className="zw-auth-sub">Sign up to host meetings, schedule calls, and manage your calendar.</p>

          <form onSubmit={handleSubmit}>
            <label className="zw-label" htmlFor="reg-name">
              Full name
            </label>
            <input
              id="reg-name"
              className="zw-input"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Alex Morgan"
              autoComplete="name"
              autoFocus
            />

            <label className="zw-label" htmlFor="reg-email">
              Email address
            </label>
            <input
              id="reg-email"
              type="email"
              className="zw-input"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@company.com"
              autoComplete="email"
            />

            <label className="zw-label" htmlFor="reg-password">
              Password
            </label>
            <div className="zw-password-wrap">
              <input
                id="reg-password"
                type={showPass ? "text" : "password"}
                className="zw-input"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 6 characters"
                autoComplete="new-password"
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

            <label className="zw-label" htmlFor="reg-confirm">
              Confirm password
            </label>
            <div className="zw-password-wrap">
              <input
                id="reg-confirm"
                type={showConfirm ? "text" : "password"}
                className="zw-input"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter your password"
                autoComplete="new-password"
              />
              <button
                type="button"
                className="zw-pass-toggle"
                onClick={() => setShowConfirm((v) => !v)}
                aria-label={showConfirm ? "Hide password" : "Show password"}
              >
                {showConfirm ? "Hide" : "Show"}
              </button>
            </div>

            {error && <div className="zw-form-err">{error}</div>}

            <button
              type="submit"
              className="zw-btn zw-btn-primary zw-auth-submit"
              disabled={busy}
            >
              {busy ? "Creating account..." : "Create Account"}
            </button>
          </form>

          <div className="zw-auth-footer">
            Already have an account? <Link href="/login" className="zw-text-link">Sign In</Link>
          </div>
        </div>
      </main>
    </div>
  );
}
