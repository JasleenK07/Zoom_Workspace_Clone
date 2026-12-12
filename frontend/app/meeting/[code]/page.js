"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import {
  api,
  fmtCode,
  formatInvitation,
  getToken,
  leaveMeetingBeacon,
  link,
} from "../../../lib/api";
import {
  CamOffIcon,
  CamOnIcon,
  LinkIcon,
  MicOffIcon,
  MicOnIcon,
  ParticipantsIcon,
  RoomChatIcon,
  SendIcon,
  ShieldInfoIcon,
} from "../../../components/RoomIcons";

const SETTINGS_KEY = "zoom_workplace_settings_v1";

function loadSavedPrefs() {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function avatarColor(name) {
  const palette = ["#0b5cff", "#0f766e", "#7c3aed", "#c2410c", "#1d4ed8", "#be123c"];
  let sum = 0;
  for (let i = 0; i < name.length; i++) sum += name.charCodeAt(i);
  return palette[sum % palette.length];
}

function getInitials(name) {
  const parts = String(name || "").trim().split(/\s+/);
  return (
    parts
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() || "")
      .join("") || "?"
  );
}

function formatTimer(seconds) {
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;
  const pad = (n) => String(n).padStart(2, "0");
  return hrs > 0 ? `${hrs}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;
}

function describeMediaError(err) {
  const name = err?.name || "";
  if (name === "NotAllowedError" || name === "PermissionDeniedError") {
    return "Camera or microphone permission was denied. Allow access in your browser site settings and try again.";
  }
  if (name === "NotFoundError" || name === "DevicesNotFoundError") {
    return "No camera or microphone hardware was detected on this device.";
  }
  if (name === "NotReadableError" || name === "TrackStartError") {
    return "Camera or microphone is currently in use by another application.";
  }
  return "Unable to access camera or microphone. You can still join without media.";
}

function MicLevelMeter({ level, active }) {
  const thresholds = [0.04, 0.12, 0.22, 0.36, 0.52];
  return (
    <span
      className={`zr-mic-meter ${active ? "active" : "muted"}`}
      aria-label={active ? "Microphone capturing audio" : "Microphone muted"}
      title={active ? "Microphone input active" : "Microphone muted"}
    >
      {thresholds.map((t, i) => (
        <span
          key={t}
          className={`zr-mic-bar ${active && level >= t ? "lit" : ""}`}
          style={{ height: `${6 + i * 2}px` }}
        />
      ))}
    </span>
  );
}

export default function MeetingRoomPage() {
  const { code } = useParams();
  const router = useRouter();

  const [meeting, setMeeting] = useState(null);
  const [loadingMeeting, setLoadingMeeting] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [endedReason, setEndedReason] = useState("");

  // Identity & Join state
  const [authUser, setAuthUser] = useState(null);
  const [name, setName] = useState("");
  const [isHostFlag, setIsHostFlag] = useState(false);
  const [pid, setPid] = useState(null);
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState("");

  // Media state
  const streamRef = useRef(null);
  const videoElRef = useRef(null);
  const audioCtxRef = useRef(null);
  const analyserRafRef = useRef(null);

  const [streamVersion, setStreamVersion] = useState(0);
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(true);
  const [hasAudioTrack, setHasAudioTrack] = useState(false);
  const [hasVideoTrack, setHasVideoTrack] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [mediaNotice, setMediaNotice] = useState("");
  const [mirrorVideo, setMirrorVideo] = useState(true);

  // Room UI state
  const [participants, setParticipants] = useState([]);
  const [sideTab, setSideTab] = useState(null);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [copiedBanner, setCopiedBanner] = useState("");
  const [confirmEndOpen, setConfirmEndOpen] = useState(false);
  const [endingBusy, setEndingBusy] = useState(false);
  const [leavingBusy, setLeavingBusy] = useState(false);

  // Local session chat state
  const [chatMessages, setChatMessages] = useState([]);
  const [chatDraft, setChatDraft] = useState("");

  const pidRef = useRef(null);
  useEffect(() => {
    pidRef.current = pid;
  }, [pid]);

  const stopAudioMeter = useCallback(() => {
    if (analyserRafRef.current) {
      cancelAnimationFrame(analyserRafRef.current);
      analyserRafRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    setMicLevel(0);
  }, []);

  const stopAllMedia = useCallback(() => {
    stopAudioMeter();
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {
          // Ignore track stop errors
        }
      });
      streamRef.current = null;
    }
    if (videoElRef.current) {
      videoElRef.current.srcObject = null;
    }
    setHasAudioTrack(false);
    setHasVideoTrack(false);
    setStreamVersion((v) => v + 1);
  }, [stopAudioMeter]);

  const attachVideoElement = useCallback((node) => {
    videoElRef.current = node;
    if (node && streamRef.current) {
      if (node.srcObject !== streamRef.current) {
        node.srcObject = streamRef.current;
      }
      node.play?.().catch(() => {});
    }
  }, []);

  // Re-attach srcObject whenever camera state, room entry, or stream changes
  useEffect(() => {
    const el = videoElRef.current;
    if (el && streamRef.current) {
      if (el.srcObject !== streamRef.current) {
        el.srcObject = streamRef.current;
      }
      if (camOn && hasVideoTrack) {
        el.play?.().catch(() => {});
      }
    }
  }, [camOn, hasVideoTrack, pid, streamVersion]);

  // Monitor microphone input level via Web Audio API without playing back to speakers
  useEffect(() => {
    if (!micOn || !hasAudioTrack || !streamRef.current) {
      stopAudioMeter();
      return;
    }

    const audioTrack = streamRef.current.getAudioTracks()[0];
    const AudioCtx = typeof window !== "undefined" && (window.AudioContext || window.webkitAudioContext);
    if (!audioTrack || !AudioCtx) {
      return;
    }

    let cancelled = false;
    const ctx = new AudioCtx();
    audioCtxRef.current = ctx;
    if (ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }

    const meterStream = new MediaStream([audioTrack]);
    const source = ctx.createMediaStreamSource(meterStream);
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 256;
    analyser.smoothingTimeConstant = 0.5;
    // Connect only to analyser (never ctx.destination) so user hears no loopback echo
    source.connect(analyser);

    const buffer = new Uint8Array(analyser.fftSize);
    let lastUpdate = 0;

    const tick = (now) => {
      if (cancelled) return;
      if (now - lastUpdate >= 60) {
        analyser.getByteTimeDomainData(buffer);
        let sumSq = 0;
        for (let i = 0; i < buffer.length; i++) {
          const centered = (buffer[i] - 128) / 128;
          sumSq += centered * centered;
        }
        const rms = Math.sqrt(sumSq / buffer.length);
        setMicLevel(Math.min(1, rms * 2.4));
        lastUpdate = now;
      }
      analyserRafRef.current = requestAnimationFrame(tick);
    };

    analyserRafRef.current = requestAnimationFrame(tick);

    return () => {
      cancelled = true;
      try {
        source.disconnect();
      } catch {
        // Ignore disconnect error
      }
      stopAudioMeter();
    };
  }, [micOn, hasAudioTrack, streamVersion, stopAudioMeter]);

  const acquireInitialMedia = useCallback(async (wantMic, wantCam) => {
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setMediaNotice("Camera and microphone access is unavailable in this browser.");
      setMicOn(false);
      setCamOn(false);
      return;
    }

    let combined = null;
    let notice = "";

    try {
      combined = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
    } catch (bothErr) {
      let audioStream = null;
      let videoStream = null;
      try {
        audioStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      } catch {
        // Audio unavailable
      }
      try {
        videoStream = await navigator.mediaDevices.getUserMedia({ video: true });
      } catch {
        // Video unavailable
      }

      if (audioStream || videoStream) {
        combined = new MediaStream([
          ...(audioStream ? audioStream.getAudioTracks() : []),
          ...(videoStream ? videoStream.getVideoTracks() : []),
        ]);
        if (!videoStream) {
          notice = "Camera unavailable. Joined with audio only.";
        } else if (!audioStream) {
          notice = "Microphone unavailable. Joined with video only.";
        }
      } else {
        notice = describeMediaError(bothErr);
      }
    }

    if (!combined) {
      setHasAudioTrack(false);
      setHasVideoTrack(false);
      setMicOn(false);
      setCamOn(false);
      setMediaNotice(notice);
      return;
    }

    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
    }
    streamRef.current = combined;

    const aTracks = combined.getAudioTracks();
    const vTracks = combined.getVideoTracks();
    const hasA = aTracks.length > 0;
    const hasV = vTracks.length > 0;

    aTracks.forEach((t) => {
      t.enabled = wantMic;
    });
    vTracks.forEach((t) => {
      t.enabled = wantCam;
    });

    setHasAudioTrack(hasA);
    setHasVideoTrack(hasV);
    setMicOn(hasA && wantMic);
    setCamOn(hasV && wantCam);
    setMediaNotice(notice);
    setStreamVersion((v) => v + 1);
  }, []);

  // Load meeting metadata, optional auth identity, preferences, and media preview
  useEffect(() => {
    const prefs = loadSavedPrefs();
    const storedName = sessionStorage.getItem("name") || prefs.displayName || "";
    setName(storedName);
    setMirrorVideo(prefs.mirrorVideo !== false);

    const wantMic = !prefs.muteOnJoin;
    const wantCam = !prefs.videoOffOnJoin;

    let cancelled = false;
    setLoadingMeeting(true);
    setLoadError("");

    const authCheck = getToken()
      ? api("/api/auth/me").catch(() => null)
      : Promise.resolve(null);

    Promise.all([api(`/api/meetings/${code}`), authCheck])
      .then(([m, user]) => {
        if (cancelled) return;
        setMeeting(m);
        if (user) {
          setAuthUser(user);
          if (!storedName) setName(user.name);
        }
        if (m.status === "ended") {
          setEndedReason("already_ended");
        } else {
          acquireInitialMedia(wantMic, wantCam);
        }
      })
      .catch((e) => {
        if (cancelled) return;
        setLoadError(e.message || "Unable to load meeting.");
      })
      .finally(() => {
        if (!cancelled) setLoadingMeeting(false);
      });

    return () => {
      cancelled = true;
      stopAllMedia();
    };
  }, [code, acquireInitialMedia, stopAllMedia]);

  // Clean up participant session when closing tab or refreshing
  useEffect(() => {
    if (!pid) return;
    const onUnload = () => {
      leaveMeetingBeacon(pidRef.current);
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
    window.addEventListener("pagehide", onUnload);
    window.addEventListener("beforeunload", onUnload);
    return () => {
      window.removeEventListener("pagehide", onUnload);
      window.removeEventListener("beforeunload", onUnload);
    };
  }, [pid]);

  // Poll meeting status and participant list while inside the room
  useEffect(() => {
    if (!pid) return;
    let active = true;

    const syncState = async () => {
      try {
        const data = await api(`/api/meetings/${code}/state`);
        if (!active) return;
        setMeeting(data.meeting);
        setParticipants(Array.isArray(data.participants) ? data.participants : []);
        if (data.meeting?.status === "ended") {
          stopAllMedia();
          setPid(null);
          setEndedReason("ended_by_host");
        }
      } catch {
        // Keep room resilient on transient network errors
      }
    };

    syncState();
    const interval = setInterval(syncState, 2500);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [pid, code, stopAllMedia]);

  useEffect(() => {
    if (!pid) return;
    setElapsedSec(0);
    const t = setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [pid]);

  const syncParticipantMediaState = useCallback(
    async (nextMic, nextCam) => {
      if (!pid) return;
      try {
        await api(`/api/participants/${pid}`, {
          method: "PATCH",
          body: { is_muted: !nextMic, is_cam_off: !nextCam },
        });
      } catch {
        // Ignore transient sync errors
      }
    },
    [pid]
  );

  const toggleMic = async () => {
    if (!hasAudioTrack) {
      if (!navigator.mediaDevices?.getUserMedia) {
        setMediaNotice("Microphone access is unavailable in this browser.");
        return;
      }
      try {
        const audioStream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const track = audioStream.getAudioTracks()[0];
        if (!track) return;
        if (!streamRef.current) streamRef.current = new MediaStream();
        streamRef.current.addTrack(track);
        setHasAudioTrack(true);
        setMicOn(true);
        setMediaNotice("");
        setStreamVersion((v) => v + 1);
        syncParticipantMediaState(true, camOn);
      } catch (err) {
        setMediaNotice(describeMediaError(err));
        setMicOn(false);
      }
      return;
    }

    const next = !micOn;
    streamRef.current?.getAudioTracks().forEach((t) => {
      t.enabled = next;
    });
    setMicOn(next);
    syncParticipantMediaState(next, camOn);
  };

  const toggleCam = async () => {
    if (!hasVideoTrack) {
      if (!navigator.mediaDevices?.getUserMedia) {
        setMediaNotice("Camera access is unavailable in this browser.");
        return;
      }
      try {
        const videoStream = await navigator.mediaDevices.getUserMedia({ video: true });
        const track = videoStream.getVideoTracks()[0];
        if (!track) return;
        if (!streamRef.current) streamRef.current = new MediaStream();
        streamRef.current.addTrack(track);
        setHasVideoTrack(true);
        setCamOn(true);
        setMediaNotice("");
        setStreamVersion((v) => v + 1);
        syncParticipantMediaState(micOn, true);
      } catch (err) {
        setMediaNotice(describeMediaError(err));
        setCamOn(false);
      }
      return;
    }

    const next = !camOn;
    streamRef.current?.getVideoTracks().forEach((t) => {
      t.enabled = next;
    });
    setCamOn(next);
    setStreamVersion((v) => v + 1);
    syncParticipantMediaState(micOn, next);
  };

  const handleJoin = async (e) => {
    e.preventDefault();
    if (joining) return;
    const cleanName = name.trim();
    if (!cleanName) {
      setJoinError("Please enter your display name.");
      return;
    }
    setJoining(true);
    setJoinError("");
    try {
      const res = await api(`/api/meetings/${code}/join`, {
        method: "POST",
        skipAuth: sessionStorage.getItem("hostCode") !== code,
        body: {
          display_name: cleanName,
          is_muted: !micOn,
          is_cam_off: !camOn,
        },
      });
      sessionStorage.setItem("name", cleanName);
      setIsHostFlag(Boolean(res.is_host));
      setPid(res.participant_id);
    } catch (err) {
      if (err.status === 410) {
        stopAllMedia();
        setEndedReason("already_ended");
      } else {
        setJoinError(err.message || "Failed to join meeting.");
      }
    } finally {
      setJoining(false);
    }
  };

  const handleLeave = async () => {
    if (leavingBusy) return;
    setLeavingBusy(true);
    const currentPid = pid;
    stopAllMedia();
    try {
      if (currentPid) {
        await api(`/api/participants/${currentPid}/leave`, { method: "POST" });
      }
    } catch {
      // Navigate away even if the request fails
    } finally {
      setPid(null);
      setLeavingBusy(false);
      router.push(authUser ? "/meetings" : "/login");
    }
  };

  const handleEndForAll = async () => {
    if (!pid || endingBusy) return;
    setEndingBusy(true);
    try {
      await api(`/api/meetings/${code}/end`, { method: "POST" });
      stopAllMedia();
      setPid(null);
      setConfirmEndOpen(false);
      setEndedReason("ended_by_host");
    } catch (err) {
      setMediaNotice(err.message || "Could not end meeting.");
    } finally {
      setEndingBusy(false);
    }
  };

  const copyInvite = async (fullInvite = false) => {
    if (!meeting) return;
    const text = fullInvite ? formatInvitation(meeting) : link(code);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedBanner(fullInvite ? "Invitation copied" : "Link copied");
      setTimeout(() => setCopiedBanner(""), 2200);
    } catch {
      setCopiedBanner("Copy failed");
      setTimeout(() => setCopiedBanner(""), 2200);
    }
  };

  const sendChat = (e) => {
    e.preventDefault();
    const text = chatDraft.trim();
    if (!text) return;
    setChatMessages((prev) => [
      ...prev,
      {
        id: Date.now(),
        sender: name.trim() || "You",
        text,
        time: new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }),
      },
    ]);
    setChatDraft("");
  };

  const remoteParticipants = useMemo(
    () => participants.filter((p) => p.id !== pid),
    [participants, pid]
  );
  const selfParticipant = useMemo(
    () => participants.find((p) => p.id === pid),
    [participants, pid]
  );
  const currentUserIsHost = selfParticipant ? Boolean(selfParticipant.is_host) : isHostFlag;

  if (loadingMeeting) {
    return (
      <div className="pre">
        <div className="modal">
          <h2>Connecting to meeting...</h2>
          <p className="zw-muted-copy">Verifying Meeting ID {fmtCode(code)}.</p>
        </div>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="pre">
        <div className="modal">
          <h2>Unable to open meeting</h2>
          <div className="err">{loadError}</div>
          <div className="foot">
            <button
              type="button"
              className="btn s"
              onClick={() => router.push(authUser ? "/" : "/login")}
            >
              {authUser ? "Back to Home" : "Sign In"}
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (endedReason) {
    return (
      <div className="pre">
        <div className="modal">
          <h2>{endedReason === "ended_by_host" ? "Meeting ended" : "This meeting has ended"}</h2>
          <p className="zw-muted-copy">
            {endedReason === "ended_by_host"
              ? `The host ended "${meeting?.title}" for all participants.`
              : `"${meeting?.title}" (${fmtCode(code)}) is no longer active and cannot be joined.`}
          </p>
          <div className="foot">
            {authUser ? (
              <>
                <button type="button" className="btn s" onClick={() => router.push("/meetings")}>
                  Go to Meetings
                </button>
                <button type="button" className="btn" onClick={() => router.push("/")}>
                  Back to Home
                </button>
              </>
            ) : (
              <button type="button" className="btn" onClick={() => router.push("/login")}>
                Return to Sign In
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (!pid) {
    return (
      <div className="pre">
        <div className="zr-pre-card">
          <div className="zr-pre-video-box">
            <video
              ref={attachVideoElement}
              autoPlay
              muted
              playsInline
              className={`zr-video ${mirrorVideo ? "mirrored" : ""} ${camOn && hasVideoTrack ? "" : "hidden"}`}
            />
            {(!camOn || !hasVideoTrack) && (
              <div className="zr-avatar-lg" style={{ backgroundColor: avatarColor(name || "G") }}>
                {getInitials(name || "Guest")}
              </div>
            )}
            <div className="zr-pre-media-bar">
              <button
                type="button"
                className={`zr-pre-toggle ${micOn ? "" : "off"}`}
                onClick={toggleMic}
              >
                {micOn ? <MicOnIcon size={17} /> : <MicOffIcon size={17} />}
                <span>{micOn ? "Mic On" : "Muted"}</span>
                <MicLevelMeter level={micLevel} active={micOn && hasAudioTrack} />
              </button>
              <button
                type="button"
                className={`zr-pre-toggle ${camOn ? "" : "off"}`}
                onClick={toggleCam}
              >
                {camOn ? <CamOnIcon size={17} /> : <CamOffIcon size={17} />}
                <span>{camOn ? "Camera On" : "Camera Off"}</span>
              </button>
            </div>
          </div>

          <form className="zr-pre-form" onSubmit={handleJoin}>
            <div className="zr-pre-badge-row">
              <span className={`zw-pill zw-pill-${meeting.status}`}>{meeting.status}</span>
              <span className="zr-pre-id">ID: {fmtCode(meeting.code)}</span>
            </div>
            <h2>{meeting.title}</h2>
            <p className="zr-pre-host">Host: {meeting.host_name}</p>

            {mediaNotice && <div className="zr-notice-warn">{mediaNotice}</div>}

            <label className="zw-label" htmlFor="pre-name">
              Your display name
            </label>
            <input
              id="pre-name"
              className="zw-input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Enter your name"
              maxLength={80}
              autoFocus
            />

            {joinError && <div className="zw-form-err">{joinError}</div>}

            <div className="zr-pre-note">
              Your camera preview and microphone activity meter are local to your browser. Remote audio and video streaming between participants is not active in this room.
            </div>

            <div className="foot">
              <button
                type="button"
                className="btn s"
                onClick={() => {
                  stopAllMedia();
                  router.push(authUser ? "/" : "/login");
                }}
              >
                Back
              </button>
              <button type="submit" className="btn" disabled={joining}>
                {joining ? "Joining..." : "Join Meeting"}
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="room">
      <header className="zr-top">
        <div className="zr-top-left">
          <span className="zr-shield" title="Meeting information">
            <ShieldInfoIcon size={15} />
          </span>
          <strong className="zr-title">{meeting.title}</strong>
          <span className="zr-id-pill">ID {fmtCode(meeting.code)}</span>
          <span className="zr-timer">{formatTimer(elapsedSec)}</span>
        </div>

        <div className="zr-top-right">
          <span className="zr-webrtc-pill">
            {participants.length} Participant{participants.length === 1 ? "" : "s"}
          </span>
          <button
            type="button"
            className="zr-copy-top"
            onClick={() => copyInvite(false)}
          >
            <LinkIcon size={14} />
            <span>{copiedBanner || "Copy invite link"}</span>
          </button>
        </div>
      </header>

      {mediaNotice && (
        <div className="zr-room-banner">
          <span>{mediaNotice}</span>
          <button type="button" onClick={() => setMediaNotice("")} aria-label="Dismiss notice">
            ✕
          </button>
        </div>
      )}

      <div className="stage">
        <div className="grid">
          <div className="vt">
            <video
              ref={attachVideoElement}
              autoPlay
              muted
              playsInline
              className={`zr-video ${mirrorVideo ? "mirrored" : ""} ${camOn && hasVideoTrack ? "" : "hidden"}`}
            />
            {(!camOn || !hasVideoTrack) && (
              <div className="big" style={{ backgroundColor: avatarColor(name) }}>
                {getInitials(name)}
              </div>
            )}
            <div className="vt-meta">
              <span className="nm">
                {micOn && hasAudioTrack ? (
                  <MicLevelMeter level={micLevel} active />
                ) : (
                  <span className="vt-mute-badge" title="Muted">
                    <MicOffIcon size={13} />
                  </span>
                )}
                <span>
                  {name} (You) · {currentUserIsHost ? "Host" : "Participant"}
                </span>
              </span>
            </div>
          </div>

          {remoteParticipants.map((p) => (
            <div className="vt" key={p.id}>
              <div className="big" style={{ backgroundColor: avatarColor(p.display_name) }}>
                {getInitials(p.display_name)}
              </div>
              <div className="vt-remote-note">
                {p.is_cam_off ? "Camera off" : "Video stream unavailable"}
              </div>
              <div className="vt-meta">
                <span className="nm">
                  {p.is_muted ? (
                    <span className="vt-mute-badge" title="Muted">
                      <MicOffIcon size={13} />
                    </span>
                  ) : (
                    <span className="vt-live-mic" title="Microphone on">
                      <MicOnIcon size={13} />
                    </span>
                  )}
                  <span>
                    {p.display_name} · {p.is_host ? "Host" : "Participant"}
                  </span>
                </span>
              </div>
            </div>
          ))}
        </div>

        {sideTab && (
          <aside className="panel zr-side-panel">
            <div className="zr-panel-tabs">
              <button
                type="button"
                className={sideTab === "participants" ? "active" : ""}
                onClick={() => setSideTab("participants")}
              >
                Participants ({participants.length})
              </button>
              <button
                type="button"
                className={sideTab === "chat" ? "active" : ""}
                onClick={() => setSideTab("chat")}
              >
                Chat
              </button>
              <button
                type="button"
                className="zr-panel-close"
                onClick={() => setSideTab(null)}
                aria-label="Close panel"
              >
                ✕
              </button>
            </div>

            {sideTab === "participants" ? (
              <div className="zr-panel-body">
                <div className="zr-part-list">
                  {participants.map((p) => {
                    const isSelf = p.id === pid;
                    const muted = isSelf ? !micOn : Boolean(p.is_muted);
                    const camOff = isSelf ? !camOn : Boolean(p.is_cam_off);
                    return (
                      <div className="zr-part-row" key={p.id}>
                        <div className="zr-part-left">
                          <span
                            className="zr-part-avatar"
                            style={{ backgroundColor: avatarColor(p.display_name) }}
                          >
                            {getInitials(p.display_name)}
                          </span>
                          <div>
                            <div className="zr-part-name">
                              {p.display_name}
                              {isSelf ? " (You)" : ""}
                            </div>
                            <small className="zr-host-tag">{p.is_host ? "Host" : "Participant"}</small>
                          </div>
                        </div>
                        <div className="zr-part-icons">
                          <span className={muted ? "off" : "on"} title={muted ? "Muted" : "Unmuted"}>
                            {muted ? <MicOffIcon size={15} /> : <MicOnIcon size={15} />}
                          </span>
                          <span className={camOff ? "off" : "on"} title={camOff ? "Camera off" : "Camera on"}>
                            {camOff ? <CamOffIcon size={15} /> : <CamOnIcon size={15} />}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
                <div className="zr-panel-foot">
                  <button
                    type="button"
                    className="btn s"
                    style={{ width: "100%" }}
                    onClick={() => copyInvite(true)}
                  >
                    {copiedBanner || "Copy Invitation"}
                  </button>
                </div>
              </div>
            ) : (
              <div className="zr-panel-body zr-chat-wrap">
                <div className="zr-chat-demo-banner">
                  Messages here appear only in your current browser session and are not saved or sent to other participants.
                </div>
                <div className="zr-chat-messages">
                  {chatMessages.length === 0 ? (
                    <div className="zr-chat-empty">No messages in this session yet.</div>
                  ) : (
                    chatMessages.map((msg) => (
                      <div className="zr-chat-msg" key={msg.id}>
                        <div className="zr-chat-msg-head">
                          <strong>{msg.sender}</strong>
                          <small>{msg.time}</small>
                        </div>
                        <p>{msg.text}</p>
                      </div>
                    ))
                  )}
                </div>
                <form className="zr-chat-form" onSubmit={sendChat}>
                  <input
                    value={chatDraft}
                    onChange={(e) => setChatDraft(e.target.value)}
                    placeholder="Type message here..."
                    aria-label="Meeting chat message"
                  />
                  <button type="submit" aria-label="Send message">
                    <SendIcon size={15} />
                  </button>
                </form>
              </div>
            )}
          </aside>
        )}
      </div>

      <footer className="bar">
        <div className="zr-bar-group">
          <button
            type="button"
            className={`cb ${micOn ? "" : "off"}`}
            onClick={toggleMic}
          >
            <i>
              {micOn ? <MicOnIcon /> : <MicOffIcon />}
              <MicLevelMeter level={micLevel} active={micOn && hasAudioTrack} />
            </i>
            <span>{micOn ? "Mute" : "Unmute"}</span>
          </button>

          <button
            type="button"
            className={`cb ${camOn ? "" : "off"}`}
            onClick={toggleCam}
          >
            <i>{camOn ? <CamOnIcon /> : <CamOffIcon />}</i>
            <span>{camOn ? "Stop Video" : "Start Video"}</span>
          </button>
        </div>

        <div className="zr-bar-group">
          <button
            type="button"
            className={`cb ${sideTab === "participants" ? "active" : ""}`}
            onClick={() =>
              setSideTab((t) => (t === "participants" ? null : "participants"))
            }
          >
            <i>
              <ParticipantsIcon />
              <span className="zr-cb-count">{participants.length}</span>
            </i>
            <span>Participants</span>
          </button>

          <button
            type="button"
            className={`cb ${sideTab === "chat" ? "active" : ""}`}
            onClick={() => setSideTab((t) => (t === "chat" ? null : "chat"))}
          >
            <i><RoomChatIcon /></i>
            <span>Chat</span>
          </button>

          <button
            type="button"
            className="cb"
            onClick={() => copyInvite(false)}
          >
            <i><LinkIcon /></i>
            <span>{copiedBanner === "Link copied" ? "Copied!" : "Invite"}</span>
          </button>
        </div>

        <div className="zr-bar-group zr-bar-end">
          <button
            type="button"
            className="zr-leave-btn"
            onClick={handleLeave}
            disabled={leavingBusy}
          >
            {leavingBusy ? "Leaving..." : "Leave"}
          </button>

          {currentUserIsHost && (
            <button
              type="button"
              className="btn red zr-end-all-btn"
              onClick={() => setConfirmEndOpen(true)}
            >
              End for All
            </button>
          )}
        </div>
      </footer>

      {confirmEndOpen && (
        <div className="zw-overlay" onClick={() => setConfirmEndOpen(false)}>
          <div className="zw-modal" style={{ width: "min(400px, 92vw)" }} onClick={(e) => e.stopPropagation()}>
            <div className="zw-modal-head">
              <div>
                <h2>End meeting for all?</h2>
                <p className="zw-modal-sub">
                  This will disconnect all participants and close the meeting room.
                </p>
              </div>
            </div>
            <div className="zw-modal-foot">
              <button
                type="button"
                className="zw-btn zw-btn-ghost"
                onClick={() => setConfirmEndOpen(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn red"
                onClick={handleEndForAll}
                disabled={endingBusy}
              >
                {endingBusy ? "Ending..." : "End Meeting for All"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
