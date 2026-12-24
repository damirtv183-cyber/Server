#!/usr/bin/env python3
"""
KvantCore Smart NMS Patcher & Anchor Scanner v2 (stdlib only, Folia-safe).

Modes:
  - dry-run: scans cloned Paper/Folia upstream tree for 11 NMS hotspot classes,
             records exact file paths, anchor line numbers, and compact
             source snippets (±8 lines) in patch-report.json.
  - apply:   runs the same scan AND applies strictly-verified, idempotent,
             brace-balanced, Folia-safe zero-alloc rewrites (ThreadLocal
             BlockPos.MutableBlockPos + safe escape/lambda analysis +
             automatic rollback on any structural check failure).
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
        "autoBlockPos": False,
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
        "autoBlockPos": True,
        "className": "HopperBlockEntity",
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
        "autoBlockPos": False,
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
        "autoBlockPos": False,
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
        "autoBlockPos": False,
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
        "autoBlockPos": True,
        "className": "PoiManager",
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
        "autoBlockPos": False,
    },
    {
        "id": "zero-alloc-fluid",
        "patch": "0006-zero-alloc-blockpos-hotpaths.patch",
        "filename": "FlowingFluid.java",
        "pathSuffix": "net/minecraft/world/level/material/FlowingFluid.java",
        "anchors": [
            r"\bspread\s*\(",
            r"BlockPos\.containing\s*\(",
        ],
        "autoBlockPos": True,
        "className": "FlowingFluid",
    },
    {
        "id": "stream-free-collision",
        "patch": "0007-stream-free-entity-collision.patch",
        "filename": "LivingEntity.java",
        "pathSuffix": "net/minecraft/world/entity/LivingEntity.java",
        "anchors": [
            r"\bpushEntities\s*\(",
            r"BlockPos\.containing\s*\(",
        ],
        "autoBlockPos": True,
        "className": "LivingEntity",
    },
    {
        "id": "chunk-tick-hotpath",
        "patch": "0008-fast-math-and-chunk-tick.patch",
        "filename": "ServerChunkCache.java",
        "pathSuffix": "net/minecraft/server/level/ServerChunkCache.java",
        "anchors": [
            r"\btickChunks\s*\(",
            r"\bbroadcastChangedChunks\s*\(",
        ],
        "autoBlockPos": False,
    },
    {
        "id": "zero-alloc-item-xp-merge",
        "patch": "0009-zero-alloc-inventory-and-xp.patch",
        "filename": "ExperienceOrb.java",
        "pathSuffix": "net/minecraft/world/entity/ExperienceOrb.java",
        "anchors": [
            r"\bscanForEntities\s*\(",
            r"\btryMergeToExisting\s*\(",
            r"BlockPos\.containing\s*\(",
        ],
        "autoBlockPos": True,
        "className": "ExperienceOrb",
    },
    {
        "id": "zero-alloc-item-merge",
        "patch": "0009-zero-alloc-inventory-and-xp.patch",
        "filename": "ItemEntity.java",
        "pathSuffix": "net/minecraft/world/entity/item/ItemEntity.java",
        "anchors": [
            r"\bmergeWithNeighbours\s*\(",
            r"\btryToMerge\s*\(",
            r"BlockPos\.containing\s*\(",
        ],
        "autoBlockPos": True,
        "className": "ItemEntity",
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
    """Verify pos_var is never returned, never captured by a lambda, and only used in read-only lookups."""
    if re.search(rf"\breturn\s+{re.escape(pos_var)}\b", after_decl):
        return False, f"{pos_var} is returned"
    if re.search(rf"\b{re.escape(pos_var)}\s*=", after_decl):
        return False, f"{pos_var} is reassigned"
    if "->" in after_decl:
        return False, f"{pos_var} method contains lambda after decl"

    safe_prefix_re = re.compile(
        r"(?:\.(?:getBlockState|getBlockEntity|getBlockStateIfLoaded|getBlockEntityIfLoaded|"
        r"isInWorldBounds|getFluidState|isEmptyBlock|isLoaded)\s*\(\s*$)"
    )
    safe_member_re = re.compile(r"^\s*\.(?:getX|getY|getZ)\s*\(")

    uses = list(re.finditer(rf"\b{re.escape(pos_var)}\b", after_decl))
    if not uses:
        return False, f"{pos_var} unused after decl"

    for u in uses:
        prefix = after_decl[max(0, u.start() - 48):u.start()]
        suffix = after_decl[u.end():min(len(after_decl), u.end() + 24)]
        if safe_prefix_re.search(prefix) or safe_member_re.match(suffix):
            continue
        return False, f"{pos_var} unverified call near `{prefix.strip()[-24:]}{pos_var}{suffix.strip()[:18]}`"
    return True, "ok"


def try_apply_mutable_blockpos(path: Path, class_name: str, field_name: str) -> tuple[str, str, int]:
    """
    Strictly-safe, Folia-isolated zero-alloc rewrite using fully-qualified
    `java.lang.ThreadLocal`, `net.minecraft.core.BlockPos.MutableBlockPos`, and
    `net.minecraft.util.Mth.floor(...)` (requires ZERO new imports!).
    """
    src = path.read_text(encoding="utf-8")
    if field_name in src:
        return "already-applied", f"{field_name} already present", 0

    assign_re = re.compile(
        r"([ \t]*)(?:final\s+)?BlockPos\s+(\w+)\s*=\s*BlockPos\.containing\(\s*([^,;()]+?(?:\(\))?)\s*,\s*([^,;()]+?(?:\(\))?)\s*,\s*([^,;()]+?(?:\(\))?)\s*\)\s*;"
    )

    matches = list(assign_re.finditer(src))
    if not matches:
        return "no-safe-sites", "no assignable BlockPos.containing(x,y,z) local declaration", 0

    replaced_vars: list[str] = []
    skipped_reasons: list[str] = []
    candidate = src

    for m in reversed(matches):
        span = find_enclosing_method_span(candidate, m.start())
        if not span:
            skipped_reasons.append(f"{m.group(2)}: no enclosing method")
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
            f"{indent}final net.minecraft.core.BlockPos.MutableBlockPos {pos_var} = {field_name}.get().set("
            f"net.minecraft.util.Mth.floor({ax}), "
            f"net.minecraft.util.Mth.floor({ay}), "
            f"net.minecraft.util.Mth.floor({az}));"
        )
        candidate = candidate[:m.start()] + replacement + candidate[m.end():]
        replaced_vars.append(pos_var)

    if not replaced_vars:
        return "skipped", "; ".join(skipped_reasons[:3]) or "no safe BlockPos.containing site", 0

    cls_match = re.search(
        rf"public\s+(?:abstract\s+|final\s+)*class\s+{re.escape(class_name)}\b[^{{]*\{{",
        candidate,
    )
    if not cls_match:
        return "skipped", f"{class_name} class header not found", 0

    field_decl = (
        f"\n    // KvantCore Folia-safe zero-alloc BlockPos reuse\n"
        f"    private static final java.lang.ThreadLocal<net.minecraft.core.BlockPos.MutableBlockPos> {field_name} = "
        f"java.lang.ThreadLocal.withInitial(net.minecraft.core.BlockPos.MutableBlockPos::new);\n"
    )
    candidate = candidate[:cls_match.end()] + field_decl + candidate[cls_match.end():]

    if not braces_balanced(candidate):
        return "rolled-back", "brace balance check failed after rewrite", 0

    backup = path.with_suffix(path.suffix + ".kvant.bak")
    backup.write_text(src, encoding="utf-8")
    path.write_text(candidate, encoding="utf-8")
    note = f"Replaced {', '.join(reversed(replaced_vars))} ({len(replaced_vars)} site(s)) with ThreadLocal<MutableBlockPos>"
    if skipped_reasons:
        note += f" (skipped {len(skipped_reasons)})"
    return "applied", note, len(replaced_vars)


def render_markdown(report: dict[str, Any]) -> str:
    lines = [
        f"## KvantCore NMS Patch Report v2 (`{report['mode']}`)",
        "",
        f"- **Upstream:** `{report['upstream']}`",
        f"- **Auto-patches applied (files):** **{report['appliedCount']}** (**{report['totalSitesPatched']}** hot sites rewritten)",
        f"- **Targets located:** **{report['foundCount']} / {len(report['targets'])}**",
        "",
        "| Target | File | Matches | Status | Details |",
        "| --- | --- | --- | --- | --- |",
    ]
    for item in report["targets"]:
        file_disp = item["primaryFile"] or "*(not found)*"
        total_hits = sum(len(v) for v in item["anchors"].values())
        lines.append(
            f"| `{item['id']}` | `{file_disp}` | {total_hits} | `{item['patchStatus']}` | {item['patchMessage']} |"
        )
    lines.append("")
    lines.append(
        "> Safe auto-patches only rewrite strictly verified, Folia-isolated read-only lines "
        "(zero new imports, no lambda capture, brace-balanced with `.kvant.bak` backup). "
        "Exact context snippets for all anchors are saved in `patch-report.json` under `anchorSnippets`."
    )
    return "\n".join(lines) + "\n"


def main() -> int:
    parser = argparse.ArgumentParser(description="KvantCore Smart NMS Patcher v2")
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
    total_sites = 0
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
            if args.mode == "apply" and spec.get("autoBlockPos"):
                cls_name = spec["className"]
                field_name = f"KVANT_{cls_name.upper()}_POS"
                patch_status, patch_message, sites = try_apply_mutable_blockpos(primary, cls_name, field_name)
                if patch_status == "applied":
                    applied_count += 1
                    total_sites += sites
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
        "totalSitesPatched": total_sites,
        "foundCount": found_count,
        "targets": results,
    }

    Path(args.report).write_text(json.dumps(report, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    md = render_markdown(report)
    Path(args.summary).write_text(md, encoding="utf-8")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
