# Change Log

All notable changes to the "vscode-topo" extension will be documented in this file.














## 0.28.0

<!-- Release notes generated using configuration in .github/release.yml at 5930638721f2bc594c82086f4e72b4554403b171 -->

## What's Changed
### Features and Enhancements
* feat: bump topo CLI to v 14.5.0 (#533)
* feat: bump topo CLI to v 14.6.0 (#540)
### Fixes
* fix: refresh processing domains after target fix (#532)

**Full Changelog**: https://github.com/arm/vscode-topo/compare/v0.26.0...v0.28.0


## 0.26.0

<!-- Release notes generated using configuration in .github/release.yml at 7adcd11f164e1dbe517b62192d98ffae5f2e0d2b -->

## What's Changed
### Breaking Changes
* feat!: rename service logs command (#501)
### Features and Enhancements
* feat: improve container row labels and details (#504)
* feat: group service replicas under their service in the project view (#506)
* feat: bump Topo to version 14.4.1 (#512)
### Fixes
* fix: remove system npx requirement for skill management (#511)


**Full Changelog**: https://github.com/arm/vscode-topo/compare/v0.24.0...v0.26.0


## 0.24.0

<!-- Release notes generated using configuration in .github/release.yml at 92b1582a3ce37056e58c83a4355df545998e01cd -->

## What's Changed
### Features and Enhancements
* feat: add button to show container logs (#486)
* feat: support `topo logs` in configured tasks (#497)
* feat: add button to show project logs (#500)
### Fixes
* fix: use writable temporary directory for SBOM generation (#490)


**Full Changelog**: https://github.com/arm/vscode-topo/compare/v0.22.0...v0.24.0


## 0.22.0

<!-- Release notes generated using configuration in .github/release.yml at 610c792545c896df94c3074c936869682a4eb5e4 -->

## What's Changed
### Features and Enhancements
* feat: show health capabilities (#450)
* feat: support TOPO_ENGINE for container actions (#463)
* feat: display the default container engine in the host tree (#464)
* feat: configure the default container engine in settings (#466)
* feat: open engine settings from the host tree (#477)
### Fixes
* fix: ignore out of date topo CLI (#453)
* fix: ignore stale host health refresh results (#476)


**Full Changelog**: https://github.com/arm/vscode-topo/compare/v0.21.0...v0.22.0


## 0.21.0

<!-- Release notes generated using configuration in .github/release.yml at 208bc540c330e96b81399bd79bceefc6ca2777ef -->

## What's Changed
### Features and Enhancements
* feat: show `processingDomainDriver` when no remote processors are available (#436)
* feat: bump topo to version 13.0.0 (#437)
* feat: initial support for analytics (#435)


**Full Changelog**: https://github.com/arm/vscode-topo/compare/v0.20.0...v0.21.0


## 0.20.0

<!-- Release notes generated using configuration in .github/release.yml at aa15cd477b5c22a0db737a275b1c50d9d5b07d4b -->

## What's Changed
### Features and Enhancements
* feat: include env vars declared in startup scripts in tasks (#427)


**Full Changelog**: https://github.com/arm/vscode-topo/compare/v0.18.0...v0.20.0


## 0.18.0

<!-- Release notes generated using configuration in .github/release.yml at c495c4ea6fde363b02c19ce3defc74c3f85af82c -->

## What's Changed
### Features and Enhancements
* feat: support all topo commands as tasks (#418)
* feat: support multi-agent skill installation (#419)
* feat: support skill uninstallation (#425)
### Fixes
* fix: skill cleanup on extension uninstallation (#426)


**Full Changelog**: https://github.com/arm/vscode-topo/compare/v0.16.0...v0.18.0


## 0.16.0

<!-- Release notes generated using configuration in .github/release.yml at 93101e645fda27f5820c191f57dc7c650d4936e8 -->

## What's Changed
### Breaking Changes
* feat!: remove project init command (#411)
* feat!: add topo skill item to topo host view (#402)
### Features and Enhancements
* feat: only support compose.yaml (#388)
* feat: remove skill overwriting confirmation (#391)
* feat: show target issues in the status bar (#390)
* feat: improve messages for deployment errors related to settings (#396)
* feat: only support compose.yaml for configure command (#399)
* feat: support configured deploy and stop task (#400)


**Full Changelog**: https://github.com/arm/vscode-topo/compare/v0.14.0...v0.16.0


## 0.14.0

<!-- Release notes generated using configuration in .github/release.yml at eeb81e838b66cdbeb5e20b17a4a4663465d261d3 -->

## What's Changed
### Features and Enhancements
* feat: change icon for project cloning (#378)
* feat: add topo skill and its installation command (#377)
* feat: support `topo configure` operation (#386)


**Full Changelog**: https://github.com/arm/vscode-topo/compare/v0.12.0...v0.14.0


## 0.12.0

<!-- Release notes generated using configuration in .github/release.yml at 0aa3b23bbf16ea379b430009c149d607e0f57815 -->

## What's Changed
### Features and Enhancements
* feat: refresh target includes describe command (#366)
* feat: validate clone project names (#365)
* feat: when cloning only ask for project name if default is already present in target destination (#364)
* feat: improve SSH reliability and health check for docker-compose (#367)


**Full Changelog**: https://github.com/arm/vscode-topo/compare/v0.10.0...v0.12.0


## 0.10.0

<!-- Release notes generated using configuration in .github/release.yml at 0eda69759f36ab480ff82a5b52521ebd04dae692 -->

## What's Changed
### Features and Enhancements
* feat: disable Topo self-upgrades in extension (#341)
### Fixes
* fix: allow project deploy and stop while refreshing healthy targets (#342)
* fix: refresh projects when ancestor folders are deleted (#343)
* fix: make topo.openSettings command name more accurate (#356)


**Full Changelog**: https://github.com/arm/vscode-topo/compare/v0.8.0...v0.10.0


## 0.8.0

<!-- Release notes generated using configuration in .github/release.yml at 3e886b7b541a937a6d7a85ab9a1d2769d0fba7b1 -->

## What's Changed
### Breaking Changes
* feat!: merge template and remote clone commands into single command (#329)
### Features and Enhancements
* feat: use clearer stopped container icon (#309)
* feat: when health check passes, a green tick shows (#308)
* feat: surface consistent error messages from the Topo CLI  (#311)
* feat: use native log levels for logging (#318)
* feat: render full error in tree view item tooltip and prevent on-click behaviour (#324)
* feat: cancel deployment when target is not ready (#317)
* feat: enable cli flags (#312)
* feat: add UI button to open containers in browser (#326)
* feat: add UI button connect to selected target via SSH (#327)
* feat: cancel stop operation when target is not ready (#328)
* feat: rename templates to projects (#336)
### Fixes
* fix: ensure all resources are disposed on extension deactivation (#314)
* fix: skip topo version check in terminal (#338)


**Full Changelog**: https://github.com/arm/vscode-topo/compare/v0.6.0...v0.8.0


## 0.6.0

<!-- Release notes generated using configuration in .github/release.yml at ca09aa3a22290edbd544ab0aa16bedf300d13425 -->

## What's Changed
### Breaking Changes
* feat!: `Unselect Target` renamed to `Clear Selection` (#296)
* feat!: rename `Dependencies` tree item to `Health` (#297)
### Features and Enhancements
* feat: display containers in project view exclusively (#291)
* feat: prevent render of welcome views before extension is ready (#293)

**Full Changelog**: https://github.com/arm/vscode-topo/compare/v0.4.0...v0.6.0


## 0.4.0

## What's Changed
* feat: support manual refresh of Target View by @awphi in https://github.com/arm/vscode-topo/pull/245
* refactor: put target description in target model/controller by @awphi in https://github.com/arm/vscode-topo/pull/239
* ci: revert removal of publish step by @awphi in https://github.com/arm/vscode-topo/pull/253
* chore: remove debounce in target tree view renders by @awphi in https://github.com/arm/vscode-topo/pull/254
* chore: avoid floating promises by @federicobozzini in https://github.com/arm/vscode-topo/pull/259
* test: misc assertion tidy up by @awphi in https://github.com/arm/vscode-topo/pull/260
* refactor: introduced task executor to execute tasks by @federicobozzini in https://github.com/arm/vscode-topo/pull/219
* feat: introduced a Projects view by @federicobozzini in https://github.com/arm/vscode-topo/pull/248
* fix: added support for git SHAs for the clone operation by @federicobozzini in https://github.com/arm/vscode-topo/pull/262
* refactor: introduce unloaded state for stationary, unrequested data by @awphi in https://github.com/arm/vscode-topo/pull/261
* fix: allow execution of tasks without workspaces by @awphi in https://github.com/arm/vscode-topo/pull/263
* chore: removed unnecessary code from TargetController class by @federicobozzini in https://github.com/arm/vscode-topo/pull/265
* feat: make target management case-sensitive by @awphi in https://github.com/arm/vscode-topo/pull/266
* feat: add single clone command and corresponding project view button by @awphi in https://github.com/arm/vscode-topo/pull/274
* chore: update topo CLI to version 7.1.0 by @federicobozzini in https://github.com/arm/vscode-topo/pull/277
* feat: make Target view more compact by removing target node element by @federicobozzini in https://github.com/arm/vscode-topo/pull/267
* fix: allow cloning template projects when selected target is unhealthy by @awphi in https://github.com/arm/vscode-topo/pull/275
* chore: drop support for v-prefix CLI version strings by @awphi in https://github.com/arm/vscode-topo/pull/279
* feat: support vscode.dev URL redirect by @federicobozzini in https://github.com/arm/vscode-topo/pull/264
* chore: upgrade to topo 7.2.0 by @awphi in https://github.com/arm/vscode-topo/pull/280
* chore: group changes in changelog by @tgonzalezorlandoarm in https://github.com/arm/vscode-topo/pull/246
* feat: add refresh button to the Projects view by @federicobozzini in https://github.com/arm/vscode-topo/pull/283
* fix: make sure Target view placeholder is only shown when necessary by @federicobozzini in https://github.com/arm/vscode-topo/pull/282
* feat: show container count in processing domain by @awphi in https://github.com/arm/vscode-topo/pull/281
* feat: add project clone call to action, adjust clone button icon, re-order clone options by @awphi in https://github.com/arm/vscode-topo/pull/278
* ci: make release note label creation idempotent by @tgonzalezorlandoarm in https://github.com/arm/vscode-topo/pull/284
* ci: fix permissions read -> write so that labels can update by @tgonzalezorlandoarm in https://github.com/arm/vscode-topo/pull/286

**Full Changelog**: https://github.com/arm/vscode-topo/compare/v0.2.0...v0.4.0


## 0.2.0

## What's Changed
* feat: remove unnecessary activation event by @federicobozzini in https://github.com/arm/vscode-topo/pull/250
* fix: add corrupted target data reset flow by @federicobozzini in https://github.com/arm/vscode-topo/pull/205
* feat: automatically refresh Target View after fixing an issue by @awphi in https://github.com/arm/vscode-topo/pull/242
* chore: update test files names to match implementations by @awphi in https://github.com/arm/vscode-topo/pull/251
* ci: download correct binary for release packaging by @awphi in https://github.com/arm/vscode-topo/pull/252


**Full Changelog**: https://github.com/arm/vscode-topo/compare/v0.0.1...v0.2.0


## 0.0.1

Initial release.
