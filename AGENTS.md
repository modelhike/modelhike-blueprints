# modelhike-blueprints agent notes

Package-local working notes for agents. Keep this file current when blueprint inventory, embedding behavior, commands, file structure, or verification workflows change.

## Scope

`modelhike_blueprints` contains the official ModelHike blueprint resources and their deterministic embedded Blood asset bundles. It depends on `modelhike` for asset types, blueprint aggregation, scripting, and generation. The package does not implement the compiler engine; it packages blueprint source folders so compiled binaries can render them without filesystem access to `resources/blueprints/`.

## Commands

Run normal Blood commands from this package directory:

```sh
# inner loop
blood test
blood test official_finder_tests.blood
blood test -k '<test-name-substring>' devtester/devtester_tests.blood

# finish gate
blood check
blood lint modelhike_blueprints
BLOOD_NO_VERDICT_CACHE=1 blood test
```

`modelhike_cli` depends on this package, so blueprint behavior changes should also run CLI/engine tests when possible.

When this checkout is a member of the ModelHike monorepo workspace, run commands through `../../scripts/workspace` (for example `../../scripts/workspace test modelhike_blueprints`) so sibling dependencies resolve locally during development. For workflows that must execute with this package as the working directory, use `scripts/workspace --in modelhike-blueprints ...` from the monorepo root.

Package-directory workflows:

```sh
# regenerate embedded bundles, generated tests, and official_finder.blood
blood run modelhike_blueprints.embedding.main

# smoke the built-in devtester
blood run modelhike_blueprints.main -- --blueprint all
blood run modelhike_blueprints.main -- --input path/to/model.modelhike --blueprint web-react-app
blood run modelhike_blueprints.main -- --output out/
```

## Source map

| Path | Responsibility |
|---|---|
| `resources/blueprints/` | Verbatim source folders for the official blueprints; these are the editable source of truth |
| `tools/embed_blueprints.blood` | Deterministic embedding generator and blueprint registry table |
| `embedded/*.blood` | **Generated** asset bundles and generated digest/mode/count tests |
| `official_finder.blood` | **Generated** canonical blueprint list and bundle dispatch |
| `official_finder_tests.blood` | Hand-written smoke tests executing official `main.ss` scripts against fixture models |
| `devtester/` | Local in-memory or persisting blueprint smoke runner |
| `examples/helpdesk/` | standalone HelpDesk model for previewing the official blueprints |
| `docs/` | API reference, blueprint catalog, authoring and embedding workflow |
| `.repo/REPO.md` | Package file tree, generated-file notes, and module responsibilities |

## Blueprint inventory

| Blueprint | Target stack | Current embedded asset count |
|---|---|---:|
| `api-nestjs-monorepo` | NestJS + TypeScript + MongoDB monorepo | 50 |
| `api-springboot-monorepo` | Spring Boot reactive Java + GraphQL monorepo | 42 |
| `web-react-app` | Vite + React + TypeScript frontend | 16 |

The exact counts are pinned by generated tests. Intentional resource changes require regeneration, which updates those pins.

## Authoring and embedding invariants

- **Edit sources, never generated files.** Edit `resources/blueprints/`; never hand-edit `embedded/*.blood` or `official_finder.blood`.
- **The directory name is the blueprint name.** Every blueprint requires `main.ss`; a missing entry script fails generation with `E101`.
- **`_root_/` is special.** Its contents render to the output root before `main.ss` runs, which is how dotfiles, Dockerfiles, and executable scripts are emitted.
- **Embedding is deterministic.** The generator performs a sorted recursive walk, skips `.DS_Store`, captures SHA-256 digests, preserves POSIX mode bits, classifies UTF-8 text vs binary, embeds binary as base64, and escapes literal `$` as `$$` in Blood strings.
- **Executable bits are data.** Run `chmod +x` on scripts such as `gradlew` before embedding when the mode matters; the mode is captured at generation time and pinned by tests.
- **Adding a blueprint requires registry registration.** Create `resources/blueprints/<name>/`, add a `BlueprintSpec` in `tools/embed_blueprints.blood`, regenerate, then add only behavior-specific hand-written tests.
- **Regeneration is mandatory after resource edits.** Otherwise generated digest, mode, count, classification, and finder tests are stale.
- **Template behavior is an external compatibility surface.** SoupyScript/TemplateSoup semantics and generated project output must not change silently.

## Integration notes

- `OfficialBlueprintFinder` exposes the embedded official set in canonical sorted order.
- `modelhike_cli.ModelHikeEngine` registers these embedded bundles first and then applies one local overlay root (`--blueprints` before `MODELHIKE_BLUEPRINTS`). Local blueprints can shadow official names without recompiling.
- Read `docs/authoring-and-embedding.md` before adding or modifying blueprints; read `docs/blueprints-catalog.md` before changing generated project structure.
