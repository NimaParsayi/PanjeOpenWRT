import { useMemo, useRef, useState } from "react";
import {
  Button,
  Glass,
  Input,
  SearchField,
  SegmentedControl,
  Sheet,
  Switch,
} from "glisse";
import {
  Ban,
  Check,
  ChevronDown,
  Gamepad2,
  Globe,
  GripVertical,
  MessageCircle,
  Plus,
  ShieldAlert,
  ShieldBan,
  Sparkles,
  Trash2,
  Tv,
  X,
  Zap,
} from "lucide-react";
import type { I18nKey } from "../i18n";
import type { Data, Rule } from "../types";
import { GlassSelect, orderForDir } from "./GlassSelect";

type MatchKind = "domain" | "full" | "keyword" | "ip" | "port";

/** Cleans user-pasted URLs like "https://www.netflix.com/browse?a=1" into "netflix.com". */
function cleanHost(raw: string): string {
  const s = raw.trim();
  if (!s) return "";
  try {
    const withProto = /^https?:\/\//i.test(s) ? s : "https://" + s;
    const u = new URL(withProto);
    const host = u.hostname.replace(/^www\./i, "").toLowerCase();
    if (host && host.includes(".")) return host;
  } catch {
    // fall through
  }
  return s.replace(/^www\./i, "");
}

function formatEntry(raw: string, kind: MatchKind): string {
  const s = raw.trim();
  if (!s) return "";
  // Respect explicit xray prefixes if the user typed them manually
  if (/^(geosite|geoip|ext|ext-ip|domain|full|keyword|regexp|port):/i.test(s)) {
    return s;
  }
  // Auto-detect IP / CIDR regardless of selected tab
  if (/^\d{1,3}(\.\d{1,3}){3}(\/\d{1,2})?$/.test(s)) {
    return s;
  }
  switch (kind) {
    case "domain": {
      const h = cleanHost(s);
      return h ? `domain:${h}` : "";
    }
    case "full": {
      const h = cleanHost(s);
      return h ? `full:${h}` : "";
    }
    case "keyword":
      return `keyword:${s.toLowerCase()}`;
    case "ip":
      return s;
    case "port": {
      const cleaned = s.replace(/^port:/i, "").replace(/\s+/g, "");
      return cleaned ? `port:${cleaned}` : "";
    }
  }
}

const POPULAR_APPS = [
  { label: "YouTube", value: "ext:dlc.dat:youtube" },
  { label: "Instagram", value: "ext:dlc.dat:instagram" },
  { label: "Telegram", value: "ext:dlc.dat:telegram" },
  { label: "WhatsApp", value: "ext:dlc.dat:whatsapp" },
  { label: "Netflix", value: "ext:dlc.dat:netflix" },
  { label: "Spotify", value: "ext:dlc.dat:spotify" },
  { label: "ChatGPT", value: "ext:dlc.dat:openai" },
  { label: "Steam", value: "ext:dlc.dat:steam" },
];

interface RulesViewProps {
  data: Data;
  isRtl: boolean;
  t: (k: I18nKey) => string;
  onQuickAdd: (match: string, target: string, name?: string) => Promise<boolean>;
  onSaveRules: (rules: Rule[]) => Promise<void>;
  onSetDefault: (target: string) => Promise<void>;
  onDragStateChange: (dragging: boolean) => void;
}

export function RulesView({
  data,
  isRtl,
  t,
  onQuickAdd,
  onSaveRules,
  onSetDefault,
  onDragStateChange,
}: RulesViewProps) {
  const [addingPreset, setAddingPreset] = useState<string | null>(null);

  // Guided Add Rule Sheet state
  const [addOpen, setAddOpen] = useState(false);
  const [matchKind, setMatchKind] = useState<MatchKind>("domain");
  const [siteInput, setSiteInput] = useState("");
  const [chips, setChips] = useState<string[]>([]);
  const [actionMode, setActionMode] = useState<"proxy" | "direct" | "block">("proxy");
  const [proxyGroup, setProxyGroup] = useState<string>(() => data.groups[0]?.id || "direct");
  const [customName, setCustomName] = useState("");
  const [advOpen, setAdvOpen] = useState(false);
  const [advText, setAdvText] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Search & filter
  const [search, setSearch] = useState("");
  const [targetFilter, setTargetFilter] = useState<string>("__all__");

  // Edit Sheet state
  const [editIdx, setEditIdx] = useState<number | null>(null);
  const [editName, setEditName] = useState("");
  const [editMatch, setEditMatch] = useState("");

  // Smooth pointer drag-and-drop state
  const listRef = useRef<HTMLDivElement>(null);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dragOffsetY, setDragOffsetY] = useState(0);
  const [dragTargetIdx, setDragTargetIdx] = useState<number | null>(null);
  const dragMeta = useRef<{
    i: number;
    pointerId: number;
    y0: number;
    h: number;
    rects: { top: number; h: number }[];
  } | null>(null);

  const friendlyChip = (entry: string): string => {
    const e = entry.toLowerCase();
    if (e === "geosite:category-ir") return t("chipIran");
    if (e === "geoip:ir") return t("chipIranIP");
    if (e === "domain:ir") return ".ir";
    if (e === "geoip:private") return t("chipPrivate");
    if (e === "geosite:category-ads-all") return t("chipAds");
    if (e === "geosite:nsfw" || e === "ext:dlc.dat:category-porn") return t("chipAdult");
    if (e === "ext:dlc.dat:category-games") return t("chipGames");
    if (e === "ext:dlc.dat:category-entertainment") return t("chipStream");
    if (e === "ext:dlc.dat:category-social-media-!cn") return t("chipSocial");
    if (e === "ext:dlc.dat:category-ai-!cn") return t("chipAI");
    const app = POPULAR_APPS.find((a) => a.value === e);
    if (app) return app.label;
    if (e.startsWith("ext:dlc.dat:")) return entry.slice("ext:dlc.dat:".length);
    if (e.startsWith("domain:")) return `${entry.slice("domain:".length)} (${t("chipSuffixSub")})`;
    if (e.startsWith("full:")) return `${t("chipPrefixExact")}: ${entry.slice("full:".length)}`;
    if (e.startsWith("keyword:")) return `${t("chipPrefixKeyword")}: ${entry.slice("keyword:".length)}`;
    if (e.startsWith("port:")) return `${t("chipPrefixPort")} ${entry.slice("port:".length)}`;
    return entry;
  };

  const targetName = (id: string) =>
    id === "direct"
      ? t("direct")
      : id === "block"
        ? t("block")
        : data.groups.find((g) => g.id === id)?.name || "?";

  const targetItems = useMemo(
    () => [
      { value: "direct", label: t("direct") },
      { value: "block", label: t("block") },
      ...data.groups.map((g) => ({ value: g.id, label: g.name })),
    ],
    [data.groups, t]
  );

  const groupItems = useMemo(
    () => data.groups.map((g) => ({ value: g.id, label: g.name })),
    [data.groups]
  );

  const presets = useMemo(
    () => [
      {
        id: "games",
        label: t("presetGames"),
        sub: t("presetGamesSub"),
        icon: <Gamepad2 size={18} />,
        tint: "rgba(59, 130, 246, 0.16)",
        color: "#3b82f6",
        match: "ext:dlc.dat:category-games",
        target: "direct",
      },
      {
        id: "adult",
        label: t("presetAdult"),
        sub: t("presetAdultSub"),
        icon: <ShieldAlert size={18} />,
        tint: "rgba(239, 68, 68, 0.16)",
        color: "#ef4444",
        match: "ext:dlc.dat:category-porn\ngeosite:nsfw",
        target: "block",
      },
      {
        id: "stream",
        label: t("presetStream"),
        sub: t("presetStreamSub"),
        icon: <Tv size={18} />,
        tint: "rgba(168, 85, 247, 0.16)",
        color: "#a855f7",
        match: "ext:dlc.dat:category-entertainment",
        target: data.groups[0]?.id || "direct",
      },
      {
        id: "social",
        label: t("presetSocial"),
        sub: t("presetSocialSub"),
        icon: <MessageCircle size={18} />,
        tint: "rgba(236, 72, 153, 0.16)",
        color: "#ec4899",
        match: "ext:dlc.dat:category-social-media-!cn",
        target: data.groups[0]?.id || "direct",
      },
      {
        id: "ai",
        label: t("presetAI"),
        sub: t("presetAISub"),
        icon: <Sparkles size={18} />,
        tint: "rgba(245, 158, 11, 0.16)",
        color: "#f59e0b",
        match: "ext:dlc.dat:category-ai-!cn",
        target: data.groups[0]?.id || "direct",
      },
      {
        id: "ads",
        label: t("presetAds"),
        sub: t("presetAdsSub"),
        icon: <ShieldBan size={18} />,
        tint: "rgba(16, 185, 129, 0.16)",
        color: "#10b981",
        match: "geosite:category-ads-all",
        target: "block",
      },
    ],
    [data.groups, t]
  );

  const targetCounts = useMemo(() => {
    const cnt: Record<string, number> = {};
    for (const r of data.rules) cnt[r.target] = (cnt[r.target] || 0) + 1;
    return cnt;
  }, [data.rules]);

  const filterTargets = useMemo(() => {
    return ["direct", "block", ...data.groups.map((g) => g.id)].filter((x) => targetCounts[x]);
  }, [data.groups, targetCounts]);

  const activeFilter =
    targetFilter !== "__all__" && targetCounts[targetFilter] ? targetFilter : "__all__";

  const canDrag = activeFilter === "__all__" && search.trim() === "";

  const visibleRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.rules
      .map((rule, idx) => ({ rule, idx }))
      .filter(({ rule }) => {
        if (activeFilter !== "__all__" && rule.target !== activeFilter) return false;
        if (!q) return true;
        const matchKindOptions: { id: MatchKind; label: string; ph: string }[] = [
    { id: "domain", label: t("matchTypeDomain"), ph: t("phDomain") },
    { id: "full", label: t("matchTypeExact"), ph: t("phExact") },
    { id: "keyword", label: t("matchTypeKeyword"), ph: t("phKeyword") },
    { id: "ip", label: t("matchTypeIP"), ph: t("phIP") },
    { id: "port", label: t("matchTypePort"), ph: t("phPort") },
  ];
  const currentPlaceholder =
    matchKindOptions.find((o) => o.id === matchKind)?.ph ?? t("sitePlaceholder");

  return (rule.name + " " + rule.match).toLowerCase().includes(q);
      });
  }, [data.rules, activeFilter, search]);

  async function handleAddPreset(p: (typeof presets)[number]) {
    if (addingPreset) return;
    setAddingPreset(p.id);
    await onQuickAdd(p.match, p.target, p.label);
    setAddingPreset(null);
  }

  function openAddSheet() {
    setMatchKind("domain");
    setSiteInput("");
    setChips([]);
    setActionMode(data.groups.length > 0 ? "proxy" : "direct");
    setProxyGroup(data.groups[0]?.id || "direct");
    setCustomName("");
    setAdvOpen(false);
    setAdvText("");
    setAddOpen(true);
  }

  function addSiteChip(raw?: string) {
    const parts = (raw ?? siteInput)
      .split(/[\s,]+/)
      .map((s) => formatEntry(s, matchKind))
      .filter(Boolean);
    if (parts.length === 0) return;
    setChips((prev) => Array.from(new Set([...prev, ...parts])));
    if (raw === undefined) setSiteInput("");
  }

  function togglePopularApp(value: string) {
    setChips((prev) =>
      prev.includes(value) ? prev.filter((x) => x !== value) : [...prev, value]
    );
  }

  async function handleSubmitCustomRule() {
    if (submitting) return;
    const pendingFromInput = siteInput
      .split(/[\s,]+/)
      .map((s) => formatEntry(s, matchKind))
      .filter(Boolean);
    const fromAdv = advText
      .split(/[\s,]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    const allEntries = Array.from(new Set([...chips, ...pendingFromInput, ...fromAdv]));
    if (allEntries.length === 0) return;

    const target =
      actionMode === "direct"
        ? "direct"
        : actionMode === "block"
          ? "block"
          : proxyGroup || data.groups[0]?.id || "direct";

    const autoName =
      customName.trim() ||
      (allEntries.length === 1
        ? friendlyChip(allEntries[0])
        : `${friendlyChip(allEntries[0])} +${allEntries.length - 1}`);

    setSubmitting(true);
    const ok = await onQuickAdd(allEntries.join("\n"), target, autoName);
    setSubmitting(false);
    if (ok) setAddOpen(false);
  }

  function updateRule(idx: number, patch: Partial<Rule>) {
    const next = structuredClone(data.rules);
    next[idx] = { ...next[idx], ...patch };
    onSaveRules(next);
  }

  function deleteRule(idx: number) {
    const next = structuredClone(data.rules);
    next.splice(idx, 1);
    onSaveRules(next);
  }

  function openEdit(idx: number) {
    const r = data.rules[idx];
    if (!r) return;
    setEditIdx(idx);
    setEditName(r.name);
    setEditMatch(r.match);
  }

  function saveEdit() {
    if (editIdx === null) return;
    updateRule(editIdx, { name: editName, match: editMatch });
    setEditIdx(null);
  }

  function handlePointerDown(e: React.PointerEvent<HTMLDivElement>, idx: number) {
    if (!canDrag || e.button > 0) return;
    e.preventDefault();
    const container = listRef.current;
    if (!container) return;
    const rowEls = Array.from(container.querySelectorAll<HTMLElement>("[data-rule-idx]"));
    const rects = rowEls.map((el) => {
      const b = el.getBoundingClientRect();
      return { top: b.top + window.scrollY, h: b.height };
    });
    if (!rects[idx]) return;

    dragMeta.current = {
      i: idx,
      pointerId: e.pointerId,
      y0: e.clientY + window.scrollY,
      h: rects[idx].h,
      rects,
    };
    setDragIndex(idx);
    setDragTargetIdx(idx);
    setDragOffsetY(0);
    onDragStateChange(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    const meta = dragMeta.current;
    if (!meta || e.pointerId !== meta.pointerId) return;
    const dy = e.clientY + window.scrollY - meta.y0;
    setDragOffsetY(dy);

    const center = meta.rects[meta.i].top + meta.h / 2 + dy;
    let to = meta.i;
    meta.rects.forEach((r, j) => {
      if (center >= r.top && center < r.top + r.h) to = j;
    });
    if (center < meta.rects[0].top) to = 0;
    const last = meta.rects[meta.rects.length - 1];
    if (center >= last.top + last.h) to = meta.rects.length - 1;
    setDragTargetIdx(to);
  }

  function handlePointerUp(e: React.PointerEvent<HTMLDivElement>) {
    const meta = dragMeta.current;
    if (!meta || e.pointerId !== meta.pointerId) return;
    const from = meta.i;
    const to = dragTargetIdx ?? from;
    dragMeta.current = null;
    setDragIndex(null);
    setDragTargetIdx(null);
    setDragOffsetY(0);
    onDragStateChange(false);

    if (e.type === "pointerup" && to !== from) {
      const next = structuredClone(data.rules);
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      onSaveRules(next);
    }
  }

  const canSubmitCustom =
    chips.length > 0 || siteInput.trim().length > 0 || advText.trim().length > 0;

  const matchKindOptions: { id: MatchKind; label: string; ph: string }[] = [
    { id: "domain", label: t("matchTypeDomain"), ph: t("phDomain") },
    { id: "full", label: t("matchTypeExact"), ph: t("phExact") },
    { id: "keyword", label: t("matchTypeKeyword"), ph: t("phKeyword") },
    { id: "ip", label: t("matchTypeIP"), ph: t("phIP") },
    { id: "port", label: t("matchTypePort"), ph: t("phPort") },
  ];
  const currentPlaceholder =
    matchKindOptions.find((o) => o.id === matchKind)?.ph ?? t("sitePlaceholder");

  return (
    <div className="view-enter">
      {/* Header + Primary Add Rule CTA */}
      <div className="sec-head" style={{ marginTop: 6 }}>
        <h3 className="sec-title">{t("presets")}</h3>
        <Button
          variant="filled"
          size="sm"
          icon={<Plus size={15} />}
          onClick={openAddSheet}
        >
          {t("addRuleBtn")}
        </Button>
      </div>

      {/* Visual One-Tap Preset Cards */}
      <div className="preset-grid">
        {presets.map((p) => {
          const exists = data.rules.some((r) => r.match.includes(p.match.split("\n")[0]));
          const matchKindOptions: { id: MatchKind; label: string; ph: string }[] = [
    { id: "domain", label: t("matchTypeDomain"), ph: t("phDomain") },
    { id: "full", label: t("matchTypeExact"), ph: t("phExact") },
    { id: "keyword", label: t("matchTypeKeyword"), ph: t("phKeyword") },
    { id: "ip", label: t("matchTypeIP"), ph: t("phIP") },
    { id: "port", label: t("matchTypePort"), ph: t("phPort") },
  ];
  const currentPlaceholder =
    matchKindOptions.find((o) => o.id === matchKind)?.ph ?? t("sitePlaceholder");

  return (
            <Glass
              key={p.id}
              interactive={!exists}
              className={`preset-card ${exists ? "added" : ""}`}
              onClick={() => {
                if (!exists) handleAddPreset(p);
              }}
              role="button"
              tabIndex={exists ? -1 : 0}
            >
              <div
                className="preset-ic"
                style={{ background: p.tint, color: p.color }}
              >
                {p.icon}
              </div>
              <div className="preset-info">
                <div className="preset-name">{p.label}</div>
                <div className="preset-sub">{p.sub}</div>
              </div>
              <div className={`preset-badge ${exists ? "done" : ""}`}>
                {exists ? <Check size={14} strokeWidth={2.8} /> : <Plus size={15} />}
              </div>
            </Glass>
          );
        })}
      </div>

      {/* Your Rules Section */}
      <div className="sec-head">
        <h3 className="sec-title">
          {t("yourRules")}
          <span className="sec-badge">{data.rules.length}</span>
        </h3>
      </div>

      {data.rules.length > 4 && (
        <div style={{ marginBottom: 10 }}>
          <SearchField
            size="sm"
            value={search}
            onValueChange={setSearch}
            placeholder={t("search")}
          />
        </div>
      )}

      {filterTargets.length > 1 && (
        <div className="filter-strip">
          {filterTargets.length <= 3 ? (
            <SegmentedControl
              size="sm"
              value={activeFilter}
              onValueChange={setTargetFilter}
              items={orderForDir(
                [
                  { value: "__all__", label: `${t("allsrv")} · ${data.rules.length}` },
                  ...filterTargets.map((id) => ({
                    value: id,
                    label: `${targetName(id)} · ${targetCounts[id]}`,
                  })),
                ],
                isRtl
              )}
            />
          ) : (
            <>
              <Button
                size="sm"
                variant={activeFilter === "__all__" ? "filled" : "glass"}
                onClick={() => setTargetFilter("__all__")}
              >
                {t("allsrv")} · {data.rules.length}
              </Button>
              {filterTargets.map((id) => (
                <Button
                  key={id}
                  size="sm"
                  variant={activeFilter === id ? "filled" : "glass"}
                  onClick={() => setTargetFilter(id)}
                >
                  {targetName(id)} · {targetCounts[id]}
                </Button>
              ))}
            </>
          )}
        </div>
      )}

      {/* Rules List */}
      <Glass className="g-card-tight">
        <div ref={listRef}>
          {visibleRows.length > 0 ? (
            visibleRows.map(({ rule, idx }) => {
              const entries = rule.match.split(/[\s,]+/).filter(Boolean);
              const isDragging = dragIndex === idx;
              let translateY = 0;
              if (dragIndex !== null && dragTargetIdx !== null && dragMeta.current) {
                if (isDragging) {
                  translateY = dragOffsetY;
                } else if (dragIndex < dragTargetIdx && idx > dragIndex && idx <= dragTargetIdx) {
                  translateY = -dragMeta.current.h;
                } else if (dragIndex > dragTargetIdx && idx >= dragTargetIdx && idx < dragIndex) {
                  translateY = dragMeta.current.h;
                }
              }

              const matchKindOptions: { id: MatchKind; label: string; ph: string }[] = [
    { id: "domain", label: t("matchTypeDomain"), ph: t("phDomain") },
    { id: "full", label: t("matchTypeExact"), ph: t("phExact") },
    { id: "keyword", label: t("matchTypeKeyword"), ph: t("phKeyword") },
    { id: "ip", label: t("matchTypeIP"), ph: t("phIP") },
    { id: "port", label: t("matchTypePort"), ph: t("phPort") },
  ];
  const currentPlaceholder =
    matchKindOptions.find((o) => o.id === matchKind)?.ph ?? t("sitePlaceholder");

  return (
                <div
                  key={rule.id || idx}
                  data-rule-idx={idx}
                  className={`rule-row ${rule.enabled ? "" : "off"} ${isDragging ? "dragging" : ""}`}
                  style={translateY ? { transform: `translateY(${translateY}px)` } : undefined}
                >
                  <div
                    className={`drag-handle ${canDrag ? "" : "dis"}`}
                    title={canDrag ? undefined : t("nodrag")}
                    onPointerDown={(e) => handlePointerDown(e, idx)}
                    onPointerMove={handlePointerMove}
                    onPointerUp={handlePointerUp}
                    onPointerCancel={handlePointerUp}
                  >
                    <GripVertical size={16} />
                  </div>

                  <Switch
                    checked={rule.enabled}
                    aria-label={rule.name}
                    onCheckedChange={(checked) => updateRule(idx, { enabled: checked })}
                  />

                  <div className="rule-body" onClick={() => openEdit(idx)}>
                    <div className="rule-title">{rule.name}</div>
                    <div className="rule-chips">
                      {entries.slice(0, 4).map((entry, j) => (
                        <span key={j} className="rule-chip">
                          {friendlyChip(entry)}
                        </span>
                      ))}
                      {entries.length > 4 && (
                        <span className="rule-more">+{entries.length - 4}</span>
                      )}
                    </div>
                  </div>

                  <GlassSelect
                    size="sm"
                    items={targetItems}
                    value={rule.target}
                    onValueChange={(val) => updateRule(idx, { target: val })}
                    style={{ maxWidth: 132 }}
                  />

                  <Button
                    size="sm"
                    icon={<Trash2 size={13} />}
                    aria-label={t("del")}
                    onClick={() => deleteRule(idx)}
                  />
                </div>
              );
            })
          ) : (
            <div className="empty-state">{t("empty")}</div>
          )}
        </div>

        {/* Default fallback traffic rule */}
        <div
          className="rule-row"
          style={{ borderTop: "1px solid var(--p-line)", marginTop: 6, paddingTop: 12 }}
        >
          <div className="rule-body" style={{ cursor: "default", paddingInlineStart: 8 }}>
            <div className="rule-title">{t("rest")}</div>
            <div className="setting-desc">{t("restDesc")}</div>
          </div>
          <GlassSelect
            size="sm"
            items={targetItems}
            value={data.settings.default}
            onValueChange={onSetDefault}
          />
        </div>
      </Glass>

      {/* Guided Add Custom Rule Sheet */}
      <Sheet
        open={addOpen}
        onOpenChange={setAddOpen}
        title={t("addRuleBtn")}
        handle
        closeButton
      >
        <div className="sheet-pad">
          {/* Step 1: Which site, IP, or port? */}
          <div className="field-group">
            <label className="field-label">{t("whatSite")}</label>
            <div className="app-chips" style={{ marginBottom: 4 }}>
              {matchKindOptions.map((opt) => (
                <Button
                  key={opt.id}
                  size="sm"
                  variant={matchKind === opt.id ? "filled" : "glass"}
                  onClick={() => setMatchKind(opt.id)}
                >
                  {opt.label}
                </Button>
              ))}
            </div>
            <div className="row-flex" style={{ flexWrap: "nowrap" }}>
              <div className="grow">
                <Input
                  size="lg"
                  value={siteInput}
                  onValueChange={setSiteInput}
                  placeholder={currentPlaceholder}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      addSiteChip();
                    }
                  }}
                />
              </div>
              <Button
                size="lg"
                icon={<Plus size={18} />}
                aria-label={t("addb")}
                disabled={!siteInput.trim()}
                onClick={() => addSiteChip()}
              />
            </div>

            {chips.length > 0 && (
              <div className="tag-list">
                {chips.map((c) => (
                  <span key={c} className="tag-pill">
                    <span>{friendlyChip(c)}</span>
                    <button
                      type="button"
                      className="tag-x"
                      aria-label={t("del")}
                      onClick={() => setChips((prev) => prev.filter((x) => x !== c))}
                    >
                      <X size={12} />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Popular apps quick-pick */}
          <div className="field-group">
            <label className="field-label">{t("popularApps")}</label>
            <div className="app-chips">
              {POPULAR_APPS.map((app) => {
                const picked = chips.includes(app.value);
                const matchKindOptions: { id: MatchKind; label: string; ph: string }[] = [
    { id: "domain", label: t("matchTypeDomain"), ph: t("phDomain") },
    { id: "full", label: t("matchTypeExact"), ph: t("phExact") },
    { id: "keyword", label: t("matchTypeKeyword"), ph: t("phKeyword") },
    { id: "ip", label: t("matchTypeIP"), ph: t("phIP") },
    { id: "port", label: t("matchTypePort"), ph: t("phPort") },
  ];
  const currentPlaceholder =
    matchKindOptions.find((o) => o.id === matchKind)?.ph ?? t("sitePlaceholder");

  return (
                  <Button
                    key={app.value}
                    size="sm"
                    variant={picked ? "filled" : "glass"}
                    icon={picked ? <Check size={12} /> : undefined}
                    onClick={() => togglePopularApp(app.value)}
                  >
                    {app.label}
                  </Button>
                );
              })}
            </div>
          </div>

          {/* Step 2: What should Panje do? */}
          <div className="field-group">
            <label className="field-label">{t("whatAction")}</label>
            <div className="action-grid">
              {data.groups.length > 0 && (
                <Glass
                  interactive
                  className={`action-card ${actionMode === "proxy" ? "sel" : ""}`}
                  onClick={() => setActionMode("proxy")}
                  role="button"
                  tabIndex={0}
                >
                  <div className="action-ic proxy">
                    <Globe size={18} />
                  </div>
                  <div className="action-title">{t("actionProxy")}</div>
                  <div className="action-sub">{t("actionProxySub")}</div>
                </Glass>
              )}

              <Glass
                interactive
                className={`action-card ${actionMode === "direct" ? "sel" : ""}`}
                onClick={() => setActionMode("direct")}
                role="button"
                tabIndex={0}
              >
                <div className="action-ic direct">
                  <Zap size={18} />
                </div>
                <div className="action-title">{t("actionDirect")}</div>
                <div className="action-sub">{t("actionDirectSub")}</div>
              </Glass>

              <Glass
                interactive
                className={`action-card ${actionMode === "block" ? "sel" : ""}`}
                onClick={() => setActionMode("block")}
                role="button"
                tabIndex={0}
              >
                <div className="action-ic block">
                  <Ban size={18} />
                </div>
                <div className="action-title">{t("actionBlock")}</div>
                <div className="action-sub">{t("actionBlockSub")}</div>
              </Glass>
            </div>
          </div>

          {/* Group selector if user has multiple groups and chose VPN */}
          {actionMode === "proxy" && data.groups.length > 1 && (
            <div className="field-group view-enter">
              <label className="field-label">{t("whichGroup")}</label>
              <GlassSelect
                size="md"
                items={groupItems}
                value={proxyGroup}
                onValueChange={setProxyGroup}
                style={{ width: "100%" }}
              />
            </div>
          )}

          {/* Optional rule name */}
          <div className="field-group">
            <label className="field-label">{t("ruleNameOpt")}</label>
            <Input
              size="lg"
              value={customName}
              onValueChange={setCustomName}
              placeholder={t("ruleNameOpt")}
            />
          </div>

          {/* Collapsible Advanced syntax for power users */}
          <div>
            <button
              type="button"
              className="disclosure-btn"
              onClick={() => setAdvOpen((o) => !o)}
              aria-expanded={advOpen}
            >
              <span className="field-label" style={{ margin: 0 }}>
                {t("advancedMode")}
              </span>
              <ChevronDown
                size={16}
                className={`disclosure-chevron ${advOpen ? "open" : ""}`}
              />
            </button>
            {advOpen && (
              <div className="view-enter" style={{ marginTop: 8 }}>
                <textarea
                  className="glass-textarea"
                  dir="ltr"
                  placeholder={t("hint")}
                  value={advText}
                  onChange={(e) => setAdvText(e.target.value)}
                />
              </div>
            )}
          </div>

          {/* Primary Submit CTA at the bottom */}
          <div style={{ marginTop: 4 }}>
            <Button
              variant="filled"
              size="lg"
              icon={<Plus size={17} />}
              loading={submitting}
              disabled={!canSubmitCustom}
              onClick={handleSubmitCustomRule}
              style={{ width: "100%" }}
            >
              {t("add")}
            </Button>
          </div>
        </div>
      </Sheet>

      {/* Edit Rule Sheet */}
      <Sheet
        open={editIdx !== null}
        onOpenChange={(open) => {
          if (!open) setEditIdx(null);
        }}
        title={t("edit")}
        handle
        closeButton
        action={
          <Button variant="filled" size="sm" onClick={saveEdit}>
            {t("save")}
          </Button>
        }
      >
        <div className="sheet-pad">
          <div className="field-group">
            <label className="field-label">{t("name")}</label>
            <Input value={editName} onValueChange={setEditName} placeholder={t("name")} />
          </div>
          <div className="field-group">
            <label className="field-label">{t("match")}</label>
            <textarea
              className="glass-textarea"
              style={{ minHeight: 130 }}
              dir="ltr"
              value={editMatch}
              onChange={(e) => setEditMatch(e.target.value)}
            />
          </div>
        </div>
      </Sheet>
    </div>
  );
}
