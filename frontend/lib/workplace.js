"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { api, clearToken, getToken } from "./api";

export const DEFAULT_SETTINGS = {
  displayName: "",
  email: "",
  status: "available",
  use24h: false,
  defaultDuration: 30,
  muteOnJoin: false,
  videoOffOnJoin: false,
  mirrorVideo: true,
};

const STORAGE_KEY = "zoom_workplace_settings_v1";

const WorkplaceContext = createContext(null);

export function WorkplaceProvider({ children }) {
  const router = useRouter();
  const [authUser, setAuthUser] = useState(null);
  const [authReady, setAuthReady] = useState(false);

  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [upcoming, setUpcoming] = useState([]);
  const [recent, setRecent] = useState([]);
  const [meetingsLoading, setMeetingsLoading] = useState(false);
  const [meetingsError, setMeetingsError] = useState("");

  const [activeModal, setActiveModal] = useState(null);
  const [scheduledResult, setScheduledResult] = useState(null);
  const [instantBusy, setInstantBusy] = useState(false);
  const [toast, setToast] = useState(null);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        setSettings((prev) => ({ ...prev, ...JSON.parse(saved) }));
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  const updateSettings = useCallback((patch) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);

  const resetSettings = useCallback(() => {
    setSettings((prev) => ({
      ...DEFAULT_SETTINGS,
      displayName: authUser?.name || "",
      email: authUser?.email || "",
      status: prev.status,
    }));
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  }, [authUser]);

  const showToast = useCallback((message, tone = "info") => {
    setToast({ message, tone, id: Date.now() });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2800);
    return () => clearTimeout(t);
  }, [toast]);

  const logout = useCallback(() => {
    clearToken();
    setAuthUser(null);
    setUpcoming([]);
    setRecent([]);
    sessionStorage.removeItem("name");
    sessionStorage.removeItem("hostCode");
    router.replace("/login");
  }, [router]);

  const loadMeetings = useCallback(async () => {
    if (!getToken()) return;
    setMeetingsLoading(true);
    setMeetingsError("");
    try {
      const [up, rec] = await Promise.all([
        api("/api/meetings/upcoming"),
        api("/api/meetings/recent"),
      ]);
      setUpcoming(Array.isArray(up) ? up : []);
      setRecent(Array.isArray(rec) ? rec : []);
    } catch (e) {
      if (e.status === 401) {
        logout();
        return;
      }
      setMeetingsError(e.message || "Could not connect to meeting service");
    } finally {
      setMeetingsLoading(false);
    }
  }, [logout]);

  // Verify authentication before loading protected workspace data
  useEffect(() => {
    const token = getToken();
    if (!token) {
      setAuthReady(true);
      router.replace("/login");
      return;
    }

    let cancelled = false;
    api("/api/auth/me")
      .then((user) => {
        if (cancelled) return;
        setAuthUser(user);
        setSettings((prev) => ({
          ...prev,
          displayName: prev.displayName || user.name,
          email: user.email,
        }));
        setAuthReady(true);
        loadMeetings();
      })
      .catch(() => {
        if (cancelled) return;
        clearToken();
        setAuthReady(true);
        router.replace("/login");
      });

    return () => {
      cancelled = true;
    };
  }, [router, loadMeetings]);

  const allMeetings = useMemo(() => {
    const map = new Map();
    for (const m of [...upcoming, ...recent]) {
      map.set(m.code, m);
    }
    return Array.from(map.values());
  }, [upcoming, recent]);

  const effectiveDisplayName = settings.displayName || authUser?.name || "User";

  const startInstantMeeting = useCallback(async () => {
    if (instantBusy || !authUser) return;
    setInstantBusy(true);
    try {
      const first = effectiveDisplayName.trim().split(" ")[0] || "My";
      const m = await api("/api/meetings/instant", {
        method: "POST",
        body: { title: `${first}'s Meeting` },
      });
      sessionStorage.setItem("name", effectiveDisplayName);
      sessionStorage.setItem("hostCode", m.code);
      loadMeetings();
      router.push(`/meeting/${m.code}`);
    } catch (e) {
      if (e.status === 401) {
        logout();
        return;
      }
      showToast(e.message || "Failed to start meeting", "error");
    } finally {
      setInstantBusy(false);
    }
  }, [instantBusy, authUser, effectiveDisplayName, loadMeetings, router, logout, showToast]);

  const launchMeeting = useCallback(
    (code) => {
      sessionStorage.setItem("name", effectiveDisplayName);
      sessionStorage.setItem("hostCode", code);
      router.push(`/meeting/${code}`);
    },
    [router, effectiveDisplayName]
  );

  const copyText = useCallback(
    async (text, successMsg = "Copied to clipboard") => {
      try {
        await navigator.clipboard.writeText(text);
        showToast(successMsg, "success");
      } catch {
        showToast("Unable to copy automatically", "error");
      }
    },
    [showToast]
  );

  const closeModal = useCallback(() => {
    setActiveModal(null);
    setScheduledResult(null);
  }, []);

  const value = {
    authUser,
    authReady,
    logout,
    settings: {
      ...settings,
      displayName: effectiveDisplayName,
      email: authUser?.email || settings.email,
    },
    updateSettings,
    resetSettings,
    upcoming,
    recent,
    allMeetings,
    meetingsLoading,
    meetingsError,
    loadMeetings,
    activeModal,
    setActiveModal,
    scheduledResult,
    setScheduledResult,
    closeModal,
    instantBusy,
    startInstantMeeting,
    launchMeeting,
    copyText,
    toast,
    showToast,
  };

  return (
    <WorkplaceContext.Provider value={value}>{children}</WorkplaceContext.Provider>
  );
}

export function useWorkplace() {
  const ctx = useContext(WorkplaceContext);
  if (!ctx) {
    throw new Error("useWorkplace must be used inside WorkplaceProvider");
  }
  return ctx;
}
