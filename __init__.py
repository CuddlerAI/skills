"""Hermes Agent adapter for the Cuddler plugin.

Hermes loads this file when the plugin is enabled. It registers every skill in skills/ under the plugin's namespace,
so the agent finds them as cuddler:<skill> (cuddler:cuddler-setup, for example) and the user can type
/cuddler:<skill>. The plugin adds no tools and no hooks: the Cuddler tools come from the Cuddler MCP server, which the
user adds to Hermes from .mcp.hermes.yaml and signs in to, as after-install.md and docs/hermes.md describe.
"""

from pathlib import Path

SKILLS_DIR = Path(__file__).resolve().parent / "skills"


def _simple_frontmatter(block):
    """Top-level `key: value` lines, for a Hermes without PyYAML. Quoted values lose their quotes."""
    data = {}
    for line in block.splitlines():
        key, sep, value = line.partition(":")
        if not sep or not key or line[:1].isspace():
            continue
        value = value.strip()
        if len(value) >= 2 and value[0] == value[-1] == "'":
            value = value[1:-1].replace("''", "'")
        elif len(value) >= 2 and value[0] == value[-1] == '"':
            value = value[1:-1]
        data[key.strip()] = value
    return data


def _frontmatter(text):
    """The YAML frontmatter of a SKILL.md as a dict; {} when it has none."""
    if not text.startswith("---"):
        return {}
    end = text.find("\n---", 3)
    if end < 0:
        return {}
    block = text[3:end].strip("\n")
    try:
        import yaml
    except ImportError:
        return _simple_frontmatter(block)
    try:
        data = yaml.safe_load(block)
    except yaml.YAMLError:
        return _simple_frontmatter(block)
    return data if isinstance(data, dict) else {}


def register(ctx):
    """Register each skill folder that holds a SKILL.md, with its description, as cuddler:<folder>."""
    for folder in sorted(SKILLS_DIR.iterdir()):
        skill = folder / "SKILL.md"
        if not folder.is_dir() or not skill.is_file():
            continue
        meta = _frontmatter(skill.read_text(encoding="utf-8"))
        ctx.register_skill(folder.name, skill, description=str(meta.get("description", "")), frontmatter=meta)
