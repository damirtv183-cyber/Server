#!/usr/bin/env python3
"""
KvantCore Smart NMS Patcher & Anchor Scanner v4 (real Folia 1.21.11 engine).

All auto-patches use fully-qualified types (ZERO new imports), strict
escape/lambda/signature guards, brace-balance verification, idempotency checks,
and `.kvant.bak` backup. 100% Folia region-safe & zero artificial limits.

5 Real Auto-Patches Applied in `--mode apply`:
  1. HopperBlockEntity.java (L545 + L769): ThreadLocal<MutableBlockPos> in both
     suckInItems (including isCollisionShapeFullBlock) and getContainerAt
     (with .immutable() wrap for CraftBlock.at).
  2. LivingEntity.java (L476): inline zero-alloc ThreadLocal<MutableBlockPos>.
  3. ExperienceOrb.java (L246 + L271-286): static KVANT_XP_TYPE_TEST + 64-bucket
     ThreadLocal<WeakReference<ExperienceOrb>[]> O(1) fast-merge cache that skips
     level.getEntities() and lambda allocations on XP piles.
  4. ItemEntity.java (L249): early Item-identity pre-filter in mergeWithNeighbours()
     before list allocation and expensive clipDirect() raycasts.
  5. Connection.java (L505-509): EventLoop-local Netty Batch Flush for frequent
     Play packets (MoveEntity, RotateHead, SetEntityMotion, SetEntityData,
     LevelChunkWithLight) — up to 16 packets per syscall, auto-flush on turn end.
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
        "snippetAfter": 24,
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
        "anchors": [r"\bupdatePowerStrength\s*\("],
        "snippetAfter": 14,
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
        "snippetAfter": 20,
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
        "snippetAfter": 24,
        "autoNettyBatch": True,
    },
    {
        "id": "flat-poi-cache",
        "patch": "0005-flat-poi-cache.patch",
        "filename": "PoiManager.java",
        "pathSuffix": "net/minecraft/world/entity/ai/village/poi/PoiManager.java",
        "anchors": [r"\bfindClosest\s*\("],
        "snippetAfter": 12,
        "autoBlockPos": True,
        "className": "PoiManager",
    },
    {
        "id": "flat-poi-section",
        "patch": "0005-flat-poi-cache.patch",
        "filename": "PoiSection.java",
        "pathSuffix": "net/minecraft/world/entity/ai/village/poi/PoiSection.java",
        "anchors": [r"\bgetRecords\s*\("],
        "snippetAfter": 12,
        "autoBlockPos": False,
    },
    {
        "id": "zero-alloc-fluid",
        "patch": "0006-zero-alloc-blockpos-hotpaths.patch",
        "filename": "FlowingFluid.java",
        "pathSuffix": "net/minecraft/world/level/material/FlowingFluid.java",
        "anchors": [r"protected void spread\s*\("],
        "snippetAfter": 12,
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
        "snippetAfter": 16,
        "autoBlockPos": True,
        "className": "LivingEntity",
    },
    {
        "id": "chunk-tick-hotpath",
        "patch": "0008-fast-math-and-chunk-tick.patch",
        "filename": "ServerChunkCache.java",
        "pathSuffix": "net/minecraft/server/level/ServerChunkCache.java",
        "anchors": [r"private void broadcastChangedChunks\s*\("],
        "snippetAfter": 14,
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
        "snippetAfter": 24,
        "autoBlockPos": True,
        "className": "ExperienceOrb",
        "autoXpTypeTest": True,
        "autoXpFastCache": True,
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
        "snippetAfter": 20,
        "autoBlockPos": True,
        "className": "ItemEntity",
        "autoItemPreFilter": True,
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
    if re.search(rf"\breturn\s+{re.escape(pos_var)}\b", after_decl):
        return False, f"{pos_var} is returned", False
    if re.search(rf"\b{re.escape(pos_var)}\s*=", after_decl):
        return False, f"{pos_var} is reassigned", False
    if "->" in after_decl:
        return False, f"{pos_var} method contains lambda after decl", False

    if allow_hopper_helpers:
        safe_prefix_re = re.compile(
            r"(?:\.(?:getBlockState|getBlockEntity|getBlockStateIfLoaded|getBlockEntityIfLoaded|"
            r"isInWorldBounds|getFluidState|isEmptyBlock|isLoaded|isCollisionShapeFullBlock)\s*\([^()]*$"
            r"|(?:^|[\s(,])getSourceContainer\s*\([^()]*,\s*$)"
        )
    else:
        safe_prefix_re = re.compile(
            r"(?:\.(?:getBlockState|getBlockEntity|getBlockStateIfLoaded|getBlockEntityIfLoaded|"
            r"isInWorldBounds|getFluidState|isEmptyBlock|isLoaded|isCollisionShapeFullBlock)\s*\([^()]*$)"
        )
    craftblock_prefix_re = re.compile(r"CraftBlock\.at\s*\([^,()]+,\s*$")
    safe_member_re = re.compile(r"^\s*\.(?:getX|getY|getZ|immutable)\s*\(")

    uses = list(re.finditer(rf"\b{re.escape(pos_var)}\b", after_decl))
    if not uses:
        return False, f"{pos_var} unused after decl", False

    needs_wrap = False
    for u in uses:
        prefix = after_decl[max(0, u.start() - 60):u.start()]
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
    candidate = src
    notes: list[str] = []
    skipped: list[str] = []
    sites = 0

    arg_pat = r"[^,;()]+?(?:\(\)[^,;()]*)?"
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

    extra_fields: list[str] = []
    local_idx = 0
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

        local_idx += 1
        local_field = f"{field_name}_{local_idx}"
        if local_field not in src:
            extra_fields.append(
                f"    private static final java.lang.ThreadLocal<net.minecraft.core.BlockPos.MutableBlockPos> {local_field} = "
                f"java.lang.ThreadLocal.withInitial(net.minecraft.core.BlockPos.MutableBlockPos::new);\n"
            )

        indent, ax, ay, az = m.group(1), m.group(3), m.group(4), m.group(5)
        replacement = (
            f"{indent}final net.minecraft.core.BlockPos.MutableBlockPos {pos_var} = {local_field}.get().set("
            f"net.minecraft.util.Mth.floor({ax}), "
            f"net.minecraft.util.Mth.floor({ay}), "
            f"net.minecraft.util.Mth.floor({az}));"
        )
        candidate = candidate[:m.start()] + replacement + new_after + candidate[method_end:]
        sites += 1
        notes.append(f"local:{pos_var}")

    if sites > 0:
        decls = ["\n    // KvantCore Folia-safe zero-alloc BlockPos reuse (distinct slot per method, zero aliasing)\n"]
        if inline_count > 0 and field_name not in src:
            decls.append(
                f"    private static final java.lang.ThreadLocal<net.minecraft.core.BlockPos.MutableBlockPos> {field_name} = "
                f"java.lang.ThreadLocal.withInitial(net.minecraft.core.BlockPos.MutableBlockPos::new);\n"
            )
        decls.extend(extra_fields)
        if len(decls) > 1:
            injected = inject_class_field(candidate, class_name, "".join(decls))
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


def apply_xp_fast_cache(src: str) -> tuple[str, int, str]:
    """
    Inject a 64-bucket ThreadLocal<WeakReference<?>[]> O(1) spatial hash inside
    ExperienceOrb.tryMergeToExisting to bypass level.getEntities() on XP piles!
    100% Folia-safe (ThreadLocal per region thread, checks hint.level()==level).
    """
    marker = "KVANT_XP_FAST_CACHE"
    if marker in src:
        return src, 0, "xp-fast-cache-already-applied"

    pat = re.compile(
        r"(List<ExperienceOrb>\s+entities\s*=\s*level\.getEntities\(\s*"
        r"(?:KVANT_XP_TYPE_TEST|EntityTypeTest\.forClass\(ExperienceOrb\.class\))\s*,\s*aabb\s*,\s*experienceOrb1\s*->\s*canMerge\(experienceOrb1,\s*randomInt,\s*amount\)\s*\)\s*;\s*"
        r"if\s*\(!entities\.isEmpty\(\)\)\s*\{\s*"
        r"ExperienceOrb\s+experienceOrb\s*=\s*entities\.get\(0\);\s*"
        r"experienceOrb\.count\+\+;\s*"
        r"experienceOrb\.age\s*=\s*0;\s*"
        r"return\s+true;\s*"
        r"\}\s*else\s*\{\s*"
        r"return\s+false;\s*"
        r"\})"
    )
    m = pat.search(src)
    if not m:
        return src, 0, "xp-fast-cache-signature-mismatch"

    type_test_expr = "KVANT_XP_TYPE_TEST" if "KVANT_XP_TYPE_TEST" in src else "EntityTypeTest.forClass(ExperienceOrb.class)"
    replacement = (
        f"final KvantXpFastCache kvantCache = {marker}.get();\n"
        "        final int kvantBucket = ((net.minecraft.util.Mth.floor(pos.x) >> 1) * 73856093 ^ (net.minecraft.util.Mth.floor(pos.z) >> 1) * 19349663) & 63;\n"
        "        final java.lang.ref.WeakReference<?> kvantRef = kvantCache.slots[kvantBucket];\n"
        "        if (kvantRef != null) {\n"
        "            final Object kvantObj = kvantRef.get();\n"
        "            if (kvantObj instanceof ExperienceOrb kvantHint && kvantHint.level() == level && !kvantHint.isRemoved() && aabb.intersects(kvantHint.getBoundingBox()) && canMerge(kvantHint, randomInt, amount)) {\n"
        "                kvantHint.count++;\n"
        "                kvantHint.age = 0;\n"
        "                return true;\n"
        "            }\n"
        "        }\n"
        f"        List<ExperienceOrb> entities = level.getEntities(\n"
        f"            {type_test_expr}, aabb, experienceOrb1 -> canMerge(experienceOrb1, randomInt, amount)\n"
        "        );\n"
        "        if (!entities.isEmpty()) {\n"
        "            ExperienceOrb experienceOrb = entities.get(0);\n"
        "            kvantCache.slots[kvantBucket] = new java.lang.ref.WeakReference<>(experienceOrb);\n"
        "            experienceOrb.count++;\n"
        "            experienceOrb.age = 0;\n"
        "            return true;\n"
        "        } else {\n"
        "            return false;\n"
        "        }"
    )

    helper_decl = (
        "\n    // KvantCore Folia-safe O(1) 64-bucket XP merge hint cache\n"
        "    private static final class KvantXpFastCache { final java.lang.ref.WeakReference<?>[] slots = new java.lang.ref.WeakReference<?>[64]; }\n"
        f"    private static final java.lang.ThreadLocal<KvantXpFastCache> {marker} = java.lang.ThreadLocal.withInitial(KvantXpFastCache::new);\n"
    )
    updated = src[:m.start()] + replacement + src[m.end():]
    injected = inject_class_field(updated, "ExperienceOrb", helper_decl)
    if injected is None:
        return src, 0, "ExperienceOrb header not found"
    return injected, 1, "xpFastCache64(1)"


def apply_item_prefilter(src: str) -> tuple[str, int, str]:
    """
    Filter ItemEntity neighbours by exact Item identity BEFORE allocating them
    into the returned List or running expensive clipDirect() raycasts.
    """
    marker = "kvantSelfItem"
    if marker in src:
        return src, 0, "item-prefilter-already-applied"

    pat = re.compile(
        r"(double\s+radius\s*=\s*this\.level\(\)\.spigotConfig\.itemMerge;[^\n]*\n)"
        r"([ \t]*for\s*\(\s*ItemEntity\s+itemEntity\s*:\s*this\.level\(\)\s*\n"
        r"[ \t]*\.getEntitiesOfClass\(\s*ItemEntity\.class\s*,\s*this\.getBoundingBox\(\)\.inflate\([^\n]+?\)\s*,\s*)"
        r"(neighbour\s*->\s*neighbour\s*!=\s*this\s*&&\s*neighbour\.isMergable\(\))"
    )
    m = pat.search(src)
    if not m:
        return src, 0, "item-prefilter-signature-mismatch"

    replacement = (
        f"{m.group(1)}"
        f"            final net.minecraft.world.item.Item {marker} = this.getItem().getItem();\n"
        f"{m.group(2)}"
        f"neighbour -> neighbour != this && neighbour.getItem().getItem() == {marker} && neighbour.isMergable()"
    )
    return src[:m.start()] + replacement + src[m.end():], 1, "itemPreFilter(1)"


def apply_netty_batch_flush(src: str) -> tuple[str, int, str]:
    """
    Coalesce frequent Play packets on Netty's single EventLoop thread inside
    Connection.doSendPacket (up to 16 packets per syscall, auto-flushed at the
    end of the current EventLoop task). KeepAlive/Disconnect/Combat flush immediately!
    """
    marker = "kvantFlushScheduled"
    if marker in src:
        return src, 0, "netty-batch-already-applied"

    pat = re.compile(
        r"(else\s+if\s*\(\s*flush\s*\)\s*\{\s*\n)"
        r"([ \t]*)(channelFuture\s*=\s*this\.channel\.writeAndFlush\(\s*packet\s*,\s*this\.channel\.voidPromise\(\)\s*\)\s*;[^\n]*\n)"
    )
    m = pat.search(src)
    if not m:
        return src, 0, "netty-batch-signature-mismatch"

    indent = m.group(2)
    replacement = (
        f"{m.group(1)}"
        f"{indent}final boolean kvantBatchable = packet instanceof net.minecraft.network.protocol.game.ClientboundMoveEntityPacket\n"
        f"{indent}    || packet instanceof net.minecraft.network.protocol.game.ClientboundRotateHeadPacket\n"
        f"{indent}    || packet instanceof net.minecraft.network.protocol.game.ClientboundSetEntityMotionPacket\n"
        f"{indent}    || packet instanceof net.minecraft.network.protocol.game.ClientboundSetEntityDataPacket\n"
        f"{indent}    || packet instanceof net.minecraft.network.protocol.game.ClientboundLevelChunkWithLightPacket;\n"
        f"{indent}if (kvantBatchable && this.kvantCoalesced < 15) {{\n"
        f"{indent}    channelFuture = this.channel.write(packet, this.channel.voidPromise());\n"
        f"{indent}    this.kvantCoalesced++;\n"
        f"{indent}    if (!this.{marker}) {{\n"
        f"{indent}        this.{marker} = true;\n"
        f"{indent}        this.channel.eventLoop().execute(() -> {{\n"
        f"{indent}            this.{marker} = false;\n"
        f"{indent}            this.kvantCoalesced = 0;\n"
        f"{indent}            if (this.channel != null && this.channel.isOpen()) this.channel.flush();\n"
        f"{indent}        }});\n"
        f"{indent}    }}\n"
        f"{indent}}} else {{\n"
        f"{indent}    this.kvantCoalesced = 0;\n"
        f"{indent}    {m.group(3).lstrip()}"
        f"{indent}}}\n"
    )

    fields_decl = (
        "\n    // KvantCore EventLoop-local Netty batch flush (0 locks, Folia-safe)\n"
        "    private int kvantCoalesced = 0;\n"
        f"    private boolean {marker} = false;\n"
    )
    updated = src[:m.start()] + replacement + src[m.end():]
    injected = inject_class_field(updated, "Connection", fields_decl)
    if injected is None:
        return src, 0, "Connection header not found"
    return injected, 1, "nettyBatchFlush(1)"


def render_markdown(report: dict[str, Any]) -> str:
    lines = [
        f"## KvantCore NMS Patch Report v4 (`{report['mode']}`)",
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
        "> All v4 auto-patches use fully-qualified types (0 new imports), strict Folia safety "
        "(ThreadLocal or Netty EventLoop thread), brace-balance checks, and `.kvant.bak` backups."
    )
    return "\n".join(lines) + "\n"


def main() -> int:
    parser = argparse.ArgumentParser(description="KvantCore Smart NMS Patcher v4")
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

        has_auto = any(
            spec.get(k)
            for k in ("autoBlockPos", "autoXpTypeTest", "autoXpFastCache", "autoItemPreFilter", "autoNettyBatch")
        )

        if primary is not None:
            found_count += 1
            anchors, snippets = scan_anchors(primary, spec["anchors"], spec.get("snippetAfter", 16))
            if args.mode == "apply" and has_auto:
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
                    candidate, n, note = apply_xp_type_test(candidate)
                    if n > 0:
                        file_notes.append(note)
                        file_sites += n
                    elif "already" in note:
                        file_notes.append(note)

                if spec.get("autoXpFastCache"):
                    candidate, n, note = apply_xp_fast_cache(candidate)
                    if n > 0:
                        file_notes.append(note)
                        file_sites += n
                    elif "already" in note:
                        file_notes.append(note)
                    else:
                        file_skipped.append(note)

                if spec.get("autoItemPreFilter"):
                    candidate, n, note = apply_item_prefilter(candidate)
                    if n > 0:
                        file_notes.append(note)
                        file_sites += n
                    elif "already" in note:
                        file_notes.append(note)
                    else:
                        file_skipped.append(note)

                if spec.get("autoNettyBatch"):
                    candidate, n, note = apply_netty_batch_flush(candidate)
                    if n > 0:
                        file_notes.append(note)
                        file_sites += n
                    elif "already" in note:
                        file_notes.append(note)
                    else:
                        file_skipped.append(note)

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
