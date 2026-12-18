import { useEffect, useMemo, useState } from "react";
import {
  Button,
  ContextMenu,
  Glass,
  SearchField,
  SegmentedControl,
  Spinner,
} from "glisse";
import {
  Check,
  Layers,
  Plus,
  Power,
  Route,
  Trash2,
  Zap,
} from "lucide-react";
import type { I18nKey } from "../i18n";
import type { Data, Group, Node, Status } from "../types";
import { orderForDir } from "./GlassSelect";

const FLAG_RE = /^\s*([\u{1F1E6}-\u{1F1FF}]{2})\s*/u;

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
  onOpenSubs: () => void;
  onOpenGroups: () => void;
  onGoRules: () => void;
}

export function ConnectView({
  data,
  status,
  busy,
  pinging,
  isRtl,
  t,
  onTogglePower,
  onSelectAuto,
  onSelectNode,
  onDeleteNode,
  onPingAll,
  onOpenSubs,
  onOpenGroups,
  onGoRules,
}: ConnectViewProps) {
  const [subFilter, setSubFilter] = useState<string>("__all__");
  const [query, setQuery] = useState("");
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

  const activeSubFilter = useMemo(() => {
    if (subFilter === "__all__") return "__all__";
    return data.subs.some((s) => s.id === subFilter) ? subFilter : "__all__";
  }, [data.subs, subFilter]);

  const filteredNodes = useMemo(() => {
    const q = query.trim().toLowerCase();
    return data.nodes.filter((n) => {
      if (activeSubFilter !== "__all__" && n.sub !== activeSubFilter) return false;
      if (!q) return true;
      return (n.name + " " + n.addr + " " + n.proto).toLowerCase().includes(q);
    });
  }, [data.nodes, activeSubFilter, query]);

  const enabledRulesCount = useMemo(
    () => data.rules.filter((r) => r.enabled).length,
    [data.rules]
  );

  const orbStateClass = `${status.running ? "on" : ""} ${busy ? "busy" : ""}`;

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

      {/* Servers section */}
      <div className="sec-head">
        <h3 className="sec-title">
          {t("srvs")}
          <span className="sec-badge">{data.nodes.length}</span>
        </h3>
        <div className="sec-actions">
          <Button
            size="sm"
            icon={<Zap size={14} />}
            loading={pinging}
            onClick={onPingAll}
            title={t("pingall")}
          >
            {t("pingall")}
          </Button>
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

      {/* Subscription filter */}
      {data.subs.length > 0 && (
        <div className="filter-strip">
          {data.subs.length <= 3 ? (
            <SegmentedControl
              size="sm"
              value={activeSubFilter}
              onValueChange={setSubFilter}
              items={orderForDir(
                [
                  { value: "__all__", label: t("allsrv") },
                  ...data.subs.map((s) => ({ value: s.id, label: s.name })),
                ],
                isRtl
              )}
            />
          ) : (
            <>
              <Button
                size="sm"
                variant={activeSubFilter === "__all__" ? "filled" : "glass"}
                onClick={() => setSubFilter("__all__")}
              >
                {t("allsrv")}
              </Button>
              {data.subs.map((s) => (
                <Button
                  key={s.id}
                  size="sm"
                  variant={activeSubFilter === s.id ? "filled" : "glass"}
                  onClick={() => setSubFilter(s.id)}
                >
                  {s.name}
                </Button>
              ))}
            </>
          )}
        </div>
      )}

      {/* Search field when there are plenty of servers */}
      {data.nodes.length > 6 && (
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
        <Glass
          interactive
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
        </Glass>

        {/* Server cards */}
        {filteredNodes.length > 0 ? (
          filteredNodes.map((n, idx) => {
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
              <ContextMenu
                key={n.id}
                aria-label={title}
                items={[
                  {
                    label: t("select"),
                    icon: <Check size={14} />,
                    onSelect: () => onSelectNode(n.id),
                  },
                  "separator",
                  {
                    label: t("del"),
                    icon: <Trash2 size={14} />,
                    destructive: true,
                    onSelect: () => onDeleteNode(n.id),
                  },
                ]}
              >
                <Glass
                  interactive
                  className={`srv-item ${selected ? "sel" : ""}`}
                  style={{ animationDelay: `${Math.min(idx * 22, 220)}ms` }}
                  onClick={() => onSelectNode(n.id)}
                  role="button"
                  tabIndex={0}
                >
                  <div className={`srv-ic ${flag ? "fl" : ""}`}>
                    {flag ?? (n.proto || "?")[0].toUpperCase()}
                  </div>
                  <div className="srv-meta">
                    <div className="srv-name">{title}</div>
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
                  <Button
                    size="sm"
                    icon={<Trash2 size={13} />}
                    aria-label={t("del")}
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteNode(n.id);
                    }}
                  />
                </Glass>
              </ContextMenu>
            );
          })
        ) : (
          <Glass className="g-card">
            <div className="empty-state">
              <span>{t("nonodes")}</span>
              <Button variant="filled" icon={<Plus size={15} />} onClick={onOpenSubs}>
                {t("addsrv")}
              </Button>
            </div>
          </Glass>
        )}
      </div>
    </div>
  );
}
