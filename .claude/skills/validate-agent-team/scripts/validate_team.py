#!/usr/bin/env python3
"""Validate the AeroTrack agent team configuration.

Run from the repository root:  python3 .claude/skills/validate-agent-team/scripts/validate_team.py
Exit code 0 when no ERROR is found.
"""
import glob
import os
import re
import sys

try:
    import yaml  # PyYAML
except ImportError:  # pragma: no cover
    print("ERROR: PyYAML is required (pip install pyyaml)")
    sys.exit(2)

ROOT = os.getcwd()
AGENTS_DIR = os.path.join(ROOT, ".claude", "agents")
SKILLS_DIR = os.path.join(ROOT, ".claude", "skills")
KNOWLEDGE_DIR = os.path.join(ROOT, "knowledge")
MODELS = {"opus", "sonnet", "haiku"}
CORE_SKILLS = {"aerotrack-domain-primer", "aviation-compliance-guardrails",
               "knowledge-folder-protocol", "agent-handoff-protocol"}
REQUIRED_DOCS = ["CLAUDE.md", "docs/expert-roster.md", "docs/agent-brains.md",
                 "docs/skills-matrix.md", "docs/how-to-talk-to-your-experts.md"]
SECRET_PATTERNS = [
    re.compile(r"sk-ant-[A-Za-z0-9_-]{10,}"),
    re.compile(r"sk-[A-Za-z0-9]{32,}"),
    re.compile(r"AKIA[0-9A-Z]{16}"),
    re.compile(r"ghp_[A-Za-z0-9]{30,}"),
    re.compile(r"github_pat_[A-Za-z0-9_]{30,}"),
    re.compile(r"-----BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY-----"),
    re.compile(r"xox[baprs]-[A-Za-z0-9-]{10,}"),
]

errors, warnings = [], []


def err(msg):
    errors.append(msg)


def warn(msg):
    warnings.append(msg)


def frontmatter(path):
    with open(path, encoding="utf-8") as f:
        text = f.read()
    if not text.startswith("---\n"):
        return None, text
    end = text.find("\n---", 4)
    if end == -1:
        return None, text
    try:
        data = yaml.safe_load(text[4:end]) or {}
    except yaml.YAMLError as e:
        err(f"{os.path.relpath(path)}: YAML does not parse: {e}")
        return None, text
    return data, text[end + 4:]


def as_list(value):
    if value is None:
        return []
    if isinstance(value, list):
        return [str(v).strip() for v in value]
    return [v.strip() for v in str(value).split(",") if v.strip()]


# ---- skills -----------------------------------------------------------------
skills = {}
for path in sorted(glob.glob(os.path.join(SKILLS_DIR, "*", "SKILL.md"))):
    name = os.path.basename(os.path.dirname(path))
    fm, _ = frontmatter(path)
    if fm is None:
        err(f"skill {name}: missing or invalid frontmatter")
        continue
    if not fm.get("description"):
        err(f"skill {name}: missing description")
    elif len(str(fm.get("description")) + str(fm.get("when_to_use", ""))) > 1536:
        warn(f"skill {name}: description + when_to_use exceeds 1,536 characters (will be truncated)")
    if fm.get("name") and fm["name"] != name:
        warn(f"skill {name}: frontmatter name '{fm['name']}' differs from directory name")
    skills[name] = fm
for d in sorted(glob.glob(os.path.join(SKILLS_DIR, "*"))):
    if os.path.isdir(d) and not os.path.exists(os.path.join(d, "SKILL.md")):
        err(f"skill directory {os.path.basename(d)} has no SKILL.md")

# ---- agents -----------------------------------------------------------------
agents = {}
used_skills = set()
for path in sorted(glob.glob(os.path.join(AGENTS_DIR, "*.md"))):
    fname = os.path.splitext(os.path.basename(path))[0]
    fm, body = frontmatter(path)
    if fm is None:
        err(f"agent file {fname}.md: missing or invalid frontmatter (opening --- must be line 1)")
        continue
    name = fm.get("name")
    if not name:
        err(f"agent {fname}: missing name")
        continue
    if not re.fullmatch(r"[a-z0-9][a-z0-9-]*", str(name)):
        err(f"agent {name}: name must be lowercase letters, digits and hyphens")
    if name != fname:
        warn(f"agent {name}: file name {fname}.md differs from name")
    if not fm.get("description"):
        err(f"agent {name}: missing description")
    if fm.get("model") not in MODELS:
        err(f"agent {name}: model '{fm.get('model')}' is not one of {sorted(MODELS)}")
    tools = as_list(fm.get("tools")) if "tools" in fm else []
    if "tools" in fm and "Skill" not in tools:
        warn(f"agent {name}: tools list omits Skill; it cannot load non-preloaded skills")
    agent_skills = as_list(fm.get("skills"))
    if len(agent_skills) > 32:
        err(f"agent {name}: more than 32 preloaded skills")
    missing_core = CORE_SKILLS - set(agent_skills)
    if missing_core:
        err(f"agent {name}: missing core skills {sorted(missing_core)}")
    for s in agent_skills:
        used_skills.add(s)
        if s not in skills:
            err(f"agent {name}: preloaded skill '{s}' not found at .claude/skills/{s}/SKILL.md")
        elif str(skills[s].get("disable-model-invocation", "false")).lower() in ("true", "yes", "on", "1"):
            err(f"agent {name}: skill '{s}' sets disable-model-invocation and cannot be preloaded")
    kreadme = os.path.join(KNOWLEDGE_DIR, name, "README.md")
    if not os.path.exists(kreadme):
        err(f"agent {name}: knowledge folder README missing at knowledge/{name}/README.md")
    if f"knowledge/{name}/" not in body:
        err(f"agent {name}: system prompt does not instruct reading knowledge/{name}/")
    if "docs/" not in body:
        warn(f"agent {name}: system prompt does not reference research in docs/")
    agents[name] = {"fm": fm, "tools": tools}

for s in sorted(set(skills) - used_skills):
    warn(f"skill {s}: not preloaded by any agent (still invocable via the Skill tool)")

# ---- orchestrator allowlist ------------------------------------------------
orch = agents.get("orchestrator")
if not orch:
    err("orchestrator agent missing")
else:
    raw = str(orch["fm"].get("tools", ""))
    m = re.search(r"Agent\(([^)]*)\)", raw)
    if not m:
        err("orchestrator: tools must include Agent(<allowlist>)")
    else:
        allow = {a.strip() for a in m.group(1).split(",") if a.strip()}
        for a in sorted(allow - set(agents)):
            err(f"orchestrator: allowlist references unknown agent '{a}'")
        for a in sorted(set(agents) - allow - {"orchestrator"}):
            err(f"orchestrator: agent '{a}' missing from Agent(...) allowlist")

meta = agents.get("meta-agent")
if not meta:
    err("meta-agent missing")
else:
    for t in ("Write", "Edit"):
        if t not in meta["tools"]:
            err(f"meta-agent: needs {t} tool to create and improve agents/skills")

# ---- knowledge folders without agents ---------------------------------------
for d in sorted(glob.glob(os.path.join(KNOWLEDGE_DIR, "*"))):
    if os.path.isdir(d) and os.path.basename(d) not in agents:
        warn(f"knowledge folder {os.path.basename(d)} has no matching agent")

# ---- required docs ------------------------------------------------------------
for doc in REQUIRED_DOCS:
    if not os.path.exists(os.path.join(ROOT, doc)):
        err(f"required document missing: {doc}")

# ---- secrets scan -------------------------------------------------------------
scan = (glob.glob(os.path.join(ROOT, ".claude", "**", "*"), recursive=True)
        + glob.glob(os.path.join(KNOWLEDGE_DIR, "**", "*"), recursive=True)
        + glob.glob(os.path.join(ROOT, "docs", "**", "*"), recursive=True)
        + [os.path.join(ROOT, "CLAUDE.md")])
for path in scan:
    if not os.path.isfile(path) or path.endswith(".py"):
        continue
    try:
        with open(path, encoding="utf-8") as f:
            text = f.read()
    except (UnicodeDecodeError, OSError):
        continue
    for pat in SECRET_PATTERNS:
        if pat.search(text):
            err(f"possible secret in {os.path.relpath(path)} (pattern {pat.pattern[:20]}...)")

# ---- report -------------------------------------------------------------------
models = {}
for n, a in agents.items():
    models.setdefault(a["fm"].get("model"), []).append(n)
print(f"Agents: {len(agents)}  Skills: {len(skills)}  Knowledge folders: "
      f"{len([d for d in glob.glob(os.path.join(KNOWLEDGE_DIR, '*')) if os.path.isdir(d)])}")
for m in sorted(models, key=str):
    print(f"  {m}: {len(models[m])} -> {', '.join(sorted(models[m]))}")
for w in warnings:
    print("WARNING:", w)
for e in errors:
    print("ERROR:", e)
print("RESULT:", "PASS" if not errors else f"FAIL ({len(errors)} errors)")
sys.exit(0 if not errors else 1)
