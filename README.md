# modelhike-blueprints

The official embedded blueprint collection for [ModelHike](https://github.com/modelhike/modelhike/blob/main/README.md), packaged as deterministic Blood asset bundles, plus the offline WASM playground bridge, browser worker/UI, and `pg_*` ABI exports under `src/wasm/`. Each blueprint ships as a `modelhike.BlueprintAssetBundle` of `modelhike.EmbeddedAsset` values — every asset carries its bundle-relative path, SHA-256 digest, preserved POSIX permission mode, and either UTF-8 text or base64-encoded binary content — so a compiled binary renders deterministic project scaffolding with zero filesystem access to the blueprint sources.

Blueprints are the compile target of the ModelHike generation pipeline: a `#blueprint(name)` tag on a model container (or an explicit engine override) selects one blueprint, and `modelhike.GenerateCodePass` executes its `main.ss` SoupyScript entry point against the hydrated model.

## Bundled blueprints

| Blueprint | Target stack | Embedded assets | `symbols-to-load` | API surface |
|---|---|---|---|---|
| `playground-mock-backend-js` | Portable mock backend JavaScript API (ES modules, in-memory store, simulated HTTP, lossless model document, DTO collections, simulated push subscriptions, generated CodeLogic) | 8 | n/a — embeds `model_json` + `model_document_json` | create, update, delete, get-by-id, list, list-by-custom-props, flows, rules, DTOs, push subscriptions, coverage |
| `playground-mock-ui-js` | Runnable browser UI mock (entity/DTO tables and forms, custom actions, queries, flows, UIViews, activity) backed by the Model Lab API bridge or `fetch` | 7 | n/a — embeds `model_json` + `model_document_json` | entity/DTO CRUD UI, custom actions, queries, flows, UIViews, events |
| `api-nestjs-monorepo` | NestJS + TypeScript + MongoDB monorepo (CQRS, Yup, Jest) | 51 | `typescript, mongodb_typescript` | create, update, delete, get-by-id, list, list-by-custom-props |
| `api-springboot-monorepo` | Spring Boot reactive Java monorepo (GraphQL, MongoDB/R2DBC, Gradle) | 43 | `java` | all CRUD plus custom-logic mutation/get/list and list-by-custom-props |
| `web-react-app` | Vite + React + TypeScript frontend | 17 | `typescript` | n/a — renders types, mock data, services, and UI views |

Unsupported API kinds abort the render with a deterministic `fatal-error` diagnostic rather than silently skipping output. Every blueprint also ships a `blueprint.json` capability manifest describing its purpose, target stack, playground mode, and supported features; `modelhike list-blueprints` and the playground expose it. See [docs/blueprint-capabilities.md](docs/blueprint-capabilities.md) and [docs/blueprints-catalog.md](docs/blueprints-catalog.md).

## Generated-application security posture

Generated projects are starting points, not hardened production deployments. In this release, `api-nestjs-monorepo` does not install or enforce authentication/authorization middleware; `UserSessionJwt` is an audit value object populated only when host middleware supplies `request.jwt`. Spring Boot custom-logic operations intentionally generate stubs for application-specific business logic. Review authentication, authorization, validation, secret management, CORS, network exposure, and database hardening before deploying generated output. The `.env*` templates intentionally ship with blank secret values.

## Installation

Add the package with Blood:

```sh
blood pkg add github:modelhike/modelhike-blueprints@v0.5.1 --name modelhike_blueprints --caps=Env,Fs --allow-ffi
```

Or declare it directly in `package.blood`:

```text
Package {
    name: "your_app"
    deps: [
        Dep { name: "modelhike_blueprints", source: .Git { url: "https://github.com/modelhike/modelhike-blueprints.git", tag: "v0.5.1" }, caps: [.Env, .Fs], allow_ffi: true, allow_callbacks: ["pg_api_version", "pg_run"] }
    ]
    grants: [
        Grant { via: ["modelhike_blueprints", "modelhike"], caps: [.Env, .Fs, .Process], allow_ffi: true }
    ]
}
```

Then run `blood pkg lock`. The package depends on `modelhike` for the asset-bundle types and the generation pipeline; it has no other direct dependencies. Blood requires `.Env` and `.Fs` on the direct edge because the package boundary includes environment and host-filesystem operations, plus explicit FFI authority because the package uses native OS services. `modelhike_blueprints` owns the full playground WASM ABI, so its direct dependency approves the `pg_api_version`/`pg_run` callback exports; the transitive grant approves `modelhike` capabilities and FFI use for the v0.5.0 dependency, which no longer exports the old playground ABI. The repository name uses hyphens while the Blood package name uses an underscore, so `blood pkg add` needs `--name modelhike_blueprints`; the transitive `Grant` must already be present in the root manifest when using the add command.

## Quick Start

### Discover and render an official blueprint

```blood
let finder = modelhike_blueprints.OfficialBlueprintFinder.new()
assert finder.blueprints_available().len() == 4
assert finder.has_blueprint("api-nestjs-monorepo")

if finder.bundle("api-nestjs-monorepo") is .Some(bundle) {
    // `ms` is a hydrated ModelSpace; renders the first container in memory.
    let plan = modelhike.GenerateCodePass.render_container(ms, modelhike.ContainerId.new(0u64), bundle)
    assert plan.diagnostics.len() == 0
    // plan.artifacts / plan.tree() describe every generated file.
}
```

`bundle` returns `.None` for unknown names, so `has_blueprint` is a convenience check rather than a requirement.

### Layer local blueprint overrides on top

`modelhike.BlueprintAggregator` merges the embedded official set with a local filesystem blueprint directory. Local roots are added after the embedded bundles, and the aggregator deduplicates by blueprint name:

```blood
let agg = modelhike.BlueprintAggregator.new()
let finder = modelhike_blueprints.OfficialBlueprintFinder.new()
for name in finder.blueprints_available() {
    if finder.bundle(name) is .Some(bundle) { agg.add_embedded(move bundle) }
}
let _ = agg.add_local_root("path/to/local-blueprints")?
// agg.names() is the merged, sorted blueprint list; agg.bundle_named(name)
// resolves one bundle for rendering.
```

This is exactly the resolution order `modelhike_cli.ModelHikeEngine` implements internally: official embedded blueprints first, then the `--blueprints` / `MODELHIKE_BLUEPRINTS` overlay.

### Run the built-in devtester

`BlueprintsDevTester` renders the first container of a model in memory and reports file/byte/diagnostic counts without persisting anything:

```sh
blood run modelhike_blueprints.main                                # dry-run, default nestjs blueprint
blood run modelhike_blueprints.main -- --blueprint all             # smoke every blueprint
blood run modelhike_blueprints.main -- --output out/               # persist instead of dry-run
```

To preview all four official blueprints with the bundled [HelpDesk model](examples/helpdesk/helpdesk.modelhike), run this from the package root:

```sh
blood run modelhike_blueprints.main -- --input examples/helpdesk/helpdesk.modelhike --blueprint all
```

Without `--input`, the devtester uses the inline Registry Management fixture model from `modelhike.CoreDevTester`. Exit codes: `0` success, `1` unknown blueprint, `2` render errors.

## Documentation

| Document | Contents |
|---|---|
| [API Reference](docs/api-reference.md) | `OfficialBlueprintFinder`, embedded bundle accessors, `BlueprintsDevTester`, aggregator/engine integration |
| [Blueprints Catalog](docs/blueprints-catalog.md) | Deep-dive per blueprint: front matter, supported APIs, generated project layout, model conventions |
| [Authoring & Embedding](docs/authoring-and-embedding.md) | Blueprint folder anatomy, the deterministic embedding pipeline, adding or modifying blueprints, local testing |
| [WASM Playground](docs/wasm-playground.md) | Offline playground bridge, request protocol, ABI exports, worker/UI assets, and build workflow |

For the TemplateSoup/SoupyScript language the blueprints are written in, see the [modelhike scripting guide](https://github.com/modelhike/modelhike/blob/main/docs/scripting-and-templates.md) and the canonical [`templatesoup.dsl.md`](https://github.com/modelhike/modelhike/blob/main/dsl/templatesoup.dsl.md) specification inside the `modelhike` package.

## Project layout

[REPO.md](.repo/REPO.md) maps the package directories, generated files, and module responsibilities.

## Verification

```sh
blood check
blood lint modelhike_blueprints
BLOOD_NO_VERDICT_CACHE=1 blood test

# after editing resources/blueprints/ (from this package directory):
blood run modelhike_blueprints.embedding.main

# full browser-playground WASM artifact (pg_run/pg_api_version exports)
blood build modelhike_blueprints.blueprints_playground --target wasm32-unknown-unknown --emit cdylib -o modelhike_playground.wasm
```

`src/embedded/embedded_tests.blood` (generated) verifies canonical name ordering, `has_blueprint` membership, asset counts, per-asset SHA-256 digests, modes, and text/binary classification; `src/official_finder_tests.blood` verifies smoke execution of each blueprint; `devtester/devtester_tests.blood` exercises the smoke-report rendering path in memory.

---

## Contributing and security

See [CONTRIBUTING.md](.github/CONTRIBUTING.md), [SECURITY.md](.github/SECURITY.md), and [CODE_OF_CONDUCT.md](.github/CODE_OF_CONDUCT.md). Third-party attribution is in [CREDITS.md](CREDITS.md).

## License

This package is licensed under the [MIT License](LICENSE).
