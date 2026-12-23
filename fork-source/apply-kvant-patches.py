#!/usr/bin/env python3
"""
KvantCore Smart NMS Patcher & Anchor Scanner (stdlib only, Folia-safe).

Modes:
  - dry-run: scans cloned Paper/Folia upstream tree for NMS target classes and
             records exact file paths and method/anchor line numbers.
  - apply:   runs the same scan AND applies only strictly-verified, idempotent,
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
        "anchors": [
            r"\bsendChunk\s*\(",
            r"\bClientboundLevelChunkWithLightPacket\b",
        ],
    },
    {
        "id": "zero-alloc-hopper",
        "patch": "0002-zero-alloc-hopper-and-redstone.patch",
        "filename": "HopperBlockEntity.java",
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
        "anchors": [
            r"\bupdatePowerStrength\s*\(",
            r"HashSet<BlockPos>",
        ],
    },
    {
        "id": "delta-entity-tracker",
        "patch": "0003-delta-entity-tracker.patch",
        "filename": "ServerEntity.java",
        "anchors": [
            r"\bsendChanges\s*\(",
            r"ClientboundMoveEntityPacket",
            r"broadcast\s*\(",
        ],
    },
    {
        "id": "netty-batch-flush",
        "patch": "0004-netty-batch-flush.patch",
        "filename": "Connection.java",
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
        "anchors": [
            r"\bfindClosest\s*\(",
            r"\bgetInRange\s*\(",
        ],
    },
    {
        "id": "flat-poi-section",
        "patch": "0005-flat-poi-cache.patch",
        "filename": "PoiSection.java",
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


def scan_anchors(path: Path, patterns: list[str]) -> dict[str, list[int]]:
    lines = path.read_text(encoding="utf-8", errors="replace").splitlines()
    hits: dict[str, list[int]] = {}
    for pat in patterns:
        compiled = re.compile(pat)
        matched = [i + 1 for i, line in enumerate(lines) if compiled.search(line)]
        hits[pat] = matched[:12]
    return hits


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


def find_method_span(source: str, signature_regex: str) -> tuple[int, int] | None:
    m = re.search(signature_regex, source)
    if not m:
        return None
    brace_start = source.find("{", m.end() - 1)
    if brace_start < 0:
        return None
    depth = 0
    i = brace_start
    n = len(source)
    while i < n:
        if source[i] == "{":
            depth += 1
        elif source[i] == "}":
            depth -= 1
            if depth == 0:
                return brace_start, i + 1
        i += 1
    return None


def try_apply_hopper_mutable_pos(path: Path) -> tuple[str, str]:
    """
    Strictly-safe, Folia-isolated zero-alloc rewrite inside HopperBlockEntity.getContainerAt.
    Only modifies the file if:
      1. KVANT_HOPPER_POS is not already present (idempotent).
      2. Class declaration and `getContainerAt(Level ..., double ..., double ..., double ...)` match cleanly.
      3. `BlockPos.containing(x, y, z)` appears inside that method assigned to a local variable
         that is only passed to read-only lookups (`getBlockState(var)` / `getBlockEntity(var)`)
         and never escapes into a collection or return statement.
      4. `Mth` is already imported or `net.minecraft.util.Mth` can be used explicitly.
      5. Resulting source stays strictly brace-balanced.
    """
    src = path.read_text(encoding="utf-8")
    if "KVANT_HOPPER_POS" in src:
        return "already-applied", "KVANT_HOPPER_POS already present"

    span = find_method_span(
        src,
        r"getContainerAt\s*\(\s*(?:final\s+)?Level\s+\w+\s*,\s*(?:final\s+)?double\s+(\w+)\s*,\s*(?:final\s+)?double\s+(\w+)\s*,\s*(?:final\s+)?double\s+(\w+)\s*\)\s*\{",
    )
    if not span:
        return "skipped", "getContainerAt(Level, double, double, double) signature not matched"

    sig_match = re.search(
        r"getContainerAt\s*\(\s*(?:final\s+)?Level\s+\w+\s*,\s*(?:final\s+)?double\s+(\w+)\s*,\s*(?:final\s+)?double\s+(\w+)\s*,\s*(?:final\s+)?double\s+(\w+)\s*\)\s*\{",
        src,
    )
    assert sig_match is not None
    x_var, y_var, z_var = sig_match.group(1), sig_match.group(2), sig_match.group(3)
    body_start, body_end = span
    body = src[body_start:body_end]

    assign_re = re.compile(
        rf"([ \t]*)(?:final\s+)?BlockPos\s+(\w+)\s*=\s*BlockPos\.containing\(\s*{re.escape(x_var)}\s*,\s*{re.escape(y_var)}\s*,\s*{re.escape(z_var)}\s*\)\s*;"
    )
    am = assign_re.search(body)
    if not am:
        return "skipped", "BlockPos.containing(x, y, z) local declaration not found in getContainerAt"

    indent, pos_var = am.group(1), am.group(2)

    # Safety check: make sure pos_var is never returned or passed outside safe getBlockState/getBlockEntity reads.
    if re.search(rf"\breturn\s+{re.escape(pos_var)}\b", body):
        return "skipped", f"{pos_var} is returned from method; unsafe for ThreadLocal MutableBlockPos"

    # Find all usages of pos_var after declaration
    after_decl = body[am.end():]
    uses = list(re.finditer(rf"\b{re.escape(pos_var)}\b", after_decl))
    if not uses:
        return "skipped", f"{pos_var} unused after declaration"

    safe_call_re = re.compile(r"\.(?:getBlockState|getBlockEntity|getBlockStateIfLoaded|getBlockEntityIfLoaded|isInWorldBounds)\s*\(\s*$")
    for u in uses:
        prefix = after_decl[max(0, u.start() - 40):u.start()]
        if not safe_call_re.search(prefix):
            return "skipped", f"{pos_var} passed to unverified call near `{prefix.strip()[-32:]}`"

    # Replace declaration with ThreadLocal<MutableBlockPos>
    replacement = (
        f"{indent}final BlockPos.MutableBlockPos {pos_var} = KVANT_HOPPER_POS.get().set("
        f"net.minecraft.util.Mth.floor({x_var}), "
        f"net.minecraft.util.Mth.floor({y_var}), "
        f"net.minecraft.util.Mth.floor({z_var}));"
    )
    new_body = body[:am.start()] + replacement + body[am.end():]

    # Inject ThreadLocal field into HopperBlockEntity class header
    cls_match = re.search(r"public\s+class\s+HopperBlockEntity\b[^{]*\{", src)
    if not cls_match:
        return "skipped", "HopperBlockEntity class header not found"

    field_decl = (
        "\n    // KvantCore Folia-safe zero-alloc BlockPos reuse for hopper lookups\n"
        "    private static final ThreadLocal<BlockPos.MutableBlockPos> KVANT_HOPPER_POS = "
        "ThreadLocal.withInitial(BlockPos.MutableBlockPos::new);\n"
    )

    candidate = src[:body_start] + new_body + src[body_end:]
    # Insert field right after class opening brace (body_start > cls_match.end(), so offset stays exact)
    candidate = candidate[:cls_match.end()] + field_decl + candidate[cls_match.end():]

    if not braces_balanced(candidate):
        return "rolled-back", "brace balance check failed after rewrite"

    backup = path.with_suffix(path.suffix + ".kvant.bak")
    backup.write_text(src, encoding="utf-8")
    path.write_text(candidate, encoding="utf-8")
    return "applied", f"Replaced {pos_var} with ThreadLocal<BlockPos.MutableBlockPos> in getContainerAt"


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
        "Larger architectural changes (`0001`, `0003`, `0004`, `0005`) are documented as "
        "templates under `fork-source/patches/` and keyed to the exact line numbers above."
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
        rel_paths = [str(p.relative_to(upstream)) for p in paths]
        anchors: dict[str, list[int]] = {}
        patch_status = "audit-only"
        patch_message = f"See fork-source/patches/{spec['patch']}"

        if paths:
            found_count += 1
            anchors = scan_anchors(paths[0], spec["anchors"])
            if args.mode == "apply" and spec["id"] == "zero-alloc-hopper":
                patch_status, patch_message = try_apply_hopper_mutable_pos(paths[0])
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
                "files": rel_paths,
                "anchors": anchors,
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
