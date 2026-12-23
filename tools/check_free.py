#!/usr/bin/env python3
"""Verify Bunkline stays free, ad-free, offline-first, and free of tracking SDKs."""

from pathlib import Path
import re
import sys

ROOT = Path(__file__).resolve().parent.parent

FORBIDDEN_PATTERNS = [
    (r"googlesyndication\.com|doubleclick\.net|admob|adsense", "advertising SDK/domain"),
    (r"google-analytics\.com|googletagmanager\.com|gtag\(|mixpanel|amplitude\.com|segment\.io|posthog|sentry\.io|hotjar", "analytics/telemetry SDK"),
    (r"fonts\.googleapis\.com|fonts\.gstatic\.com", "external font CDN"),
    (r"cdn\.jsdelivr\.net|unpkg\.com|cdnjs\.cloudflare\.com", "external script CDN"),
    (r"firebaseapp\.com|firebaseio\.com|supabase\.co|clerk\.dev|auth0\.com", "cloud/auth backend dependency"),
]

CHECK_PATHS = [
    ROOT / "index.html",
    ROOT / "src",
    ROOT / "package.json",
]

DIST_DIR = ROOT / "dist"


def iter_text_files(base: Path):
    if base.is_file():
        yield base
        return
    if not base.exists():
        return
    for p in base.rglob("*"):
        if p.is_file() and p.suffix.lower() in {".ts", ".tsx", ".js", ".mjs", ".css", ".html", ".json", ".webmanifest"}:
            yield p


def main() -> int:
    errors: list[str] = []
    targets = list(CHECK_PATHS)
    if DIST_DIR.exists():
        targets.append(DIST_DIR)

    for target in targets:
        for file_path in iter_text_files(target):
            # Allow test files to mention dummy strings if needed
            if file_path.name.endswith(".test.ts"):
                continue
            try:
                content = file_path.read_text(encoding="utf-8", errors="ignore")
            except OSError as exc:
                errors.append(f"Could not read {file_path}: {exc}")
                continue
            for pattern, label in FORBIDDEN_PATTERNS:
                if re.search(pattern, content, flags=re.IGNORECASE):
                    rel = file_path.relative_to(ROOT)
                    errors.append(f"{rel}: matched forbidden {label} ({pattern})")

    if errors:
        print("check_free.py FAILED:")
        for e in errors:
            print(f"  - {e}")
        return 1

    scope = "src + index.html + package.json + dist" if DIST_DIR.exists() else "src + index.html + package.json"
    print(f"check_free.py OK ({scope}): no ads, analytics, external font CDNs, or cloud backends found.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
