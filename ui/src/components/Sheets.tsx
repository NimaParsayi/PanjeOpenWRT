import { useMemo, useState } from "react";
import { Button, Checkbox, Glass, Input, Sheet } from "glisse";
import { Copy, Link2, Plus, RefreshCw, Rss, Trash2 } from "lucide-react";
import { friendlyError } from "../errors";
import type { I18nKey } from "../i18n";
import type { Data, Group, GroupStrategy, Lang } from "../types";
import { GlassSelect } from "./GlassSelect";

const NODE_SCHEME_RE = /(?:vmess|vless|trojan|ss):\/\//i;
const SUB_URL_RE = /^https?:\/\/\S+$/i;

function detectInputKind(raw: string): "empty" | "sub" | "links" {
  const trimmed = raw.trim();
  if (!trimmed) return "empty";
  if (NODE_SCHEME_RE.test(trimmed)) return "links";
  const lines = trimmed
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 1 && SUB_URL_RE.test(lines[0])) {
    return "sub";
  }
  return "links";
}

function guessSubName(url: string): string {
  try {
    const u = new URL(url);
    return u.hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

/* ---- Unified Subscriptions & Link Import Sheet ---- */
interface SubsSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  data: Data;
  lang: Lang;
  t: (k: I18nKey) => string;
  onAddSub: (name: string, url: string, hours: number) => Promise<boolean>;
  onUpdateSub: (id: string) => Promise<void>;
  onDeleteSub: (id: string) => Promise<void>;
  onImportLinks: (text: string) => Promise<boolean>;
}

export function SubsSheet({
  open,
  onOpenChange,
  data,
  lang,
  t,
  onAddSub,
  onUpdateSub,
  onDeleteSub,
  onImportLinks,
}: SubsSheetProps) {
  const [raw, setRaw] = useState("");
  const [name, setName] = useState("");
  const [hours, setHours] = useState("12");
  const [submitting, setSubmitting] = useState(false);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const kind = useMemo(() => detectInputKind(raw), [raw]);

  async function handleSubmit() {
    const trimmed = raw.trim();
    if (!trimmed || submitting) return;
    setSubmitting(true);
    try {
      if (kind === "sub") {
        const subName = name.trim() || guessSubName(trimmed);
        const ok = await onAddSub(subName, trimmed, Number(hours) || 0);
        if (ok) {
          setRaw("");
          setName("");
        }
      } else {
        const ok = await onImportLinks(trimmed);
        if (ok) {
          setRaw("");
          onOpenChange(false);
        }
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleUpdateSub(id: string) {
    setUpdatingId(id);
    await onUpdateSub(id);
    setUpdatingId(null);
  }

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={t("addsrv")}
      handle
      closeButton
    >
      <div className="sheet-pad">
        <textarea
          className="glass-textarea"
          style={{ minHeight: 96 }}
          dir="ltr"
          placeholder={t("importph")}
          value={raw}
          onChange={(e) => setRaw(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) handleSubmit();
          }}
        />

        {kind !== "empty" && (
          <div className="detect-pill view-enter">
            {kind === "sub" ? <Rss size={14} /> : <Link2 size={14} />}
            <span>{kind === "sub" ? t("detectedSub") : t("detectedLinks")}</span>
          </div>
        )}

        {kind === "sub" && (
          <div className="field-grid view-enter">
            <Input
              value={name}
              onValueChange={setName}
              placeholder={t("subNameOpt")}
            />
            <Input
              type="number"
              min={0}
              value={hours}
              onValueChange={setHours}
              placeholder={t("hours")}
              title={t("hours")}
            />
          </div>
        )}

        <div>
          <Button
            variant="filled"
            icon={<Plus size={15} />}
            loading={submitting}
            disabled={kind === "empty"}
            onClick={handleSubmit}
          >
            {kind === "sub"
              ? t("addSubBtn")
              : kind === "links"
                ? t("addLinksBtn")
                : t("addb")}
          </Button>
        </div>

        {/* Existing Subscriptions List */}
        {data.subs.length > 0 && (
          <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 4 }}>
            <div className="field-label">{t("sub")}</div>
            {data.subs.map((s) => (
              <Glass key={s.id} className="g-card" style={{ marginBottom: 0 }}>
                <div className="row-flex" style={{ justifyContent: "space-between" }}>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div className="srv-name">{s.name}</div>
                    <div className="setting-desc" dir="ltr">
                      {s.updated
                        ? new Date(s.updated * 1000).toLocaleString()
                        : t("never")}{" "}
                      · {s.count} {t("srvs")}
                    </div>
                    {s.lastErr && (
                      <div className="setting-desc" style={{ color: "var(--p-bad)" }}>
                        {friendlyError(s.lastErr, lang)}
                      </div>
                    )}
                  </div>
                  <div className="row-flex" style={{ flexWrap: "nowrap" }}>
                    <Button
                      size="sm"
                      icon={<RefreshCw size={13} />}
                      loading={updatingId === s.id}
                      onClick={() => handleUpdateSub(s.id)}
                    >
                      {t("update")}
                    </Button>
                    <Button
                      size="sm"
                      icon={<Trash2 size={13} />}
                      aria-label={t("del")}
                      onClick={() => onDeleteSub(s.id)}
                    />
                  </div>
                </div>
              </Glass>
            ))}
          </div>
        )}
      </div>
    </Sheet>
  );
}

/* ---- Groups Sheet ---- */
interface GroupsSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  data: Data;
  t: (k: I18nKey) => string;
  onSaveGroups: (groups: Group[]) => Promise<void>;
}

export function GroupsSheet({
  open,
  onOpenChange,
  data,
  t,
  onSaveGroups,
}: GroupsSheetProps) {
  const strategyItems = [
    { value: "single", label: t("single") },
    { value: "roundRobin", label: t("roundRobin") },
    { value: "random", label: t("random") },
    { value: "leastPing", label: t("leastPing") },
  ];

  function updateGroup(idx: number, patch: Partial<Group>) {
    const next = structuredClone(data.groups);
    next[idx] = { ...next[idx], ...patch };
    onSaveGroups(next);
  }

  function toggleMember(idx: number, key: "nodes" | "subs", id: string, checked: boolean) {
    const next = structuredClone(data.groups);
    const list = (next[idx][key] || []).filter((x) => x !== id);
    if (checked) list.push(id);
    next[idx][key] = list;
    onSaveGroups(next);
  }

  function deleteGroup(idx: number) {
    const next = structuredClone(data.groups);
    next.splice(idx, 1);
    onSaveGroups(next);
  }

  function addGroup() {
    const next = structuredClone(data.groups);
    next.push({
      id: "",
      name: t("newgroup"),
      strategy: "roundRobin",
      nodes: [],
      subs: [],
    });
    onSaveGroups(next);
  }

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={t("groups")}
      handle
      closeButton
      action={
        <Button size="sm" icon={<Plus size={14} />} onClick={addGroup}>
          {t("newgroup")}
        </Button>
      }
    >
      <div className="sheet-pad">
        {data.groups.map((g, idx) => (
          <Glass key={g.id || idx} className="g-card" style={{ marginBottom: 0 }}>
            <div className="row-flex">
              <div className="grow">
                <Input
                  size="sm"
                  defaultValue={g.name}
                  onBlur={(e) => {
                    if (e.target.value !== g.name) {
                      updateGroup(idx, { name: e.target.value });
                    }
                  }}
                />
              </div>
              <GlassSelect
                size="sm"
                items={strategyItems}
                value={g.strategy}
                onValueChange={(v) => updateGroup(idx, { strategy: v as GroupStrategy })}
              />
              <Button
                size="sm"
                icon={<Trash2 size={13} />}
                aria-label={t("del")}
                onClick={() => deleteGroup(idx)}
              />
            </div>

            <div className="member-pick" style={{ marginTop: 10 }}>
              {data.subs.map((s) => (
                <label key={s.id} className="member-row">
                  <Checkbox
                    checked={(g.subs || []).includes(s.id)}
                    onCheckedChange={(c) => toggleMember(idx, "subs", s.id, c)}
                  />
                  <strong>{s.name}</strong>
                  <span className="setting-desc">({t("wholesub")})</span>
                </label>
              ))}
              {data.nodes.map((n) => (
                <label key={n.id} className="member-row">
                  <Checkbox
                    checked={(g.nodes || []).includes(n.id)}
                    onCheckedChange={(c) => toggleMember(idx, "nodes", n.id, c)}
                  />
                  <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {n.name}
                  </span>
                </label>
              ))}
              {data.nodes.length === 0 && data.subs.length === 0 && (
                <div className="setting-desc" style={{ textAlign: "center", padding: 8 }}>
                  {t("nonodes")}
                </div>
              )}
            </div>
          </Glass>
        ))}
      </div>
    </Sheet>
  );
}

/* ---- Live Logs Sheet ---- */
interface LogsSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  logs: string[];
  t: (k: I18nKey) => string;
  onRefresh: () => void;
  onCopy: () => void;
}

export function LogsSheet({
  open,
  onOpenChange,
  logs,
  t,
  onRefresh,
  onCopy,
}: LogsSheetProps) {
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={t("logs")}
      handle
      closeButton
      action={
        <div className="row-flex" style={{ gap: 6 }}>
          <Button size="sm" icon={<Copy size={13} />} onClick={onCopy} aria-label={t("copy")} />
          <Button
            size="sm"
            icon={<RefreshCw size={13} />}
            onClick={onRefresh}
            aria-label={t("refresh")}
          />
        </div>
      }
    >
      <div className="sheet-pad">
        <pre className="log-box" dir="ltr">
          {logs.length > 0 ? logs.join("\n") : t("noLogs")}
        </pre>
      </div>
    </Sheet>
  );
}
