# modelhike-blueprints package layout

This file maps the package directories, generated files, and module responsibilities for `modelhike-blueprints`.

```text
modelhike-blueprints/
├── package.blood
├── AGENTS.md
├── README.md
├── .github/
├── .repo/
│   ├── README.md                      # repository metadata index
│   ├── REPO.md                        # this package layout
│   ├── CHANGELOG.md
│   ├── THIRD_PARTY_NOTICES.md         # Gradle wrapper attribution
│   └── LICENSES/Apache-2.0.txt        # required for redistributed Gradle wrapper
├── docs/
│   ├── api-reference.md
│   ├── authoring-and-embedding.md
│   ├── blueprint-capabilities.md
│   ├── blueprints-catalog.md
│   └── wasm-playground.md             # playground protocol, bridge, and WASM guide
├── src/
│   ├── official_finder.blood          # GENERATED — finder dispatch
│   ├── official_finder_tests.blood
│   ├── capabilities.blood              # capability manifest accessor
│   ├── embedded/
│   │   ├── playground_mock_backend_js.blood                   # GENERATED — 8 assets
│   │   ├── playground_mock_ui_js.blood                        # GENERATED — 7 assets
│   │   ├── api_nestjs_monorepo.blood      # GENERATED — 51 assets
│   │   ├── api_springboot_monorepo.blood  # GENERATED — 43 assets
│   │   ├── web_react_app.blood            # GENERATED — 17 assets
│   │   └── embedded_tests.blood           # GENERATED — counts, digests, modes
│   └── wasm/
│       ├── playground.blood               # pure playground bridge
│       ├── playground_tests.blood         # bridge tests with embedded fixtures
│       ├── blueprints_playground.blood          # full playground WASM entry and pg_* exports
│       ├── blueprints_playground_tests.blood    # metadata/file-fetch bridge tests
│       └── web/
│           ├── index.html                 # browser playground UI
│           └── worker.js                  # versioned browser worker
├── resources/blueprints/
│   ├── playground-mock-backend-js/                        # verbatim blueprint sources + blueprint.json manifest
│   ├── playground-mock-ui-js/                             # verbatim UI mock blueprint sources + blueprint.json manifest
│   ├── api-nestjs-monorepo/
│   ├── api-springboot-monorepo/
│   └── web-react-app/
├── devtester/
│   ├── dev_main.blood
│   └── devtester_tests.blood
└── tools/
    └── embed_blueprints.blood
```

The generated files (`src/embedded/*.blood` and `src/official_finder.blood`) are generated artifacts — never edit them by hand. Edit `resources/blueprints/` (and `blueprint_specs()` in the tool when adding a blueprint) and regenerate with the Blood generator tool (`tools/embed_blueprints.blood`, no Python required).
