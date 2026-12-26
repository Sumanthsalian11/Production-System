import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from "react";
import axios from "axios";
import toastLib from "react-hot-toast";
import { jwtDecode } from "jwt-decode";
import {
  AlertOctagon,
  ArrowRight,
  CheckCircle2,
  Database,
  FileSpreadsheet,
  Layers,
  Search,
  Sliders,
  Trash2,
  UploadCloud,
  X,
} from "lucide-react";
import BASE_URL from "../config/api";

/* ---------- API (same token / BASE_URL as the rest of the app) ---------- */
const API = `${BASE_URL}/api/sap-upload`;
const SapStockAdminPanels = lazy(() => import("./AdminDashboard").then(module => ({ default: module.SapStockAdminPanels })));
const authCfg = (extra = {}) => ({ headers: { Authorization: `Bearer ${localStorage.getItem("token")}` }, ...extra });
const fail = (e) => {
  if (!e?.response) return new Error("Cannot reach server. Check your connection.");
  const d = e.response.data;
  return new Error(d?.error || d?.message || (e.response.status === 401 ? "Session expired. Please log in again." : e.message));
};
const api = {
  get: (p) => axios.get(API + p, authCfg()).then((r) => r.data).catch((e) => { throw fail(e); }),
  upload: (p, form) => axios.post(API + p, form, authCfg({ timeout: 0 })).then((r) => r.data).catch((e) => { throw fail(e); }),
  del: (p) => axios.delete(API + p, authCfg()).then((r) => r.data).catch((e) => { throw fail(e); }),
};

// stable function (kept outside the component)
const toast = (m) => {
  const msg = typeof m === "string" ? m : m?.message || String(m);
  if (/fail|error|invalid|not found|cannot|could not|missing|required|expired|denied|too large|select|upload an/i.test(msg)) toastLib.error(msg, { duration: 5000 });
  else if (/loaded|deleted/i.test(msg)) toastLib.success(msg, { duration: 3500 });
  else toastLib(msg, { duration: 4000 });
};


const formatDate = value => {
  if (!value) return '—';
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString('en-IN');
};

const SAP_UPLOAD_TABS = [
  { id: 'upload', label: 'Upload SAP export', Icon: UploadCloud },
  { id: 'spLogic', label: 'Stock: Logic & Threshold', Icon: Sliders },
  { id: 'spMaps', label: 'Stock: Variant Maps', Icon: Layers },
  { id: 'spTemplates', label: 'Stock: Report Templates', Icon: FileSpreadsheet },
];

function SapUploadInner({ user, boot, reloadBoot }) {
  const fileRef = useRef(null);
  const [datasets, setDatasets] = useState(boot.datasets || []);
  const [logicTemplateId, setLogicTemplateId] = useState('');
  const [activeTab, setActiveTab] = useState('upload');
  const [uploading, setUploading] = useState(false);
  const [dragOn, setDragOn] = useState(false);
  const [dsQuery, setDsQuery] = useState('');

  const selectTab = id => {
    if (id === activeTab) return;
    setActiveTab(id);
    if (id === 'upload' && !uploading) reloadBoot();
  };

  useEffect(() => setDatasets(boot.datasets || []), [boot.datasets]);
  useEffect(() => {
    setLogicTemplateId(current => boot.templates?.some(t => String(t.id) === current) ? current : '');
  }, [boot.templates]);

  const uploadFile = async file => {
    if (!file || uploading) return;
    if (!logicTemplateId) return toast('Select the Master Logic for this SAP dataset before uploading');
    setUploading(true);
    try {
      const form = new FormData();
      if (logicTemplateId) form.append('logicTemplateId', logicTemplateId);
      form.append('file', file);
      const result = await api.upload('/datasets', form);
      setDatasets(current => [result.dataset, ...current.filter(dataset => dataset.id !== result.dataset.id)]);
      await reloadBoot();
      setLogicTemplateId('');
      toast(`Loaded ${result.dataset.row_count.toLocaleString('en-IN')} rows from ${result.dataset.file_name}`);
    } catch (error) {
      toast(error.message);
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const onFile = event => uploadFile(event.target.files?.[0]);

  const removeDataset = async dataset => {
    if (!window.confirm(`Delete uploaded data "${dataset.file_name}" permanently?`)) return;
    try {
      await api.del(`/datasets/${dataset.id}`);
      setDatasets(current => current.filter(item => item.id !== dataset.id));
      await reloadBoot();
      toast('Dataset deleted');
    } catch (error) {
      toast(error.message);
    }
  };

  const active = datasets[0];
  const visibleTabs = SAP_UPLOAD_TABS;
  const selectedLogicName = boot.templates?.find(t => String(t.id) === String(logicTemplateId))?.name || '';
  const dsQ = dsQuery.trim().toLowerCase();
  const filteredDatasets = datasets.filter(d => {
    if (!dsQ) return true;
    const tplName = boot.templates?.find(t => String(t.id) === String(d.logic_template_id))?.name || 'Default logic';
    return `${d.file_name} ${tplName} ${d.sheet_name || ''}`.toLowerCase().includes(dsQ);
  });

  return <>
    {visibleTabs.length > 1 && (
      <div className="sup-nav-shell no-print">
        <div className="sup-tabs" role="tablist" aria-label="SAP Data Upload sections">
          {visibleTabs.map(({ id, label, Icon }) => {
            const isActive = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                id={`sap-tab-${id}`}
                aria-selected={isActive}
                aria-controls={`sap-tabpanel-${id}`}
                className={`sup-tab${isActive ? ' active' : ''}`}
                onClick={() => selectTab(id)}
              >
                <Icon size={15} aria-hidden="true" />
                <span>{label}</span>
                {id === 'upload' && <span className="sup-tab-count">{datasets.length}</span>}
              </button>
            );
          })}
        </div>
      </div>
    )}

    {activeTab === 'upload' ? (
      <div
        id="sap-tabpanel-upload"
        className="sup-upload-panel"
        role={user.is_admin ? 'tabpanel' : undefined}
        aria-labelledby={user.is_admin ? 'sap-tab-upload' : undefined}
      >
        <div className="sp-card upload-control-card">
          <div className="card-h">
            <div className="sup-card-title">
              <span className="sp-badge ac" style={{ padding: '3px 8px', fontSize: 11 }}>1</span>
              <div>
                <h3>Upload SAP export</h3>
                <p className="sup-card-sub">Link a Master Logic template and ingest your SAP movement workbook</p>
              </div>
            </div>
            {active && <div className="status-pill" style={{ background: 'var(--sf)', borderColor: 'var(--bd2)', color: 'var(--tx)', padding: '6px 14px' }}>
              <span style={{ color: 'var(--ok)', fontWeight: 700 }}>Active:</span>
              <span>{active.file_name}</span>
              <span className="sp-badge ac" style={{ marginLeft: 4 }}>{active.row_count.toLocaleString('en-IN')} rows</span>
            </div>}
          </div>

          {boot.templates?.length > 0 && <label style={{ marginBottom: 16 }}>
            <div className="sup-logic-head">
              <span>Master Logic (required for this upload)</span>
              {logicTemplateId ? (
                <span className="sp-badge ok"><CheckCircle2 size={12} aria-hidden="true" /> Ready: {selectedLogicName}</span>
              ) : (
                <span className="sp-badge am">Select logic before dropping file</span>
              )}
            </div>
            <select value={logicTemplateId} onChange={e => setLogicTemplateId(e.target.value)} disabled={uploading}>
              <option value="">Select the logic for this dataset</option>
              {boot.templates.map(template => <option key={template.id} value={template.id}>{template.name}</option>)}
            </select>
            <small>The selected master logic will be linked to this SAP dataset and used when generating its report.</small>
          </label>}

          <div
            className={`upload-dropzone ${dragOn ? 'dragging' : ''} ${uploading ? 'uploading' : ''}`}
            role="button"
            tabIndex={0}
            onClick={() => !uploading && fileRef.current?.click()}
            onKeyDown={e => { if ((e.key === 'Enter' || e.key === ' ') && !uploading) { e.preventDefault(); fileRef.current?.click(); } }}
            onDragOver={e => { e.preventDefault(); setDragOn(true); }}
            onDragLeave={() => setDragOn(false)}
            onDrop={e => { e.preventDefault(); setDragOn(false); uploadFile(e.dataTransfer.files?.[0]); }}
          >
            <div className="upload-dropzone-icon" aria-hidden="true">
              {uploading ? (
                <span className="sup-spin-ring" />
              ) : (
                <UploadCloud size={26} strokeWidth={2.1} />
              )}
            </div>
            <strong>{uploading ? 'Uploading and analyzing SAP dataset…' : 'Drop your SAP movement export here, or click to browse'}</strong>
            <span>Supports .xlsx, .xlsm, .xls, and .csv workbooks</span>
            <div className="sup-drop-formats">
              <span>.xlsx</span><span>.xlsm</span><span>.xls</span><span>.csv</span>
            </div>
            <div className="sup-drop-steps" aria-hidden="true">
              <span><b>1.</b> Select Master Logic</span>
              <ArrowRight size={13} />
              <span><b>2.</b> Upload SAP file</span>
              <ArrowRight size={13} />
              <span><b>3.</b> Reconcile in Stock Reports</span>
            </div>
            <input ref={fileRef} type="file" accept=".xlsx,.xlsm,.xls,.csv" onChange={onFile} disabled={uploading} hidden aria-label="Upload SAP movement export" />
          </div>
        </div>

        <div className="sp-card" style={{ marginBottom: 0 }}>
          <div className="card-h">
            <div className="sup-card-title">
              <span className="sup-icon-box ac"><Database size={16} aria-hidden="true" /></span>
              <div>
                <h3>Uploaded datasets</h3>
                <p className="sup-card-sub">Stored SAP movement workbooks available for report generation</p>
              </div>
            </div>
            <div className="sup-ds-actions">
              {datasets.length > 0 && (
                <div className="sup-search-box">
                  <Search size={14} className="sup-search-ico" aria-hidden="true" />
                  <input
                    type="search"
                    value={dsQuery}
                    placeholder="Filter files or logic…"
                    onChange={e => setDsQuery(e.target.value)}
                    aria-label="Filter uploaded datasets"
                  />
                  {dsQuery && (
                    <button type="button" className="sup-search-clear" aria-label="Clear dataset filter" onClick={() => setDsQuery('')}>
                      <X size={12} />
                    </button>
                  )}
                </div>
              )}
              <span className="sp-badge ac">{datasets.length} files</span>
            </div>
          </div>
          {datasets.length ? <div className="scroll" style={{ maxHeight: 460 }}><table>
            <thead><tr><th>File</th><th>Bank / Product Logic</th><th className="n">Rows</th><th>Posting date span</th><th>Sheet</th>{user.is_admin && <th style={{ textAlign: 'right' }}>Action</th>}</tr></thead>
            <tbody>
              {filteredDatasets.map((dataset) => {
                const isLatest = active && dataset.id === active.id;
                const tplName = boot.templates?.find(t => String(t.id) === String(dataset.logic_template_id))?.name || 'Default logic';
                return (
                  <tr key={dataset.id}>
                    <td>
                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                        <FileSpreadsheet size={15} style={{ color: 'var(--ac)', flexShrink: 0 }} aria-hidden="true" />
                        <strong style={{ fontWeight: 650 }}>{dataset.file_name}</strong>
                        {isLatest && <span className="sp-badge ok">Latest</span>}
                      </div>
                    </td>
                    <td>{tplName}</td>
                    <td className="n"><span className="sp-badge ac">{dataset.row_count.toLocaleString('en-IN')}</span></td>
                    <td className="sup-mono">{formatDate(dataset.min_date)} – {formatDate(dataset.max_date)}</td>
                    <td><span className="sp-badge">{dataset.sheet_name || '—'}</span></td>
                    {user.is_admin && (
                      <td style={{ textAlign: 'right' }}>
                        <button className="sm dg" onClick={() => removeDataset(dataset)}>
                          <Trash2 size={13} aria-hidden="true" />
                          <span>Delete</span>
                        </button>
                      </td>
                    )}
                  </tr>
                );
              })}
              {filteredDatasets.length === 0 && (
                <tr>
                  <td colSpan={user.is_admin ? 6 : 5} className="sup-empty-row">
                    No datasets match &ldquo;{dsQuery}&rdquo;.
                  </td>
                </tr>
              )}
            </tbody>
          </table></div> : (
            <div className="sup-empty-box">
              <Database size={24} aria-hidden="true" />
              <p className="mt" style={{ margin: 0 }}>No SAP movement data has been uploaded yet.</p>
            </div>
          )}
        </div>
      </div>
    ) : (
      <Suspense fallback={
        <div className="sp-card sup-loading-card">
          <div className="sup-loading-spinner" aria-hidden="true" />
          <div>
            <div style={{ fontFamily: 'var(--font-display)', fontWeight: 750, fontSize: 15 }}>Loading stock settings…</div>
            <p className="mt" style={{ margin: 0 }}>Preparing administration panel.</p>
          </div>
        </div>
      }>
        <div
          id={`sap-tabpanel-${activeTab}`}
          role="tabpanel"
          aria-labelledby={`sap-tab-${activeTab}`}
          className="stock-admin-panel"
        >
          <SapStockAdminPanels
            section={activeTab}
            token={localStorage.getItem('token')}
            showAlert={toast}
            askConfirm={async message => window.confirm(message)}
          />
        </div>
      </Suspense>
    )}
  </>;
}

const CSS = `
/* Styles of this page only: every rule is scoped under .sup-root so nothing leaks into the rest of the app */
.sup-root { box-sizing: border-box; padding: 16px 18px 24px; border-radius: 12px; background: #f3f6f8; color: var(--tx); font-family: var(--font-sans); font-size: 14px; line-height: 1.55; -webkit-font-smoothing: antialiased; }
.sup-root *, .sup-root *::before, .sup-root *::after { box-sizing: border-box; }
.sup-root h1, .sup-root h2, .sup-root h3 { font-family: var(--font-display); color: var(--tx); font-weight: 700; letter-spacing: -0.025em; margin: 0; }
.sup-root .sp-card { display: block; }
@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
.sup-root {
  color-scheme: light;
  --font-sans: 'Inter', ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
  --font-display: 'Plus Jakarta Sans', 'Inter', ui-sans-serif, system-ui, sans-serif;
  --font-mono: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace;

  
  --sidebar-w: 256px;
  --sidebar-collapsed-w: 72px;
  --topbar-h: 64px;

  
  --bg: #f4f6f6;
  --bg-mesh:
    radial-gradient(880px 400px at 10% -6%, rgba(13, 148, 136, 0.08), transparent 65%),
    radial-gradient(760px 380px at 94% 8%, rgba(245, 158, 11, 0.06), transparent 65%);
  --sf: #ffffff;
  --sf2: #f7fafa;
  --sf-hover: #eef7f6;
  --sf-glass: rgba(255, 255, 255, 0.86);
  --zebra: #f9fbfb;
  --on-ac: #ffffff;

  
  --tx: #0f2428;
  --tx-muted: #1e3a3f;
  --mt: #476266;
  --mt-light: #6e868a;

  
  --bd: #9db5bb;
  --bd2: #d4e1e4;

  
  --ac: #0d9488;
  --ac-h: #0f766e;
  --ac2: #e6f7f5;
  --ac-bd: #99e2d8;
  --ac-gradient: linear-gradient(135deg, #14b8a6 0%, #0f766e 100%);
  --ac-gradient-hover: linear-gradient(135deg, #0d9488 0%, #115e59 100%);
  --ac-ring: rgba(13, 148, 136, 0.2);
  --ac-glow: 0 8px 20px -6px rgba(13, 148, 136, 0.45);
  --gold: #fbbf24;
  --gold-warm: #f59e0b;

  
  --side-bg:
    radial-gradient(280px 220px at 0% 0%, rgba(20, 184, 166, 0.22), transparent 70%),
    radial-gradient(260px 220px at 100% 100%, rgba(245, 158, 11, 0.12), transparent 70%),
    linear-gradient(180deg, #081c20 0%, #0d282e 56%, #11353c 100%);
  --side-tx: #e0f2f1;
  --side-mt: #8db3b6;
  --side-hover: rgba(255, 255, 255, 0.08);
  --side-active: linear-gradient(135deg, rgba(20, 184, 166, 0.26) 0%, rgba(245, 158, 11, 0.1) 100%);
  --side-active-bd: rgba(94, 234, 212, 0.38);
  --side-bd: rgba(255, 255, 255, 0.09);
  --side-card: rgba(255, 255, 255, 0.06);
  --side-icon-bg: rgba(255, 255, 255, 0.07);
  --side-indicator: linear-gradient(180deg, #fbbf24 0%, #2dd4bf 100%);
  --side-indicator-glow: rgba(251, 191, 36, 0.6);

  
  --hero-bg: linear-gradient(125deg, #081c20 0%, #0f333a 55%, #115e59 100%);
  --hero-tx: #ffffff;
  --hero-mt: rgba(224, 242, 241, 0.85);
  --hero-glow-a: rgba(20, 184, 166, 0.38);
  --hero-glow-b: rgba(245, 158, 11, 0.24);
  --hero-grid: rgba(255, 255, 255, 0.05);

  
  --th-bg: #edf5f5;
  --th-tx: #143337;

  
  --violet: #7c3aed;
  --violet-bg: #f3e8ff;
  --violet-bd: #ddd6fe;
  --cyan: #0284c7;
  --cyan-bg: #e0f2fe;
  --cyan-bd: #bae6fd;
  --teal: #0d9488;
  --teal-bg: #ccfbf1;
  --teal-bd: #99f6e4;

  
  --ok: #059669;
  --ok-bg: #ecfdf5;
  --ok-bd: #a7f3d0;
  --ok-gradient: linear-gradient(135deg, #10b981 0%, #059669 100%);

  --am: #d97706;
  --am-bg: #fffbeb;
  --am-bd: #fde68a;
  --am-gradient: linear-gradient(135deg, #f59e0b 0%, #d97706 100%);

  --wr: #e11d48;
  --wb: #fff1f2;
  --wb-bd: #fecdd3;
  --wr-gradient: linear-gradient(135deg, #f43f5e 0%, #e11d48 100%);

  
  --toast-bg: #0c2328;
  --toast-tx: #f0fdfa;
  --toast-ok: #34d399;
  --toast-er: #fb7185;
  --toast-wn: #fbbf24;
  --toast-in: #2dd4bf;
  --toast-close: #94b3b6;

  
  --scrim: rgba(7, 20, 24, 0.62);

  
  --sh-xs: 0 1px 2px 0 rgba(12, 35, 40, 0.04);
  --sh-sm: 0 1px 3px 0 rgba(12, 35, 40, 0.06), 0 1px 2px -1px rgba(12, 35, 40, 0.04);
  --sh: 0 4px 12px -2px rgba(12, 35, 40, 0.07), 0 2px 5px -2px rgba(12, 35, 40, 0.04);
  --sh-md: 0 12px 26px -6px rgba(12, 35, 40, 0.12), 0 4px 10px -4px rgba(12, 35, 40, 0.05);
  --sh-lg: 0 20px 40px -10px rgba(12, 35, 40, 0.16), 0 8px 16px -6px rgba(12, 35, 40, 0.07);
  --sh-xl: 0 28px 56px -12px rgba(12, 35, 40, 0.25), 0 10px 20px -8px rgba(12, 35, 40, 0.1);

  
  --rad-xs: 4px;
  --rad-sm: 8px;
  --rad-md: 12px;
  --rad-lg: 16px;
  --rad-xl: 22px;
  --rad-full: 9999px;

  
  --ease: cubic-bezier(0.16, 1, 0.3, 1);
  --trans: 0.2s cubic-bezier(0.16, 1, 0.3, 1);
}
.sup-upload-panel button, .sup-upload-panel input, .sup-upload-panel select, .sup-upload-panel textarea {
  font-family: inherit;
  font-size: inherit;
  line-height: inherit;
}
.sup-upload-panel button {
  -webkit-tap-highlight-color: transparent;
  user-select: none;
}
.sup-root ::-webkit-scrollbar { width: 8px; height: 8px; }
.sup-root ::-webkit-scrollbar-track { background: transparent; }
.sup-root ::-webkit-scrollbar-thumb {
  background: var(--bd);
  border-radius: var(--rad-full);
  border: 2px solid transparent;
  background-clip: padding-box;
}
.sup-root ::-webkit-scrollbar-thumb:hover { background: var(--mt-light); background-clip: padding-box; }
.sup-root :focus-visible { outline: 2px solid var(--ac); outline-offset: 2px; }
.sup-root h1, .sup-root h2, .sup-root h3, .sup-root h4, .sup-root h5, .sup-root h6 {
  font-family: var(--font-display);
  color: var(--tx);
  font-weight: 700;
  letter-spacing: -0.025em;
  margin: 0;
}
.sup-root a { color: var(--ac); text-decoration: none; transition: color var(--trans); }
.sup-root a:hover { color: var(--ac-h); }
.sup-root hr { border: 0; border-top: 1px solid var(--bd2); margin: 16px 0; }
.sup-root ::selection { background: var(--ac-ring); }
.sup-root .status-pill {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 5px 13px;
  border: 1px solid var(--ok-bd);
  border-radius: var(--rad-full);
  background: var(--ok-bg);
  color: var(--ok);
  font-size: 12px;
  font-weight: 650;
  letter-spacing: -0.01em;
  box-shadow: var(--sh-xs);
}
.sup-root .sp-badge {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 24px;
  padding: 3px 11px;
  border: 1px solid var(--bd);
  border-radius: var(--rad-full);
  background: var(--sf2);
  color: var(--mt);
  font-size: 11px;
  font-weight: 700;
  line-height: 1.2;
  letter-spacing: 0.02em;
  white-space: nowrap;
}
.sup-root .sp-badge::before {
  content: "";
  display: inline-block;
  width: 6px;
  height: 6px;
  border-radius: var(--rad-full);
  background: currentColor;
  opacity: 0.85;
}
.sup-root .sp-badge.ok { background: var(--ok-bg); color: var(--ok); border-color: var(--ok-bd); }
.sup-root .sp-badge.am { background: var(--am-bg); color: var(--am); border-color: var(--am-bd); }
.sup-root .sp-badge.wr { background: var(--wb);    color: var(--wr); border-color: var(--wb-bd); }
.sup-root .sp-badge.ac { background: var(--ac2);   color: var(--ac); border-color: var(--ac-bd); }
.sup-root .card-h h3 > .sp-badge.ac:first-child {
  justify-content: center;
  min-width: 26px;
  min-height: 26px;
  border: 0;
  border-radius: 9px;
  background: var(--ac-gradient);
  color: var(--on-ac);
  font-size: 12px;
  box-shadow: var(--ac-glow);
}
.sup-root .card-h h3 > .sp-badge.ac:first-child::before { display: none; }
.sup-root .sp-card {
  position: relative;
  margin: 0 0 22px;
  padding: 24px 26px;
  border: 1px solid var(--bd2);
  border-radius: var(--rad-lg);
  background: var(--sf);
  box-shadow: var(--sh-sm);
  transition: border-color var(--trans), box-shadow var(--trans);
}
.sup-root .sp-card:hover { box-shadow: var(--sh); border-color: var(--bd); }
.sup-root .card-h {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
  margin-bottom: 18px;
  padding-bottom: 14px;
  border-bottom: 1px solid var(--bd2);
}
.sup-root h3 {
  display: flex;
  align-items: center;
  gap: 10px;
  margin: 0 0 12px;
  color: var(--tx);
  font-size: 16px;
  font-weight: 750;
  letter-spacing: -0.02em;
  line-height: 1.35;
}
.sup-root .card-h h3 { margin: 0; }
.sup-root .mt { color: var(--mt); font-size: 12.5px; }
.sup-root p.mt { max-width: 90ch; line-height: 1.65; margin: 6px 0 14px; }
.sup-root .upload-dropzone {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 7px;
  padding: 16px 20px;
  border: 2px dashed var(--ac-bd);
  border-radius: var(--rad-lg);
  background: linear-gradient(180deg, var(--ac2) 0%, var(--sf2) 100%);
  text-align: center;
  cursor: pointer;
  transition: border-color var(--trans), background var(--trans), transform var(--trans), box-shadow var(--trans);
}
.sup-root .upload-dropzone:hover, .sup-root .upload-dropzone.dragging {
  border-color: var(--ac);
  background: var(--ac2);
  transform: translateY(-1px);
  box-shadow: 0 10px 24px -10px var(--ac-ring);
}
.sup-root .upload-dropzone-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  border-radius: 12px;
  background: var(--ac-gradient);
  color: var(--on-ac);
  box-shadow: var(--ac-glow);
}
.sup-root .upload-dropzone strong {
  font-family: var(--font-display);
  font-size: 13px;
  font-weight: 750;
  color: var(--tx);
}
.sup-root .upload-dropzone span {
  font-size: 12.5px;
  color: var(--mt);
}
.sup-upload-panel button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 40px;
  padding: 8px 18px;
  border: 1px solid var(--bd);
  border-radius: var(--rad-md);
  background: var(--sf);
  color: var(--tx);
  font-size: 13px;
  font-weight: 650;
  letter-spacing: -0.01em;
  line-height: 1.25;
  cursor: pointer;
  box-shadow: var(--sh-xs);
  transition: background-color var(--trans), border-color var(--trans),
              box-shadow var(--trans), transform var(--trans), color var(--trans);
}
.sup-upload-panel button:hover {
  background: var(--sf2);
  border-color: var(--ac);
  color: var(--ac);
  box-shadow: var(--sh-sm);
}
.sup-upload-panel button:active { transform: translateY(1px); }
.sup-upload-panel button.on {
  background: var(--ac-gradient);
  color: var(--on-ac);
  border: 1px solid transparent;
  box-shadow: var(--ac-glow), inset 0 1px 0 rgba(255, 255, 255, 0.2);
}
.sup-upload-panel button.on:hover {
  background: var(--ac-gradient-hover);
  color: var(--on-ac);
  border-color: transparent;
  box-shadow: var(--ac-glow), inset 0 1px 0 rgba(255, 255, 255, 0.25);
  transform: translateY(-1px);
}
.sup-upload-panel button.on:active { transform: translateY(1px); }
.sup-upload-panel button.sm {
  min-height: 32px;
  padding: 4px 12px;
  font-size: 12px;
  border-radius: var(--rad-sm);
  font-weight: 600;
}
.sup-upload-panel button.dg {
  color: var(--wr);
  border-color: var(--wb-bd);
  background: transparent;
}
.sup-upload-panel button.dg:hover {
  background: var(--wb);
  color: var(--wr);
  border-color: var(--wr);
}
.sup-upload-panel button:disabled {
  opacity: 0.5;
  cursor: not-allowed;
  transform: none !important;
  box-shadow: none !important;
  pointer-events: none;
}
.sup-upload-panel label {
  display: block;
  margin-bottom: 16px;
  color: var(--tx-muted);
  font-size: 13px;
  font-weight: 700;
  letter-spacing: 0.01em;
}
.sup-upload-panel label small {
  display: block;
  margin-top: 6px;
  font-size: 12.5px;
  font-weight: 500;
  color: var(--mt);
}
.sup-upload-panel input, .sup-upload-panel select, .sup-upload-panel textarea {
  width: 100%;
  min-height: 44px;
  margin-top: 6px;
  padding: 10px 14px;
  border: 1.5px solid var(--bd);
  border-radius: var(--rad-md);
  outline: none;
  background: var(--sf);
  color: var(--tx);
  font-size: 13.5px;
  font-weight: 550;
  transition: border-color var(--trans), box-shadow var(--trans), background-color var(--trans);
}
.sup-upload-panel input:hover, .sup-upload-panel select:hover, .sup-upload-panel textarea:hover { border-color: var(--ac); }
.sup-upload-panel input:focus, .sup-upload-panel select:focus, .sup-upload-panel textarea:focus {
  border-color: var(--ac);
  box-shadow: 0 0 0 4px var(--ac-ring);
  background: var(--sf);
}
.sup-upload-panel input::placeholder, .sup-upload-panel textarea::placeholder { color: var(--mt-light); opacity: 0.9; }
.sup-upload-panel input[type="checkbox"] {
  width: 18px;
  min-height: 18px;
  height: 18px;
  margin: 0;
  border-radius: var(--rad-xs);
  accent-color: var(--ac);
  cursor: pointer;
}
.sup-upload-panel input[type="file"] {
  min-height: 72px;
  padding: 14px 16px;
  border: 2px dashed var(--ac-bd);
  border-radius: var(--rad-lg);
  background: var(--ac2);
  color: var(--tx-muted);
  cursor: pointer;
  transition: all var(--trans);
}
.sup-upload-panel input[type="file"]:hover { border-color: var(--ac); background: var(--sf-hover); }
.sup-upload-panel input[type="file"]::file-selector-button {
  margin: 0 16px 0 0;
  padding: 9px 18px;
  border: 0;
  border-radius: var(--rad-sm);
  background: var(--ac-gradient);
  color: var(--on-ac);
  font: inherit;
  font-weight: 700;
  font-size: 12.5px;
  cursor: pointer;
  box-shadow: var(--ac-glow);
  transition: all var(--trans);
}
.sup-upload-panel input[type="file"]::file-selector-button:hover { background: var(--ac-gradient-hover); }
.sup-upload-panel textarea {
  min-height: 88px;
  resize: vertical;
  font-family: var(--font-mono);
  font-size: 12px;
  line-height: 1.6;
}
.sup-upload-panel select {
  cursor: pointer;
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' fill='none' viewBox='0 0 20 20'%3E%3Cpath stroke='%231e3a3f' stroke-linecap='round' stroke-linejoin='round' stroke-width='1.8' d='M6 8l4 4 4-4'/%3E%3C/svg%3E");
  background-position: right 12px center;
  background-repeat: no-repeat;
  background-size: 18px;
  padding-right: 38px;
  appearance: none;
  -webkit-appearance: none;
}
.sup-upload-panel .scroll {
  overflow: auto;
  max-height: 600px;
  border: 1px solid var(--bd2);
  border-radius: var(--rad-md);
  background: var(--sf);
  box-shadow: var(--sh-xs);
}
.sup-upload-panel table {
  width: 100%;
  border-collapse: separate;
  border-spacing: 0;
  font-size: 12.5px;
  font-family: var(--font-sans);
}
.sup-upload-panel td, .sup-upload-panel th {
  padding: 11px 16px;
  border-bottom: 1px solid var(--bd2);
  white-space: nowrap;
}
.sup-upload-panel th {
  position: sticky;
  top: 0;
  z-index: 5;
  background: var(--th-bg);
  color: var(--th-tx);
  text-align: left;
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.07em;
  text-transform: uppercase;
  border-bottom: 2px solid var(--ac);
}
.sup-upload-panel td.n, .sup-upload-panel th.n {
  text-align: right;
  font-variant-numeric: tabular-nums;
  font-size: 12.5px;
}
.sup-upload-panel td.n { font-family: var(--font-mono); font-size: 12px; }
.sup-upload-panel tbody tr:where(:nth-child(even)) td { background: var(--zebra); }
.sup-upload-panel tbody tr { transition: background-color 0.12s ease; }
.sup-upload-panel tbody tr:last-child td { border-bottom: 0; }
.sup-root .sup-card-title { display: flex; align-items: center; gap: 12px; min-width: 0; }
.sup-root .sup-card-sub { margin: 2px 0 0; font-size: 12px; color: var(--mt); font-weight: 500; }
.sup-root .sup-icon-box {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  border-radius: 10px;
  flex-shrink: 0;
  border: 1px solid transparent;
}
.sup-root .sup-icon-box.ac { background: var(--ac2); color: var(--ac); border-color: var(--ac-bd); }
.sup-root .sup-logic-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}
.sup-root .sup-mono { font-family: var(--font-mono); font-size: 12px; font-variant-numeric: tabular-nums; }
.sup-root .sup-ds-actions { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.sup-root .sup-search-box { position: relative; min-width: 210px; }
.sup-root .sup-search-box input[type="search"] {
  width: 100%;
  min-height: 34px;
  margin: 0;
  padding: 5px 28px 5px 30px;
  border: 1px solid var(--bd2);
  border-radius: var(--rad-full);
  background: var(--sf2);
  color: var(--tx);
  font-size: 12.5px;
  font-weight: 500;
  outline: none;
  transition: border-color var(--trans), box-shadow var(--trans), background-color var(--trans);
}
.sup-root .sup-search-box input[type="search"]:focus {
  border-color: var(--ac);
  background: var(--sf);
  box-shadow: 0 0 0 3px var(--ac-ring);
}
.sup-root .sup-search-ico {
  position: absolute;
  left: 10px;
  top: 50%;
  transform: translateY(-50%);
  color: var(--mt-light);
  pointer-events: none;
}
.sup-root .sup-search-clear {
  position: absolute;
  right: 6px;
  top: 50%;
  transform: translateY(-50%);
  width: 20px;
  height: 20px;
  min-height: 20px;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: var(--bd2);
  color: var(--mt);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
}
.sup-root .sup-search-clear:hover { background: var(--bd); color: var(--tx); }
.sup-root .sup-empty-row { text-align: center; padding: 28px !important; color: var(--mt); font-weight: 600; }
.sup-root .sup-empty-box {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  padding: 28px 16px;
  color: var(--mt);
  text-align: center;
}
.sup-root .sup-loading-card { display: flex; align-items: center; gap: 14px; padding: 22px 24px; }
.sup-root .sup-loading-spinner {
  width: 24px;
  height: 24px;
  border-radius: 50%;
  border: 3px solid var(--ac-bd);
  border-top-color: var(--ac);
  animation: spin 0.8s linear infinite;
  flex-shrink: 0;
}
.sup-root .sup-spin-ring {
  width: 22px;
  height: 22px;
  border-radius: 50%;
  border: 2.5px solid rgba(255, 255, 255, 0.35);
  border-top-color: #fff;
  animation: spin 0.8s linear infinite;
}
.sup-root .sup-drop-formats { display: flex; gap: 6px; margin-top: 2px; }
.sup-root .sup-drop-formats span {
  padding: 2px 9px;
  border-radius: var(--rad-full);
  background: var(--sf);
  border: 1px solid var(--bd2);
  color: var(--mt);
  font-family: var(--font-mono);
  font-size: 11px;
  font-weight: 600;
}
.sup-root .sup-drop-steps {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  justify-content: center;
  margin-top: 6px;
  padding: 6px 14px;
  border-radius: var(--rad-full);
  background: var(--sf);
  border: 1px solid var(--bd2);
  color: var(--tx-muted);
  font-size: 12px;
}
.sup-root .sup-drop-steps svg { color: var(--ac); }
.sup-root .sup-alert-err {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 16px;
  border: 1px solid var(--wb-bd);
  border-left: 4px solid var(--wr);
  border-radius: var(--rad-md);
  background: var(--wb);
  color: var(--wr);
  font-size: 13px;
}
.sup-root .upload-control-card {
  padding: 20px 24px;
}
.sup-root .upload-control-card .card-h {
  margin-bottom: 16px;
  padding-bottom: 12px;
}
.sup-root .sup-nav-shell {
  margin-bottom: 16px;
}
.sup-root .sup-tabs {
  display: inline-flex;
  flex-wrap: wrap;
  gap: 6px;
  padding: 5px;
  border: 1px solid var(--bd2);
  border-radius: var(--rad-lg);
  background: var(--sf);
  box-shadow: var(--sh-sm);
}
.sup-root .sup-tab {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 38px;
  padding: 7px 15px;
  border: 0;
  border-radius: var(--rad-md);
  background: transparent;
  color: var(--tx-muted);
  font-family: inherit;
  font-size: 13px;
  font-weight: 650;
  line-height: 1.25;
  cursor: pointer;
  white-space: nowrap;
  transition: background-color var(--trans), color var(--trans), box-shadow var(--trans);
}
.sup-root .sup-tab:hover {
  background: var(--ac2);
  color: var(--ac-h);
}
.sup-root .sup-tab.active {
  background: var(--ac-gradient);
  color: var(--on-ac);
  box-shadow: var(--ac-glow);
  font-weight: 700;
}
.sup-root .sup-tab.active:hover {
  background: var(--ac-gradient-hover);
  color: var(--on-ac);
}
.sup-root .sup-tab-count {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 22px;
  height: 20px;
  padding: 0 7px;
  border-radius: var(--rad-full);
  background: var(--sf2);
  border: 1px solid var(--bd2);
  color: var(--tx-muted);
  font-size: 11px;
  font-weight: 750;
  font-variant-numeric: tabular-nums;
}
.sup-root .sup-tab.active .sup-tab-count {
  background: rgba(255, 255, 255, 0.22);
  border-color: rgba(255, 255, 255, 0.35);
  color: var(--on-ac);
}
.sup-root .stock-admin-panel { margin: 0 0 14px; }

@media (max-width: 900px) {
  .sup-root .sup-tabs { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@media (max-width: 520px) {
  .sup-root { padding: 10px 10px 18px; }
  .sup-root .sup-tabs { grid-template-columns: 1fr; }
}

@media print { body * { visibility: hidden !important; } .sup-root, .sup-root * { visibility: visible !important; } .sup-root { position: absolute; left: 0; top: 0; width: 100%; } .sup-root .no-print { display: none !important; } }

`;

/* ---------- page ---------- */
export default function SapUpload() {
  const user = useMemo(() => {
    try { return { is_admin: String(jwtDecode(localStorage.getItem("token") || "").role || "").toUpperCase() === "ADMIN" }; }
    catch { return { is_admin: false }; }
  }, []);
  const [boot, setBoot] = useState(null);
  const [error, setError] = useState("");

  const loadBoot = useCallback(
    () => api.get("/data").then(setBoot).catch((e) => { setError(e.message); toast(e.message); }),
    []
  );
  useEffect(() => { loadBoot(); }, [loadBoot]);

  return (
    <div className="sup-root">
      <style>{CSS}</style>
      {boot ? (
        <SapUploadInner user={user} boot={boot} reloadBoot={loadBoot} />
      ) : error ? (
        <div className="sp-card">
          <div className="sup-alert-err">
            <AlertOctagon size={19} style={{ flexShrink: 0 }} aria-hidden="true" />
            <div><strong>Could not load SAP Data Upload:</strong> {error}</div>
          </div>
        </div>
      ) : (
        <div className="sp-card sup-loading-card">
          <div className="sup-loading-spinner" aria-hidden="true" />
          <div>
            <div style={{ fontFamily: 'var(--font-display)', fontWeight: 750, fontSize: 15 }}>Loading SAP Data Upload</div>
            <p className="mt" style={{ margin: 0 }}>Fetching uploaded datasets and master logic templates…</p>
          </div>
        </div>
      )}
    </div>
  );
}
