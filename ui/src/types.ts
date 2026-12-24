export interface Node {
  id: string;
  name: string;
  link: string;
  proto: string;
  addr: string;
  port: number;
  sub?: string;
  ping?: number;
}

export interface Sub {
  id: string;
  name: string;
  url: string;
  hours: number;
  updated: number;
  count: number;
  lastErr?: string;
  announce?: string;
  announceUrl?: string;
  supportUrl?: string;
  webPageUrl?: string;
  upload?: number;
  download?: number;
  total?: number;
  expire?: number;
}

export type GroupStrategy = "single" | "roundRobin" | "random" | "leastPing";

export interface Group {
  id: string;
  name: string;
  strategy: GroupStrategy;
  nodes: string[];
  subs?: string[];
}

export interface Rule {
  id: string;
  name: string;
  enabled: boolean;
  match: string;
  target: string;
}

export interface Settings {
  listen: string;
  transparent: boolean;
  lanIface: string;
  tproxyPort: number;
  socksPort: number;
  httpPort: number;
  allowLan: boolean;
  default: string;
  dns: string;
  localDns: string;
  logLevel: string;
  xrayBin: string;
  assetDir: string;
  geoipUrl: string;
  geositeUrl: string;
  dlcUrl?: string;
  autoStart: boolean;
  enabled: boolean;
}

export interface Data {
  settings: Settings;
  nodes: Node[];
  subs: Sub[];
  groups: Group[];
  rules: Rule[];
}

export interface Status {
  running: boolean;
  since: number;
  err?: string;
}

export interface StateResponse {
  data: Data;
  status: Status;
  error?: string;
}

export interface DatFile {
  name: string;
  size: number;
  mod: number;
}

export type Lang = "fa" | "en";
export type ThemeMode = "auto" | "light" | "dark";
export type TabId = "connect" | "groups" | "rules" | "settings";
