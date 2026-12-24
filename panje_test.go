package main

import (
	"bytes"
	"encoding/base64"
	"encoding/json"
	"strings"
	"testing"

	"github.com/xtls/xray-core/core"
)

func TestParseLinks(t *testing.T) {
	vm := base64.StdEncoding.EncodeToString([]byte(`{"v":"2","ps":"vm-ws","add":"a.example.com","port":"443","id":"uuid-1","aid":"0","net":"ws","host":"h.example.com","path":"/p","tls":"tls","sni":"s.example.com"}`))
	ss := base64.RawURLEncoding.EncodeToString([]byte("aes-256-gcm:secret"))
	for _, tc := range []struct {
		link, proto, name string
		port              int
	}{
		{"vmess://" + vm, "vmess", "vm-ws", 443},
		{"vless://uuid@b.example.com:8443?type=grpc&security=reality&sni=x.com&pbk=PUB&sid=ab&serviceName=g#my%20vless", "vless", "my vless", 8443},
		{"trojan://pw@c.example.com:443?sni=c.example.com#tr", "trojan", "tr", 443},
		{"ss://" + ss + "@d.example.com:8388#ss1", "ss", "ss1", 8388},
	} {
		n, out, err := ParseLink(tc.link)
		if err != nil {
			t.Fatalf("%s: %v", tc.proto, err)
		}
		if n.Proto != tc.proto || n.Name != tc.name || n.Port != tc.port || out["protocol"] == nil {
			t.Errorf("%s: got %+v", tc.proto, n)
		}
	}
	// base64 subscription body
	body := base64.StdEncoding.EncodeToString([]byte("trojan://pw@c.example.com:443#a\nss://" + ss + "@d.example.com:8388#b\n"))
	if got := ParseBulk(body); len(got) != 2 {
		t.Errorf("bulk: %d", len(got))
	}
}

func TestBuildXray(t *testing.T) {
	d := defaults()
	for _, l := range []string{"trojan://pw@c.example.com:443#a", "trojan://pw@e.example.com:443#b"} {
		n, _, _ := ParseLink(l)
		n.ID = nodeID(l)
		d.Nodes = append(d.Nodes, n)
		d.Groups[0].Nodes = append(d.Groups[0].Nodes, n.ID)
	}
	d.Groups = append(d.Groups, Group{ID: "rr", Name: "RR", Strategy: "roundRobin", Nodes: d.Groups[0].Nodes})
	d.Rules = append([]Rule{
		{ID: "x", Enabled: true, Match: "netflix.com\n1.2.3.0/24\nport:8080\next:dlc.dat:category-games", Target: "rr"},
		{ID: "d1", Enabled: true, Match: "mybank.com", Target: "direct"},
	}, d.Rules...)
	cfg, err := BuildXray(d)
	if err != nil {
		t.Fatal(err)
	}
	b, _ := json.Marshal(cfg)
	s := string(b)
	for _, want := range []string{
		`"balancerTag":"b-rr"`, `"balancerTag":"b-main"`, `"domain:netflix.com"`,
		`"ext:dlc.dat:category-games"`, `"geoip:ir"`, `"observatory"`, `"probeInterval":"20s"`,
		`"mark":255`, `"tproxy"`, `"dns-in"`, `"dns-out"`,
		`"skipFallback":true`, `"full:c.example.com"`, `"full:e.example.com"`, `"domain:mybank.com"`,
		`"network":"udp","outboundTag":"block","port":"443"`,
	} {
		if !strings.Contains(s, want) {
			t.Errorf("config missing %s", want)
		}
	}

	// Verify local DNS domains exclude proxied rules (no DNS leak) and include direct + node domains.
	dnsCfg := cfg["dns"].(M)
	localSrv := dnsCfg["servers"].([]any)[0].(M)
	localDoms := localSrv["domains"].([]string)
	hasLocal := func(v string) bool {
		for _, x := range localDoms {
			if x == v {
				return true
			}
		}
		return false
	}
	if !hasLocal("full:c.example.com") || !hasLocal("domain:mybank.com") || !hasLocal("domain:ir") {
		t.Errorf("unexpected local DNS domains: %v", localDoms)
	}
	if hasLocal("domain:netflix.com") {
		t.Errorf("proxied domain leaked into local DNS: %v", localDoms)
	}

	// Validate generated config schema directly with embedded xray-core (without external geo .dat files).
	dNoGeo := defaults()
	dNoGeo.Rules = []Rule{{ID: "d1", Enabled: true, Match: "mybank.com", Target: "direct"}}
	n, _, _ := ParseLink("trojan://pw@c.example.com:443#a")
	n.ID = nodeID(n.Link)
	dNoGeo.Nodes = []Node{n}
	dNoGeo.Groups[0].Nodes = []string{n.ID}
	cfgNoGeo, err := BuildXray(dNoGeo)
	if err != nil {
		t.Fatal(err)
	}
	// Strip geosite:category-ir for loader test when geoip/geosite .dat files aren't on test host.
	ls := cfgNoGeo["dns"].(M)["servers"].([]any)[0].(M)
	ls["domains"] = []string{"domain:ir", "domain:mybank.com", "full:c.example.com"}
	raw, _ := json.Marshal(cfgNoGeo)
	if _, err := core.LoadConfig("json", bytes.NewReader(raw)); err != nil {
		t.Fatalf("xray-core rejected generated config: %v", err)
	}

	// When Default is direct, QUIC should not be blocked.
	dDirect := defaults()
	dDirect.Settings.Default = "direct"
	cfgDirect, err := BuildXray(dDirect)
	if err != nil {
		t.Fatal(err)
	}
	bDirect, _ := json.Marshal(cfgDirect)
	if strings.Contains(string(bDirect), `"network":"udp","outboundTag":"block","port":"443"`) {
		t.Error("QUIC should not be blocked when default target is direct")
	}

	d.Groups[0].Nodes = nil
	d.Groups[1].Nodes = nil
	if _, err := BuildXray(d); err == nil {
		t.Error("expected error for empty group")
	}
}
