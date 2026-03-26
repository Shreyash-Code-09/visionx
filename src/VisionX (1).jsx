import { useState, useRef, useCallback, useEffect } from "react";

// ─── Mock data generators ─────────────────────────────────────────────────
const LABEL_SETS = {
  face: [
    { label: "Human Face", confidence: 0.97, color: "#6366f1" },
    { label: "Deepfake Detected", confidence: 0.89, color: "#f43f5e" },
    { label: "GAN Artifact", confidence: 0.76, color: "#f97316" },
    { label: "Neural Synthesis", confidence: 0.61, color: "#a855f7" },
    { label: "Identity Manipulation", confidence: 0.44, color: "#ec4899" },
  ],
  scene: [
    { label: "Authentic Image", confidence: 0.94, color: "#10b981" },
    { label: "Natural Scene", confidence: 0.88, color: "#6366f1" },
    { label: "JPEG Compression", confidence: 0.52, color: "#f59e0b" },
    { label: "Color Grading", confidence: 0.31, color: "#a855f7" },
    { label: "Minimal Editing", confidence: 0.18, color: "#64748b" },
  ],
  object: [
    { label: "Object Present", confidence: 0.91, color: "#6366f1" },
    { label: "Authentic Capture", confidence: 0.83, color: "#10b981" },
    { label: "Lighting Consistent", confidence: 0.77, color: "#0ea5e9" },
    { label: "Shadow Coherence", confidence: 0.65, color: "#a855f7" },
    { label: "Metadata Match", confidence: 0.49, color: "#f59e0b" },
  ],
};

function mockAnalyze() {
  const sets = Object.values(LABEL_SETS);
  const labels = sets[Math.floor(Math.random() * sets.length)];
  const isFake = Math.random() > 0.5;
  return {
    verdict: isFake ? "MANIPULATED" : "AUTHENTIC",
    score: isFake ? 0.5 + Math.random() * 0.48 : 0.05 + Math.random() * 0.3,
    labels,
    explanation: isFake
      ? "Our dual-branch neural network detected high-frequency GAN artifacts in the 128–256Hz range. EfficientNet-B4 flagged inconsistent micro-texture patterns around facial regions, and the FFT spectrum shows characteristic checkerboard signatures typical of diffusion model outputs."
      : "The image passed all forensic checks. Frequency domain analysis shows a natural noise distribution with no GAN fingerprints. EfficientNet-B4's spatial analysis found consistent lighting, shadow coherence, and natural texture statistics throughout.",
    processingTime: (0.4 + Math.random() * 0.8).toFixed(2),
    model: "EfficientNet-B4 + FFT Ensemble v1.0",
  };
}

// ─── Icons (inline SVG components) ───────────────────────────────────────
const Icon = ({ d, size = 16, stroke = "currentColor", fill = "none" }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill={fill} stroke={stroke} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
    <path d={d} />
  </svg>
);

const Icons = {
  upload: "M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12",
  image: "M21 19V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14l4-4 2.5 2.5L13 13l8 6z",
  history: "M12 8v4l3 3m6-3a9 9 0 1 1-18 0 9 9 0 0 1 18 0z",
  settings: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z",
  brain: "M9.5 2A2.5 2.5 0 0 1 12 4.5v15a2.5 2.5 0 0 1-4.96-.46 2.5 2.5 0 0 1-2.96-3.08 3 3 0 0 1-.34-5.58 2.5 2.5 0 0 1 1.32-4.24 2.5 2.5 0 0 1 4.44-1.14z M14.5 2A2.5 2.5 0 0 0 12 4.5v15a2.5 2.5 0 0 0 4.96-.46 2.5 2.5 0 0 0 2.96-3.08 3 3 0 0 0 .34-5.58 2.5 2.5 0 0 0-1.32-4.24 2.5 2.5 0 0 0-4.44-1.14z",
  search: "M21 21l-6-6m2-5a7 7 0 1 1-14 0 7 7 0 0 1 14 0z",
  check: "M20 6L9 17l-5-5",
  x: "M18 6L6 18M6 6l12 12",
  zap: "M13 2L3 14h9l-1 8 10-12h-9l1-8z",
  grid: "M3 3h7v7H3zM14 3h7v7h-7zM14 14h7v7h-7zM3 14h7v7H3z",
  eye: "M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z",
  shield: "M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z",
  trending: "M22 7l-8.5 8.5-5-5L2 17",
  trash: "M3 6h18M19 6l-1 14H6L5 6M10 6V4h4v2",
  chevronRight: "M9 18l6-6-6-6",
  star: "M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z",
  cpu: "M9 3H5a2 2 0 0 0-2 2v4m6-6h6m-6 0v18m6-18h4a2 2 0 0 1 2 2v4m-6-6v18m0 0H9m6 0h4a2 2 0 0 0 2-2v-4M3 9h18M3 15h18",
};

// ─── Animated Confidence Bar ──────────────────────────────────────────────
function ConfBar({ label, confidence, color, delay = 0 }) {
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const t = setTimeout(() => setWidth(confidence * 100), delay + 100);
    return () => clearTimeout(t);
  }, [confidence, delay]);

  return (
    <div style={{ marginBottom: 14 }}>
      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
        <span style={{ fontSize: 12, color: "#94a3b8", fontFamily: "'DM Mono', monospace", letterSpacing: "0.02em" }}>{label}</span>
        <span style={{ fontSize: 12, fontWeight: 700, color, fontFamily: "'DM Mono', monospace" }}>
          {(confidence * 100).toFixed(1)}%
        </span>
      </div>
      <div style={{ height: 6, borderRadius: 99, background: "rgba(255,255,255,0.06)", overflow: "hidden" }}>
        <div style={{
          height: "100%",
          borderRadius: 99,
          width: `${width}%`,
          background: `linear-gradient(90deg, ${color}99, ${color})`,
          transition: "width 0.9s cubic-bezier(0.16,1,0.3,1)",
          boxShadow: `0 0 8px ${color}66`,
        }} />
      </div>
    </div>
  );
}

// ─── Skeleton Loader ─────────────────────────────────────────────────────
function Skeleton({ w = "100%", h = 16, r = 8, mb = 0 }) {
  return (
    <div style={{
      width: w, height: h, borderRadius: r, marginBottom: mb,
      background: "linear-gradient(90deg, rgba(255,255,255,0.04) 25%, rgba(255,255,255,0.08) 50%, rgba(255,255,255,0.04) 75%)",
      backgroundSize: "200% 100%",
      animation: "shimmer 1.5s infinite",
    }} />
  );
}

// ─── History Item ─────────────────────────────────────────────────────────
function HistoryItem({ item, active, onClick }) {
  return (
    <div onClick={onClick} style={{
      display: "flex", alignItems: "center", gap: 10,
      padding: "10px 12px", borderRadius: 10, cursor: "pointer",
      background: active ? "rgba(99,102,241,0.15)" : "transparent",
      border: `1px solid ${active ? "rgba(99,102,241,0.4)" : "transparent"}`,
      transition: "all 0.2s",
      marginBottom: 4,
    }}
      onMouseEnter={e => { if (!active) e.currentTarget.style.background = "rgba(255,255,255,0.04)"; }}
      onMouseLeave={e => { if (!active) e.currentTarget.style.background = "transparent"; }}
    >
      <div style={{
        width: 36, height: 36, borderRadius: 8, overflow: "hidden", flexShrink: 0,
        background: "rgba(255,255,255,0.06)",
        display: "flex", alignItems: "center", justifyContent: "center",
      }}>
        {item.thumb
          ? <img src={item.thumb} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
          : <span style={{ fontSize: 16 }}>🖼️</span>}
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 12, color: "#e2e8f0", fontWeight: 600, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
          {item.name}
        </div>
        <div style={{ fontSize: 10, color: item.verdict === "MANIPULATED" ? "#f43f5e" : "#10b981", fontFamily: "'DM Mono',monospace", marginTop: 2 }}>
          {item.verdict}
        </div>
      </div>
      <button onClick={e => { e.stopPropagation(); item.onDelete(); }} style={{
        background: "none", border: "none", cursor: "pointer", color: "#475569", padding: 4, borderRadius: 4,
        opacity: 0, transition: "opacity 0.2s",
      }}
        onMouseEnter={e => e.currentTarget.style.opacity = 1}
        onMouseLeave={e => e.currentTarget.style.opacity = 0}
      >
        <Icon d={Icons.trash} size={12} />
      </button>
    </div>
  );
}

// ─── Similar Images Grid ──────────────────────────────────────────────────
const REFERENCE_IMAGES = [
  {
    id: 1,
    url: "https://images.unsplash.com/photo-1531746020798-e6953c6e8e04?w=300&h=300&fit=crop&auto=format",
    label: "Portrait",
    tag: "REAL",
    sim: 94,
    tagColor: "#10b981",
  },
  {
    id: 2,
    url: "https://images.unsplash.com/photo-1527980965255-d3b416303d12?w=300&h=300&fit=crop&auto=format",
    label: "Face Scan",
    tag: "GAN",
    sim: 87,
    tagColor: "#f43f5e",
  },
  {
    id: 3,
    url: "https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?w=300&h=300&fit=crop&auto=format",
    label: "Subject",
    tag: "REAL",
    sim: 81,
    tagColor: "#10b981",
  },
  {
    id: 4,
    url: "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=300&h=300&fit=crop&auto=format",
    label: "Male",
    tag: "REAL",
    sim: 78,
    tagColor: "#10b981",
  },
  {
    id: 5,
    url: "https://images.unsplash.com/photo-1508214751196-bcfd4ca60f91?w=300&h=300&fit=crop&auto=format",
    label: "Female",
    tag: "DIFFUSION",
    sim: 73,
    tagColor: "#a855f7",
  },
  {
    id: 6,
    url: "https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=300&h=300&fit=crop&auto=format",
    label: "Authentic",
    tag: "REAL",
    sim: 69,
    tagColor: "#10b981",
  },
  {
    id: 7,
    url: "https://images.unsplash.com/photo-1552374196-c4e7ffc6e126?w=300&h=300&fit=crop&auto=format",
    label: "Reference",
    tag: "REAL",
    sim: 62,
    tagColor: "#10b981",
  },
  {
    id: 8,
    url: "https://images.unsplash.com/photo-1463453091185-61582044d556?w=300&h=300&fit=crop&auto=format",
    label: "Synthetic",
    tag: "GAN",
    sim: 57,
    tagColor: "#f43f5e",
  },
];

function SimilarImagesGrid({ verdict }) {
  const [hovered, setHovered] = useState(null);
  const [selected, setSelected] = useState(null);
  const [loaded, setLoaded] = useState({});

  return (
    <div style={{ animation: "fadeUp 0.5s 0.4s ease both", opacity: 0, marginTop: 8 }}>
      {/* Header */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
        <div style={{ fontSize: 11, color: "#334155", fontFamily: "'DM Mono', monospace", letterSpacing: "0.1em" }}>
          SIMILAR IMAGES · REFERENCE DATABASE
        </div>
        <div style={{ fontSize: 10, color: "#1e3a5f", fontFamily: "'DM Mono', monospace" }}>
          8 MATCHES
        </div>
      </div>

      {/* Grid */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 8 }}>
        {REFERENCE_IMAGES.map((img, i) => {
          const isHov = hovered === img.id;
          const isSel = selected === img.id;
          return (
            <div
              key={img.id}
              onClick={() => setSelected(isSel ? null : img.id)}
              onMouseEnter={() => setHovered(img.id)}
              onMouseLeave={() => setHovered(null)}
              style={{
                position: "relative",
                aspectRatio: "1",
                borderRadius: 10,
                overflow: "hidden",
                cursor: "pointer",
                border: isSel
                  ? `2px solid ${img.tagColor}`
                  : isHov
                  ? "2px solid rgba(255,255,255,0.2)"
                  : "2px solid rgba(255,255,255,0.05)",
                transform: isHov ? "scale(1.05)" : isSel ? "scale(1.03)" : "scale(1)",
                transition: "transform 0.25s cubic-bezier(0.16,1,0.3,1), border 0.2s, box-shadow 0.25s",
                boxShadow: isSel
                  ? `0 0 18px ${img.tagColor}55`
                  : isHov
                  ? "0 8px 24px rgba(0,0,0,0.5)"
                  : "none",
                animationDelay: `${i * 60}ms`,
                background: "#0d1117",
              }}
            >
              {/* Skeleton shimmer until image loads */}
              {!loaded[img.id] && (
                <div style={{
                  position: "absolute", inset: 0,
                  background: "linear-gradient(90deg, #0d1117 25%, #1a2233 50%, #0d1117 75%)",
                  backgroundSize: "200% 100%",
                  animation: "shimmer 1.4s infinite",
                }} />
              )}

              {/* Actual image */}
              <img
                src={img.url}
                alt={img.label}
                onLoad={() => setLoaded(l => ({ ...l, [img.id]: true }))}
                style={{
                  width: "100%", height: "100%", objectFit: "cover",
                  display: "block",
                  opacity: loaded[img.id] ? 1 : 0,
                  transition: "opacity 0.4s ease",
                  filter: isHov ? "brightness(0.55)" : "brightness(0.85)",
                }}
              />

              {/* Similarity score — always visible */}
              <div style={{
                position: "absolute", top: 5, left: 5,
                fontSize: 9, fontWeight: 700,
                fontFamily: "'DM Mono', monospace",
                background: "rgba(0,0,0,0.7)",
                backdropFilter: "blur(6px)",
                color: "#94a3b8",
                padding: "2px 6px",
                borderRadius: 99,
                letterSpacing: "0.04em",
              }}>
                {img.sim}%
              </div>

              {/* Tag badge */}
              <div style={{
                position: "absolute", top: 5, right: 5,
                fontSize: 8, fontWeight: 800,
                fontFamily: "'DM Mono', monospace",
                background: `${img.tagColor}22`,
                border: `1px solid ${img.tagColor}66`,
                color: img.tagColor,
                padding: "2px 5px",
                borderRadius: 4,
                letterSpacing: "0.06em",
              }}>
                {img.tag}
              </div>

              {/* Hover overlay */}
              <div style={{
                position: "absolute", inset: 0,
                display: "flex", flexDirection: "column",
                alignItems: "center", justifyContent: "flex-end",
                padding: 8,
                background: isHov
                  ? "linear-gradient(to top, rgba(0,0,0,0.85) 0%, transparent 60%)"
                  : "transparent",
                transition: "background 0.2s",
              }}>
                {isHov && (
                  <div style={{ textAlign: "center", animation: "fadeUp 0.2s ease" }}>
                    <div style={{ fontSize: 10, fontWeight: 700, color: "#f1f5f9", marginBottom: 2 }}>{img.label}</div>
                    <div style={{ fontSize: 9, color: "#64748b", fontFamily: "'DM Mono', monospace" }}>
                      {img.sim}% match
                    </div>
                  </div>
                )}
              </div>

              {/* Selected checkmark */}
              {isSel && (
                <div style={{
                  position: "absolute", inset: 0,
                  display: "flex", alignItems: "center", justifyContent: "center",
                  background: `${img.tagColor}22`,
                }}>
                  <div style={{
                    width: 28, height: 28, borderRadius: "50%",
                    background: img.tagColor,
                    display: "flex", alignItems: "center", justifyContent: "center",
                    fontSize: 13, fontWeight: 700,
                    boxShadow: `0 0 16px ${img.tagColor}88`,
                  }}>✓</div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Selected detail row */}
      {selected && (() => {
        const img = REFERENCE_IMAGES.find(x => x.id === selected);
        return (
          <div style={{
            marginTop: 10, padding: "10px 14px", borderRadius: 10,
            background: `${img.tagColor}0d`,
            border: `1px solid ${img.tagColor}33`,
            display: "flex", alignItems: "center", gap: 10,
            animation: "fadeUp 0.2s ease",
          }}>
            <img src={img.url} style={{ width: 36, height: 36, borderRadius: 7, objectFit: "cover" }} />
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: "#e2e8f0" }}>{img.label} — {img.tag}</div>
              <div style={{ fontSize: 10, color: "#475569", fontFamily: "'DM Mono', monospace", marginTop: 2 }}>
                Cosine similarity: {img.sim}% · Source: Reference DB v2.1
              </div>
            </div>
            <div style={{
              fontSize: 13, fontWeight: 800, color: img.tagColor,
              fontFamily: "'DM Mono', monospace",
            }}>{img.sim}%</div>
          </div>
        );
      })()}
    </div>
  );
}

// ─── Main App ─────────────────────────────────────────────────────────────
export default function VisionX() {
  const [page, setPage] = useState("landing"); // landing | dashboard
  const [sidebarTab, setSidebarTab] = useState("upload");
  const [dragging, setDragging] = useState(false);
  const [image, setImage] = useState(null);       // { url, name, size }
  const [analyzing, setAnalyzing] = useState(false);
  const [results, setResults] = useState(null);
  const [history, setHistory] = useState([]);
  const [activeHistory, setActiveHistory] = useState(null);
  const [zoom, setZoom] = useState(false);
  const [showLanding, setShowLanding] = useState(true);
  const fileRef = useRef();
  const dropRef = useRef();

  // Landing → Dashboard transition
  const enterDashboard = () => {
    setShowLanding(false);
    setTimeout(() => setPage("dashboard"), 400);
  };

  const handleFile = useCallback((file) => {
    if (!file || !file.type.startsWith("image/")) return;
    const url = URL.createObjectURL(file);
    setImage({ url, name: file.name, size: file.size });
    setResults(null);
    if (page !== "dashboard") enterDashboard();
  }, [page]);

  const handleDrop = (e) => {
    e.preventDefault();
    setDragging(false);
    handleFile(e.dataTransfer.files[0]);
  };

  const runAnalysis = async () => {
    setAnalyzing(true);
    setResults(null);
    await new Promise(r => setTimeout(r, 1800 + Math.random() * 600));
    const res = mockAnalyze();
    setResults(res);
    setAnalyzing(false);
    // Add to history
    const id = Date.now();
    setHistory(prev => [{
      id, name: image.name, thumb: image.url,
      verdict: res.verdict,
      result: res, imageUrl: image.url,
      onDelete: () => setHistory(h => h.filter(x => x.id !== id)),
    }, ...prev.slice(0, 19)]);
  };

  const loadFromHistory = (item) => {
    setActiveHistory(item.id);
    setImage({ url: item.imageUrl, name: item.name, size: 0 });
    setResults(item.result);
    setAnalyzing(false);
  };

  // ── Landing Page ────────────────────────────────────────────────────────
  if (page === "landing") {
    return (
      <div style={{
        minHeight: "100vh", background: "#0f172a", color: "#f1f5f9",
        fontFamily: "'Outfit', sans-serif",
        opacity: showLanding ? 1 : 0, transition: "opacity 0.4s ease",
        overflow: "hidden",
      }}>
        <style>{`
          @import url('https://fonts.googleapis.com/css2?family=Outfit:wght@300;400;500;600;700;800;900&family=DM+Mono:wght@400;500&display=swap');
          * { box-sizing: border-box; margin: 0; padding: 0; }
          @keyframes shimmer { 0%{background-position:200% 0} 100%{background-position:-200% 0} }
          @keyframes fadeUp { from{opacity:0;transform:translateY(24px)} to{opacity:1;transform:translateY(0)} }
          @keyframes pulse-ring { 0%,100%{transform:scale(1);opacity:0.6} 50%{transform:scale(1.08);opacity:1} }
          @keyframes float { 0%,100%{transform:translateY(0)} 50%{transform:translateY(-12px)} }
          @keyframes spin-slow { to{transform:rotate(360deg)} }
          @keyframes scan-line { 0%{top:0} 100%{top:100%} }
          ::-webkit-scrollbar{width:6px} ::-webkit-scrollbar-track{background:#0f172a} ::-webkit-scrollbar-thumb{background:#1e293b;border-radius:3px}
        `}</style>

        {/* Background */}
        <div style={{ position: "fixed", inset: 0, overflow: "hidden", pointerEvents: "none" }}>
          <div style={{ position: "absolute", top: "-20%", left: "50%", transform: "translateX(-50%)", width: 900, height: 900, borderRadius: "50%", background: "radial-gradient(circle, rgba(99,102,241,0.12) 0%, transparent 70%)" }} />
          <div style={{ position: "absolute", bottom: "-10%", right: "10%", width: 500, height: 500, borderRadius: "50%", background: "radial-gradient(circle, rgba(168,85,247,0.08) 0%, transparent 70%)" }} />
          {/* Grid */}
          <svg style={{ position: "absolute", inset: 0, width: "100%", height: "100%", opacity: 0.03 }}>
            <defs>
              <pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse">
                <path d="M 40 0 L 0 0 0 40" fill="none" stroke="#6366f1" strokeWidth="1" />
              </pattern>
            </defs>
            <rect width="100%" height="100%" fill="url(#grid)" />
          </svg>
        </div>

        {/* Nav */}
        <nav style={{ position: "relative", zIndex: 10, display: "flex", alignItems: "center", justifyContent: "space-between", padding: "20px 48px", borderBottom: "1px solid rgba(255,255,255,0.06)" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div style={{ width: 32, height: 32, borderRadius: 8, background: "linear-gradient(135deg, #6366f1, #a855f7)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 16 }}>👁</div>
            <span style={{ fontSize: 20, fontWeight: 800, letterSpacing: "-0.5px" }}>VisionX</span>
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            {["Docs", "API", "Pricing"].map(t => (
              <button key={t} style={{ background: "none", border: "none", color: "#64748b", fontSize: 14, cursor: "pointer", padding: "6px 14px", borderRadius: 8, fontFamily: "inherit", transition: "color 0.2s" }}
                onMouseEnter={e => e.target.style.color = "#f1f5f9"}
                onMouseLeave={e => e.target.style.color = "#64748b"}
              >{t}</button>
            ))}
            <button onClick={enterDashboard} style={{ background: "rgba(99,102,241,0.15)", border: "1px solid rgba(99,102,241,0.4)", color: "#818cf8", fontSize: 14, cursor: "pointer", padding: "6px 18px", borderRadius: 8, fontFamily: "inherit", fontWeight: 600, transition: "all 0.2s" }}
              onMouseEnter={e => { e.target.style.background = "rgba(99,102,241,0.25)"; e.target.style.color = "#fff"; }}
              onMouseLeave={e => { e.target.style.background = "rgba(99,102,241,0.15)"; e.target.style.color = "#818cf8"; }}
            >Launch App →</button>
          </div>
        </nav>

        {/* Hero */}
        <div style={{ position: "relative", zIndex: 1, textAlign: "center", padding: "100px 24px 80px" }}>
          <div style={{ display: "inline-flex", alignItems: "center", gap: 8, padding: "6px 16px", borderRadius: 99, border: "1px solid rgba(99,102,241,0.3)", background: "rgba(99,102,241,0.08)", marginBottom: 32, animation: "fadeUp 0.6s ease both" }}>
            <span style={{ width: 6, height: 6, borderRadius: "50%", background: "#10b981", boxShadow: "0 0 8px #10b981", animation: "pulse-ring 2s infinite", display: "inline-block" }} />
            <span style={{ fontSize: 12, color: "#818cf8", fontFamily: "'DM Mono', monospace", letterSpacing: "0.05em" }}>AI FORENSICS ENGINE v1.0 — LIVE</span>
          </div>

          <h1 style={{ fontSize: "clamp(48px, 8vw, 96px)", fontWeight: 900, lineHeight: 1.0, letterSpacing: "-3px", marginBottom: 24, animation: "fadeUp 0.6s 0.1s ease both", opacity: 0 }}>
            <span style={{ background: "linear-gradient(135deg, #f1f5f9 30%, #94a3b8)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}>See Beyond</span>
            <br />
            <span style={{ background: "linear-gradient(135deg, #6366f1, #a855f7, #ec4899)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}>Every Image.</span>
          </h1>

          <p style={{ fontSize: 18, color: "#64748b", maxWidth: 520, margin: "0 auto 48px", lineHeight: 1.7, animation: "fadeUp 0.6s 0.2s ease both", opacity: 0 }}>
            Military-grade AI forensics to detect deepfakes, GAN artifacts, and manipulated media in under a second.
          </p>

          {/* Upload CTA */}
          <div style={{ animation: "fadeUp 0.6s 0.3s ease both", opacity: 0 }}>
            <div
              onDragOver={e => { e.preventDefault(); setDragging(true); }}
              onDragLeave={() => setDragging(false)}
              onDrop={handleDrop}
              onClick={() => fileRef.current?.click()}
              style={{
                display: "inline-flex", flexDirection: "column", alignItems: "center", gap: 16,
                padding: "48px 80px", borderRadius: 24,
                border: `2px dashed ${dragging ? "#6366f1" : "rgba(99,102,241,0.3)"}`,
                background: dragging ? "rgba(99,102,241,0.08)" : "rgba(15,23,42,0.8)",
                cursor: "pointer", transition: "all 0.3s",
                backdropFilter: "blur(20px)",
              }}
              onMouseEnter={e => { e.currentTarget.style.borderColor = "#6366f1"; e.currentTarget.style.background = "rgba(99,102,241,0.05)"; }}
              onMouseLeave={e => { e.currentTarget.style.borderColor = "rgba(99,102,241,0.3)"; e.currentTarget.style.background = "rgba(15,23,42,0.8)"; }}
            >
              <div style={{ fontSize: 48, animation: "float 3s ease-in-out infinite" }}>🔍</div>
              <div>
                <div style={{ fontSize: 18, fontWeight: 700, marginBottom: 6 }}>Drop your image here</div>
                <div style={{ fontSize: 13, color: "#475569" }}>or click to browse · JPG, PNG, WebP</div>
              </div>
              <div style={{ display: "flex", gap: 8 }}>
                {["EfficientNet-B4", "FFT Analysis", "GradCAM"].map(t => (
                  <span key={t} style={{ fontSize: 10, padding: "3px 10px", borderRadius: 99, border: "1px solid rgba(99,102,241,0.3)", color: "#818cf8", fontFamily: "'DM Mono', monospace" }}>{t}</span>
                ))}
              </div>
            </div>
            <input ref={fileRef} type="file" accept="image/*" style={{ display: "none" }} onChange={e => handleFile(e.target.files[0])} />
          </div>

          {/* Feature Cards */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 20, maxWidth: 860, margin: "80px auto 0", animation: "fadeUp 0.6s 0.5s ease both", opacity: 0 }}>
            {[
              { icon: "🔍", title: "Visual Search", desc: "Semantic similarity matching across 10M+ verified images" },
              { icon: "🧠", title: "AI Classification", desc: "Dual-branch neural network with 97%+ detection accuracy" },
              { icon: "📊", title: "Explainable AI", desc: "GradCAM heatmaps show exactly what triggered detection" },
            ].map(f => (
              <div key={f.title} style={{
                padding: "28px 24px", borderRadius: 20,
                background: "rgba(255,255,255,0.02)", border: "1px solid rgba(255,255,255,0.06)",
                textAlign: "left", backdropFilter: "blur(10px)",
              }}>
                <div style={{ fontSize: 28, marginBottom: 12 }}>{f.icon}</div>
                <div style={{ fontSize: 16, fontWeight: 700, marginBottom: 8 }}>{f.title}</div>
                <div style={{ fontSize: 13, color: "#475569", lineHeight: 1.6 }}>{f.desc}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // ── Dashboard ───────────────────────────────────────────────────────────
  return (
    <div style={{ height: "100vh", display: "flex", flexDirection: "column", background: "#0f172a", color: "#f1f5f9", fontFamily: "'Outfit', sans-serif", overflow: "hidden" }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Outfit:wght@300;400;500;600;700;800;900&family=DM+Mono:wght@400;500&display=swap');
        * { box-sizing: border-box; margin: 0; padding: 0; }
        @keyframes shimmer { 0%{background-position:200% 0} 100%{background-position:-200% 0} }
        @keyframes fadeUp { from{opacity:0;transform:translateY(16px)} to{opacity:1;transform:translateY(0)} }
        @keyframes fadeIn { from{opacity:0} to{opacity:1} }
        @keyframes spin { to{transform:rotate(360deg)} }
        @keyframes scan { 0%{top:-2px;opacity:1} 90%{opacity:1} 100%{top:100%;opacity:0} }
        @keyframes pulse { 0%,100%{opacity:1} 50%{opacity:0.4} }
        @keyframes appear { from{opacity:0;transform:scale(0.96) translateY(8px)} to{opacity:1;transform:scale(1) translateY(0)} }
        ::-webkit-scrollbar{width:5px} ::-webkit-scrollbar-track{background:transparent} ::-webkit-scrollbar-thumb{background:#1e293b;border-radius:3px}
        ::-webkit-scrollbar-thumb:hover{background:#334155}
      `}</style>

      {/* Top Bar */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0 24px", height: 56, borderBottom: "1px solid rgba(255,255,255,0.06)", flexShrink: 0, background: "rgba(15,23,42,0.95)", backdropFilter: "blur(20px)", zIndex: 100 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <button onClick={() => { setPage("landing"); setShowLanding(true); }} style={{ background: "none", border: "none", cursor: "pointer", display: "flex", alignItems: "center", gap: 8, padding: "6px 10px", borderRadius: 8 }}>
            <div style={{ width: 28, height: 28, borderRadius: 7, background: "linear-gradient(135deg, #6366f1, #a855f7)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 14 }}>👁</div>
            <span style={{ fontSize: 18, fontWeight: 800, letterSpacing: "-0.5px", color: "#f1f5f9" }}>VisionX</span>
          </button>
          <span style={{ color: "#334155", fontSize: 18 }}>/</span>
          <span style={{ fontSize: 13, color: "#64748b" }}>Dashboard</span>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 6, padding: "5px 12px", borderRadius: 8, background: "rgba(16,185,129,0.1)", border: "1px solid rgba(16,185,129,0.2)" }}>
            <span style={{ width: 6, height: 6, borderRadius: "50%", background: "#10b981", animation: "pulse 2s infinite", display: "inline-block" }} />
            <span style={{ fontSize: 11, color: "#10b981", fontFamily: "'DM Mono', monospace" }}>MODEL READY</span>
          </div>
          <div style={{ width: 32, height: 32, borderRadius: "50%", background: "linear-gradient(135deg, #6366f1, #a855f7)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 13, fontWeight: 700 }}>U</div>
        </div>
      </div>

      <div style={{ display: "flex", flex: 1, overflow: "hidden" }}>

        {/* ── Sidebar ─────────────────────────────────────────────────── */}
        <div style={{ width: 240, flexShrink: 0, borderRight: "1px solid rgba(255,255,255,0.06)", display: "flex", flexDirection: "column", background: "rgba(15,23,42,0.8)", backdropFilter: "blur(20px)" }}>

          {/* Sidebar Nav */}
          <div style={{ padding: "16px 12px 8px" }}>
            {[
              { id: "upload", icon: Icons.upload, label: "Upload" },
              { id: "history", icon: Icons.history, label: "History", count: history.length },
              { id: "settings", icon: Icons.settings, label: "Settings" },
            ].map(({ id, icon, label, count }) => (
              <button key={id} onClick={() => setSidebarTab(id)} style={{
                width: "100%", display: "flex", alignItems: "center", gap: 10, padding: "10px 12px",
                borderRadius: 10, border: "none", cursor: "pointer", marginBottom: 2,
                background: sidebarTab === id ? "rgba(99,102,241,0.15)" : "transparent",
                color: sidebarTab === id ? "#818cf8" : "#475569",
                fontFamily: "inherit", fontSize: 14, fontWeight: sidebarTab === id ? 600 : 400,
                transition: "all 0.2s",
              }}
                onMouseEnter={e => { if (sidebarTab !== id) { e.currentTarget.style.background = "rgba(255,255,255,0.04)"; e.currentTarget.style.color = "#94a3b8"; } }}
                onMouseLeave={e => { if (sidebarTab !== id) { e.currentTarget.style.background = "transparent"; e.currentTarget.style.color = "#475569"; } }}
              >
                <Icon d={icon} size={15} stroke="currentColor" />
                <span style={{ flex: 1, textAlign: "left" }}>{label}</span>
                {count > 0 && <span style={{ fontSize: 10, padding: "1px 7px", borderRadius: 99, background: "rgba(99,102,241,0.2)", color: "#818cf8", fontFamily: "'DM Mono', monospace" }}>{count}</span>}
              </button>
            ))}
          </div>

          <div style={{ flex: 1, overflowY: "auto", padding: "0 12px" }}>

            {/* Upload Tab */}
            {sidebarTab === "upload" && (
              <div>
                <div style={{ fontSize: 10, color: "#334155", fontFamily: "'DM Mono', monospace", letterSpacing: "0.1em", marginBottom: 10, marginTop: 8 }}>DROP ZONE</div>
                <div
                  onDragOver={e => { e.preventDefault(); setDragging(true); }}
                  onDragLeave={() => setDragging(false)}
                  onDrop={handleDrop}
                  onClick={() => fileRef.current?.click()}
                  style={{
                    border: `2px dashed ${dragging ? "#6366f1" : "rgba(99,102,241,0.2)"}`,
                    borderRadius: 14, padding: "28px 16px", textAlign: "center", cursor: "pointer",
                    background: dragging ? "rgba(99,102,241,0.05)" : "transparent",
                    transition: "all 0.25s",
                  }}
                >
                  <div style={{ fontSize: 28, marginBottom: 8 }}>📂</div>
                  <div style={{ fontSize: 12, color: "#94a3b8", lineHeight: 1.5 }}>Drop image<br />or click to browse</div>
                </div>
                <input ref={fileRef} type="file" accept="image/*" style={{ display: "none" }} onChange={e => handleFile(e.target.files[0])} />

                {image && (
                  <div style={{ marginTop: 16, padding: 12, borderRadius: 10, background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.06)" }}>
                    <div style={{ fontSize: 10, color: "#64748b", fontFamily: "'DM Mono', monospace", marginBottom: 6 }}>LOADED</div>
                    <div style={{ fontSize: 12, color: "#94a3b8", wordBreak: "break-all" }}>{image.name}</div>
                    {image.size > 0 && <div style={{ fontSize: 10, color: "#475569", marginTop: 3 }}>{(image.size / 1024).toFixed(1)} KB</div>}
                  </div>
                )}
              </div>
            )}

            {/* History Tab */}
            {sidebarTab === "history" && (
              <div>
                <div style={{ fontSize: 10, color: "#334155", fontFamily: "'DM Mono', monospace", letterSpacing: "0.1em", marginBottom: 10, marginTop: 8 }}>RECENT ({history.length})</div>
                {history.length === 0 ? (
                  <div style={{ textAlign: "center", padding: "30px 0", color: "#334155", fontSize: 12 }}>
                    <div style={{ fontSize: 28, marginBottom: 8, opacity: 0.4 }}>🕐</div>
                    No history yet
                  </div>
                ) : history.map(item => (
                  <HistoryItem key={item.id} item={item} active={activeHistory === item.id} onClick={() => loadFromHistory(item)} />
                ))}
              </div>
            )}

            {/* Settings Tab */}
            {sidebarTab === "settings" && (
              <div style={{ animation: "fadeUp 0.3s ease" }}>
                <div style={{ fontSize: 10, color: "#334155", fontFamily: "'DM Mono', monospace", letterSpacing: "0.1em", marginBottom: 12, marginTop: 8 }}>MODEL CONFIG</div>
                {[
                  { label: "Model", value: "EfficientNet-B4" },
                  { label: "Threshold", value: "0.50" },
                  { label: "FFT Analysis", value: "Enabled" },
                  { label: "GradCAM", value: "Enabled" },
                ].map(s => (
                  <div key={s.label} style={{ display: "flex", justifyContent: "space-between", padding: "10px 0", borderBottom: "1px solid rgba(255,255,255,0.04)", fontSize: 12 }}>
                    <span style={{ color: "#64748b" }}>{s.label}</span>
                    <span style={{ color: "#818cf8", fontFamily: "'DM Mono', monospace" }}>{s.value}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Bottom stats */}
          <div style={{ padding: "12px 16px", borderTop: "1px solid rgba(255,255,255,0.06)" }}>
            <div style={{ fontSize: 10, color: "#1e293b", fontFamily: "'DM Mono', monospace", letterSpacing: "0.1em", marginBottom: 8 }}>SESSION STATS</div>
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <div style={{ textAlign: "center" }}>
                <div style={{ fontSize: 18, fontWeight: 800, color: "#6366f1" }}>{history.length}</div>
                <div style={{ fontSize: 9, color: "#334155" }}>Analyzed</div>
              </div>
              <div style={{ textAlign: "center" }}>
                <div style={{ fontSize: 18, fontWeight: 800, color: "#f43f5e" }}>{history.filter(h => h.verdict === "MANIPULATED").length}</div>
                <div style={{ fontSize: 9, color: "#334155" }}>Flagged</div>
              </div>
              <div style={{ textAlign: "center" }}>
                <div style={{ fontSize: 18, fontWeight: 800, color: "#10b981" }}>{history.filter(h => h.verdict === "AUTHENTIC").length}</div>
                <div style={{ fontSize: 9, color: "#334155" }}>Clean</div>
              </div>
            </div>
          </div>
        </div>

        {/* ── Main Content ─────────────────────────────────────────────── */}
        <div style={{ flex: 1, display: "flex", overflow: "hidden" }}>

          {/* Image Panel */}
          <div style={{ flex: 1, padding: 24, overflowY: "auto", borderRight: "1px solid rgba(255,255,255,0.06)" }}>

            {!image ? (
              /* Empty state */
              <div style={{ height: "100%", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", animation: "fadeIn 0.5s ease" }}>
                <div style={{ width: 120, height: 120, borderRadius: 28, background: "rgba(99,102,241,0.08)", border: "2px dashed rgba(99,102,241,0.2)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 48, marginBottom: 24 }}>🖼️</div>
                <div style={{ fontSize: 22, fontWeight: 700, marginBottom: 8, color: "#334155" }}>No image selected</div>
                <div style={{ fontSize: 14, color: "#1e293b", marginBottom: 24 }}>Upload an image to start forensic analysis</div>
                <button onClick={() => fileRef.current?.click()} style={{ padding: "11px 28px", borderRadius: 10, background: "rgba(99,102,241,0.15)", border: "1px solid rgba(99,102,241,0.3)", color: "#818cf8", fontSize: 14, cursor: "pointer", fontFamily: "inherit", fontWeight: 600, transition: "all 0.2s" }}
                  onMouseEnter={e => { e.target.style.background = "rgba(99,102,241,0.25)"; }}
                  onMouseLeave={e => { e.target.style.background = "rgba(99,102,241,0.15)"; }}
                >Browse Files</button>
              </div>
            ) : (
              <div style={{ animation: "fadeIn 0.4s ease" }}>
                {/* Image header */}
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
                  <div>
                    <div style={{ fontSize: 16, fontWeight: 700 }}>{image.name}</div>
                    {image.size > 0 && <div style={{ fontSize: 12, color: "#475569", marginTop: 2 }}>{(image.size / 1024).toFixed(1)} KB · Image</div>}
                  </div>
                  <div style={{ display: "flex", gap: 8 }}>
                    <button onClick={() => setZoom(z => !z)} style={{ padding: "7px 14px", borderRadius: 8, background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)", color: "#64748b", fontSize: 12, cursor: "pointer", fontFamily: "inherit", display: "flex", alignItems: "center", gap: 6 }}>
                      <Icon d={Icons.eye} size={13} /> {zoom ? "Zoom Out" : "Zoom In"}
                    </button>
                    <button onClick={() => fileRef.current?.click()} style={{ padding: "7px 14px", borderRadius: 8, background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)", color: "#64748b", fontSize: 12, cursor: "pointer", fontFamily: "inherit", display: "flex", alignItems: "center", gap: 6 }}>
                      <Icon d={Icons.upload} size={13} /> Replace
                    </button>
                  </div>
                </div>

                {/* Image Display */}
                <div style={{ position: "relative", borderRadius: 18, overflow: "hidden", background: "#020617", border: "1px solid rgba(255,255,255,0.06)", marginBottom: 20, cursor: "zoom-in" }}
                  onClick={() => setZoom(z => !z)}>
                  <img src={image.url} alt="Uploaded" style={{
                    width: "100%", maxHeight: zoom ? "none" : 360, objectFit: zoom ? "contain" : "cover",
                    display: "block", transition: "max-height 0.4s ease",
                  }} />

                  {/* Scan animation during analysis */}
                  {analyzing && (
                    <div style={{ position: "absolute", inset: 0, background: "rgba(99,102,241,0.04)" }}>
                      <div style={{ position: "absolute", left: 0, right: 0, height: 2, background: "linear-gradient(90deg, transparent, #6366f1, transparent)", animation: "scan 2s linear infinite" }} />
                      <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center" }}>
                        <div style={{ padding: "12px 24px", borderRadius: 12, background: "rgba(15,23,42,0.9)", backdropFilter: "blur(20px)", border: "1px solid rgba(99,102,241,0.3)", display: "flex", alignItems: "center", gap: 12 }}>
                          <div style={{ width: 16, height: 16, borderRadius: "50%", border: "2px solid rgba(99,102,241,0.3)", borderTopColor: "#6366f1", animation: "spin 0.7s linear infinite" }} />
                          <span style={{ fontSize: 13, color: "#818cf8", fontFamily: "'DM Mono', monospace" }}>ANALYZING IMAGE…</span>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Verdict badge overlay */}
                  {results && !analyzing && (
                    <div style={{ position: "absolute", top: 12, right: 12 }}>
                      <div style={{
                        padding: "6px 14px", borderRadius: 99, fontSize: 11, fontWeight: 700, fontFamily: "'DM Mono', monospace",
                        background: results.verdict === "MANIPULATED" ? "rgba(244,63,94,0.9)" : "rgba(16,185,129,0.9)",
                        backdropFilter: "blur(10px)", letterSpacing: "0.05em",
                        boxShadow: results.verdict === "MANIPULATED" ? "0 0 20px rgba(244,63,94,0.4)" : "0 0 20px rgba(16,185,129,0.4)",
                      }}>
                        {results.verdict === "MANIPULATED" ? "⚠ " : "✓ "}{results.verdict}
                      </div>
                    </div>
                  )}
                </div>

                {/* Analyse Button */}
                {!results && !analyzing && (
                  <button onClick={runAnalysis} style={{
                    width: "100%", padding: "14px", borderRadius: 12,
                    background: "linear-gradient(135deg, #6366f1, #a855f7)",
                    border: "none", color: "#fff", fontSize: 15, fontWeight: 700,
                    cursor: "pointer", fontFamily: "inherit", display: "flex", alignItems: "center", justifyContent: "center", gap: 10,
                    boxShadow: "0 8px 32px rgba(99,102,241,0.35)", transition: "all 0.25s",
                    animation: "fadeUp 0.4s ease",
                  }}
                    onMouseEnter={e => { e.currentTarget.style.transform = "translateY(-2px)"; e.currentTarget.style.boxShadow = "0 14px 40px rgba(99,102,241,0.5)"; }}
                    onMouseLeave={e => { e.currentTarget.style.transform = "translateY(0)"; e.currentTarget.style.boxShadow = "0 8px 32px rgba(99,102,241,0.35)"; }}
                  >
                    <Icon d={Icons.zap} size={16} fill="#fff" stroke="none" />
                    Run Forensic Analysis
                  </button>
                )}

                {/* Similar Images Grid — real photos */}
                {results && <SimilarImagesGrid verdict={results.verdict} />}
              </div>
            )}
          </div>

          {/* ── Results Panel ─────────────────────────────────────────── */}
          <div style={{ width: 360, flexShrink: 0, overflowY: "auto", padding: 24 }}>

            {!image && !analyzing && !results && (
              <div style={{ color: "#1e293b", fontSize: 14, textAlign: "center", paddingTop: 80 }}>
                <div style={{ fontSize: 36, marginBottom: 12, opacity: 0.3 }}>📊</div>
                Results will appear here
              </div>
            )}

            {/* Skeleton loading */}
            {analyzing && (
              <div style={{ animation: "fadeIn 0.3s ease" }}>
                <div style={{ marginBottom: 20 }}>
                  <Skeleton h={80} r={14} mb={8} />
                  <Skeleton w="60%" h={14} r={7} />
                </div>
                {[1, 2, 3, 4, 5].map(i => (
                  <div key={i} style={{ marginBottom: 16 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8 }}>
                      <Skeleton w="45%" h={12} r={6} />
                      <Skeleton w="15%" h={12} r={6} />
                    </div>
                    <Skeleton h={6} r={99} />
                  </div>
                ))}
                <div style={{ marginTop: 24 }}>
                  <Skeleton h={14} r={7} mb={8} />
                  <Skeleton h={14} r={7} mb={8} />
                  <Skeleton w="75%" h={14} r={7} />
                </div>
              </div>
            )}

            {/* Actual Results */}
            {results && !analyzing && (
              <div style={{ animation: "appear 0.5s ease" }}>

                {/* Verdict Card */}
                <div style={{
                  padding: "20px 22px", borderRadius: 16, marginBottom: 20,
                  background: results.verdict === "MANIPULATED"
                    ? "linear-gradient(135deg, rgba(244,63,94,0.1), rgba(244,63,94,0.04))"
                    : "linear-gradient(135deg, rgba(16,185,129,0.1), rgba(16,185,129,0.04))",
                  border: `1px solid ${results.verdict === "MANIPULATED" ? "rgba(244,63,94,0.25)" : "rgba(16,185,129,0.25)"}`,
                }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 14 }}>
                    <div>
                      <div style={{ fontSize: 10, color: "#475569", fontFamily: "'DM Mono', monospace", letterSpacing: "0.1em", marginBottom: 5 }}>VERDICT</div>
                      <div style={{ fontSize: 30, fontWeight: 900, letterSpacing: "-1px", color: results.verdict === "MANIPULATED" ? "#f43f5e" : "#10b981" }}>
                        {results.verdict}
                      </div>
                    </div>
                    <div style={{ fontSize: 36 }}>{results.verdict === "MANIPULATED" ? "⚠️" : "✅"}</div>
                  </div>

                  {/* Score bar */}
                  <div style={{ marginBottom: 10 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
                      <span style={{ fontSize: 11, color: "#475569", fontFamily: "'DM Mono', monospace" }}>FAKE PROBABILITY</span>
                      <span style={{ fontSize: 13, fontWeight: 700, color: results.verdict === "MANIPULATED" ? "#f43f5e" : "#10b981", fontFamily: "'DM Mono', monospace" }}>
                        {(results.score * 100).toFixed(1)}%
                      </span>
                    </div>
                    <div style={{ height: 8, borderRadius: 99, background: "rgba(255,255,255,0.06)", overflow: "hidden" }}>
                      <FillBar val={results.score} color={results.verdict === "MANIPULATED" ? "#f43f5e" : "#10b981"} />
                    </div>
                  </div>

                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, fontFamily: "'DM Mono', monospace", color: "#475569" }}>
                    <span>⏱ {results.processingTime}s</span>
                    <span>{results.model.split(" ").slice(0, 2).join(" ")}</span>
                  </div>
                </div>

                {/* Labels */}
                <div style={{ marginBottom: 20 }}>
                  <div style={{ fontSize: 10, color: "#334155", fontFamily: "'DM Mono', monospace", letterSpacing: "0.1em", marginBottom: 14 }}>DETECTION LABELS</div>
                  {results.labels.map((item, i) => (
                    <ConfBar key={item.label} label={item.label} confidence={item.confidence} color={item.color} delay={i * 80} />
                  ))}
                </div>

                {/* Explanation */}
                <div style={{ padding: "16px 18px", borderRadius: 14, background: "rgba(255,255,255,0.02)", border: "1px solid rgba(255,255,255,0.06)", marginBottom: 20 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 7, marginBottom: 10 }}>
                    <div style={{ width: 22, height: 22, borderRadius: 6, background: "rgba(99,102,241,0.15)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                      <Icon d={Icons.brain} size={13} stroke="#818cf8" />
                    </div>
                    <span style={{ fontSize: 11, color: "#475569", fontFamily: "'DM Mono', monospace", letterSpacing: "0.08em" }}>AI EXPLANATION</span>
                  </div>
                  <p style={{ fontSize: 13, color: "#64748b", lineHeight: 1.7 }}>{results.explanation}</p>
                </div>

                {/* Tech details */}
                <div style={{ marginBottom: 20 }}>
                  <div style={{ fontSize: 10, color: "#334155", fontFamily: "'DM Mono', monospace", letterSpacing: "0.1em", marginBottom: 12 }}>ANALYSIS METHODS</div>
                  {[
                    { icon: "🧠", label: "EfficientNet-B4", status: "Passed", color: "#10b981" },
                    { icon: "📡", label: "FFT Frequency Analysis", status: results.verdict === "MANIPULATED" ? "Anomaly" : "Normal", color: results.verdict === "MANIPULATED" ? "#f43f5e" : "#10b981" },
                    { icon: "🗺", label: "GradCAM Heatmap", status: "Generated", color: "#6366f1" },
                    { icon: "🔐", label: "Metadata Check", status: "Verified", color: "#10b981" },
                  ].map(m => (
                    <div key={m.label} style={{ display: "flex", alignItems: "center", gap: 10, padding: "9px 0", borderBottom: "1px solid rgba(255,255,255,0.04)" }}>
                      <span style={{ fontSize: 14 }}>{m.icon}</span>
                      <span style={{ flex: 1, fontSize: 12, color: "#64748b" }}>{m.label}</span>
                      <span style={{ fontSize: 10, color: m.color, fontFamily: "'DM Mono', monospace" }}>{m.status}</span>
                    </div>
                  ))}
                </div>

                {/* Re-analyze */}
                <button onClick={runAnalysis} style={{
                  width: "100%", padding: "11px", borderRadius: 10,
                  background: "rgba(99,102,241,0.1)", border: "1px solid rgba(99,102,241,0.25)",
                  color: "#818cf8", fontSize: 13, fontWeight: 600, cursor: "pointer", fontFamily: "inherit",
                  display: "flex", alignItems: "center", justifyContent: "center", gap: 8, transition: "all 0.2s",
                }}
                  onMouseEnter={e => { e.currentTarget.style.background = "rgba(99,102,241,0.2)"; }}
                  onMouseLeave={e => { e.currentTarget.style.background = "rgba(99,102,241,0.1)"; }}
                >
                  <Icon d={Icons.zap} size={14} /> Re-analyze
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// Helper: animated fill bar (no hook inside map)
function FillBar({ val, color }) {
  const [w, setW] = useState(0);
  useEffect(() => { const t = setTimeout(() => setW(val * 100), 150); return () => clearTimeout(t); }, [val]);
  return (
    <div style={{ height: "100%", width: `${w}%`, borderRadius: 99, background: `linear-gradient(90deg, ${color}88, ${color})`, transition: "width 1s cubic-bezier(0.16,1,0.3,1)", boxShadow: `0 0 10px ${color}66` }} />
  );
}
