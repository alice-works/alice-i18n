#!/usr/bin/env python3
"""Validate all Alice i18n JSON dictionaries (stdlib-only)."""

from __future__ import annotations

import json
import pathlib
import re
import sys

PLACEHOLDER_RE = re.compile(r"\{[a-zA-Z0-9_]+\}")
ROOT = pathlib.Path(__file__).resolve().parent.parent


def load_locales() -> list[str]:
    locales_path = ROOT / "locales.json"
    data = json.loads(locales_path.read_text(encoding="utf-8"))
    if not isinstance(data, list) or not data or not all(isinstance(x, str) and x for x in data):
        raise SystemExit("ERROR: locales.json must be a non-empty array of locale strings")
    return data


def main() -> int:
    locales = load_locales()
    files = sorted((ROOT / "messages").glob("*.json")) + sorted((ROOT / "plugins").glob("*.json"))
    if not files:
        print("ERROR: no JSON files found under messages/ or plugins/", file=sys.stderr)
        return 1

    seen: dict[str, str] = {}
    errors: list[str] = []

    for path in files:
        rel = path.relative_to(ROOT).as_posix()
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
        except json.JSONDecodeError as exc:
            errors.append(f"{rel}: invalid JSON ({exc})")
            continue

        if not isinstance(data, dict):
            errors.append(f"{rel}: top-level value must be a JSON object")
            continue

        for key, entry in data.items():
            if not isinstance(key, str) or not key:
                errors.append(f"{rel}: invalid empty key")
                continue
            if key in seen:
                errors.append(f"{rel}: duplicate key '{key}' (already defined in {seen[key]})")
                continue
            seen[key] = rel

            if not isinstance(entry, dict):
                errors.append(f"{rel}: key '{key}' must map to an object")
                continue

            extra = sorted(set(entry.keys()) - set(locales))
            if extra:
                errors.append(f"{rel}: key '{key}' has unknown locales {extra}")

            missing_or_empty = [
                loc for loc in locales if not isinstance(entry.get(loc), str) or len(entry[loc]) == 0
            ]
            if missing_or_empty:
                errors.append(f"{rel}: key '{key}' missing/empty locales {missing_or_empty}")
                continue

            base_vars = set(PLACEHOLDER_RE.findall(entry[locales[0]]))
            for loc in locales[1:]:
                cur_vars = set(PLACEHOLDER_RE.findall(entry[loc]))
                if cur_vars != base_vars:
                    errors.append(
                        f"{rel}: key '{key}' placeholder mismatch in '{loc}' "
                        f"(expected {sorted(base_vars)}, got {sorted(cur_vars)})"
                    )

    if errors:
        for line in errors:
            print(f"ERROR: {line}", file=sys.stderr)
        print(f"FAILED: {len(errors)} error(s) across {len(files)} files", file=sys.stderr)
        return 1

    print(f"OK: {len(seen)} keys across {len(files)} files ({', '.join(locales)})")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
