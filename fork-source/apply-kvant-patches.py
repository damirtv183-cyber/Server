#!/usr/bin/env python3
"""
KvantCore Smart NMS Patcher & Anchor Scanner (stdlib only, Folia-safe).

Modes:
  - dry-run: scans cloned Paper/Folia upstream tree for NMS target classes,
             records exact file paths, anchor line numbers, and compact
             source snippets (±8 lines) in patch-report.json.
  - apply:   runs the same scan AND applies strictly-verified, idempotent,
             brace-balanced, Folia-safe rewrites (with automatic rollback on
             any structural check failure).
"""

from __future__ import annotations

import argparse
import json
import os
import re
import sys
from pathlib import Path
from typing import Any

TARGET_SPECS: list[dict[str, Any]] = [
    {
        "id": "shared-chunk-cache",
        "patch": "0001-shared-encoded-chunk-cache.patch",
        "filename": "PlayerChunkSender.java",
        "pathSuffix": "net/minecraft/server/network/PlayerChunkSender.java",
        "anchors": [
            r"\bsendChunk\s*\(",
            r"\bClientboundLevelChunkWithLightPacket\b",
        ],
    },
    {
        "id": "zero-alloc-hopper",
        "patch": "0002-zero-alloc-hopper-and-redstone.patch",
        "filename": "HopperBlockEntity.java",
        "pathSuffix": "net/minecraft/world/level/block/entity/HopperBlockEntity.java",
        "anchors": [
            r"\bgetContainerAt\s*\(",
            r"BlockPos\.containing\s*\(",
            r"\bpushItemsTick\s*\(",
        ],
    },
    {
        "id": "redstone-evaluator",
        "patch": "0002-zero-alloc-hopper-and-redstone.patch",
        "filename": "ExperimentalRedstoneWireEvaluator.java",
        "pathSuffix": "net/minecraft/world/level/redstone/ExperimentalRedstoneWireEvaluator.java",
        "anchors": [
            r"\bupdatePowerStrength\s*\(",
            r"HashSet<BlockPos>|ObjectLinkedOpenHashSet|ArrayDeque",
        ],
    },
    {
        "id": "delta-entity-tracker",
        "patch": "0003-delta-entity-tracker.patch",
        "filename": "ServerEntity.java",
        "pathSuffix": "net/minecraft/server/level/ServerEntity.java",
        "anchors": [
            r"\bsendChanges\s*\(",
            r"ClientboundMoveEntityPacket",
            r"sendToTrackingPlayers|broadcastAndSend|broadcast\s*\(",
        ],
    },
    {
        "id": "netty-batch-flush",
        "patch": "0004-netty-batch-flush.patch",
        "filename": "Connection.java",
        "pathSuffix": "net/minecraft/network/Connection.java",
        "anchors": [
            r"\bdoSendPacket\s*\(",
            r"\bflushQueue\s*\(",
            r"\.writeAndFlush\s*\(",
        ],
    },
    {
        "id": "flat-poi-cache",
        "patch": "0005-flat-poi-cache.patch",
        "filename": "PoiManager.java",
        "pathSuffix": "net/minecraft/world/entity/ai/village/poi/PoiManager.java",
        "anchors": [
            r"\bfindClosest\s*\(",
            r"\bgetInRange\s*\(",
        ],
    },
    {
        "id": "flat-poi-section",
        "patch": "0005-flat-poi-cache.patch",
        "filename": "PoiSection.java",
        "pathSuffix": "net/minecraft/world/entity/ai/village/poi/PoiSection.java",
        "anchors": [
            r"\brecords\b",
            r"\bgetRecords\s*\(",
        ],
    },
]

SKIP_DIRS = {".git", "build", ".gradle", "test", "tests"}


def find_java_files(root: Path, target_names: set[str]) -> dict[str, list[Path]]:
    found: dict[str, list[Path]] = {name: [] for name in target_names}
    for dirpath, dirnames, filenames in os.walk(root):
        dirnames[:] = [d for d in dirnames if d not in SKIP_DIRS]
        for fname in filenames:
            if fname in target_names:
                found[fname].append(Path(dirpath) / fname)
    for name in found:
        found[name].sort()
    return found


def pick_primary_file(paths: list[Path], path_suffix: str) -> Path | None:
    if not paths:
        return None
    norm_suffix = path_suffix.replace("\\", "/")
    for p in paths:
        if p.as_posix().endswith(norm_suffix):
            return p
    return paths[0]


def scan_anchors(path: Path, patterns: list[str]) -> tuple[dict[str, list[int]], dict[str, str]]:
    lines = path.read_text(encoding="utf-8", errors="replace").splitlines()
    hits: dict[str, list[int]] = {}
    snippets: dict[str, str] = {}
    for pat in patterns:
        compiled = re.compile(pat)
        matched = [i + 1 for i, line in enumerate(lines) if compiled.search(line)]
        hits[pat] = matched[:12]
        if matched:
            center = matched[0]
            start = max(1, center - 4)
            end = min(len(lines), center + 12)
            snippet_lines = [f"{ln}: {lines[ln - 1]}" for ln in range(start, end + 1)]
            snippets[f"L{center}"] = "\n".join(snippet_lines)
    return hits, snippets


def braces_balanced(source: str) -> bool:
    depth = 0
    in_str = False
    in_char = False
    in_line_comment = False
    in_block_comment = False
    i = 0
    n = len(source)
    while i < n:
        c = source[i]
        nxt = source[i + 1] if i + 1 < n else ""
        if in_line_comment:
            if c == "\n":
                in_line_comment = False
        elif in_block_comment:
            if c == "*" and nxt == "/":
                in_block_comment = False
                i += 1
        elif in_str:
            if c == "\\":
                i += 1
            elif c == '"':
                in_str = False
        elif in_char:
            if c == "\\":
                i += 1
            elif c == "'":
                in_char = False
        else:
            if c == "/" and nxt == "/":
                in_line_comment = True
                i += 1
            elif c == "/" and nxt == "*":
                in_block_comment = True
                i += 1
            elif c == '"':
                in_str = True
            elif c == "'":
                in_char = True
            elif c == "{":
                depth += 1
            elif c == "}":
                depth -= 1
                if depth < 0:
                    return False
        i += 1
    return depth == 0


def find_enclosing_method_span(source: str, pos: int) -> tuple[int, int] | None:
    """Find the { ... } block of the enclosing method containing byte offset pos."""
    # Walk forward/backward tracking brace depth relative to class depth=1
    depth = 0
    in_str = False
    in_char = False
    in_line_comment = False
    in_block_comment = False
    method_start: int | None = None
    i = 0
    n = len(source)
    while i < n:
        c = source[i]
        nxt = source[i + 1] if i + 1 < n else ""
        if in_line_comment:
            if c == "\n":
                in_line_comment = False
        elif in_block_comment:
            if c == "*" and nxt == "/":
                in_block_comment = False
                i += 1
        elif in_str:
            if c == "\\":
                i += 1
            elif c == '"':
                in_str = False
        elif in_char:
            if c == "\\":
                i += 1
            elif c == "'":
                in_char = False
        else:
            if c == "/" and nxt == "/":
                in_line_comment = True
                i += 1
            elif c == "/" and nxt == "*":
                in_block_comment = True
                i += 1
            elif c == '"':
                in_str = True
            elif c == "'":
                in_char = True
            elif c == "{":
                depth += 1
                if depth == 2:
                    method_start = i
            elif c == "}":
                if depth == 2 and method_start is not None:
                    if method_start <= pos <= i:
                        return method_start, i + 1
                    method_start = None
                depth -= 1
        i += 1
    return None


def is_pos_var_readonly(after_decl: str, pos_var: str) -> tuple[bool, str]:
    """Verify pos_var is never returned and only passed to safe read-only world/block lookups."""
    if re.search(rf"\breturn\s+{re.escape(pos_var)}\b", after_decl):
        return False, f"{pos_var} is returned from method"
    if re.search(rf"\b{re.escape(pos_var)}\s*=", after_decl):
        return False, f"{pos_var} is reassigned"

    safe_prefix_re = re.compile(
        r"(?:\.(?:getBlockState|getBlockEntity|getBlockStateIfLoaded|getBlockEntityIfLoaded|"
        r"isInWorldBounds|getFluidState|isEmptyBlock|isLoaded)\s*\(\s*$)"
    )
    safe_member_re = re.compile(r"^\s*\.(?:getX|getY|getZ)\s*\(")

    for u in re.finditer(rf"\b{re.escape(pos_var)}\b", after_decl):
        prefix = after_decl[max(0, u.start() - 48):u.start()]
        suffix = after_decl[u.end():min(len(after_decl), u.end() + 24)]
        if safe_prefix_re.search(prefix) or safe_member_re.match(suffix):
            continue
        return False, f"{pos_var} passed to unverified call near `{prefix.strip()[-28:]}{pos_var}{suffix.strip()[:20]}`"
    return True, "ok"


def try_apply_hopper_mutable_pos(path: Path) -> tuple[str, str]:
    """
    Strictly-safe, Folia-isolated zero-alloc rewrite inside HopperBlockEntity.
    Works across 1.21.4, 1.21.11, and 26.3.x regardless of @Nullable/final/multiline
    method signatures by matching `BlockPos.containing(x, y, z)` directly inside
    its enclosing method and verifying full escape safety!
    """
    src = path.read_text(encoding="utf-8")
    if "KVANT_HOPPER_POS" in src:
        return "already-applied", "KVANT_HOPPER_POS already present"

    # Match local declaration: [final] BlockPos pos = BlockPos.containing(x, y, z);
    assign_re = re.compile(
        r"([ \t]*)(?:final\s+)?BlockPos\s+(\w+)\s*=\s*BlockPos\.containing\(\s*([^,;()]+?)\s*,\s*([^,;()]+?)\s*,\s*([^,;()]+?)\s*\)\s*;"
    )

    matches = list(assign_re.finditer(src))
    if not matches:
        # Also report any raw BlockPos.containing(...) lines to make diagnosis instant
        raw_hits = [
            f"L{idx + 1}: {ln.strip()}"
            for idx, ln in enumerate(src.splitlines())
            if "BlockPos.containing" in ln
        ]
        detail = "; ".join(raw_hits[:4]) if raw_hits else "none"
        return "skipped", f"no assignable BlockPos.containing(...) declaration ({detail})"

    replaced_vars: list[str] = []
    skipped_reasons: list[str] = []
    candidate = src

    # Process from bottom to top so earlier byte offsets stay valid
    for m in reversed(matches):
        span = find_enclosing_method_span(candidate, m.start())
        if not span:
            skipped_reasons.append(f"{m.group(2)}: enclosing method not found")
            continue
        _, method_end = span
        after_decl = candidate[m.end():method_end]
        pos_var = m.group(2)
        safe, reason = is_pos_var_readonly(after_decl, pos_var)
        if not safe:
            skipped_reasons.append(reason)
            continue
        indent, ax, ay, az = m.group(1), m.group(3), m.group(4), m.group(5)
        replacement = (
            f"{indent}final BlockPos.MutableBlockPos {pos_var} = KVANT_HOPPER_POS.get().set("
            f"net.minecraft.util.Mth.floor({ax}), "
            f"net.minecraft.util.Mth.floor({ay}), "
            f"net.minecraft.util.Mth.floor({az}));"
        )
        candidate = candidate[:m.start()] + replacement + candidate[m.end():]
        replaced_vars.append(pos_var)

    if not replaced_vars:
        return "skipped", "; ".join(skipped_reasons) or "no safe BlockPos.containing site matched"

    cls_match = re.search(r"public\s+(?:final\s+)?class\s+HopperBlockEntity\b[^{]*\{", candidate)
    if not cls_match:
        return "skipped", "HopperBlockEntity class header not found"

    field_decl = (
        "\n    // KvantCore Folia-safe zero-alloc BlockPos reuse for hopper lookups\n"
        "    private static final ThreadLocal<BlockPos.MutableBlockPos> KVANT_HOPPER_POS = "
        "ThreadLocal.withInitial(BlockPos.MutableBlockPos::new);\n"
    )
    candidate = candidate[:cls_match.end()] + field_decl + candidate[cls_match.end():]

    if not braces_balanced(candidate):
        return "rolled-back", "brace balance check failed after rewrite"

    backup = path.with_suffix(path.suffix + ".kvant.bak")
    backup.write_text(src, encoding="utf-8")
    path.write_text(candidate, encoding="utf-8")
    note = f"Replaced {', '.join(reversed(replaced_vars))} with ThreadLocal<BlockPos.MutableBlockPos>"
    if skipped_reasons:
        note += f" (skipped: {'; '.join(skipped_reasons)})"
    return "applied", note


def render_markdown(report: dict[str, Any]) -> str:
    lines = [
        f"## KvantCore NMS Patch Report (`{report['mode']}`)",
        "",
        f"- **Upstream:** `{report['upstream']}`",
        f"- **Auto-patches applied:** **{report['appliedCount']}**",
        f"- **Targets located:** **{report['foundCount']} / {len(report['targets'])}**",
        "",
        "| Target | File | Matches | Auto-Patch Status | Details |",
        "| --- | --- | --- | --- | --- |",
    ]
    for item in report["targets"]:
        file_disp = item["files"][0] if item["files"] else "*(not found)*"
        total_hits = sum(len(v) for v in item["anchors"].values())
        lines.append(
            f"| `{item['id']}` | `{file_disp}` | {total_hits} | `{item['patchStatus']}` | {item['patchMessage']} |"
        )
    lines.append("")
    lines.append(
        "> Safe auto-patches only rewrite strictly verified, Folia-isolated lines. "
        "Exact context snippets for all anchors are saved in `patch-report.json` under `anchorSnippets`."
    )
    return "\n".join(lines) + "\n"


def main() -> int:
    parser = argparse.ArgumentParser(description="KvantCore Smart NMS Patcher")
    parser.add_argument("--upstream", required=True, help="Path to cloned Paper/Folia directory")
    parser.add_argument("--mode", choices=["dry-run", "apply"], default="dry-run")
    parser.add_argument("--report", default="patch-report.json")
    parser.add_argument("--summary", default="patch-report.md")
    args = parser.parse_args()

    upstream = Path(args.upstream).resolve()
    if not upstream.is_dir():
        print(f"ERROR: upstream directory not found: {upstream}", file=sys.stderr)
        return 2

    target_names = {spec["filename"] for spec in TARGET_SPECS}
    found_map = find_java_files(upstream, target_names)

    results: list[dict[str, Any]] = []
    applied_count = 0
    found_count = 0

    for spec in TARGET_SPECS:
        paths = found_map.get(spec["filename"], [])
        primary = pick_primary_file(paths, spec["pathSuffix"])
        rel_paths = [str(p.relative_to(upstream)) for p in paths]
        anchors: dict[str, list[int]] = {}
        snippets: dict[str, str] = {}
        patch_status = "audit-only"
        patch_message = f"See fork-source/patches/{spec['patch']}"

        if primary is not None:
            found_count += 1
            anchors, snippets = scan_anchors(primary, spec["anchors"])
            if args.mode == "apply" and spec["id"] == "zero-alloc-hopper":
                patch_status, patch_message = try_apply_hopper_mutable_pos(primary)
                if patch_status == "applied":
                    applied_count += 1
        else:
            patch_status = "not-found"
            patch_message = "File absent in this upstream layout/version"

        results.append(
            {
                "id": spec["id"],
                "patch": spec["patch"],
                "filename": spec["filename"],
                "primaryFile": str(primary.relative_to(upstream)) if primary else None,
                "files": rel_paths,
                "anchors": anchors,
                "anchorSnippets": snippets,
                "patchStatus": patch_status,
                "patchMessage": patch_message,
            }
        )

    report = {
        "upstream": str(args.upstream),
        "mode": args.mode,
        "appliedCount": applied_count,
        "foundCount": found_count,
        "targets": results,
    }

    Path(args.report).write_text(json.dumps(report, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    md = render_markdown(report)
    Path(args.summary).write_text(md, encoding="utf-8")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
