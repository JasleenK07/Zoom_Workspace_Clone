export const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
const TOKEN_KEY = "zoom_auth_token";

export function getToken() {
  if (typeof window === "undefined") return "";
  try {
    return localStorage.getItem(TOKEN_KEY) || "";
  } catch {
    return "";
  }
}

export function setToken(token) {
  if (typeof window === "undefined") return;
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function clearToken() {
  setToken("");
}

export async function api(path, opts = {}) {
  const token = getToken();
  const headers = {
    "Content-Type": "application/json",
    ...(token && !opts.skipAuth ? { Authorization: `Bearer ${token}` } : {}),
    ...(opts.headers || {}),
  };

  const r = await fetch(API + path, {
    ...opts,
    headers,
    body: opts?.body ? JSON.stringify(opts.body) : undefined,
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) {
    let msg = "Something went wrong";
    if (typeof d.detail === "string") {
      msg = d.detail;
    } else if (Array.isArray(d.detail) && d.detail[0]?.msg) {
      msg = d.detail[0].msg;
    }
    const err = new Error(msg);
    err.status = r.status;
    throw err;
  }
  return d;
}

export function leaveMeetingBeacon(pid) {
  if (!pid || typeof window === "undefined") return;
  const url = `${API}/api/participants/${pid}/leave`;
  if (navigator.sendBeacon) {
    navigator.sendBeacon(url, new Blob([], { type: "application/json" }));
  } else {
    fetch(url, { method: "POST", keepalive: true }).catch(() => {});
  }
}

export const fmtCode = (c) => {
  const clean = String(c || "").replace(/\D/g, "");
  if (clean.length !== 10) return String(c || "");
  return `${clean.slice(0, 3)} ${clean.slice(3, 7)} ${clean.slice(7)}`;
};

export const link = (c) =>
  `${typeof window !== "undefined" ? location.origin : ""}/meeting/${c}`;

export function extractMeetingCode(input) {
  const raw = String(input || "").trim();
  if (!raw) return "";
  const urlMatch = raw.match(/\/meeting\/(\d{10})(?:[/?#]|$)/i);
  if (urlMatch) return urlMatch[1];
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 10) return digits;
  if (digits.length > 10) return digits.slice(-10);
  return digits;
}

export function formatMeetingDate(iso, use24h = false) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString([], {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: !use24h,
  });
}

export function formatMeetingTime(iso, use24h = false) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString([], {
    hour: "numeric",
    minute: "2-digit",
    hour12: !use24h,
  });
}

export function toLocalDateKey(input) {
  const d = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(d.getTime())) return "";
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function formatInvitation(meeting, use24h = false, hostName = "") {
  const host = hostName || meeting.host_name || "A host";
  return [
    `${host} is inviting you to a scheduled Zoom meeting.`,
    ``,
    `Topic: ${meeting.title}`,
    `Time: ${formatMeetingDate(meeting.scheduled_at, use24h)} (${meeting.duration_min} min)`,
    `Join Zoom Meeting: ${link(meeting.code)}`,
    `Meeting ID: ${fmtCode(meeting.code)}`,
  ].join("\n");
}
