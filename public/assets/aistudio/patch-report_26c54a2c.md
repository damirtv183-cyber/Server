## KvantCore NMS Patch Report v2 (`apply`)

- **Upstream:** `upstream`
- **Auto-patches applied (files):** **0** (**0** hot sites rewritten)
- **Targets located:** **12 / 12**

| Target | File | Matches | Status | Details |
| --- | --- | --- | --- | --- |
| `shared-chunk-cache` | `folia-server/src/minecraft/java/net/minecraft/server/network/PlayerChunkSender.java` | 4 | `audit-only` | See fork-source/patches/0001-shared-encoded-chunk-cache.patch |
| `zero-alloc-hopper` | `folia-server/src/minecraft/java/net/minecraft/world/level/block/entity/HopperBlockEntity.java` | 10 | `skipped` | hopperPos unverified call near `ock.CraftBlock.at(level,hopperPos);
        org.buk` |
| `redstone-evaluator` | `folia-server/src/minecraft/java/net/minecraft/world/level/redstone/ExperimentalRedstoneWireEvaluator.java` | 4 | `audit-only` | See fork-source/patches/0002-zero-alloc-hopper-and-redstone.patch |
| `delta-entity-tracker` | `folia-server/src/minecraft/java/net/minecraft/server/level/ServerEntity.java` | 18 | `audit-only` | See fork-source/patches/0003-delta-entity-tracker.patch |
| `netty-batch-flush` | `folia-server/src/minecraft/java/net/minecraft/network/Connection.java` | 14 | `audit-only` | See fork-source/patches/0004-netty-batch-flush.patch |
| `flat-poi-cache` | `folia-server/src/minecraft/java/net/minecraft/world/entity/ai/village/poi/PoiManager.java` | 6 | `no-safe-sites` | no assignable BlockPos.containing(x,y,z) local declaration |
| `flat-poi-section` | `folia-server/src/minecraft/java/net/minecraft/world/entity/ai/village/poi/PoiSection.java` | 13 | `audit-only` | See fork-source/patches/0005-flat-poi-cache.patch |
| `zero-alloc-fluid` | `folia-server/src/minecraft/java/net/minecraft/world/level/material/FlowingFluid.java` | 2 | `no-safe-sites` | no assignable BlockPos.containing(x,y,z) local declaration |
| `stream-free-collision` | `folia-server/src/minecraft/java/net/minecraft/world/entity/LivingEntity.java` | 4 | `skipped` | blockPos is reassigned |
| `chunk-tick-hotpath` | `folia-server/src/minecraft/java/net/minecraft/server/level/ServerChunkCache.java` | 6 | `audit-only` | See fork-source/patches/0008-fast-math-and-chunk-tick.patch |
| `zero-alloc-item-xp-merge` | `folia-server/src/minecraft/java/net/minecraft/world/entity/ExperienceOrb.java` | 2 | `no-safe-sites` | no assignable BlockPos.containing(x,y,z) local declaration |
| `zero-alloc-item-merge` | `folia-server/src/minecraft/java/net/minecraft/world/entity/item/ItemEntity.java` | 5 | `no-safe-sites` | no assignable BlockPos.containing(x,y,z) local declaration |

> Safe auto-patches only rewrite strictly verified, Folia-isolated read-only lines (zero new imports, no lambda capture, brace-balanced with `.kvant.bak` backup). Exact context snippets for all anchors are saved in `patch-report.json` under `anchorSnippets`.
