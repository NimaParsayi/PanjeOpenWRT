import { useEffect, useMemo, useState } from "react";
import { Button, Glass, SearchField, Spinner } from "glisse";
import {
  Check,
  ChevronDown,
  Info,
  Layers,
  Plus,
  Power,
  RefreshCw,
  Route,
  Trash2,
  Zap,
} from "lucide-react";
import type { I18nKey } from "../i18n";
import type { Data, Group, Node, Status, Sub } from "../types";

const FLAG_RE = /^\s*([\u{1F1E6}-\u{1F1FF}]{2})\s*/u;

function isInfoNode(n: Node): boolean {
  const a = (n.addr || "").trim().toLowerCase();
  return a === "" || a === "127.0.0.1" || a === "0.0.0.0" || a === "localhost" || a === "::1" || n.port <= 1;
}

function parseNodeLabel(n: Node): { flag: string | null; title: string } {
  const m = n.name.match(FLAG_RE);
  if (m) {
    return { flag: m[1], title: n.name.replace(FLAG_RE, "") || n.addr };
  }
  return { flag: null, title: n.name || n.addr };
}

function formatUptime(since: number): string {
  const diff = Math.max(0, Math.floor(Date.now() / 1000 - since));
  const h = Math.floor(diff / 3600);
  const m = Math.floor((diff % 3600) / 60);
  const s = diff % 60;
  return [h, m, s].map((v) => String(v).padStart(2, "0")).join(":");
}

function formatBytesGB(bytes: number): string {
  const gb = bytes / (1024 * 1024 * 1024);
  if (gb >= 100) return `${gb.toFixed(0)} GB`;
  if (gb >= 1) return `${gb.toFixed(1)} GB`;
  const mb = bytes / (1024 * 1024);
  return `${mb.toFixed(0)} MB`;
}

function formatSubUsage(s: Sub, daysShort: string): { text: string; pct: number | null } {
  const parts: string[] = [];
  const used = (s.upload || 0) + (s.download || 0);
  let pct: number | null = null;
  if (s.total && s.total > 0) {
    parts.push(`${formatBytesGB(used)} / ${formatBytesGB(s.total)}`);
    pct = Math.min(100, Math.max(0, Math.round((used / s.total) * 100)));
  } else if (used > 0) {
    parts.push(formatBytesGB(used));
  }
  if (s.expire && s.expire > 0) {
    const days = Math.ceil((s.expire - Date.now() / 1000) / 86400);
    if (days >= 0) parts.push(`${days} ${daysShort}`);
  }
  return { text: parts.join(" · "), pct };
}

function isAutoGroup(g: Group | undefined): boolean {
  if (!g) return true;
  return !(g.strategy === "single" && (g.nodes || []).length === 1 && !(g.subs || []).length);
}

interface ConnectViewProps {
  data: Data;
  status: Status;
  busy: boolean;
  pinging: boolean;
  isRtl: boolean;
  t: (k: I18nKey) => string;
  onTogglePower: () => void;
  onSelectAuto: () => void;
  onSelectNode: (id: string) => void;
  onDeleteNode: (id: string) => void;
  onPingAll: () => void;
  onPingSub: (subId: string) => Promise<void>;
  onOpenSubs: () => void;
  onOpenGroups: () => void;
  onGoRules: () => void;
  onUpdateSub: (id: string) => Promise<void>;
}

export function ConnectView({
  data,
  status,
  busy,
  pinging,
  t,
  onTogglePower,
  onSelectAuto,
  onSelectNode,
  onDeleteNode,
  onPingAll,
  onPingSub,
  onOpenSubs,
  onOpenGroups,
  onGoRules,
  onUpdateSub,
}: ConnectViewProps) {
  const [query, setQuery] = useState("");
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [updatingSub, setUpdatingSub] = useState<string | null>(null);
  const [pingingSub, setPingingSub] = useState<string | null>(null);
  const [uptime, setUptime] = useState(() => (status.running ? formatUptime(status.since) : ""));

  useEffect(() => {
    if (!status.running) {
      setUptime("");
      return;
    }
    setUptime(formatUptime(status.since));
    const timer = window.setInterval(() => {
      setUptime(formatUptime(status.since));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [status.running, status.since]);

  const mainGroup = useMemo(
    () => data.groups.find((g) => g.id === data.settings.default) || data.groups[0],
    [data.groups, data.settings.default]
  );

  const auto = isAutoGroup(mainGroup);
  const q = query.trim().toLowerCase();

  const realNodesCount = useMemo(
    () => data.nodes.filter((n) => !isInfoNode(n)).length,
    [data.nodes]
  );

  const sections = useMemo(() => {
    const matchNode = (n: Node) =>
      !q || (n.name + " " + n.addr + " " + n.proto).toLowerCase().includes(q);

    const out: Array<{
      id: string;
      title: string;
      sub?: Sub;
      infoNodes: Node[];
      nodes: Node[];
    }> = [];

    for (const s of data.subs) {
      const allForSub = data.nodes.filter((n) => n.sub === s.id);
      const infoNodes = q ? [] : allForSub.filter((n) => isInfoNode(n));
      const nodes = allForSub.filter((n) => !isInfoNode(n) && matchNode(n));
      if (!q || nodes.length > 0) {
        out.push({ id: s.id, title: s.name || "Subscription", sub: s, infoNodes, nodes });
      }
    }
    const manual = data.nodes.filter((n) => !n.sub && matchNode(n));
    if (manual.length > 0) {
      out.push({ id: "__manual__", title: t("manualSrvs"), infoNodes: [], nodes: manual });
    }
    return out;
  }, [data.subs, data.nodes, q, t]);

  const enabledRulesCount = useMemo(
    () => data.rules.filter((r) => r.enabled).length,
    [data.rules]
  );

  const orbStateClass = `${status.running ? "on" : ""} ${busy ? "busy" : ""}`;

  function toggleSection(id: string) {
    setCollapsed((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  async function handleRefreshSub(id: string) {
    if (updatingSub) return;
    setUpdatingSub(id);
    try {
      await onUpdateSub(id);
    } finally {
      setUpdatingSub(null);
    }
  }

  async function handlePingSection(id: string) {
    if (pingingSub || pinging) return;
    setPingingSub(id);
    try {
      await onPingSub(id);
    } finally {
      setPingingSub(null);
    }
  }

  function renderNodeRow(n: Node, allowDelete: boolean) {
    const selected = !auto && mainGroup?.nodes?.[0] === n.id;
    const { flag, title } = parseNodeLabel(n);
    const pingClass =
      n.ping === undefined || n.ping === 0
        ? ""
        : n.ping < 0
          ? "bad"
          : n.ping < 300
            ? "good"
            : "mid";

    return (
      <div
        key={n.id}
        className={`srv-item ${selected ? "sel" : ""}`}
        onClick={() => onSelectNode(n.id)}
        role="button"
        tabIndex={0}
      >
        <div className={`srv-ic ${flag ? "fl" : ""}`}>
          {flag ?? (n.proto || "?")[0].toUpperCase()}
        </div>
        <div className="srv-meta">
          <div className="srv-name" dir="auto">
            {title}
          </div>
          <div className="srv-sub" dir="ltr">
            {n.proto} · {n.addr}
          </div>
        </div>
        {n.ping ? (
          <span className={`ping-badge ${pingClass}`} dir="ltr">
            {n.ping < 0 ? "✕" : `${n.ping} ms`}
          </span>
        ) : null}
        {selected && (
          <div className="check-pill">
            <Check size={14} strokeWidth={3} />
          </div>
        )}
        {allowDelete && (
          <button
            type="button"
            className="icon-act"
            aria-label={t("del")}
            onClick={(e) => {
              e.stopPropagation();
              onDeleteNode(n.id);
            }}
          >
            <Trash2 size={13} />
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="view-enter">
      {/* Interactive Liquid Glass Power Orb */}
      <section className="hero">
        <div className={`orb-stage ${orbStateClass}`}>
          <div className="orb-aura" />
          <div className="orb-ring" />
          <button
            type="button"
            className="orb-btn"
            onClick={onTogglePower}
            disabled={busy}
            aria-label={status.running ? t("tapoff") : t("tapon")}
          >
            <Glass
              interactive
              variant="regular"
              tint={status.running ? "rgba(234, 88, 12, 0.72)" : undefined}
              className="orb-glass"
            >
              {busy ? (
                <Spinner size="lg" />
              ) : (
                <Power size={54} strokeWidth={2.2} className="orb-icon" />
              )}
            </Glass>
          </button>
        </div>

        <div className={`hero-state ${status.running && !busy ? "on" : ""}`}>
          {busy
            ? t(status.running ? "disconnecting" : "connecting")
            : status.running
              ? t("connected")
              : t("disconnected")}
        </div>
        <div className="hero-sub" dir="ltr">
          {busy ? "" : status.running ? uptime : t("tapon")}
        </div>

        <div className="hero-pills">
          <Glass interactive className="mini-pill" onClick={onGoRules} role="button" tabIndex={0}>
            <Route size={14} />
            <span>
              {t("route")}: {enabledRulesCount}
            </span>
          </Glass>
          <Glass interactive className="mini-pill" onClick={onOpenGroups} role="button" tabIndex={0}>
            <Layers size={14} />
            <span>
              {mainGroup ? mainGroup.name : "-"} · {t(mainGroup ? mainGroup.strategy : "single")}
            </span>
          </Glass>
        </div>
      </section>

      {/* Servers section header */}
      <div className="sec-head">
        <h3 className="sec-title">
          {t("srvs")}
          <span className="sec-badge">{realNodesCount}</span>
        </h3>
        <div className="sec-actions">
          {sections.length > 1 && (
            <Button
              size="sm"
              icon={<Zap size={14} />}
              loading={pinging}
              onClick={onPingAll}
              title={t("pingall")}
            >
              {t("pingall")}
            </Button>
          )}
          <Button
            size="sm"
            variant="filled"
            icon={<Plus size={15} />}
            onClick={onOpenSubs}
          >
            {t("addsrv")}
          </Button>
        </div>
      </div>

      {/* Search field when there are plenty of servers */}
      {realNodesCount > 6 && (
        <div style={{ marginBottom: 10 }}>
          <SearchField
            size="sm"
            value={query}
            onValueChange={setQuery}
            placeholder={t("searchSrv")}
          />
        </div>
      )}

      <div className="srv-list">
        {/* Automatic (lowest ping) card */}
        <div
          className={`srv-item ${auto ? "sel" : ""}`}
          onClick={onSelectAuto}
          role="button"
          tabIndex={0}
        >
          <div className="srv-ic auto-ic">
            <Zap size={19} />
          </div>
          <div className="srv-meta">
            <div className="srv-name">{t("auto")}</div>
            <div className="srv-sub">{t("autosub")}</div>
          </div>
          {auto && (
            <div className="check-pill">
              <Check size={14} strokeWidth={3} />
            </div>
          )}
        </div>

        {/* Happ-style vertically stacked subscription / category sections */}
        {sections.length > 0 ? (
          sections.map((sec) => {
            const isCollapsed = !q && Boolean(collapsed[sec.id]);
            const usage = sec.sub ? formatSubUsage(sec.sub, t("daysShort")) : { text: "", pct: null };
            const isSectionPinging = pingingSub === sec.id || pinging;
            const isSectionUpdating = sec.sub ? updatingSub === sec.sub.id : false;

            return (
              <div key={sec.id} className="sub-section">
                <div
                  className="sub-sec-head"
                  onClick={() => toggleSection(sec.id)}
                  role="button"
                  tabIndex={0}
                >
                  <ChevronDown
                    size={16}
                    className={`sub-sec-chev ${isCollapsed ? "collapsed" : ""}`}
                  />
                  <div className="sub-sec-title-wrap">
                    <div className="sub-sec-title" dir="auto">
                      <span>{sec.title}</span>
                      <span className="sec-badge">{sec.nodes.length}</span>
                    </div>
                    {usage.text && (
                      <div className="sub-sec-usage" dir="ltr">
                        <span>{usage.text}</span>
                        {usage.pct !== null && (
                          <div className="sub-usage-bar">
                            <div
                              className={`sub-usage-fill ${usage.pct >= 90 ? "high" : usage.pct >= 75 ? "mid" : ""}`}
                              style={{ width: `${usage.pct}%` }}
                            />
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Per-section actions: Ping + Update */}
                  <div className="sub-sec-actions">
                    <button
                      type="button"
                      className={`icon-act ${isSectionPinging ? "pulse" : ""}`}
                      aria-label={t("pingall")}
                      title={t("pingall")}
                      disabled={isSectionPinging}
                      onClick={(e) => {
                        e.stopPropagation();
                        handlePingSection(sec.id);
                      }}
                    >
                      {isSectionPinging ? (
                        <span className="spinner-inline" style={{ width: 13, height: 13, borderWidth: 2 }} />
                      ) : (
                        <Zap size={14} />
                      )}
                    </button>

                    {sec.sub && (
                      <button
                        type="button"
                        className={`icon-act ${isSectionUpdating ? "spin" : ""}`}
                        aria-label={t("update")}
                        title={t("update")}
                        disabled={isSectionUpdating}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleRefreshSub(sec.sub!.id);
                        }}
                      >
                        <RefreshCw size={14} />
                      </button>
                    )}
                  </div>
                </div>

                {sec.sub?.announce && !isCollapsed && (
                  <div className="sub-sec-announce" dir="auto">
                    {sec.sub.announce}
                  </div>
                )}

                {!isCollapsed && sec.infoNodes.length > 0 && (
                  <div className="sub-info-list">
                    {sec.infoNodes.map((n) => (
                      <div key={n.id} className="sub-info-pill" dir="auto">
                        <Info size={13} className="sub-info-ic" />
                        <span>{n.name}</span>
                      </div>
                    ))}
                  </div>
                )}

                {!isCollapsed && (
                  <div className="sub-sec-nodes">
                    {sec.nodes.map((n) => renderNodeRow(n, !sec.sub))}
                  </div>
                )}
              </div>
            );
          })
        ) : (
          <div className="surface-card g-card">
            <div className="empty-state">
              <span>{t("nonodes")}</span>
              <Button variant="filled" icon={<Plus size={15} />} onClick={onOpenSubs}>
                {t("addsrv")}
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
