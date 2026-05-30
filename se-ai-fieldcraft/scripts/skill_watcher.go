// skill_watcher — Watch a directory for new SKILL.md files and upload them
// to the SE AI Fieldcraft app via the Dynatrace Document API.
//
// Config file (skill_watcher.toml) is loaded from the current directory or
// the binary's own directory. CLI flags always override config values.
//
// Usage:
//
//	./skill_watcher [--config skill_watcher.toml] [--dry-run] [--interval 0]
//
// Build:
//
//	Linux:   go build -o dist/skill_watcher skill_watcher.go
//	Windows: GOOS=windows GOARCH=amd64 go build -o dist/skill_watcher.exe skill_watcher.go
package main

import (
	"bufio"
	"bytes"
	"encoding/json"
	"flag"
	"fmt"
	"io"
	"mime/multipart"
	"net/http"
	"net/textproto"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"time"
)

const buildVersion = "2026-05-30-staleness"

// ── Config ────────────────────────────────────────────────────────────────────

type Config struct {
	Directory      string
	Token          string
	Source         string
	BaseURL        string
	Interval       int
	DryRun         bool
	AnthropicKey   string
	AnthropicModel string
}

var defaults = Config{
	Source:         "Claude Code",
	BaseURL:        "https://qof78400.apps.dynatrace.com",
	Interval:       60,
	AnthropicModel: "claude-haiku-4-5-20251001",
}

// loadTOML parses a minimal subset of TOML: string, int, bool key=value pairs
// under an optional [section] header. Only the [skill_watcher] section (or
// top-level keys when no section is present) are consumed.
func loadTOML(path string) (map[string]string, error) {
	f, err := os.Open(path)
	if err != nil {
		return nil, err
	}
	defer f.Close()

	out := map[string]string{}
	activeSection := "" // empty = top-level
	scanner := bufio.NewScanner(f)
	sectionRe := regexp.MustCompile(`^\[([^\]]+)\]`)
	kvRe := regexp.MustCompile(`^([A-Za-z_][\w-]*)\s*=\s*(.+)$`)

	for scanner.Scan() {
		line := strings.TrimSpace(scanner.Text())
		if line == "" || strings.HasPrefix(line, "#") {
			continue
		}
		if m := sectionRe.FindStringSubmatch(line); m != nil {
			activeSection = m[1]
			continue
		}
		if activeSection != "" && activeSection != "skill_watcher" {
			continue
		}
		if m := kvRe.FindStringSubmatch(line); m != nil {
			key := m[1]
			val := strings.TrimSpace(m[2])
			// strip inline comment
			if idx := strings.Index(val, " #"); idx >= 0 {
				val = strings.TrimSpace(val[:idx])
			}
			// strip quotes
			if len(val) >= 2 && val[0] == '"' && val[len(val)-1] == '"' {
				val = val[1 : len(val)-1]
			} else if len(val) >= 2 && val[0] == '\'' && val[len(val)-1] == '\'' {
				val = val[1 : len(val)-1]
			}
			out[key] = val
		}
	}
	return out, scanner.Err()
}

func findConfigFile(explicit string) string {
	if explicit != "" {
		return explicit
	}
	cwd, _ := os.Getwd()
	candidates := []string{
		filepath.Join(cwd, "skill_watcher.toml"),
	}
	if exe, err := os.Executable(); err == nil {
		candidates = append(candidates, filepath.Join(filepath.Dir(exe), "skill_watcher.toml"))
	}
	for _, p := range candidates {
		if _, err := os.Stat(p); err == nil {
			return p
		}
	}
	return ""
}

func buildConfig(cfgPath string, flags map[string]string) (Config, error) {
	cfg := defaults

	if cfgPath != "" {
		raw, err := loadTOML(cfgPath)
		if err != nil {
			return cfg, fmt.Errorf("reading config %s: %w", cfgPath, err)
		}
		logf("Config loaded from %s", cfgPath)
		if v, ok := raw["directory"]; ok {
			cfg.Directory = expandHome(v)
		}
		if v, ok := raw["token"]; ok {
			cfg.Token = v
		}
		if v, ok := raw["source"]; ok {
			cfg.Source = v
		}
		if v, ok := raw["base_url"]; ok {
			cfg.BaseURL = v
		}
		if v, ok := raw["interval"]; ok {
			fmt.Sscanf(v, "%d", &cfg.Interval)
		}
		if v, ok := raw["dry_run"]; ok {
			cfg.DryRun = v == "true"
		}
		if v, ok := raw["anthropic_key"]; ok {
			cfg.AnthropicKey = v
		}
		if v, ok := raw["anthropic_model"]; ok {
			cfg.AnthropicModel = v
		}
	}

	// CLI flags override
	if v, ok := flags["directory"]; ok {
		cfg.Directory = expandHome(v)
	}
	if v, ok := flags["token"]; ok {
		cfg.Token = v
	}
	if v, ok := flags["source"]; ok {
		cfg.Source = v
	}
	if v, ok := flags["base_url"]; ok {
		cfg.BaseURL = v
	}
	if v, ok := flags["interval"]; ok {
		fmt.Sscanf(v, "%d", &cfg.Interval)
	}
	if v, ok := flags["dry_run"]; ok && v == "true" {
		cfg.DryRun = true
	}

	return cfg, nil
}

func expandHome(p string) string {
	if strings.HasPrefix(p, "~/") {
		home, err := os.UserHomeDir()
		if err == nil {
			return filepath.Join(home, p[2:])
		}
	}
	return p
}

// ── Logging ───────────────────────────────────────────────────────────────────

func logf(format string, args ...any) {
	ts := time.Now().Format("2006-01-02 15:04:05")
	fmt.Printf("[%s] %s\n", ts, fmt.Sprintf(format, args...))
}

// ── Skill parsing (mirrors skillParser.ts / skill_watcher.py) ─────────────────

type Skill struct {
	ID              string   `json:"id"`
	Name            string   `json:"name"`
	Description     string   `json:"description"`
	Source          string   `json:"source"`
	Category        string   `json:"category"`
	Tags            []string `json:"tags"`
	Tools           []string `json:"tools"`
	Model           string   `json:"model,omitempty"`
	Summary         string   `json:"summary"`
	BodyLineCount   int      `json:"bodyLineCount"`
	Content         string   `json:"content"`
	UploadedAt      string   `json:"uploadedAt"`
	ContextTriggers []string `json:"context_triggers,omitempty"`
	DependsOn       []string `json:"depends_on,omitempty"`
}

var categoryRules = []struct {
	category string
	keywords []string
}{
	{"Presentation", []string{"pptx", "powerpoint", "presentation", "slides", "slide deck", "deck", "keynote", "slideshow"}},
	{"CLI Tooling", []string{"cli", "command line", "command-line", "terminal", "bash shell", "shell command"}},
	{"API Integration", []string{"rest api", "graphql", "http endpoint", "webhook", "openapi", "swagger"}},
	{"Code Review", []string{"code review", "pull request review", "audit code", "lint", "static analysis"}},
	{"Testing", []string{"unit test", "integration test", "test runner", "pytest", "jest", "vitest", "playwright"}},
	{"Deployment", []string{"deploy", "release", "rollout", "ci/cd", "pipeline run"}},
	{"DevOps", []string{"docker", "kubernetes", "k8s", "terraform", "ansible", "helm chart"}},
	{"Observability", []string{"telemetry", "monitor", "observability", "tracing", "metrics", "logs", "dynatrace", "opentelemetry", "otel"}},
	{"Security", []string{"security review", "vulnerability", "exploit", "owasp", "authentication", "authorization", "secret"}},
	{"Data Analysis", []string{"data analysis", "analytics", "data science", "pandas", "sql query"}},
	{"Documentation", []string{"documentation", "readme", "docs site", "changelog", "release notes"}},
	{"AI/ML", []string{"llm", "claude", "gpt", "anthropic", "openai", "machine learning", "embedding", "prompt"}},
	{"UI / Frontend", []string{"react component", "vue component", "css", "tailwind", "frontend", "browser"}},
}

func inferCategory(name, description, body string) string {
	haystack := strings.ToLower(name + " " + description + " " + body)
	best, bestScore := "General", 0
	for _, rule := range categoryRules {
		score := 0
		for _, kw := range rule.keywords {
			score += strings.Count(haystack, kw)
		}
		if score > bestScore {
			best, bestScore = rule.category, score
		}
	}
	return best
}

func stripQuotesStr(s string) string {
	s = strings.TrimSpace(s)
	if len(s) >= 2 && ((s[0] == '"' && s[len(s)-1] == '"') || (s[0] == '\'' && s[len(s)-1] == '\'')) {
		return s[1 : len(s)-1]
	}
	return s
}

func parseInlineArray(s string) []string {
	inner := s[1 : len(s)-1]
	parts := strings.Split(inner, ",")
	out := []string{}
	for _, p := range parts {
		v := stripQuotesStr(strings.TrimSpace(p))
		if v != "" {
			out = append(out, v)
		}
	}
	return out
}

func toStringSlice(v any) []string {
	if v == nil {
		return []string{}
	}
	switch t := v.(type) {
	case []string:
		return t
	case string:
		out := []string{}
		for _, p := range regexp.MustCompile(`[,;]\s*`).Split(t, -1) {
			if strings.TrimSpace(p) != "" {
				out = append(out, strings.TrimSpace(p))
			}
		}
		return out
	}
	return []string{}
}

// parseFrontmatter splits YAML front matter from the body.
func parseFrontmatter(content string) (data map[string]any, body string) {
	data = map[string]any{}
	// strip BOM
	content = strings.TrimPrefix(content, "\xef\xbb\xbf")

	fmRe := regexp.MustCompile(`(?s)^---\s*\n(.*?)\n---\s*(?:\n|$)`)
	m := fmRe.FindStringSubmatchIndex(content)
	if m == nil {
		return data, content
	}
	yaml := content[m[2]:m[3]]
	body = content[m[1]:]

	lines := strings.Split(yaml, "\n")
	var pendingKey string
	var pendingItems []string

	flush := func() {
		if pendingKey != "" {
			data[pendingKey] = pendingItems
		}
		pendingKey = ""
		pendingItems = nil
	}

	listItemRe := regexp.MustCompile(`^\s+-\s*(.+)$`)
	kvRe := regexp.MustCompile(`^([A-Za-z_][\w-]*)\s*:\s*(.*)$`)

	for _, line := range lines {
		trimmed := strings.TrimSpace(line)
		if trimmed == "" || strings.HasPrefix(trimmed, "#") {
			continue
		}
		if m := listItemRe.FindStringSubmatch(line); m != nil && pendingKey != "" {
			pendingItems = append(pendingItems, stripQuotesStr(m[1]))
			continue
		}
		if m := kvRe.FindStringSubmatch(line); m != nil {
			flush()
			key, raw := m[1], strings.TrimSpace(m[2])
			if raw == "" {
				pendingKey = key
				pendingItems = []string{}
				continue
			}
			if strings.HasPrefix(raw, "[") && strings.HasSuffix(raw, "]") {
				data[key] = parseInlineArray(raw)
			} else {
				data[key] = stripQuotesStr(raw)
			}
		}
	}
	flush()
	return data, body
}

func firstParagraph(body string) string {
	for _, block := range regexp.MustCompile(`\n\s*\n`).Split(body, -1) {
		lines := strings.Split(block, "\n")
		var kept []string
		for _, l := range lines {
			if !strings.HasPrefix(strings.TrimSpace(l), "#") {
				kept = append(kept, l)
			}
		}
		cleaned := regexp.MustCompile(`\s+`).ReplaceAllString(strings.Join(kept, " "), " ")
		cleaned = strings.TrimSpace(cleaned)
		if cleaned != "" {
			if len(cleaned) > 200 {
				return cleaned[:200]
			}
			return cleaned
		}
	}
	return ""
}

func extractBullets(body string, max int) []string {
	var bullets []string
	bulletRe := regexp.MustCompile(`^\s*[-*]\s+(.+)`)
	boldRe := regexp.MustCompile(`\*\*|` + "`")
	for _, line := range strings.Split(body, "\n") {
		if m := bulletRe.FindStringSubmatch(line); m != nil {
			text := strings.TrimSpace(boldRe.ReplaceAllString(m[1], ""))
			if text != "" {
				bullets = append(bullets, text)
				if len(bullets) >= max {
					break
				}
			}
		}
	}
	return bullets
}

func parseSkillFile(path, relPath, source string) (*Skill, error) {
	raw, err := os.ReadFile(path)
	if err != nil {
		return nil, err
	}
	content := string(raw)

	segments := strings.Split(filepath.ToSlash(relPath), "/")
	base := segments[len(segments)-1]
	folderName := ""
	if len(segments) >= 2 {
		folderName = segments[len(segments)-2]
	}

	fm, body := parseFrontmatter(content)

	name := ""
	if v, ok := fm["name"].(string); ok {
		name = strings.TrimSpace(v)
	}
	if name == "" {
		name = folderName
	}
	if name == "" {
		name = strings.TrimSuffix(strings.TrimSuffix(base, ".md"), ".MD")
	}

	fallbackDesc := firstParagraph(body)
	description := ""
	if v, ok := fm["description"].(string); ok {
		description = strings.TrimSpace(v)
	}
	if description == "" {
		description = fallbackDesc
	}
	if description == "" {
		description = "No description provided."
	}

	category := ""
	if v, ok := fm["category"].(string); ok {
		category = strings.TrimSpace(v)
	}
	if category == "" {
		if v, ok := fm["type"].(string); ok {
			category = strings.TrimSpace(v)
		}
	}
	if category == "" {
		category = inferCategory(name, description, body)
	}

	bullets := extractBullets(body, 4)
	summary := ""
	if len(bullets) > 0 {
		parts := make([]string, len(bullets))
		for i, b := range bullets {
			parts[i] = "• " + b
		}
		summary = strings.Join(parts, "\n")
	} else {
		summary = firstParagraph(body)
	}

	model := ""
	if v, ok := fm["model"].(string); ok {
		model = strings.TrimSpace(v)
	}

	return &Skill{
		ID:            generateID(),
		Name:          name,
		Description:   description,
		Source:        source,
		Category:      category,
		Tags:          toStringSlice(fm["tags"]),
		Tools:         toStringSlice(fm["tools"]),
		Model:         model,
		Summary:       summary,
		BodyLineCount: len(strings.Split(body, "\n")),
		Content:       content,
		UploadedAt:    time.Now().UTC().Format(time.RFC3339),
	}, nil
}

// simple UUID v4 without external deps
func generateID() string {
	f, err := os.Open("/dev/urandom")
	if err != nil {
		return fmt.Sprintf("%d", time.Now().UnixNano())
	}
	defer f.Close()
	b := make([]byte, 16)
	io.ReadFull(f, b)
	b[6] = (b[6] & 0x0f) | 0x40
	b[8] = (b[8] & 0x3f) | 0x80
	return fmt.Sprintf("%08x-%04x-%04x-%04x-%012x", b[0:4], b[4:6], b[6:8], b[8:10], b[10:])
}

// ── DT Document API client ────────────────────────────────────────────────────

const docType = "se-ai-fieldcraft-skill"

type DTClient struct {
	baseURL string
	token   string
	http    *http.Client
}

func newDTClient(baseURL, token string) *DTClient {
	return &DTClient{
		baseURL: strings.TrimRight(baseURL, "/"),
		token:   token,
		http:    &http.Client{Timeout: 30 * time.Second},
	}
}

func (c *DTClient) do(req *http.Request) (*http.Response, error) {
	req.Header.Set("Authorization", "Api-Token "+c.token)
	return c.http.Do(req)
}

func (c *DTClient) listSkills() ([]map[string]any, error) {
	var results []map[string]any
	nextPage := ""

	for {
		url := c.baseURL + "/platform/document/v1/documents?filter=type+%3D%3D+%27" + docType + "%27"
		if nextPage != "" {
			url += "&page-key=" + nextPage
		}
		req, _ := http.NewRequest("GET", url, nil)
		resp, err := c.do(req)
		if err != nil {
			return nil, err
		}
		defer resp.Body.Close()
		if resp.StatusCode >= 300 {
			body, _ := io.ReadAll(resp.Body)
			return nil, fmt.Errorf("HTTP %d: %s", resp.StatusCode, string(body))
		}
		var payload struct {
			Documents   []map[string]any `json:"documents"`
			NextPageKey string           `json:"nextPageKey"`
		}
		if err := json.NewDecoder(resp.Body).Decode(&payload); err != nil {
			return nil, err
		}
		results = append(results, payload.Documents...)
		nextPage = payload.NextPageKey
		if nextPage == "" {
			break
		}
	}
	return results, nil
}

func (c *DTClient) uploadSkill(skill *Skill) (string, error) {
	contentBytes, err := json.Marshal(skill)
	if err != nil {
		return "", err
	}

	metaBytes, _ := json.Marshal(map[string]string{
		"name":        skill.Name,
		"type":        docType,
		"description": skill.Description,
	})

	var body bytes.Buffer
	w := multipart.NewWriter(&body)

	// metadata part
	mh := make(textproto.MIMEHeader)
	mh.Set("Content-Disposition", `form-data; name="metadata"`)
	mh.Set("Content-Type", "application/json")
	part, _ := w.CreatePart(mh)
	part.Write(metaBytes)

	// content part
	ch := make(textproto.MIMEHeader)
	ch.Set("Content-Disposition", `form-data; name="content"; filename="skill.json"`)
	ch.Set("Content-Type", "application/json")
	part, _ = w.CreatePart(ch)
	part.Write(contentBytes)
	w.Close()

	url := fmt.Sprintf("%s/platform/document/v1/documents?name=%s&type=%s",
		c.baseURL, urlEncode(skill.Name), docType)

	req, _ := http.NewRequest("POST", url, &body)
	req.Header.Set("Content-Type", w.FormDataContentType())

	resp, err := c.do(req)
	if err != nil {
		return "", err
	}
	defer resp.Body.Close()
	respBody, _ := io.ReadAll(resp.Body)
	if resp.StatusCode >= 300 {
		return "", fmt.Errorf("HTTP %d: %s", resp.StatusCode, truncate(string(respBody), 200))
	}
	var result map[string]any
	json.Unmarshal(respBody, &result)
	id, _ := result["id"].(string)
	return id, nil
}

func (c *DTClient) getDocVersion(id string) (string, error) {
	url := fmt.Sprintf("%s/platform/document/v1/documents/%s", c.baseURL, id)
	req, _ := http.NewRequest("GET", url, nil)
	resp, err := c.do(req)
	if err != nil {
		return "", err
	}
	defer resp.Body.Close()
	body, _ := io.ReadAll(resp.Body)
	if resp.StatusCode >= 300 {
		return "", fmt.Errorf("HTTP %d: %s", resp.StatusCode, truncate(string(body), 200))
	}
	var meta map[string]any
	json.Unmarshal(body, &meta)
	version, _ := meta["version"].(string)
	return version, nil
}

func (c *DTClient) updateSkillContent(id, version string, skill *Skill) error {
	contentBytes, _ := json.Marshal(skill)
	var body bytes.Buffer
	w := multipart.NewWriter(&body)
	ch := make(textproto.MIMEHeader)
	ch.Set("Content-Disposition", `form-data; name="content"; filename="skill.json"`)
	ch.Set("Content-Type", "application/json")
	part, _ := w.CreatePart(ch)
	part.Write(contentBytes)
	w.Close()
	url := fmt.Sprintf("%s/platform/document/v1/documents/%s/content?optimistic-locking-version=%s",
		c.baseURL, id, urlEncode(version))
	req, _ := http.NewRequest("PUT", url, &body)
	req.Header.Set("Content-Type", w.FormDataContentType())
	resp, err := c.do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	if resp.StatusCode >= 300 {
		b, _ := io.ReadAll(resp.Body)
		return fmt.Errorf("HTTP %d: %s", resp.StatusCode, truncate(string(b), 200))
	}
	return nil
}

func (c *DTClient) getDocContent(id string) (map[string]any, error) {
	url := fmt.Sprintf("%s/platform/document/v1/documents/%s/content", c.baseURL, id)
	req, _ := http.NewRequest("GET", url, nil)
	resp, err := c.do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	body, _ := io.ReadAll(resp.Body)
	if resp.StatusCode >= 300 {
		return nil, fmt.Errorf("HTTP %d: %s", resp.StatusCode, truncate(string(body), 200))
	}
	var result map[string]any
	json.Unmarshal(body, &result)
	return result, nil
}

func (c *DTClient) updateSkillContentRaw(id, version string, content map[string]any) error {
	contentBytes, _ := json.Marshal(content)
	var body bytes.Buffer
	w := multipart.NewWriter(&body)
	ch := make(textproto.MIMEHeader)
	ch.Set("Content-Disposition", `form-data; name="content"; filename="skill.json"`)
	ch.Set("Content-Type", "application/json")
	part, _ := w.CreatePart(ch)
	part.Write(contentBytes)
	w.Close()
	url := fmt.Sprintf("%s/platform/document/v1/documents/%s/content?optimistic-locking-version=%s",
		c.baseURL, id, urlEncode(version))
	req, _ := http.NewRequest("PUT", url, &body)
	req.Header.Set("Content-Type", w.FormDataContentType())
	resp, err := c.do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	if resp.StatusCode >= 300 {
		b, _ := io.ReadAll(resp.Body)
		return fmt.Errorf("HTTP %d: %s", resp.StatusCode, truncate(string(b), 200))
	}
	return nil
}

// parseRemoteTime handles both RFC3339 (no fractional seconds) and RFC3339Nano
// (with fractional seconds, as produced by JS's new Date().toISOString()).
func parseRemoteTime(ts string) time.Time {
	for _, layout := range []string{time.RFC3339Nano, time.RFC3339} {
		if t, err := time.Parse(layout, ts); err == nil {
			return t
		}
	}
	return time.Time{} // zero value → treat as epoch so any real file is newer
}

func bumpSkillVersion(current, versionedAt string) (string, string) {
	now := time.Now().UTC()
	newVersionedAt := now.Format(time.RFC3339)
	if current == "" {
		return "1.0", newVersionedAt
	}
	parts := strings.SplitN(current, ".", 2)
	maj, min := 1, 0
	fmt.Sscanf(parts[0], "%d", &maj)
	if len(parts) == 2 {
		fmt.Sscanf(parts[1], "%d", &min)
	}
	today := now.Format("2006-01-02")
	lastDay := ""
	if len(versionedAt) >= 10 {
		lastDay = versionedAt[:10]
	}
	if today == lastDay {
		min++
	} else {
		maj++
		min = 0
	}
	return fmt.Sprintf("%d.%d", maj, min), newVersionedAt
}

// ── Anthropic enrichment ──────────────────────────────────────────────────────

func callAnthropic(prompt, apiKey, model string) ([]string, error) {
	type message struct {
		Role    string `json:"role"`
		Content string `json:"content"`
	}
	payload := map[string]any{
		"model":      model,
		"max_tokens": 512,
		"messages":   []message{{Role: "user", Content: prompt}},
	}
	body, _ := json.Marshal(payload)
	req, err := http.NewRequest("POST", "https://api.anthropic.com/v1/messages", bytes.NewReader(body))
	if err != nil {
		return nil, err
	}
	req.Header.Set("x-api-key", apiKey)
	req.Header.Set("anthropic-version", "2023-06-01")
	req.Header.Set("content-type", "application/json")
	client := &http.Client{Timeout: 30 * time.Second}
	resp, err := client.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	respBody, _ := io.ReadAll(resp.Body)
	if resp.StatusCode != 200 {
		return nil, fmt.Errorf("Anthropic %d: %s", resp.StatusCode, truncate(string(respBody), 200))
	}
	var result struct {
		Content []struct {
			Type string `json:"type"`
			Text string `json:"text"`
		} `json:"content"`
	}
	if err := json.Unmarshal(respBody, &result); err != nil {
		return nil, err
	}
	for _, c := range result.Content {
		if c.Type == "text" {
			return parseJSONArray(c.Text), nil
		}
	}
	return nil, nil
}

func parseJSONArray(s string) []string {
	start := strings.Index(s, "[")
	end := strings.LastIndex(s, "]")
	if start < 0 || end <= start {
		return nil
	}
	var arr []interface{}
	if err := json.Unmarshal([]byte(s[start:end+1]), &arr); err != nil {
		return nil
	}
	var out []string
	for _, v := range arr {
		if str, ok := v.(string); ok {
			if str = strings.TrimSpace(str); str != "" {
				out = append(out, str)
			}
		}
	}
	return out
}

func urlEncode(s string) string {
	var b strings.Builder
	for _, c := range s {
		if (c >= 'A' && c <= 'Z') || (c >= 'a' && c <= 'z') || (c >= '0' && c <= '9') || c == '-' || c == '_' || c == '.' || c == '~' {
			b.WriteRune(c)
		} else {
			b.WriteString(fmt.Sprintf("%%%02X", c))
		}
	}
	return b.String()
}

func truncate(s string, n int) string {
	if len(s) <= n {
		return s
	}
	return s[:n] + "…"
}

// ── Watcher loop ──────────────────────────────────────────────────────────────

func findSkillFiles(dir string) ([]string, error) {
	var found []string
	err := filepath.Walk(dir, func(path string, info os.FileInfo, err error) error {
		if err != nil {
			return nil // skip unreadable dirs
		}
		if !info.IsDir() && strings.ToLower(info.Name()) == "skill.md" {
			found = append(found, path)
		}
		return nil
	})
	return found, err
}

func minInt(a, b int) int {
	if a < b {
		return a
	}
	return b
}

// enrichAndPatch calls Anthropic and writes context_triggers + depends_on back to the document.
func enrichAndPatch(client *DTClient, docID string, skill *Skill, allSkillNames []string, cfg Config) {
	logf("      enriching %s ...", skill.Name)

	triggerPrompt := fmt.Sprintf(
		"Analyze this skill file and return exactly 3-5 short trigger phrases (each under 10 words) describing when a user would invoke this skill. Return ONLY a valid JSON array of strings, nothing else.\n\n%s",
		truncate(skill.Content, 4000))
	triggers, err := callAnthropic(triggerPrompt, cfg.AnthropicKey, cfg.AnthropicModel)
	if err != nil {
		logf("WARN  context_triggers enrichment failed for %s: %v", skill.Name, err)
	} else {
		if len(triggers) > 5 {
			triggers = triggers[:5]
		}
		skill.ContextTriggers = triggers
	}

	if len(allSkillNames) > 0 {
		nameSlice := allSkillNames[:minInt(60, len(allSkillNames))]
		depsPrompt := fmt.Sprintf(
			"Analyze this skill and identify which of the following existing skills it depends on or works best with. Return ONLY a valid JSON array of skill names chosen from the provided list, nothing else. Return [] if none apply.\n\nExisting skills: %s\n\nSkill:\n%s",
			strings.Join(nameSlice, ", "), truncate(skill.Content, 3000))
		rawDeps, err := callAnthropic(depsPrompt, cfg.AnthropicKey, cfg.AnthropicModel)
		if err != nil {
			logf("WARN  depends_on enrichment failed for %s: %v", skill.Name, err)
		} else {
			nameSet := map[string]bool{}
			for _, n := range allSkillNames {
				nameSet[n] = true
			}
			var deps []string
			for _, d := range rawDeps {
				if nameSet[d] {
					deps = append(deps, d)
				}
			}
			skill.DependsOn = deps
		}
	}

	version, err := client.getDocVersion(docID)
	if err != nil {
		logf("WARN  could not get doc version for enrichment patch of %s: %v", skill.Name, err)
		return
	}
	if err := client.updateSkillContent(docID, version, skill); err != nil {
		logf("WARN  enrichment patch failed for %s: %v", skill.Name, err)
	} else {
		logf("      enriched: %d trigger(s), %d dep(s)", len(skill.ContextTriggers), len(skill.DependsOn))
	}
}

func runOnce(client *DTClient, cfg Config) int {
	logf("Scanning %s ...", cfg.Directory)

	// name (lower) → doc id; used for staleness detection
	existingByName := map[string]string{}
	var allSkillNames []string
	if cfg.DryRun {
		logf("Remote: (skipped in dry-run mode)")
	} else {
		docs, err := client.listSkills()
		if err != nil {
			logf("ERROR listing skills: %v", err)
			return 0
		}
		for _, d := range docs {
			name, _ := d["name"].(string)
			id, _ := d["id"].(string)
			if name != "" {
				if id != "" {
					existingByName[strings.ToLower(name)] = id
				} else {
					logf("WARN  doc '%s' has no id in list response — will treat as new", name)
				}
				allSkillNames = append(allSkillNames, name)
			}
		}
		logf("Remote: %d skill(s) listed, %d with IDs for staleness check", len(docs), len(existingByName))
	}

	files, err := findSkillFiles(cfg.Directory)
	if err != nil {
		logf("ERROR scanning directory: %v", err)
		return 0
	}
	logf("Local:  %d SKILL.md file(s) found", len(files))

	uploaded := 0
	for _, path := range files {
		rel, _ := filepath.Rel(cfg.Directory, path)
		skill, err := parseSkillFile(path, filepath.ToSlash(rel), cfg.Source)
		if err != nil {
			logf("WARN  parse error %s: %v", path, err)
			continue
		}

		fileInfo, err := os.Stat(path)
		if err != nil {
			logf("WARN  cannot stat %s: %v", path, err)
			continue
		}
		fileModTime := fileInfo.ModTime()

		existingID, alreadyExists := existingByName[strings.ToLower(skill.Name)]

		if alreadyExists {
			if cfg.DryRun {
				logf("DRY   would check staleness: %s", skill.Name)
				continue
			}
			// Fetch remote content to compare timestamps
			remoteContent, err := client.getDocContent(existingID)
			if err != nil {
				logf("WARN  cannot fetch content for %s: %v", skill.Name, err)
				continue
			}
			remoteTs, _ := remoteContent["versionedAt"].(string)
			if remoteTs == "" {
				remoteTs, _ = remoteContent["uploadedAt"].(string)
			}
			remoteTime := parseRemoteTime(remoteTs)
			logf("CHECK %s — local %s | remote %s (%s)",
				skill.Name,
				fileModTime.UTC().Format("2006-01-02 15:04:05Z"),
				remoteTime.UTC().Format("2006-01-02 15:04:05Z"),
				remoteTs)
			if !fileModTime.After(remoteTime) {
				logf("UP-TO-DATE %s", skill.Name)
				continue
			}
			logf("STALE %s — updating", skill.Name)

			// Bump version and build updated document
			curVersion, _ := remoteContent["version"].(string)
			curVersionedAt, _ := remoteContent["versionedAt"].(string)
			newVersion, newVersionedAt := bumpSkillVersion(curVersion, curVersionedAt)

			snapshot, _ := json.Marshal(map[string]any{
				"version":    curVersion,
				"versionedAt": curVersionedAt,
				"content":    remoteContent["content"],
			})
			var history []json.RawMessage
			if h, _ := json.Marshal(remoteContent["versionHistory"]); len(h) > 2 {
				json.Unmarshal(h, &history)
			}
			history = append(history, json.RawMessage(snapshot))

			remoteContent["content"] = skill.Content
			remoteContent["description"] = skill.Description
			remoteContent["category"] = skill.Category
			remoteContent["tags"] = skill.Tags
			remoteContent["tools"] = skill.Tools
			remoteContent["model"] = skill.Model
			remoteContent["summary"] = skill.Summary
			remoteContent["bodyLineCount"] = skill.BodyLineCount
			remoteContent["uploadedAt"] = skill.UploadedAt
			remoteContent["source"] = cfg.Source
			remoteContent["version"] = newVersion
			remoteContent["versionedAt"] = newVersionedAt
			remoteContent["versionHistory"] = history
			remoteContent["context_triggers"] = []string{}
			remoteContent["depends_on"] = []string{}

			lockVer, err := client.getDocVersion(existingID)
			if err != nil {
				logf("ERROR get lock version for %s: %v", skill.Name, err)
				continue
			}
			if err := client.updateSkillContentRaw(existingID, lockVer, remoteContent); err != nil {
				logf("ERROR updating %s: %v", skill.Name, err)
				continue
			}
			logf("OK    updated: %s → v%s", skill.Name, newVersion)

			if cfg.AnthropicKey != "" {
				enrichAndPatch(client, existingID, skill, allSkillNames, cfg)
			}
			allSkillNames = append(allSkillNames, skill.Name)
			uploaded++
			continue
		}

		// New skill
		if cfg.DryRun {
			logf("DRY   would upload: %s (%s)", skill.Name, skill.Category)
			uploaded++
			continue
		}
		id, err := client.uploadSkill(skill)
		if err != nil {
			logf("ERROR uploading %s: %v", skill.Name, err)
			continue
		}
		logf("OK    uploaded: %s → doc %s", skill.Name, id)
		existingByName[strings.ToLower(skill.Name)] = id

		if cfg.AnthropicKey != "" {
			enrichAndPatch(client, id, skill, allSkillNames, cfg)
		}
		allSkillNames = append(allSkillNames, skill.Name)
		uploaded++
	}

	if uploaded == 0 {
		logf("No new skills to upload.")
	} else {
		verb := ""
		if cfg.DryRun {
			verb = "would be "
		}
		logf("Done. %d skill(s) %suploaded.", uploaded, verb)
	}
	return uploaded
}

// ── Main ──────────────────────────────────────────────────────────────────────

func main() {
	var (
		configPath     = flag.String("config", "", "Path to skill_watcher.toml (default: auto-detected)")
		directory      = flag.String("directory", "", "Directory to scan for SKILL.md files")
		token          = flag.String("token", "", "Dynatrace platform token (dt0s16.XXX)")
		source         = flag.String("source", "", `Skill source label, e.g. "Claude Code"`)
		baseURL        = flag.String("base-url", "", "Dynatrace environment base URL")
		interval       = flag.Int("interval", -1, "Poll interval in seconds (default: 60). 0 = run once and exit.")
		dryRun         = flag.Bool("dry-run", false, "Report what would be uploaded; do not POST")
		anthropicKey   = flag.String("anthropic-key", "", "Anthropic API key for enriching context_triggers and depends_on")
		anthropicModel = flag.String("anthropic-model", "", "Anthropic model for enrichment (default: claude-haiku-4-5-20251001)")
	)
	flag.Parse()

	cfgPath := findConfigFile(*configPath)
	cfg, err := buildConfig(cfgPath, map[string]string{})
	if err != nil {
		fmt.Fprintln(os.Stderr, "ERROR:", err)
		os.Exit(1)
	}

	// Apply CLI overrides (only when explicitly set)
	if *directory != "" {
		cfg.Directory = expandHome(*directory)
	}
	if *token != "" {
		cfg.Token = *token
	}
	if *source != "" {
		cfg.Source = *source
	}
	if *baseURL != "" {
		cfg.BaseURL = *baseURL
	}
	if *interval >= 0 {
		cfg.Interval = *interval
	}
	if *dryRun {
		cfg.DryRun = true
	}
	if *anthropicKey != "" {
		cfg.AnthropicKey = *anthropicKey
	}
	if *anthropicModel != "" {
		cfg.AnthropicModel = *anthropicModel
	}

	if cfg.Directory == "" {
		fmt.Fprintln(os.Stderr, "ERROR: --directory is required (or set directory in skill_watcher.toml)")
		os.Exit(1)
	}
	if cfg.Token == "" {
		fmt.Fprintln(os.Stderr, "ERROR: --token is required (or set token in skill_watcher.toml)")
		os.Exit(1)
	}
	if info, err := os.Stat(cfg.Directory); err != nil || !info.IsDir() {
		fmt.Fprintf(os.Stderr, "ERROR: directory not found: %s\n", cfg.Directory)
		os.Exit(1)
	}

	client := newDTClient(cfg.BaseURL, cfg.Token)
	enrichMsg := "disabled (no anthropic_key)"
	if cfg.AnthropicKey != "" {
		enrichMsg = fmt.Sprintf("enabled (%s)", cfg.AnthropicModel)
	}
	logf("skill_watcher build=%s starting — dir=%s source='%s' interval=%ds dry_run=%v enrich=%s",
		buildVersion, cfg.Directory, cfg.Source, cfg.Interval, cfg.DryRun, enrichMsg)

	if cfg.Interval == 0 {
		runOnce(client, cfg)
		return
	}
	for {
		runOnce(client, cfg)
		logf("Sleeping %ds ...", cfg.Interval)
		time.Sleep(time.Duration(cfg.Interval) * time.Second)
	}
}
