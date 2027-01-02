import { useCallback, useEffect, useRef, useState } from "react";
import axios from "axios";
import toast from "react-hot-toast";
import { jwtDecode } from "jwt-decode";
import BASE_URL from "../config/api";

// chat of one record: an indent uses its indent no, an order without an indent uses ORD_<id>
// (an order raised from an indent shares the same chat as that indent)
export const chatKeyOf = (rec) => (rec?.indentNo ? String(rec.indentNo) : "ORD_" + rec?._id);

const MAX_MB = 15;
const IMG_RX = /\.(png|jpe?g|gif|webp)$/i;
const sizeText = (n) => (n >= 1048576 ? (n / 1048576).toFixed(1) + " MB" : Math.max(1, Math.round(n / 1024)) + " KB");
const getAccessToken = () => {
  const raw = String(localStorage.getItem("token") || "").trim();
  const token = raw.replace(/^(?:Bearer\s+)+/i, "").trim();
  if (!token || token === "null" || token === "undefined") return "";
  try { jwtDecode(token); return token; } catch { return ""; }
};

function ChatAttachment({ filePath, fileName, fileSize }) {
  const [url, setUrl] = useState("");
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    let objectUrl = "";
    const token = localStorage.getItem("token");
    axios.get(`${BASE_URL}${filePath}`, {
      headers: { Authorization: `Bearer ${token}` },
      responseType: "blob"
    }).then((r) => {
      objectUrl = URL.createObjectURL(r.data);
      if (active) setUrl(objectUrl);
    }).catch(() => { if (active) setFailed(true); });
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [filePath]);
  const isImage = IMG_RX.test(fileName || "");
  if (failed) return <div className="small text-danger mt-1">Attachment is unavailable</div>;
  if (!url) return <div className="small text-muted mt-1">Loading attachment…</div>;
  return (
    <div className="mt-1">
      {isImage && (
        <a href={url} target="_blank" rel="noreferrer">
          <img src={url} alt={fileName || "Chat attachment"} style={{ maxWidth: "100%", maxHeight: 200, borderRadius: 8, display: "block", marginBottom: 5 }} />
        </a>
      )}
      <a href={url} target="_blank" rel="noreferrer" className="small" download={fileName || undefined} style={{ color: "#087f72", wordBreak: "break-word" }}>
        <i className="bi bi-paperclip"></i> {fileName || "Attachment"}
        {fileSize ? <span style={{ color: "#667781" }}> ({sizeText(fileSize)})</span> : null}
      </a>
    </div>
  );
}

const currentUserKey = (me) => {
  try {
    const token = localStorage.getItem("token");
    const decoded = token ? jwtDecode(token) : {};
    return encodeURIComponent(decoded.id || me || "");
  } catch {
    return encodeURIComponent(me || "");
  }
};
const readStoreKey = (_moduleKey, me) => `record-chat-seen:${currentUserKey(me)}`;
const legacyReadStoreKey = (moduleKey, me) => `record-chat-seen:${moduleKey}:${currentUserKey(me)}`;
function loadReadState(moduleKey, me) {
  let seen = {};
  for (const key of [readStoreKey(moduleKey, me), legacyReadStoreKey(moduleKey, me)]) {
    try {
      const stored = JSON.parse(localStorage.getItem(key) || "{}");
      Object.entries(stored).forEach(([recordKey, at]) => {
        seen[recordKey] = Math.max(Number(seen[recordKey] || 0), Number(at || 0));
      });
    } catch { /* ignore malformed local state */ }
  }
  return seen;
}
function saveReadState(moduleKey, me, seen) {
  try {
    localStorage.setItem(readStoreKey(moduleKey, me), JSON.stringify(seen));
    localStorage.setItem(legacyReadStoreKey(moduleKey, me), JSON.stringify(seen));
  } catch { /* ignore unavailable local storage */ }
}
export function markRecordChatRead(moduleKey, key, lastAt, me) {
  if (!moduleKey || !key || !lastAt) return false;
  try {
    const seen = loadReadState(moduleKey, me);
    const nextAt = new Date(lastAt).getTime();
    if (nextAt <= Number(seen[key] || 0)) return false;
    seen[key] = nextAt;
    saveReadState(moduleKey, me, seen);
    return true;
  } catch { return false; }
}

// message counts for the Chat buttons of the rows on screen
export function useChatCounts(keys, moduleKey, me) {
  const [counts, setCounts] = useState({});
  const [loaded, setLoaded] = useState(false);
  const sig = [...new Set((keys || []).filter(Boolean))].join("|");
  const load = useCallback(async () => {
    if (!sig) return;
    try {
      const token = getAccessToken();
      if (!token) {
        setCounts({});
        setLoaded(true);
        return;
      }
      const readAt = loadReadState(moduleKey, me);
      const r = await axios.post(
        `${BASE_URL}/api/record-chat/counts`,
        { keys: sig.split("|"), readAt },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      setCounts(r.data || {});
      setLoaded(true);
    } catch {
      /* keep the last counts */
    }
  }, [sig, moduleKey, me]);
  useEffect(() => {
    load();
    const t = setInterval(() => { if (!document.hidden) load(); }, 6000);
    return () => clearInterval(t);
  }, [load]);
  useEffect(() => { setLoaded(false); }, [sig]);
  return [counts, load, loaded];
}

// Keep a per-module last-seen timestamp so replies received between visits are
// shown on entry, and new replies are shown while the page remains open.
export function useRecordChatNotifications(counts, loaded, moduleKey, moduleLabel, me, onOpenChat, titleForKey) {
  const openRef = useRef(onOpenChat);
  const titleRef = useRef(titleForKey);
  const notifiedRef = useRef({});
  const toastIdsRef = useRef(new Set());
  let currentUserId = "";
  try { currentUserId = jwtDecode(localStorage.getItem("token") || "").id || ""; } catch { currentUserId = ""; }
  openRef.current = onOpenChat;
  titleRef.current = titleForKey;
  useEffect(() => {
    toastIdsRef.current.forEach((id) => toast.dismiss(id));
    toastIdsRef.current.clear();
    notifiedRef.current = {};
    return () => {
      toastIdsRef.current.forEach((id) => toast.dismiss(id));
      toastIdsRef.current.clear();
    };
  }, [moduleKey]);
  useEffect(() => {
    if (!loaded) return;
    const seen = loadReadState(moduleKey, me);
    Object.entries(counts).forEach(([key, value]) => {
      if (!value?.lastAt || value.canNotify === false) return;
      const lastAt = new Date(value.lastAt).getTime();
      const seenAt = Number(seen[key] || 0);
      if ((value.lastById && String(value.lastById) === String(currentUserId)) || (!value.lastById && value.lastBy === me)) {
        seen[key] = lastAt;
      } else if ((!seenAt || lastAt > seenAt) && notifiedRef.current[key] !== lastAt) {
        const title = titleRef.current?.(key) || key;
        const toastId = `record-chat-${moduleKey}-${encodeURIComponent(key)}`;
        const sourceLabel = value.lastSourceModule || (typeof moduleLabel === "function" ? moduleLabel(key) : moduleLabel);
        toastIdsRef.current.add(toastId);
        toast.custom((t) => (
          <button
            type="button"
            onClick={() => { markRecordChatRead(moduleKey, key, value.lastAt, me); toastIdsRef.current.delete(t.id); toast.dismiss(t.id); openRef.current?.(key); }}
            style={{ cursor: "pointer", background: "#fff", color: "#17212b", border: "1px solid #d7dee7", borderLeft: "4px solid #e4572e", borderRadius: 10, padding: "12px 16px", boxShadow: "0 8px 24px rgba(0,0,0,.18)", textAlign: "left", maxWidth: 380 }}
          >
            <span style={{ display: "block", fontWeight: 700 }}>{value.lastBy || "Someone"} replied in {sourceLabel}</span>
            <span style={{ display: "block", fontSize: 12, color: "#536171", marginTop: 3 }}>{title} · Click to open chat</span>
          </button>
        ), { id: toastId, duration: 5000, position: "top-right" });
        notifiedRef.current[key] = lastAt;
      }
    });
    saveReadState(moduleKey, me, seen);
  }, [counts, loaded, moduleKey, moduleLabel, me]);
}

export default function RecordChat({ chatKey, title, me, moduleKey, onClose, onSent }) {
  const [msgs, setMsgs] = useState([]);
  const [canSend, setCanSend] = useState(false);
  const [text, setText] = useState("");
  const [mailSentNotice, setMailSentNotice] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [file, setFile] = useState(null);
  const fileRef = useRef(null);
  const endRef = useRef(null);
  const lastN = useRef(0);
  const mailSentTimer = useRef(null);
  const token = getAccessToken();
  let currentUserId = "";
  try { currentUserId = jwtDecode(token || "").id || ""; } catch { currentUserId = ""; }
  const auth = { headers: { Authorization: `Bearer ${token}` } };

  const load = useCallback(async () => {
    if (!token) {
      setErr("Please sign in again to open this chat");
      setCanSend(false);
      return;
    }
    try {
      const [r, access] = await Promise.all([
        axios.get(`${BASE_URL}/api/record-chat`, { ...auth, params: { key: chatKey } }),
        axios.get(`${BASE_URL}/api/record-chat/access`, { ...auth, params: { key: chatKey } })
      ]);
      const rows = Array.isArray(r.data) ? r.data : [];
      setMsgs(rows);
      setCanSend(Boolean(access.data?.canSend));
      if (rows.length && markRecordChatRead(moduleKey, chatKey, rows[rows.length - 1].createdAt, me) && onSent) onSent();
    } catch {
      setErr("Could not load the chat");
      setCanSend(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chatKey, moduleKey, me, onSent, token]);

  useEffect(() => {
    load();
    const t = setInterval(() => { if (!document.hidden) load(); }, 6000);
    return () => clearInterval(t);
  }, [load]);

  useEffect(() => () => clearTimeout(mailSentTimer.current), []);

  useEffect(() => {
    if (msgs.length !== lastN.current) {
      lastN.current = msgs.length;
      endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
    }
  }, [msgs]);

  const pickFile = (e) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    if (f.size > MAX_MB * 1024 * 1024) {
      setErr(`File is too large (max ${MAX_MB} MB)`);
      return;
    }
    setErr("");
    setFile(f);
  };

  const send = async () => {
    const t = text.trim();
    if ((!t && !file) || busy) return;
    setBusy(true);
    setErr("");
    try {
      const fd = new FormData();
      fd.append("key", chatKey);
      fd.append("text", t);
      fd.append("sourceModule", moduleKey);
      if (file) fd.append("file", file);
      const sent = await axios.post(`${BASE_URL}/api/record-chat`, fd, auth);
      setText("");
      setFile(null);
      if (sent.data?.mailSent) {
        setMailSentNotice(true);
        clearTimeout(mailSentTimer.current);
        mailSentTimer.current = setTimeout(() => setMailSentNotice(false), 2500);
      }
      await load();
      if (onSent) onSent();
    } catch (e) {
      setErr(e.response?.data?.message || "Could not send the message");
    } finally {
      setBusy(false);
    }
  };

  const fmt = (d) => (d ? new Date(d).toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) : "");

  return (
    <div
      onClick={onClose}
      style={{ position: "fixed", inset: 0, background: "rgba(10, 24, 20, .58)", backdropFilter: "blur(3px)", zIndex: 2000, display: "flex", alignItems: "center", justifyContent: "center", padding: 12 }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{ position: "relative", background: "#efeae2", borderRadius: 16, overflow: "hidden", width: "min(560px, 100%)", height: "min(720px, 92vh)", display: "flex", flexDirection: "column", boxShadow: "0 24px 70px rgba(0,0,0,.34)" }}
      >
        <div className="d-flex align-items-center gap-3 px-3 py-2" style={{ minHeight: 68, background: "#075e54", color: "#fff", boxShadow: "0 2px 5px rgba(0,0,0,.16)" }}>
          <div className="d-flex align-items-center justify-content-center" style={{ width: 42, height: 42, flex: "0 0 42px", borderRadius: "50%", background: "rgba(255,255,255,.16)" }}>
            <i className="bi bi-whatsapp" style={{ fontSize: 23 }}></i>
          </div>
          <div className="flex-grow-1" style={{ minWidth: 0 }}>
            <div className="fw-bold text-truncate">{title || "Record chat"}</div>
            <div className="small text-truncate" style={{ color: "rgba(255,255,255,.78)" }}>Record conversation</div>
          </div>
          <button type="button" aria-label="Close chat" title="Close chat" onClick={onClose} style={{ width: 36, height: 36, border: 0, borderRadius: "50%", background: "rgba(255,255,255,.14)", color: "#fff", display: "grid", placeItems: "center" }}>
            <i className="bi bi-x-lg"></i>
          </button>
        </div>

        {mailSentNotice && (
          <div
            role="status"
            aria-live="polite"
            style={{ position: "absolute", top: "50%", left: "50%", transform: "translate(-50%, -50%)", zIndex: 5, display: "flex", alignItems: "center", gap: 12, padding: "18px 26px", borderRadius: 12, background: "#fff", color: "#173b57", border: "1px solid #cbd8e2", boxShadow: "0 10px 32px rgba(23,59,87,.24)", fontSize: 17, fontWeight: 700, whiteSpace: "nowrap" }}
          >
            <i className="bi bi-envelope-check-fill" style={{ color: "#198754", fontSize: 23 }}></i>
            Email notification sent
          </div>
        )}

        <div className="flex-grow-1 px-3 py-3" style={{ overflowY: "auto", backgroundColor: "#efeae2", backgroundImage: "radial-gradient(rgba(120,113,108,.09) .8px, transparent .8px)", backgroundSize: "18px 18px" }}>
          {msgs.length === 0 && !err && (
            <div className="text-center small py-2 px-3 mx-auto" style={{ width: "fit-content", maxWidth: "90%", color: "#54656f", background: "#fff7d6", borderRadius: 10, boxShadow: "0 1px 2px rgba(0,0,0,.08)" }}>Messages about this record appear here. Start the conversation below.</div>
          )}
          {msgs.map((m) => {
            const mine = m.byUserId
              ? String(m.byUserId) === String(currentUserId)
              : !!me && m.by === me;
            return (
              <div key={m._id} className={`d-flex mb-2 ${mine ? "justify-content-end" : "justify-content-start"}`}>
                <div
                  style={{
                    maxWidth: "86%", padding: "8px 10px 6px", borderRadius: mine ? "10px 3px 10px 10px" : "3px 10px 10px 10px", fontSize: 13,
                    background: mine ? "#d9fdd3" : "#fff", border: "1px solid rgba(0,0,0,.04)", boxShadow: "0 1px 1px rgba(0,0,0,.1)", whiteSpace: "pre-wrap", wordBreak: "break-word", lineHeight: 1.42
                  }}
                >
                  <div className="small fw-bold mb-1" style={{ color: mine ? "#075e54" : "#128c7e" }}>
                    {mine ? "You" : m.by || "User"}
                    {m.byLocation ? <span className="text-muted fw-normal"> · {m.byLocation}</span> : null}
                  </div>
                  {m.text}
                  {m.filePath && (
                    <ChatAttachment filePath={m.filePath} fileName={m.fileName} fileSize={m.fileSize} />
                  )}
                  <div className="d-flex justify-content-end align-items-center gap-1 mt-1" style={{ fontSize: 10, color: "#667781" }}>
                    <span>{fmt(m.createdAt)}</span>
                    {mine && (
                      <i
                        className={`bi ${m.readAt ? "bi-check-all" : m.deliveredAt ? "bi-check-all" : "bi-check"}`}
                        title={m.readAt ? "Read" : m.deliveredAt ? "Delivered" : "Sent"}
                        aria-label={m.readAt ? "Read" : m.deliveredAt ? "Delivered" : "Sent"}
                        style={{ fontSize: 15, lineHeight: 1, color: m.readAt ? "#34b7f1" : "#667781" }}
                      ></i>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
          <div ref={endRef} />
        </div>

        {err && <div className="text-danger small px-3 pt-2" role="alert">{err}</div>}
        {canSend ? <>
        {file && (
          <div className="d-flex align-items-center gap-2 px-3 py-2 small" style={{ background: "#f0f2f5", color: "#34454e" }}>
            <i className="bi bi-paperclip" style={{ color: "#128c7e" }}></i>
            <span className="text-truncate flex-grow-1">{file.name} ({sizeText(file.size)})</span>
            <button type="button" className="btn btn-sm btn-outline-danger" onClick={() => setFile(null)}>Remove</button>
          </div>
        )}
        <div className="d-flex gap-2 p-3 align-items-end" style={{ background: "#f0f2f5", borderTop: "1px solid rgba(0,0,0,.05)" }}>
          <input
            ref={fileRef}
            type="file"
            style={{ display: "none" }}
            accept=".jpg,.jpeg,.png,.gif,.webp,.pdf,.xls,.xlsx,.csv,.doc,.docx,.ppt,.pptx,.msg,.txt,.zip,.ai,.psd,.cdr"
            onChange={pickFile}
          />
          <button
            type="button"
            className="btn"
            title="Attach a file"
            disabled={busy}
            onClick={() => fileRef.current?.click()}
            style={{ width: 42, height: 42, flex: "0 0 42px", border: 0, borderRadius: "50%", color: "#54656f", background: "#fff", display: "grid", placeItems: "center" }}
          >
            <i className="bi bi-paperclip" style={{ fontSize: 19 }}></i>
          </button>
          <textarea
            className="form-control"
            rows={2}
            maxLength={2000}
            placeholder="Type a message (Enter to send, Shift+Enter for a new line)"
            value={text}
            style={{ minHeight: 42, maxHeight: 110, resize: "vertical", border: 0, borderRadius: 22, padding: "10px 16px", boxShadow: "none", background: "#fff" }}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); }
            }}
          />
          <button type="button" aria-label="Send message" className="btn" disabled={busy || (!text.trim() && !file)} onClick={send} style={{ width: 42, height: 42, flex: "0 0 42px", border: 0, borderRadius: "50%", color: "#fff", background: busy || (!text.trim() && !file) ? "#9bbdb7" : "#128c7e", display: "grid", placeItems: "center" }}>
            {busy ? <span className="spinner-border spinner-border-sm" role="status" /> : <i className="bi bi-send-fill" style={{ marginLeft: -2 }}></i>}
          </button>
        </div>
        </> : (
          <div className="small text-center px-3 py-3" style={{ background: "#f0f2f5", borderTop: "1px solid rgba(0,0,0,.05)", color: "#667781" }}>
            View only · Order Management and the indent owner can send messages.
          </div>
        )}
      </div>
    </div>
  );
}
