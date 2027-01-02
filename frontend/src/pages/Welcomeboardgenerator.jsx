import React, { useState, useEffect, useRef } from "react";
import html2canvas from "html2canvas";
import jsPDF from "jspdf";

/**
 * Welcome Board Generator
 *
 * Features:
 * - Add / remove guests
 * - Change guest name font size, color, and font style
 * - Change designation font size, color, and font style
 * - Change company/university font size, color, and font style
 * - Live preview
 * - Drag any line on the preview to nudge its position
 * - Download as A3 landscape PDF
 */

const ORANGE = "#F2760C";
const BLUE = "#1B3E8C";

const PAGE_W_PT = 1190.55;
const PAGE_H_PT = 841.89;

const IMG_W = 2481;
const IMG_H = 1754;

let uid = 2;

// =============================================================
// FONT STYLE OPTIONS
// =============================================================

const FONT_OPTIONS = [
  { label: "Barlow ExtraBold", value: "'Barlow', sans-serif" },
  { label: "Poppins", value: "'Poppins', sans-serif" },
  { label: "Montserrat", value: "'Montserrat', sans-serif" },
  { label: "Playfair Display", value: "'Playfair Display', serif" },
  { label: "Merriweather", value: "'Merriweather', serif" },
  { label: "Georgia", value: "Georgia, serif" },
  { label: "Arial", value: "Arial, sans-serif" },
  { label: "Times New Roman", value: "'Times New Roman', serif" },
];

const DEFAULT_TEMPLATES = [
  {
    id: "blue-gold",
    name: "Blue & Gold Ribbon",
    src: "template.png",
  },
  {
    id: "classic-gold",
    name: "Classic Gold Frame",
    src: "welcome-board-template.png",
  },
];

export default function WelcomeBoardGenerator() {
  const boardRef = useRef(null);
  const templateInputRef = useRef(null);
  const [isExporting, setIsExporting] = useState(false);

  // =========================================================
  // TEMPLATE SELECTION (built-in + user uploaded)
  // =========================================================

  const [templates, setTemplates] = useState(DEFAULT_TEMPLATES);
  const [selectedTemplateId, setSelectedTemplateId] = useState(
    DEFAULT_TEMPLATES[0].id
  );
  const activeTemplateSrc =
    templates.find((t) => t.id === selectedTemplateId)?.src ||
    DEFAULT_TEMPLATES[0].src;

  const handleUploadTemplate = (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== "string") return;
      const customId = `custom-${Date.now()}`;
      const label = file.name.replace(/\.[^/.]+$/, "") || "Custom Template";
      setTemplates((prev) => [
        ...prev,
        { id: customId, name: label, src: reader.result, custom: true },
      ]);
      setSelectedTemplateId(customId);
    };
    reader.readAsDataURL(file);
  };

  const removeCustomTemplate = (id) => {
    setTemplates((prev) => {
      const next = prev.filter((t) => t.id !== id);
      if (selectedTemplateId === id) {
        setSelectedTemplateId(next[0]?.id || DEFAULT_TEMPLATES[0].id);
      }
      return next;
    });
  };

  // =========================================================
  // GUEST DATA
  // =========================================================

  const [guests, setGuests] = useState([
    {
      id: 0,
      name: "",
      designation:
        "",
    },
    {
      id: 1,
      name: "",
      designation: "",
    },
  ]);

  // =========================================================
  // COMPANY NAME
  // =========================================================

  const [companyName, setCompanyName] = useState(
    ""
  );

  // =========================================================
  // TEXT CUSTOMIZATION
  // =========================================================

  const [nameFontSize, setNameFontSize] = useState(90);
  const [nameColor, setNameColor] = useState(ORANGE);
  const [nameFontFamily, setNameFontFamily] = useState(
    FONT_OPTIONS[0].value
  );

  const [designationFontSize, setDesignationFontSize] =
    useState(65);
  const [designationColor, setDesignationColor] =
    useState(BLUE);
  const [designationFontFamily, setDesignationFontFamily] =
    useState(FONT_OPTIONS[0].value);

  const [companyFontSize, setCompanyFontSize] =
    useState(60);
  const [companyColor, setCompanyColor] =
    useState(BLUE);
  const [companyFontFamily, setCompanyFontFamily] = useState(
    FONT_OPTIONS[0].value
  );

  // Active tab in the Text Styling panel ("name" | "designation" | "company")
  const [activeStyleTab, setActiveStyleTab] = useState("name");
  const [isPreviewExpanded, setIsPreviewExpanded] = useState(false);
  const [showCenterGuide, setShowCenterGuide] = useState(false);

  useEffect(() => {
    if (!isPreviewExpanded) return;
    const onKeyDown = (e) => {
      if (e.key === "Escape") setIsPreviewExpanded(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isPreviewExpanded]);

  // =========================================================
  // LINE POSITIONS (drag offsets)
  // =========================================================

  const [linePositions, setLinePositions] = useState({});

  const updateLinePosition = (key, dx, dy) => {
    setLinePositions((prev) => {
      const current = prev[key] || { x: 0, y: 0 };
      return {
        ...prev,
        [key]: {
          x: current.x + dx,
          y: current.y + dy,
        },
      };
    });
  };

  const resetPositions = () => {
    setLinePositions({});
    setLineScales({});
  };

  // =========================================================
  // LINE STRETCH (horizontal scale via drag handle)
  // =========================================================

  const [lineScales, setLineScales] = useState({});

  const updateLineScale = (key, deltaScale) => {
    setLineScales((prev) => {
      const current = prev[key] ?? 1;
      const next = Math.min(3, Math.max(0.4, current + deltaScale));
      return {
        ...prev,
        [key]: next,
      };
    });
  };

  // Generic numeric stretch control — works for the company line AND
  // for any guest's name/designation line, including guests added later
  const getLineStretchPercent = (key) =>
    Math.round((lineScales[key] ?? 1) * 100);

  const setLineStretchPercent = (key, percent) => {
    const clamped = Math.min(300, Math.max(40, percent));
    setLineScales((prev) => ({
      ...prev,
      [key]: clamped / 100,
    }));
  };

  // One combined stretch field per guest — applies the same
  // percentage to both that guest's name line and designation line
  const getGuestStretchPercent = (guestId) =>
    getLineStretchPercent(`name-${guestId}`);

  const setGuestStretchPercent = (guestId, percent) => {
    setLineStretchPercent(`name-${guestId}`, percent);
    setLineStretchPercent(`designation-${guestId}`, percent);
  };

  // =========================================================
  // LOAD FONTS (Barlow + the selectable font style options)
  // =========================================================

  useEffect(() => {
    const id = "wbg-google-fonts";
    if (!document.getElementById(id)) {
      const link = document.createElement("link");
      link.id = id;
      link.rel = "stylesheet";
      link.href =
        "https://fonts.googleapis.com/css2?family=Barlow:wght@700;800;900&family=Poppins:wght@700;800;900&family=Montserrat:wght@700;800;900&family=Playfair+Display:wght@700;800;900&family=Merriweather:wght@700;800;900&display=swap";
      document.head.appendChild(link);
    }
  }, []);

  // =========================================================
  // INJECT UI POLISH STYLES (hover / focus states, purely visual)
  // =========================================================

  useEffect(() => {
    const style = document.createElement("style");

    style.textContent = `
      .wbg-input, .wbg-select {
        transition: border-color 0.15s ease, box-shadow 0.15s ease, background 0.15s ease;
      }
      .wbg-input:hover, .wbg-select:hover {
        border-color: #9ca3af;
      }
      .wbg-input:focus, .wbg-select:focus {
        border-color: ${BLUE};
        box-shadow: 0 0 0 3px rgba(27,62,140,0.12);
        outline: none;
      }
      .wbg-input::placeholder {
        color: #b0b7c3;
      }
      .wbg-guest-card {
        transition: box-shadow 0.18s ease, border-color 0.18s ease;
      }
      .wbg-guest-card:hover {
        border-color: #cbd5e1;
        box-shadow: 0 3px 10px rgba(15,23,42,0.07);
      }
      .wbg-color-wrap {
        transition: transform 0.15s ease, box-shadow 0.15s ease;
      }
      .wbg-color-wrap:hover {
        transform: translateY(-1px);
        box-shadow: 0 3px 8px rgba(0,0,0,0.14);
      }
      .wbg-btn-dashed:hover {
        background: rgba(27,62,140,0.05);
      }
      .wbg-btn-outline:hover {
        background: #f3f4f6;
        border-color: #9ca3af;
      }
      .wbg-remove-btn:hover {
        background: rgba(239,68,68,0.1);
      }
      .wbg-stretch-input {
        transition: border-color 0.15s ease, box-shadow 0.15s ease;
      }
      .wbg-stretch-input:focus {
        border-color: ${BLUE};
        box-shadow: 0 0 0 2px rgba(27,62,140,0.1);
        outline: none;
      }

      /* ---------- COMPACT TOP EDITOR + LARGE PREVIEW ---------- */
      .wbg-workbench {
        display: flex;
        flex-direction: column;
        gap: 18px;
      }
      .wbg-editor-col {
        width: 100%;
      }
      .wbg-editor-grid {
        display: grid;
        grid-template-columns: 1.05fr 1.15fr;
        gap: 20px;
        align-items: start;
      }
      .wbg-editor-left,
      .wbg-editor-right {
        display: flex;
        flex-direction: column;
        gap: 16px;
        min-width: 0;
      }
      .wbg-preview-col {
        width: 100%;
        min-width: 0;
      }
      @media (max-width: 960px) {
        .wbg-editor-grid {
          grid-template-columns: 1fr;
        }
      }

      /* ---------- PAGE ANIMATIONS ---------- */
      @keyframes wbgFadeUp {
        from { opacity: 0; transform: translateY(14px); }
        to   { opacity: 1; transform: translateY(0); }
      }
      @keyframes wbgGuestIn {
        from { opacity: 0; transform: translateX(-10px); }
        to   { opacity: 1; transform: translateX(0); }
      }

      .wbg-editor-col {
        animation: wbgFadeUp 0.48s cubic-bezier(0.22, 0.8, 0.3, 1) 0.06s backwards;
      }
      .wbg-preview-col {
        animation: wbgFadeUp 0.48s cubic-bezier(0.22, 0.8, 0.3, 1) 0.14s backwards;
      }
      .wbg-guest-card {
        animation: wbgGuestIn 0.32s cubic-bezier(0.22, 0.8, 0.3, 1) backwards;
      }

      /* Respect users who prefer no motion */
      @media (prefers-reduced-motion: reduce) {
        .wbg-editor-col,
        .wbg-preview-col,
        .wbg-guest-card {
          animation: none !important;
        }
      }
    `;

    document.head.appendChild(style);

    return () => {
      document.head.removeChild(style);
    };
  }, []);

  // =========================================================
  // UPDATE GUEST
  // =========================================================

  const updateGuest = (id, field, value) => {
    setGuests((currentGuests) =>
      currentGuests.map((guest) =>
        guest.id === id
          ? {
              ...guest,
              [field]: value,
            }
          : guest
      )
    );
  };

  // =========================================================
  // ADD GUEST
  // =========================================================

  const addGuest = () => {
    setGuests((currentGuests) => [
      ...currentGuests,
      {
        id: uid++,
        name: "",
        designation: "",
      },
    ]);
  };

  // =========================================================
  // REMOVE GUEST
  // =========================================================

  const removeGuest = (id) => {
    setGuests((currentGuests) =>
      currentGuests.length > 1
        ? currentGuests.filter((guest) => guest.id !== id)
        : currentGuests
    );
  };

  const moveGuest = (index, direction) => {
    setGuests((currentGuests) => {
      const targetIndex = index + direction;
      if (targetIndex < 0 || targetIndex >= currentGuests.length) {
        return currentGuests;
      }
      const next = [...currentGuests];
      const [moved] = next.splice(index, 1);
      next.splice(targetIndex, 0, moved);
      return next;
    });
  };

  // =========================================================
  // RESET CUSTOMIZATION
  // =========================================================

  const resetCustomization = () => {
    setNameFontSize(90);
    setNameColor(ORANGE);
    setNameFontFamily(FONT_OPTIONS[0].value);

    setDesignationFontSize(65);
    setDesignationColor(BLUE);
    setDesignationFontFamily(FONT_OPTIONS[0].value);

    setCompanyFontSize(60);
    setCompanyColor(BLUE);
    setCompanyFontFamily(FONT_OPTIONS[0].value);
    setLineStretchPercent("company", 100);
  };

  // =========================================================
  // DOWNLOAD PDF
  // =========================================================

  const handleDownloadPdf = async () => {
    if (!boardRef.current) return;

    setIsExporting(true);

    try {
      // Wait for fonts to load
      if (document.fonts && document.fonts.ready) {
        await document.fonts.ready;
      }

      // Small delay to make sure preview is fully rendered
      await new Promise((resolve) => setTimeout(resolve, 300));

      const canvas = await html2canvas(boardRef.current, {
        scale: 2,
        useCORS: true,
        backgroundColor: "#ffffff",
        logging: false,
      });

      const imgData = canvas.toDataURL("image/jpeg", 0.95);

      const pdf = new jsPDF({
        orientation: "landscape",
        unit: "pt",
        format: [PAGE_W_PT, PAGE_H_PT],
      });

      const imgRatio = canvas.width / canvas.height;
      const pageRatio = PAGE_W_PT / PAGE_H_PT;

      let drawW = PAGE_W_PT;
      let drawH = PAGE_H_PT;

      if (imgRatio > pageRatio) {
        drawH = PAGE_W_PT / imgRatio;
      } else {
        drawW = PAGE_H_PT * imgRatio;
      }

      const offsetX = (PAGE_W_PT - drawW) / 2;
      const offsetY = (PAGE_H_PT - drawH) / 2;

      pdf.addImage(
        imgData,
        "JPEG",
        offsetX,
        offsetY,
        drawW,
        drawH
      );

      // =====================================================
      // FILE NAME
      // =====================================================

      const mainGuest = guests.find(
        (guest) => guest.name.trim()
      )?.name?.trim();

      const safeName = mainGuest
        ? mainGuest.replace(/[^a-z0-9]+/gi, "_")
        : "welcome-board";

      pdf.save(`${safeName}.pdf`);
    } catch (error) {
      console.error("PDF generation failed:", error);

      alert(
        "Unable to generate PDF. Please try again."
      );
    } finally {
      setIsExporting(false);
    }
  };

  // =========================================================
  // RETURN UI
  // =========================================================

  const styleTabConfig = {
    name: {
      label: "Guest Name",
      accent: ORANGE,
      size: nameFontSize,
      setSize: setNameFontSize,
      min: 20,
      max: 150,
      family: nameFontFamily,
      setFamily: setNameFontFamily,
      color: nameColor,
      setColor: setNameColor,
    },
    designation: {
      label: "Designation",
      accent: BLUE,
      size: designationFontSize,
      setSize: setDesignationFontSize,
      min: 20,
      max: 120,
      family: designationFontFamily,
      setFamily: setDesignationFontFamily,
      color: designationColor,
      setColor: setDesignationColor,
    },
    company: {
      label: "Company",
      accent: BLUE,
      size: companyFontSize,
      setSize: setCompanyFontSize,
      min: 20,
      max: 120,
      family: companyFontFamily,
      setFamily: setCompanyFontFamily,
      color: companyColor,
      setColor: setCompanyColor,
    },
  };

  const activeStyle = styleTabConfig[activeStyleTab];
  const colorPresets = [ORANGE, BLUE, "#0f172a", "#b45309", "#ffffff"];
  const hasAnyContent =
    guests.some((g) => g.name.trim() || g.designation.trim()) ||
    Boolean(companyName.trim());

  const adjustFontSize = (current, setter, delta, min, max) => {
    const base = Number.isFinite(current) ? current : min;
    setter(Math.min(max, Math.max(min, base + delta)));
  };

  return (
    <div
      style={{
        minHeight: "100vh",
        background: "#eef1f6",
        padding: "20px 20px 36px",
        fontFamily:
          "'Barlow', -apple-system, BlinkMacSystemFont, sans-serif",
        display: "flex",
        flexDirection: "column",
        gap: 18,
        alignItems: "center",
      }}
    >
      <div
        className="wbg-page"
        style={{
          width: "100%",
          maxWidth: 1380,
          display: "flex",
          flexDirection: "column",
          gap: 18,
        }}
      >
        {/* ===================================================
            COMPACT EDITOR TOP + LARGE FULL-WIDTH PREVIEW BELOW
        =================================================== */}
        <div className="wbg-workbench">
          {/* -------------------------------------------------
              TOP EDITOR PANEL (2-COLUMN COMPACT GRID)
          ------------------------------------------------- */}
          <div
            className="wbg-editor-col"
            style={{
              background: "#fff",
              borderRadius: 12,
              padding: 18,
              boxShadow: "0 1px 3px rgba(0,0,0,0.08)",
            }}
          >
            <div className="wbg-editor-grid">
              <div className="wbg-editor-left">
                {/* STEP 1: TEMPLATE IMAGE */}
                <div>
                  <div style={stepHeaderStyle}>
                    <span style={stepBadgeStyle}>1</span>
                    <span>Choose Template</span>
                  </div>

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fill, minmax(112px, 1fr))",
                  gap: 10,
                }}
              >
              {templates.map((tpl) => {
                const isSelected = tpl.id === selectedTemplateId;
                return (
                  <div
                    key={tpl.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => setSelectedTemplateId(tpl.id)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setSelectedTemplateId(tpl.id);
                      }
                    }}
                    style={{
                      position: "relative",
                      borderRadius: 9,
                      border: isSelected
                        ? `2px solid ${BLUE}`
                        : "1px solid #d1d5db",
                      background: isSelected ? "#eff6ff" : "#f9fafb",
                      padding: 5,
                      cursor: "pointer",
                      boxShadow: isSelected
                        ? "0 3px 10px rgba(27,62,140,0.16)"
                        : "none",
                      transition: "all 0.15s ease",
                    }}
                  >
                    <div
                      style={{
                        width: "100%",
                        aspectRatio: `${IMG_W} / ${IMG_H}`,
                        borderRadius: 6,
                        overflow: "hidden",
                        backgroundImage: `url("${tpl.src}")`,
                        backgroundSize: "100% 100%",
                        backgroundRepeat: "no-repeat",
                        border: "1px solid #e5e7eb",
                      }}
                    />
                    <div
                      style={{
                        marginTop: 6,
                        fontSize: 11,
                        fontWeight: isSelected ? 700 : 600,
                        color: isSelected ? BLUE : "#4b5563",
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        textAlign: "center",
                      }}
                      title={tpl.name}
                    >
                      {tpl.name}
                    </div>

                    {isSelected && (
                      <span
                        style={{
                          position: "absolute",
                          top: 10,
                          left: 10,
                          width: 18,
                          height: 18,
                          borderRadius: "50%",
                          background: BLUE,
                          color: "#fff",
                          fontSize: 11,
                          fontWeight: 800,
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          boxShadow: "0 1px 3px rgba(0,0,0,0.25)",
                        }}
                      >
                        ✓
                      </span>
                    )}

                    {tpl.custom && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          removeCustomTemplate(tpl.id);
                        }}
                        title="Remove uploaded template"
                        style={{
                          position: "absolute",
                          top: 10,
                          right: 10,
                          width: 18,
                          height: 18,
                          borderRadius: "50%",
                          border: "none",
                          background: "rgba(239,68,68,0.92)",
                          color: "#fff",
                          fontSize: 10,
                          fontWeight: 700,
                          cursor: "pointer",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          padding: 0,
                        }}
                      >
                        ✕
                      </button>
                    )}
                  </div>
                );
              })}

              <button
                type="button"
                className="wbg-btn-dashed"
                onClick={() => templateInputRef.current?.click()}
                style={{
                  minHeight: 90,
                  borderRadius: 9,
                  border: `1.5px dashed ${BLUE}`,
                  background: "transparent",
                  color: BLUE,
                  fontSize: 11,
                  fontWeight: 700,
                  cursor: "pointer",
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 3,
                  padding: 8,
                }}
              >
                <span style={{ fontSize: 18, lineHeight: 1 }}>+</span>
                <span>Upload Image</span>
              </button>

              <input
                ref={templateInputRef}
                type="file"
                accept="image/*"
                onChange={handleUploadTemplate}
                style={{ display: "none" }}
              />
            </div>
          </div>

          {/* STEP 4: TEXT STYLING (TABBED) */}
          <div style={{ borderTop: "1px solid #e5e7eb", paddingTop: 14 }}>
            <div
              style={{
                ...stepHeaderStyle,
                justifyContent: "space-between",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <span style={stepBadgeStyle}>4</span>
                <span>Text Styling</span>
              </div>
              <button
                type="button"
                onClick={resetCustomization}
                style={{
                  border: "none",
                  background: "transparent",
                  color: BLUE,
                  fontSize: 11,
                  fontWeight: 700,
                  cursor: "pointer",
                  padding: "2px 4px",
                }}
              >
                Reset Styles
              </button>
            </div>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(3, 1fr)",
                gap: 4,
                padding: 4,
                borderRadius: 9,
                background: "#f3f4f6",
                marginBottom: 12,
              }}
            >
              {Object.entries(styleTabConfig).map(([key, cfg]) => {
                const isActive = activeStyleTab === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setActiveStyleTab(key)}
                    style={{
                      padding: "7px 6px",
                      borderRadius: 7,
                      border: "none",
                      background: isActive ? "#fff" : "transparent",
                      color: isActive ? "#111827" : "#6b7280",
                      fontSize: 12,
                      fontWeight: isActive ? 700 : 600,
                      cursor: "pointer",
                      boxShadow: isActive
                        ? "0 1px 3px rgba(0,0,0,0.1)"
                        : "none",
                      transition: "all 0.15s ease",
                    }}
                  >
                    {cfg.label}
                  </button>
                );
              })}
            </div>

            <div
              style={{
                padding: 12,
                border: "1px solid #e5e7eb",
                borderLeft: `3px solid ${activeStyle.accent}`,
                borderRadius: 8,
                background: "#f9fafb",
                display: "flex",
                flexDirection: "column",
                gap: 12,
              }}
            >
              <div style={customRow}>
                <div style={{ flex: 1, minWidth: 128 }}>
                  <label style={smallLabel}>Font Size (pt)</label>
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      border: "1px solid #d1d5db",
                      borderRadius: 7,
                      background: "#fff",
                      overflow: "hidden",
                    }}
                  >
                    <button
                      type="button"
                      onClick={() =>
                        adjustFontSize(
                          activeStyle.size,
                          activeStyle.setSize,
                          -4,
                          activeStyle.min,
                          activeStyle.max
                        )
                      }
                      style={stepperBtnStyle}
                      title="Decrease font size"
                    >
                      −
                    </button>
                    <input
                      className="wbg-input"
                      type="text"
                      inputMode="decimal"
                      value={activeStyle.size}
                      onChange={(e) =>
                        activeStyle.setSize(
                          Number(e.target.value) || activeStyle.min
                        )
                      }
                      style={{
                        width: "100%",
                        border: "none",
                        textAlign: "center",
                        fontSize: 13,
                        fontWeight: 700,
                        color: "#111827",
                        padding: "8px 4px",
                        outline: "none",
                      }}
                    />
                    <button
                      type="button"
                      onClick={() =>
                        adjustFontSize(
                          activeStyle.size,
                          activeStyle.setSize,
                          4,
                          activeStyle.min,
                          activeStyle.max
                        )
                      }
                      style={stepperBtnStyle}
                      title="Increase font size"
                    >
                      +
                    </button>
                  </div>
                </div>

                <div style={{ flex: 1.5, minWidth: 150 }}>
                  <label style={smallLabel}>Font Style</label>
                  <select
                    className="wbg-select"
                    value={activeStyle.family}
                    onChange={(e) => activeStyle.setFamily(e.target.value)}
                    style={selectStyle}
                  >
                    {FONT_OPTIONS.map((font) => (
                      <option key={font.label} value={font.value}>
                        {font.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label style={smallLabel}>Text Color</label>
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                    flexWrap: "wrap",
                  }}
                >
                  <div className="wbg-color-wrap" style={colorWrapStyle}>
                    <input
                      type="color"
                      value={activeStyle.color}
                      onChange={(e) => activeStyle.setColor(e.target.value)}
                      style={{ ...colorInputStyle, width: 40, height: 32 }}
                    />
                  </div>

                  {colorPresets.map((hex) => {
                    const activeHex =
                      activeStyle.color.toLowerCase() === hex.toLowerCase();
                    return (
                      <button
                        key={hex}
                        type="button"
                        onClick={() => activeStyle.setColor(hex)}
                        title={`Use ${hex}`}
                        style={{
                          width: 26,
                          height: 26,
                          borderRadius: "50%",
                          background: hex,
                          border: activeHex
                            ? `2px solid ${BLUE}`
                            : "1px solid #cbd5e1",
                          boxShadow: activeHex
                            ? "0 0 0 2px #fff inset"
                            : "0 1px 2px rgba(0,0,0,0.08)",
                          cursor: "pointer",
                          padding: 0,
                        }}
                      />
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>

            {/* STEP 2: GUESTS */}
            <div className="wbg-editor-right">
            <div>
              <div
                style={{
                  ...stepHeaderStyle,
                  justifyContent: "space-between",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span style={stepBadgeStyle}>2</span>
                  <span>Guests ({guests.length})</span>
                </div>
                <button
                  type="button"
                  onClick={addGuest}
                  style={{
                    padding: "4px 10px",
                    borderRadius: 6,
                    border: `1px solid ${BLUE}`,
                    background: "#eff6ff",
                    color: BLUE,
                    fontSize: 11,
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                >
                  + Add Guest
                </button>
              </div>

              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: 10,
                }}
              >
                {guests.map((row, i) => (
                  <div
                    key={row.id}
                    className="wbg-guest-card"
                    style={{
                      padding: 11,
                      border: "1px solid #e5e7eb",
                      borderLeft: `3px solid ${BLUE}`,
                      borderRadius: 8,
                      background: "#f9fafb",
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        marginBottom: 8,
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
                        <div
                          style={{
                            width: 19,
                            height: 19,
                            borderRadius: "50%",
                            background: BLUE,
                            color: "#fff",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            fontSize: 10,
                            fontWeight: 700,
                          }}
                        >
                          {i + 1}
                        </div>
                        <span style={{ fontSize: 12, fontWeight: 700, color: "#374151" }}>
                          Guest {i + 1}
                        </span>
                      </div>

                      <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                        {guests.length > 1 && (
                          <>
                            <button
                              type="button"
                              onClick={() => moveGuest(i, -1)}
                              disabled={i === 0}
                              title="Move up"
                              style={{
                                ...miniIconBtnStyle,
                                opacity: i === 0 ? 0.35 : 1,
                                cursor: i === 0 ? "default" : "pointer",
                              }}
                            >
                              ↑
                            </button>
                            <button
                              type="button"
                              onClick={() => moveGuest(i, 1)}
                              disabled={i === guests.length - 1}
                              title="Move down"
                              style={{
                                ...miniIconBtnStyle,
                                opacity: i === guests.length - 1 ? 0.35 : 1,
                                cursor:
                                  i === guests.length - 1 ? "default" : "pointer",
                              }}
                            >
                              ↓
                            </button>
                            <button
                              type="button"
                              className="wbg-remove-btn"
                              onClick={() => removeGuest(row.id)}
                              title="Remove guest"
                              style={{
                                ...miniIconBtnStyle,
                                color: "#ef4444",
                                borderColor: "transparent",
                                background: "transparent",
                              }}
                            >
                              ✕
                            </button>
                          </>
                        )}
                      </div>
                    </div>

                    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                      <input
                        className="wbg-input"
                        style={inputStyle}
                        value={row.name}
                        onChange={(e) =>
                          updateGuest(row.id, "name", e.target.value)
                        }
                        placeholder="Guest full name (e.g. Mr. Rajesh Kumar)"
                      />

                      <div
                        style={{
                          display: "flex",
                          gap: 8,
                          alignItems: "center",
                        }}
                      >
                        <input
                          className="wbg-input"
                          style={{ ...inputStyle, flex: 1 }}
                          value={row.designation}
                          onChange={(e) =>
                            updateGuest(row.id, "designation", e.target.value)
                          }
                          placeholder="Designation (e.g. Vice President)"
                        />

                        <div
                          title="Text width stretch %"
                          style={{
                            display: "flex",
                            alignItems: "center",
                            border: "1px solid #d1d5db",
                            borderRadius: 7,
                            background: "#fff",
                            overflow: "hidden",
                            flexShrink: 0,
                          }}
                        >
                          <button
                            type="button"
                            onClick={() =>
                              setGuestStretchPercent(
                                row.id,
                                getGuestStretchPercent(row.id) - 5
                              )
                            }
                            style={stepperBtnStyle}
                            title="Narrow width (-5%)"
                          >
                            −
                          </button>
                          <input
                            className="wbg-stretch-input"
                            type="text"
                            inputMode="decimal"
                            value={getGuestStretchPercent(row.id)}
                            onChange={(e) =>
                              setGuestStretchPercent(
                                row.id,
                                Number(e.target.value) || 100
                              )
                            }
                            style={{
                              width: 38,
                              border: "none",
                              textAlign: "center",
                              fontSize: 12,
                              fontWeight: 600,
                              color: "#111827",
                              padding: "7px 0",
                              outline: "none",
                            }}
                          />
                          <span
                            style={{
                              fontSize: 11,
                              color: "#9ca3af",
                              paddingRight: 4,
                              fontWeight: 600,
                            }}
                          >
                            %
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setGuestStretchPercent(
                                row.id,
                                getGuestStretchPercent(row.id) + 5
                              )
                            }
                            style={stepperBtnStyle}
                            title="Widen width (+5%)"
                          >
                            +
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* STEP 3: COMPANY / CUSTOMER NAME */}
            <div style={{ borderTop: "1px solid #e5e7eb", paddingTop: 14 }}>
              <div style={stepHeaderStyle}>
                <span style={stepBadgeStyle}>3</span>
                <span>Company / Customer Name</span>
              </div>

              <textarea
                className="wbg-input"
                rows={2}
                style={{
                  ...inputStyle,
                  resize: "vertical",
                  minHeight: 44,
                  lineHeight: 1.35,
                }}
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                placeholder="Enter company or customer name"
              />
              <div style={{ fontSize: 11, color: "#6b7280", marginTop: 5 }}>
                Tip: Press <strong>Enter</strong> where you want text to continue on the next line.
              </div>
            </div>
            </div>
            </div>
          </div>

          {/* -------------------------------------------------
              LARGE FULL-WIDTH LIVE PREVIEW (OR FULLSCREEN)
          ------------------------------------------------- */}
          <div
            style={
              isPreviewExpanded
                ? {
                    position: "fixed",
                    inset: 0,
                    zIndex: 1200,
                    background: "rgba(15, 23, 42, 0.82)",
                    backdropFilter: "blur(4px)",
                    padding: "16px 20px",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    overflowY: "auto",
                  }
                : undefined
            }
          >
          <div
            className="wbg-preview-col"
            style={{
              background: "#fff",
              borderRadius: 12,
              padding: isPreviewExpanded ? "14px 18px" : 20,
              boxShadow: isPreviewExpanded
                ? "0 20px 50px rgba(0,0,0,0.45)"
                : "0 1px 3px rgba(0,0,0,0.08)",
              width: "100%",
              maxWidth: isPreviewExpanded
                ? "min(96vw, calc((100vh - 135px) * 1.414))"
                : "100%",
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: 12,
                flexWrap: "wrap",
                gap: 8,
              }}
            >
              <div>
                <div
                  style={{
                    fontSize: 15,
                    fontWeight: 800,
                    color: "#111827",
                  }}
                >
                  Live A3 Preview
                </div>
                <div
                  style={{
                    fontSize: 12,
                    color: "#6b7280",
                    marginTop: 2,
                  }}
                >
                  Drag any line to set its placement, or drag its <strong>⇔</strong> handle to stretch width.
                </div>
              </div>

              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  flexWrap: "wrap",
                }}
              >
                <button
                  type="button"
                  className="wbg-btn-outline"
                  onClick={() => setShowCenterGuide((prev) => !prev)}
                  style={{
                    padding: "7px 12px",
                    borderRadius: 7,
                    border: showCenterGuide
                      ? `1px solid ${BLUE}`
                      : "1px solid #d1d5db",
                    background: showCenterGuide ? "#eff6ff" : "#fff",
                    color: showCenterGuide ? BLUE : "#4b5563",
                    fontSize: 12,
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  {showCenterGuide ? "Hide Center Guide" : "Show Center Guide"}
                </button>

                <button
                  type="button"
                  className="wbg-btn-outline"
                  onClick={resetPositions}
                  style={{
                    padding: "7px 12px",
                    borderRadius: 7,
                    border: "1px solid #d1d5db",
                    background: "#fff",
                    color: "#4b5563",
                    fontSize: 12,
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  Reset Position &amp; Stretch
                </button>

                <button
                  type="button"
                  onClick={() => setIsPreviewExpanded((prev) => !prev)}
                  style={{
                    padding: "7px 13px",
                    borderRadius: 7,
                    border: `1px solid ${BLUE}`,
                    background: isPreviewExpanded ? BLUE : "#eff6ff",
                    color: isPreviewExpanded ? "#fff" : BLUE,
                    fontSize: 12,
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                >
                  {isPreviewExpanded ? "✕ Exit Fullscreen" : "⛶ Fullscreen Placement"}
                </button>
              </div>
            </div>

            <BoardPreview
              boardRef={boardRef}
              templateSrc={activeTemplateSrc}
              guests={guests}
              companyName={companyName}
              nameFontSize={nameFontSize}
              nameColor={nameColor}
              nameFontFamily={nameFontFamily}
              designationFontSize={designationFontSize}
              designationColor={designationColor}
              designationFontFamily={designationFontFamily}
              companyFontSize={companyFontSize}
              companyColor={companyColor}
              companyFontFamily={companyFontFamily}
              linePositions={linePositions}
              onLineDrag={updateLinePosition}
              lineScales={lineScales}
              onLineStretch={updateLineScale}
              showEmptyHint={!hasAnyContent}
              showCenterGuide={showCenterGuide}
            />

            <div
              style={{
                marginTop: 14,
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                flexWrap: "wrap",
                gap: 10,
              }}
            >
              <span style={{ fontSize: 12, color: "#6b7280" }}>
                Exports as print-ready A3 Landscape PDF (297 × 420 mm).
              </span>

              <button
                type="button"
                onClick={handleDownloadPdf}
                disabled={isExporting}
                style={{
                  padding: "10px 20px",
                  borderRadius: 8,
                  border: "none",
                  background: isExporting ? "#93a5c9" : BLUE,
                  color: "#fff",
                  fontWeight: 700,
                  fontSize: 13,
                  cursor: isExporting ? "default" : "pointer",
                  transition: "0.2s ease",
                }}
              >
                {isExporting ? "Generating PDF…" : "⬇ Download PDF"}
              </button>
            </div>
          </div>
          </div>
        </div>
      </div>
    </div>
  );
}

const stepHeaderStyle = {
  fontSize: 13,
  fontWeight: 800,
  color: "#1f2937",
  marginBottom: 10,
  display: "flex",
  alignItems: "center",
  gap: 8,
};

const stepBadgeStyle = {
  width: 20,
  height: 20,
  borderRadius: "50%",
  background: BLUE,
  color: "#fff",
  fontSize: 11,
  fontWeight: 800,
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  flexShrink: 0,
};

const miniIconBtnStyle = {
  width: 24,
  height: 24,
  borderRadius: 6,
  border: "1px solid #d1d5db",
  background: "#fff",
  color: "#4b5563",
  fontSize: 12,
  fontWeight: 700,
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  padding: 0,
};

const stepperBtnStyle = {
  width: 30,
  height: 34,
  border: "none",
  background: "#f3f4f6",
  color: "#374151",
  fontSize: 15,
  fontWeight: 700,
  cursor: "pointer",
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  flexShrink: 0,
};

// =============================================================
// INPUT STYLE
// =============================================================

const inputStyle = {
  width: "100%",

  boxSizing: "border-box",

  padding: "9px 11px",

  borderRadius: 7,

  border:
    "1px solid #d1d5db",

  fontSize: 14,

  fontFamily: "inherit",

  outline: "none",

  background: "#fff",

  // Make the text and blinking caret clearly visible on the white field
  color: "#111827",
  caretColor: "#111827",
};

// =============================================================
// SELECT STYLE (font style dropdown)
// =============================================================

const selectStyle = {
  ...inputStyle,
  cursor: "pointer",
};

const customRow = {
  display: "flex",
  alignItems: "flex-end",
  gap: 12,
  flexWrap: "wrap",
};

const smallLabel = {
  display: "block",
  fontSize: 11,
  fontWeight: 600,
  color: "#6b7280",
  marginBottom: 5,
};

const colorWrapStyle = {
  display: "inline-flex",
  borderRadius: 9,
  overflow: "hidden",
  border: "1px solid #d1d5db",
  background: "#fff",
};

const colorInputStyle = {
  width: 48,
  height: 38,
  padding: 3,
  border: "none",
  cursor: "pointer",
  background: "#fff",
};

// =============================================================
// DRAGGABLE LINE — wraps each text row so it can be repositioned
// =============================================================

const DraggableLine = React.memo(function DraggableLine({ id, onDrag, style, children }) {
  const draggingRef = useRef(false);
  const lastPointRef = useRef({ x: 0, y: 0 });
  const rafIdRef = useRef(null);
  const deltaRef = useRef({ dx: 0, dy: 0 });
  const onDragRef = useRef(onDrag);
  onDragRef.current = onDrag;

  const handlePointerMove = (e) => {
    if (!draggingRef.current) return;
    deltaRef.current.dx += e.clientX - lastPointRef.current.x;
    deltaRef.current.dy += e.clientY - lastPointRef.current.y;
    lastPointRef.current = { x: e.clientX, y: e.clientY };

    if (!rafIdRef.current) {
      rafIdRef.current = requestAnimationFrame(() => {
        rafIdRef.current = null;
        if (deltaRef.current.dx !== 0 || deltaRef.current.dy !== 0) {
          onDragRef.current(id, deltaRef.current.dx, deltaRef.current.dy);
          deltaRef.current = { dx: 0, dy: 0 };
        }
      });
    }
  };

  const handlePointerUp = () => {
    draggingRef.current = false;
    if (rafIdRef.current) {
      cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
    if (deltaRef.current.dx !== 0 || deltaRef.current.dy !== 0) {
      onDragRef.current(id, deltaRef.current.dx, deltaRef.current.dy);
      deltaRef.current = { dx: 0, dy: 0 };
    }
    document.removeEventListener("pointermove", handlePointerMove);
    document.removeEventListener("pointerup", handlePointerUp);
  };

  const handlePointerDown = (e) => {
    e.preventDefault();
    e.stopPropagation();
    draggingRef.current = true;
    lastPointRef.current = { x: e.clientX, y: e.clientY };
    deltaRef.current = { dx: 0, dy: 0 };
    document.addEventListener("pointermove", handlePointerMove, { passive: true });
    document.addEventListener("pointerup", handlePointerUp);
  };

  return (
    <div
      onPointerDown={handlePointerDown}
      style={{
        ...style,
        cursor: "move",
        userSelect: "none",
        touchAction: "none",
      }}
      title="Drag to reposition"
    >
      {children}
    </div>
  );
});

// =============================================================
// STRETCH HANDLE — drag left/right to widen or narrow a line
// =============================================================

const StretchHandle = React.memo(function StretchHandle({ id, onStretch, stretch }) {
  const draggingRef = useRef(false);
  const lastXRef = useRef(0);
  const rafIdRef = useRef(null);
  const deltaXRef = useRef(0);
  const onStretchRef = useRef(onStretch);
  onStretchRef.current = onStretch;

  const handlePointerMove = (e) => {
    if (!draggingRef.current) return;
    deltaXRef.current += e.clientX - lastXRef.current;
    lastXRef.current = e.clientX;

    if (!rafIdRef.current) {
      rafIdRef.current = requestAnimationFrame(() => {
        rafIdRef.current = null;
        if (deltaXRef.current !== 0) {
          onStretchRef.current(id, deltaXRef.current / 200);
          deltaXRef.current = 0;
        }
      });
    }
  };

  const handlePointerUp = () => {
    draggingRef.current = false;
    if (rafIdRef.current) {
      cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
    if (deltaXRef.current !== 0) {
      onStretchRef.current(id, deltaXRef.current / 200);
      deltaXRef.current = 0;
    }
    document.removeEventListener("pointermove", handlePointerMove);
    document.removeEventListener("pointerup", handlePointerUp);
  };

  const handlePointerDown = (e) => {
    e.preventDefault();
    e.stopPropagation();
    draggingRef.current = true;
    lastXRef.current = e.clientX;
    deltaXRef.current = 0;
    document.addEventListener("pointermove", handlePointerMove, { passive: true });
    document.addEventListener("pointerup", handlePointerUp);
  };

  return (
    <div
      onPointerDown={handlePointerDown}
      data-html2canvas-ignore="true"
      title="Drag to stretch width"
      style={{
        position: "absolute",
        right: "-1.6cqw",
        top: "50%",
        transform: `translateY(-50%) scaleX(${1 / stretch})`,
        width: "2.2cqw",
        height: "2.2cqw",
        minWidth: 18,
        minHeight: 18,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        borderRadius: "50%",
        border: `1.5px solid ${BLUE}`,
        background: "#ffffff",
        boxShadow: "0 1px 4px rgba(0,0,0,0.35)",
        cursor: "ew-resize",
        userSelect: "none",
        touchAction: "none",
        color: BLUE,
        fontWeight: 700,
        fontSize: "1.3cqw",
        lineHeight: 1,
        zIndex: 5,
      }}
    >
      ⇔
    </div>
  );
});

// =============================================================
// BOARD PREVIEW
// =============================================================

const BoardPreview = React.memo(function BoardPreview({
  boardRef,
  templateSrc,
  guests,
  companyName,
  nameFontSize,
  nameColor,
  nameFontFamily,
  designationFontSize,
  designationColor,
  designationFontFamily,
  companyFontSize,
  companyColor,
  companyFontFamily,
  linePositions,
  onLineDrag,
  lineScales,
  onLineStretch,
  showEmptyHint,
  showCenterGuide,
}) {
  const lines = [];

  guests.forEach((guest) => {
    if (guest.name.trim()) {
      lines.push({
        key: `name-${guest.id}`,
        text: guest.name.trim(),
        size: nameFontSize,
        color: nameColor,
        family: nameFontFamily,
        type: "name",
      });
    }

    if (guest.designation.trim()) {
      lines.push({
        key: `designation-${guest.id}`,
        text: guest.designation.trim(),
        size: designationFontSize,
        color: designationColor,
        family: designationFontFamily,
        type: "designation",
      });
    }
  });

  if (companyName.trim()) {
    lines.push({
      key: "company",
      text: companyName.trim(),
      size: companyFontSize,
      color: companyColor,
      family: companyFontFamily,
      type: "company",
    });
  }

  /*
   * Reduce the font size automatically when there are many lines.
   * This prevents guests from overlapping each other.
   */
  const lineCount = lines.length;

  let scaleFactor = 1;

  if (lineCount >= 7) {
    scaleFactor = 0.65;
  } else if (lineCount === 6) {
    scaleFactor = 0.72;
  } else if (lineCount === 5) {
    scaleFactor = 0.80;
  } else if (lineCount === 4) {
    scaleFactor = 0.88;
  } else if (lineCount === 3) {
    scaleFactor = 0.94;
  }

  return (
    <div
      ref={boardRef}
      style={{
        width: "100%",
        aspectRatio: `${IMG_W} / ${IMG_H}`,
        containerType: "inline-size",
        position: "relative",

        backgroundImage: `url("${templateSrc || "template.png"}")`,
        backgroundSize: "100% 100%",
        backgroundRepeat: "no-repeat",

        borderRadius: "0.4cqw",
        overflow: "hidden",
      }}
    >
      {showCenterGuide && (
        <div
          data-html2canvas-ignore="true"
          style={{
            position: "absolute",
            inset: 0,
            pointerEvents: "none",
            zIndex: 4,
          }}
        >
          <div
            style={{
              position: "absolute",
              left: "50%",
              top: "28%",
              bottom: "10%",
              borderLeft: "1.5px dashed rgba(27,62,140,0.45)",
            }}
          />
          <div
            style={{
              position: "absolute",
              top: "59.5%",
              left: "7%",
              right: "7%",
              borderTop: "1.5px dashed rgba(27,62,140,0.45)",
            }}
          />
        </div>
      )}

      <div
        style={{
          position: "absolute",

          /*
           * Give the text a larger safe area.
           */
          top: "30%",
          bottom: "11%",
          left: "7%",
          right: "7%",

          display: "flex",
          flexDirection: "column",

          justifyContent: "center",
          alignItems: "center",

          /*
           * Smaller gap prevents excessive spacing.
           */
          gap: "0.45cqw",

          // Was "hidden" — that silently clipped stretched text so it
          // looked like nothing happened. The outer board div above
          // still clips at the true poster edges.
          overflow: "visible",
        }}
      >
        {showEmptyHint && (
          <div
            data-html2canvas-ignore="true"
            style={{
              padding: "1.4cqw 2.4cqw",
              borderRadius: "0.9cqw",
              border: "0.18cqw dashed rgba(27,62,140,0.3)",
              background: "rgba(255,255,255,0.68)",
              color: "#475569",
              fontSize: "1.7cqw",
              fontWeight: 600,
              textAlign: "center",
              pointerEvents: "none",
            }}
          >
            Enter guest name or company on the left to preview live
          </div>
        )}

        {lines.map((line) => {
          const finalFontSize =
            line.size * scaleFactor;

          const position =
            linePositions[line.key] || { x: 0, y: 0 };

          const stretch = lineScales[line.key] ?? 1;

          return (
            <div
              key={line.key}
              style={{
                position: "relative",
                display: "inline-block",
                maxWidth: "100%",

                // Moving translate+scaleX here (instead of on just the text)
                // means the handle, positioned relative to this box, moves
                // and widens its offset proportionally as the text stretches
                // — instead of staying put while the text grows past it.
                transform: `translate(${position.x}px, ${position.y}px) scaleX(${stretch})`,
                transformOrigin: "center",
              }}
            >
              <DraggableLine
                id={line.key}
                onDrag={onLineDrag}
                style={{
                  fontFamily: line.family,

                  fontWeight: 800,

                  /*
                   * Convert points to cqw.
                   */
                  fontSize:
                    `${(finalFontSize / PAGE_W_PT) * 100}cqw`,

                  color: line.color,

                  lineHeight:
                    line.type === "name"
                      ? 1.0
                      : line.type === "company" &&
                          line.text.includes("\n")
                        ? 1.15
                        : 1.05,

                  textAlign: "center",

                  /*
                   * Allow long text to wrap instead
                   * of going outside the board.
                   */
                  whiteSpace:
                    line.type === "company"
                      ? "pre-wrap"
                      : "normal",

                  overflowWrap: "break-word",

                  maxWidth: "100%",

                  flexShrink: 1,

                  margin: 0,
                }}
              >
                {line.text}
              </DraggableLine>

              <StretchHandle
                id={line.key}
                onStretch={onLineStretch}
                stretch={stretch}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
});
