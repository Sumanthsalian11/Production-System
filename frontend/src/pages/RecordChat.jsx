import { useCallback, useEffect, useRef, useState } from "react";
import axios from "axios";
import BASE_URL from "../config/api";

// chat of one record: an indent uses its indent no, an order without an indent uses ORD_<id>
// (an order raised from an indent shares the same chat as that indent)
export const chatKeyOf = (rec) => (rec?.indentNo ? String(rec.indentNo) : "ORD_" + rec?._id);

const MAX_MB = 15;
const IMG_RX = /\.(png|jpe?g|gif|webp)$/i;
const sizeText = (n) => (n >= 1048576 ? (n / 1048576).toFixed(1) + " MB" : Math.max(1, Math.round(n / 1024)) + " KB");

// message counts for the Chat buttons of the rows on screen
export function useChatCounts(keys) {
  const [counts, setCounts] = useState({});
  const sig = [...new Set((keys || []).filter(Boolean))].join("|");
  const load = useCallback(async () => {
    if (!sig) return;
    try {
      const token = localStorage.getItem("token");
      const r = await axios.post(
        `${BASE_URL}/api/record-chat/counts`,
        { keys: sig.split("|") },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      setCounts(r.data || {});
    } catch {
      /* keep the last counts */
    }
  }, [sig]);
  useEffect(() => {
    load();
    const t = setInterval(() => { if (!document.hidden) load(); }, 30000);
    return () => clearInterval(t);
  }, [load]);
  return [counts, load];
}

export default function RecordChat({ chatKey, title, me, onClose, onSent }) {
  const [msgs, setMsgs] = useState([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [file, setFile] = useState(null);
  const fileRef = useRef(null);
  const endRef = useRef(null);
  const lastN = useRef(0);
  const token = localStorage.getItem("token");
  const auth = { headers: { Authorization: `Bearer ${token}` } };

  const load = useCallback(async () => {
    try {
      const r = await axios.get(`${BASE_URL}/api/record-chat`, {
        ...auth,
        params: { key: chatKey }
      });
      setMsgs(Array.isArray(r.data) ? r.data : []);
    } catch {
      setErr("Could not load the chat");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chatKey]);

  useEffect(() => {
    load();
    const t = setInterval(() => { if (!document.hidden) load(); }, 6000);
    return () => clearInterval(t);
  }, [load]);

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
      if (file) fd.append("file", file);
      await axios.post(`${BASE_URL}/api/record-chat`, fd, auth);
      setText("");
      setFile(null);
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
      style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,.45)", zIndex: 2000, display: "flex", alignItems: "center", justifyContent: "center", padding: 12 }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{ background: "#fff", borderRadius: 12, width: "min(520px, 100%)", height: "min(640px, 90vh)", display: "flex", flexDirection: "column", boxShadow: "0 20px 50px rgba(0,0,0,.3)" }}
      >
        <div className="d-flex align-items-center gap-2 px-3 py-2" style={{ borderBottom: "1px solid #e3e7ec" }}>
          <i className="bi bi-chat-dots" style={{ color: "#e4572e" }}></i>
          <div className="flex-grow-1" style={{ minWidth: 0 }}>
            <div className="fw-bold text-truncate">Chat</div>
            <div className="small text-muted text-truncate">{title}</div>
          </div>
          <button type="button" className="btn btn-sm btn-outline-secondary" onClick={onClose}>Close</button>
        </div>

        <div className="flex-grow-1 px-3 py-2" style={{ overflowY: "auto", background: "#f6f8fa" }}>
          {msgs.length === 0 && !err && (
            <div className="text-center text-muted small py-4">No messages yet. Start the conversation about this record.</div>
          )}
          {msgs.map((m) => {
            const mine = !!me && m.by === me;
            return (
              <div key={m._id} className={`d-flex mb-2 ${mine ? "justify-content-end" : "justify-content-start"}`}>
                <div
                  style={{
                    maxWidth: "82%", padding: "6px 10px", borderRadius: 10, fontSize: 13,
                    background: mine ? "#d9f2e3" : "#fff", border: "1px solid #e3e7ec", whiteSpace: "pre-wrap", wordBreak: "break-word"
                  }}
                >
                  <div className="small fw-bold" style={{ color: mine ? "#198754" : "#0d6efd" }}>
                    {mine ? "You" : m.by || "User"}
                    {m.byLocation ? <span className="text-muted fw-normal"> · {m.byLocation}</span> : null}
                  </div>
                  {m.text}
                  {m.filePath && (
                    <div className={m.text ? "mt-1" : ""}>
                      {IMG_RX.test(m.fileName || "") && (
                        <a href={`${BASE_URL}${m.filePath}`} target="_blank" rel="noreferrer">
                          <img
                            src={`${BASE_URL}${m.filePath}`}
                            alt={m.fileName}
                            style={{ maxWidth: "100%", maxHeight: 180, borderRadius: 6, display: "block", marginBottom: 4 }}
                          />
                        </a>
                      )}
                      <a href={`${BASE_URL}${m.filePath}`} target="_blank" rel="noreferrer" className="small">
                        <i className="bi bi-paperclip"></i> {m.fileName || "Attachment"}
                        {m.fileSize ? <span className="text-muted"> ({sizeText(m.fileSize)})</span> : null}
                      </a>
                    </div>
                  )}
                  <div className="text-muted text-end" style={{ fontSize: 10 }}>{fmt(m.createdAt)}</div>
                </div>
              </div>
            );
          })}
          <div ref={endRef} />
        </div>

        {err && <div className="text-danger small px-3 pt-1">{err}</div>}
        {file && (
          <div className="d-flex align-items-center gap-2 px-3 pt-2 small">
            <i className="bi bi-paperclip"></i>
            <span className="text-truncate flex-grow-1">{file.name} ({sizeText(file.size)})</span>
            <button type="button" className="btn btn-sm btn-outline-danger" onClick={() => setFile(null)}>Remove</button>
          </div>
        )}
        <div className="d-flex gap-2 p-2 align-items-end" style={{ borderTop: "1px solid #e3e7ec" }}>
          <input
            ref={fileRef}
            type="file"
            style={{ display: "none" }}
            accept=".jpg,.jpeg,.png,.gif,.webp,.pdf,.xls,.xlsx,.csv,.doc,.docx,.ppt,.pptx,.txt,.zip,.ai,.psd,.cdr"
            onChange={pickFile}
          />
          <button
            type="button"
            className="btn btn-outline-secondary"
            title="Attach a file"
            disabled={busy}
            onClick={() => fileRef.current?.click()}
          >
            <i className="bi bi-paperclip"></i>
          </button>
          <textarea
            className="form-control"
            rows={2}
            maxLength={2000}
            placeholder="Type a message (Enter to send, Shift+Enter for a new line)"
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); }
            }}
          />
          <button type="button" className="btn btn-primary" disabled={busy || (!text.trim() && !file)} onClick={send}>
            {busy ? "..." : "Send"}
          </button>
        </div>
      </div>
    </div>
  );
}