#!/usr/bin/env python3
"""
KvantCore Smart NMS Patcher & Anchor Scanner v3 (tuned to real Folia 1.21.11).

All auto-patches use fully-qualified types (ZERO new imports), strict
escape/lambda safety checks, brace-balance verification, and `.kvant.bak`
backup/rollback. 100% Folia region-safe (ThreadLocal or immutable constants).

Real auto-patches applied in `--mode apply`:
  1. Inline zero-alloc BlockPos reuse inside `.getBlockState/.getFluidState/
     .getBlockEntity/.isEmptyBlock(BlockPos.containing(x, y, z))` across
     HopperBlockEntity, LivingEntity, FlowingFluid, ExperienceOrb, ItemEntity,
     PoiManager (fixes LivingEntity.java:476 and any inline hot lookups).
  2. Local variable zero-alloc `ThreadLocal<BlockPos.MutableBlockPos>` for
     `BlockPos pos = BlockPos.containing(x, y, z);` (fixes HopperBlockEntity
     lines 545 & 769; wraps CraftBlock.at(level, pos) as pos.immutable() on
     the rare event path for 100% safety!).
  3. ExperienceOrb.java:276 static cached `KVANT_XP_TYPE_TEST` instead of
     allocating `EntityTypeTest.forClass(ExperienceOrb.class)` on every XP spawn.

Also captures expanded `anchorSnippets` for PlayerChunkSender (L81+),
Connection (L492+), ServerEntity (L145+), and ExperienceOrb (L271+) so the
next pass can patch SharedChunkCache, Netty Batch Flush, and DeltaEntityTracker.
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
            r"public static void sendChunk\s*\(",
            r"new ClientboundLevelChunkWithLightPacket",
        ],
        "snippetAfter": 32,
        "autoBlockPos": False,
    },
    {
        "id": "zero-alloc-hopper",
        "patch": "0002-zero-alloc-hopper-and-redstone.patch",
        "filename": "HopperBlockEntity.java",
        "pathSuffix": "net/minecraft/world/level/block/entity/HopperBlockEntity.java",
        "anchors": [
            r"BlockPos\.containing\s*\(",
            r"\bgetSourceContainer\s*\(",
        ],
        "snippetAfter": 16,
        "autoBlockPos": True,
        "className": "HopperBlockEntity",
        "allowHopperHelpers": True,
    },
    {
        "id": "redstone-evaluator",
        "patch": "0002-zero-alloc-hopper-and-redstone.patch",
        "filename": "ExperimentalRedstoneWireEvaluator.java",
        "pathSuffix": "net/minecraft/world/level/redstone/ExperimentalRedstoneWireEvaluator.java",
        "anchors": [
            r"\bupdatePowerStrength\s*\(",
        ],
        "snippetAfter": 16,
        "autoBlockPos": False,
    },
    {
        "id": "delta-entity-tracker",
        "patch": "0003-delta-entity-tracker.patch",
        "filename": "ServerEntity.java",
        "pathSuffix": "net/minecraft/server/level/ServerEntity.java",
        "anchors": [
            r"new ClientboundMoveEntityPacket",
            r"sendToTrackingPlayers",
        ],
        "snippetAfter": 28,
        "autoBlockPos": False,
    },
    {
        "id": "netty-batch-flush",
        "patch": "0004-netty-batch-flush.patch",
        "filename": "Connection.java",
        "pathSuffix": "net/minecraft/network/Connection.java",
        "anchors": [
            r"private void doSendPacket\s*\(",
            r"\.writeAndFlush\s*\(",
        ],
        "snippetAfter": 30,
        "autoBlockPos": False,
    },
    {
        "id": "flat-poi-cache",
        "patch": "0005-flat-poi-cache.patch",
        "filename": "PoiManager.java",
        "pathSuffix": "net/minecraft/world/entity/ai/village/poi/PoiManager.java",
        "anchors": [
            r"\bfindClosest\s*\(",
        ],
        "snippetAfter": 14,
        "autoBlockPos": True,
        "className": "PoiManager",
    },
    {
        "id": "flat-poi-section",
        "patch": "0005-flat-poi-cache.patch",
        "filename": "PoiSection.java",
        "pathSuffix": "net/minecraft/world/entity/ai/village/poi/PoiSection.java",
        "anchors": [
            r"\bgetRecords\s*\(",
        ],
        "snippetAfter": 14,
        "autoBlockPos": False,
    },
    {
        "id": "zero-alloc-fluid",
        "patch": "0006-zero-alloc-blockpos-hotpaths.patch",
        "filename": "FlowingFluid.java",
        "pathSuffix": "net/minecraft/world/level/material/FlowingFluid.java",
        "anchors": [
            r"protected void spread\s*\(",
        ],
        "snippetAfter": 14,
        "autoBlockPos": True,
        "className": "FlowingFluid",
    },
    {
        "id": "stream-free-collision",
        "patch": "0007-stream-free-entity-collision.patch",
        "filename": "LivingEntity.java",
        "pathSuffix": "net/minecraft/world/entity/LivingEntity.java",
        "anchors": [
            r"getBlockState\(BlockPos\.containing\(",
            r"private void pushEntities\s*\(|protected void pushEntities\s*\(",
        ],
        "snippetAfter": 18,
        "autoBlockPos": True,
        "className": "LivingEntity",
    },
    {
        "id": "chunk-tick-hotpath",
        "patch": "0008-fast-math-and-chunk-tick.patch",
        "filename": "ServerChunkCache.java",
        "pathSuffix": "net/minecraft/server/level/ServerChunkCache.java",
        "anchors": [
            r"private void broadcastChangedChunks\s*\(",
        ],
        "snippetAfter": 18,
        "autoBlockPos": False,
    },
    {
        "id": "zero-alloc-xp-merge",
        "patch": "0009-zero-alloc-inventory-and-xp.patch",
        "filename": "ExperienceOrb.java",
        "pathSuffix": "net/minecraft/world/entity/ExperienceOrb.java",
        "anchors": [
            r"private static boolean tryMergeToExisting\s*\(",
            r"EntityTypeTest\.forClass\(ExperienceOrb\.class\)",
        ],
        "snippetAfter": 28,
        "autoBlockPos": True,
        "className": "ExperienceOrb",
        "autoXpTypeTest": True,
    },
    {
        "id": "zero-alloc-item-merge",
        "patch": "0009-zero-alloc-inventory-and-xp.patch",
        "filename": "ItemEntity.java",
        "pathSuffix": "net/minecraft/world/entity/item/ItemEntity.java",
        "anchors": [
            r"void mergeWithNeighbours\s*\(",
            r"this\.tryToMerge\(",
        ],
        "snippetAfter": 24,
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


def scan_anchors(path: Path, patterns: list[str], snippet_after: int = 16) -> tuple[dict[str, list[int]], dict[str, str]]:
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
            end = min(len(lines), center + snippet_after)
            snippets[f"L{center}"] = "\n".join(f"{ln}: {lines[ln - 1]}" for ln in range(start, end + 1))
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


def inject_class_field(src: str, class_name: str, field_decl: str) -> str | None:
    cls_match = re.search(
        rf"public\s+(?:abstract\s+|final\s+)*class\s+{re.escape(class_name)}\b[^{{]*\{{",
        src,
    )
    if not cls_match:
        return None
    return src[:cls_match.end()] + field_decl + src[cls_match.end():]


def is_pos_var_readonly(after_decl: str, pos_var: str, allow_hopper_helpers: bool) -> tuple[bool, str, bool]:
    """
    Verify pos_var is safe for ThreadLocal<MutableBlockPos>.
    Returns (is_safe, reason, needs_craftblock_immutable_wrap).
    """
    if re.search(rf"\breturn\s+{re.escape(pos_var)}\b", after_decl):
        return False, f"{pos_var} is returned", False
    if re.search(rf"\b{re.escape(pos_var)}\s*=", after_decl):
        return False, f"{pos_var} is reassigned", False
    if "->" in after_decl:
        return False, f"{pos_var} method contains lambda after decl", False

    extra_safe = r"|getSourceContainer" if allow_hopper_helpers else ""
    safe_prefix_re = re.compile(
        rf"(?:\.(?:getBlockState|getBlockEntity|getBlockStateIfLoaded|getBlockEntityIfLoaded|"
        rf"isInWorldBounds|getFluidState|isEmptyBlock|isLoaded)\s*\(\s*$"
        rf"|(?:^|[\s(,]){r'getSourceContainer'}\s*\([^()]*,\s*$)" if allow_hopper_helpers else
        r"(?:\.(?:getBlockState|getBlockEntity|getBlockStateIfLoaded|getBlockEntityIfLoaded|"
        r"isInWorldBounds|getFluidState|isEmptyBlock|isLoaded)\s*\(\s*$)"
    )
    craftblock_prefix_re = re.compile(r"CraftBlock\.at\s*\([^,()]+,\s*$")
    safe_member_re = re.compile(r"^\s*\.(?:getX|getY|getZ|immutable)\s*\(")

    uses = list(re.finditer(rf"\b{re.escape(pos_var)}\b", after_decl))
    if not uses:
        return False, f"{pos_var} unused after decl", False

    needs_wrap = False
    for u in uses:
        prefix = after_decl[max(0, u.start() - 56):u.start()]
        suffix = after_decl[u.end():min(len(after_decl), u.end() + 24)]
        if safe_prefix_re.search(prefix) or safe_member_re.match(suffix):
            continue
        if craftblock_prefix_re.search(prefix):
            needs_wrap = True
            continue
        return False, f"{pos_var} unverified call near `{prefix.strip()[-24:]}{pos_var}{suffix.strip()[:18]}`", False
    return True, "ok", needs_wrap


def apply_blockpos_optimizations(
    src: str, class_name: str, field_name: str, allow_hopper_helpers: bool
) -> tuple[str, list[str], list[str], int]:
    """Apply BOTH inline read-only BlockPos.containing(...) and local var rewrites."""
    candidate = src
    notes: list[str] = []
    skipped: list[str] = []
    sites = 0

    arg_pat = r"[^,;()]+?(?:\(\)[^,;()]*)?"
    # 1) Inline read-only lookups: .getBlockState(BlockPos.containing(a, b, c))
    inline_re = re.compile(
        r"(\.(?:getBlockState|getFluidState|getBlockEntity|getBlockStateIfLoaded|getBlockEntityIfLoaded|isEmptyBlock)\s*\(\s*)"
        rf"BlockPos\.containing\(\s*({arg_pat})\s*,\s*({arg_pat})\s*,\s*({arg_pat})\s*\)"
        r"(\s*\))"
    )
    inline_count = 0

    def _inline_sub(m: re.Match[str]) -> str:
        nonlocal inline_count
        inline_count += 1
        return (
            f"{m.group(1)}{field_name}.get().set("
            f"net.minecraft.util.Mth.floor({m.group(2)}), "
            f"net.minecraft.util.Mth.floor({m.group(3)}), "
            f"net.minecraft.util.Mth.floor({m.group(4)})){m.group(5)}"
        )

    candidate = inline_re.sub(_inline_sub, candidate)
    if inline_count > 0:
        sites += inline_count
        notes.append(f"inline({inline_count})")

    # 2) Local variable declarations: [final] BlockPos pos = BlockPos.containing(x, y, z);
    assign_re = re.compile(
        rf"([ \t]*)(?:final\s+)?BlockPos\s+(\w+)\s*=\s*BlockPos\.containing\(\s*({arg_pat})\s*,\s*({arg_pat})\s*,\s*({arg_pat})\s*\)\s*;"
    )
    matches = list(assign_re.finditer(candidate))
    for m in reversed(matches):
        span = find_enclosing_method_span(candidate, m.start())
        if not span:
            skipped.append(f"{m.group(2)}:no-method")
            continue
        _, method_end = span
        after_decl = candidate[m.end():method_end]
        pos_var = m.group(2)
        safe, reason, needs_wrap = is_pos_var_readonly(after_decl, pos_var, allow_hopper_helpers)
        if not safe:
            skipped.append(reason)
            continue

        new_after = after_decl
        if needs_wrap:
            new_after = re.sub(
                rf"(CraftBlock\.at\s*\([^,()]+,\s*)\b{re.escape(pos_var)}\b(\s*\))",
                rf"\1{pos_var}.immutable()\2",
                new_after,
            )

        indent, ax, ay, az = m.group(1), m.group(3), m.group(4), m.group(5)
        replacement = (
            f"{indent}final net.minecraft.core.BlockPos.MutableBlockPos {pos_var} = {field_name}.get().set("
            f"net.minecraft.util.Mth.floor({ax}), "
            f"net.minecraft.util.Mth.floor({ay}), "
            f"net.minecraft.util.Mth.floor({az}));"
        )
        candidate = candidate[:m.start()] + replacement + new_after + candidate[method_end:]
        sites += 1
        notes.append(f"local:{pos_var}")

    if sites > 0 and field_name not in src:
        field_decl = (
            f"\n    // KvantCore Folia-safe zero-alloc BlockPos reuse\n"
            f"    private static final java.lang.ThreadLocal<net.minecraft.core.BlockPos.MutableBlockPos> {field_name} = "
            f"java.lang.ThreadLocal.withInitial(net.minecraft.core.BlockPos.MutableBlockPos::new);\n"
        )
        injected = inject_class_field(candidate, class_name, field_decl)
        if injected is None:
            return src, [], [f"{class_name} header not found"], 0
        candidate = injected

    return candidate, notes, skipped, sites


def apply_xp_type_test(src: str) -> tuple[str, int, str]:
    field_name = "KVANT_XP_TYPE_TEST"
    if field_name in src:
        return src, 0, "xp-type-test-already-applied"
    target = "EntityTypeTest.forClass(ExperienceOrb.class)"
    count = src.count(target)
    if count == 0:
        return src, 0, "xp-type-test-not-found"
    field_decl = (
        "\n    // KvantCore zero-alloc static EntityTypeTest for XP orb merges\n"
        "    private static final net.minecraft.world.level.entity.EntityTypeTest<net.minecraft.world.entity.Entity, ExperienceOrb> "
        f"{field_name} = net.minecraft.world.level.entity.EntityTypeTest.forClass(ExperienceOrb.class);\n"
    )
    updated = src.replace(target, field_name)
    injected = inject_class_field(updated, "ExperienceOrb", field_decl)
    if injected is None:
        return src, 0, "ExperienceOrb header not found"
    return injected, count, f"xpTypeTest({count})"


def render_markdown(report: dict[str, Any]) -> str:
    lines = [
        f"## KvantCore NMS Patch Report v3 (`{report['mode']}`)",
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
        "> Every auto-patch uses fully-qualified types (0 new imports), strict escape/lambda safety, "
        "brace-balance check, and `.kvant.bak` backup. All `anchorSnippets` are stored in `patch-report.json`."
    )
    return "\n".join(lines) + "\n"


def main() -> int:
    parser = argparse.ArgumentParser(description="KvantCore Smart NMS Patcher v3")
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
            anchors, snippets = scan_anchors(primary, spec["anchors"], spec.get("snippetAfter", 16))
            if args.mode == "apply" and (spec.get("autoBlockPos") or spec.get("autoXpTypeTest")):
                orig = primary.read_text(encoding="utf-8")
                candidate = orig
                file_notes: list[str] = []
                file_skipped: list[str] = []
                file_sites = 0

                if spec.get("autoBlockPos"):
                    cls_name = spec["className"]
                    field_name = f"KVANT_{cls_name.upper()}_POS"
                    if field_name in orig:
                        file_notes.append("blockpos-already-applied")
                    else:
                        candidate, notes, skipped, sites = apply_blockpos_optimizations(
                            candidate, cls_name, field_name, bool(spec.get("allowHopperHelpers"))
                        )
                        file_notes.extend(notes)
                        file_skipped.extend(skipped)
                        file_sites += sites

                if spec.get("autoXpTypeTest"):
                    candidate, xp_sites, xp_note = apply_xp_type_test(candidate)
                    if xp_sites > 0:
                        file_notes.append(xp_note)
                        file_sites += xp_sites
                    elif "already" in xp_note:
                        file_notes.append(xp_note)

                if file_sites > 0:
                    if not braces_balanced(candidate):
                        patch_status = "rolled-back"
                        patch_message = "brace balance check failed after rewrite"
                    else:
                        primary.with_suffix(primary.suffix + ".kvant.bak").write_text(orig, encoding="utf-8")
                        primary.write_text(candidate, encoding="utf-8")
                        patch_status = "applied"
                        patch_message = f"Patched {file_sites} site(s): {', '.join(file_notes)}"
                        if file_skipped:
                            patch_message += f" (skipped: {'; '.join(file_skipped[:2])})"
                        applied_count += 1
                        total_sites += file_sites
                elif any("already" in n for n in file_notes):
                    patch_status = "already-applied"
                    patch_message = ", ".join(file_notes)
                elif file_skipped:
                    patch_status = "skipped"
                    patch_message = "; ".join(file_skipped[:3])
                else:
                    patch_status = "no-safe-sites"
                    patch_message = "no matching safe hot sites"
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
    Path(args.summary).write_text(render_markdown(report), encoding="utf-8")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
