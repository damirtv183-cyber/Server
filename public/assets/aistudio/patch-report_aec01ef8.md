## KvantCore NMS Patch Report v3 (`apply`)

- **Upstream:** `upstream`
- **Auto-patches applied (files):** **3** (**4** hot sites rewritten)
- **Targets located:** **12 / 12**

| Target | File | Matches | Status | Details |
| --- | --- | --- | --- | --- |
| `shared-chunk-cache` | `folia-server/src/minecraft/java/net/minecraft/server/network/PlayerChunkSender.java` | 2 | `audit-only` | See fork-source/patches/0001-shared-encoded-chunk-cache.patch |
| `zero-alloc-hopper` | `folia-server/src/minecraft/java/net/minecraft/world/level/block/entity/HopperBlockEntity.java` | 4 | `applied` | Patched 1 site(s): local:hopperPos (skipped: blockPos unverified call near `ionShapeFullBlock(level,blockPos) && !blockState.i`) |
| `redstone-evaluator` | `folia-server/src/minecraft/java/net/minecraft/world/level/redstone/ExperimentalRedstoneWireEvaluator.java` | 1 | `audit-only` | See fork-source/patches/0002-zero-alloc-hopper-and-redstone.patch |
| `delta-entity-tracker` | `folia-server/src/minecraft/java/net/minecraft/server/level/ServerEntity.java` | 16 | `audit-only` | See fork-source/patches/0003-delta-entity-tracker.patch |
| `netty-batch-flush` | `folia-server/src/minecraft/java/net/minecraft/network/Connection.java` | 5 | `audit-only` | See fork-source/patches/0004-netty-batch-flush.patch |
| `flat-poi-cache` | `folia-server/src/minecraft/java/net/minecraft/world/entity/ai/village/poi/PoiManager.java` | 2 | `no-safe-sites` | no matching safe hot sites |
| `flat-poi-section` | `folia-server/src/minecraft/java/net/minecraft/world/entity/ai/village/poi/PoiSection.java` | 1 | `audit-only` | See fork-source/patches/0005-flat-poi-cache.patch |
| `zero-alloc-fluid` | `folia-server/src/minecraft/java/net/minecraft/world/level/material/FlowingFluid.java` | 1 | `no-safe-sites` | no matching safe hot sites |
| `stream-free-collision` | `folia-server/src/minecraft/java/net/minecraft/world/entity/LivingEntity.java` | 2 | `applied` | Patched 1 site(s): inline(1) (skipped: blockPos is reassigned) |
| `chunk-tick-hotpath` | `folia-server/src/minecraft/java/net/minecraft/server/level/ServerChunkCache.java` | 1 | `audit-only` | See fork-source/patches/0008-fast-math-and-chunk-tick.patch |
| `zero-alloc-xp-merge` | `folia-server/src/minecraft/java/net/minecraft/world/entity/ExperienceOrb.java` | 3 | `applied` | Patched 2 site(s): xpTypeTest(2) |
| `zero-alloc-item-merge` | `folia-server/src/minecraft/java/net/minecraft/world/entity/item/ItemEntity.java` | 2 | `no-safe-sites` | no matching safe hot sites |

> Every auto-patch uses fully-qualified types (0 new imports), strict escape/lambda safety, brace-balance check, and `.kvant.bak` backup. All `anchorSnippets` are stored in `patch-report.json`.
