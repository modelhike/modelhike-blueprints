# WASM Playground

The playground is a fully offline computation surface for ModelHike. It uses the same parser, hydrator, semantic lowerer, interpreter, verifier, and documentation generator as the native core. It performs no network access, filesystem access, telemetry, or ambient service discovery.

The implementation has four layers:

| Layer | File | Role |
|---|---|---|
| Pure bridge | `src/wasm/playground.blood` | Request parsing, model lowering, blueprint generation, canonical JSON responses |
| WASM ABI shim | `src/wasm/blueprints_playground.blood` | Official blueprint bundle loading and exported memory/entry functions |
| Web Worker | `src/wasm/web/worker.js` | Versioned request protocol, caps, cancellation, stale-response control, and native JS execution of the `playground-mock-backend-js` app |
| UI shell | `src/wasm/web/index.html` | Browser-hosted offline playground UI with an API mode for the generated `playground-mock-backend-js` app |

---

## Pure computation architecture

The playground bridge is:

```blood
pub fn Playground.handle(input: str) -> str
```

It accepts one UTF-8 text request and returns one single-line canonical JSON object. Canonical JSON has sorted object keys and no insignificant whitespace, so native and WASM responses can be compared byte-for-byte.

The bridge pipeline is:

```text
request text
  -> method/options/events framing
  -> InlineModelLoader
  -> ModelFileParser.parse_loaded
  -> HydrateModelsPass.hydrate
  -> ValidateModelsPass.validate
  -> SemanticLowerer.lower
  -> method-specific pure computation
  -> canonical JSON
```

No Web Worker or browser API is required by `Playground.handle`; it is testable as an ordinary pure Blood function.

---

## Request framing

The first line is the method name. Supported methods are exactly:

```text
parse
verify
explain
step
blueprint
blueprint-file
```

The worker also accepts `api`, which is handled in the worker rather than the WASM bridge; see [Native JavaScript API execution](#native-javascript-api-execution). Anything else returns `{"error":"unknown method: ..."}`. A request with no newline that is one of the supported methods is treated as that method with empty model text; otherwise it returns a malformed-request error.

### Basic methods

For `parse` and `explain`:

```text
<method>\n
<model text>
```

### `verify` options block

`verify` may include an options block terminated by a line containing exactly `--model--`:

```text
verify
max_states=128
max_depth=20
bounds=stock=-1..3,count=0..2
roles=employee,manager
--model--
<model text>
```

Options are newline-separated `key=value` pairs:

| Key | Semantics |
|---|---|
| `max_states` | Integer clamped to `1...512`; default `64` |
| `max_depth` | Integer clamped to `1...64`; default `12` |
| `bounds` | Empty clears discovered bounds; otherwise comma-separated `name=lo..hi` items |
| `roles` | Comma-separated nonempty role names replacing discovered roles when nonempty |

Integer bounds are normalized so low/high order does not matter, and overly wide ranges are capped to at most 17 inclusive values (`low` through `low + 16`). Without overrides, integer inputs discovered in the IR default to `-1...2`, roles are `any` plus roles referenced by transitions, and the profile ID is `playground-bounded`.

### `step` event block

`step` may include an event block terminated by `--model--`:

```text
step
submit|employee|
approve|manager|note=1
--model--
<model text>
```

Each event line is:

```text
trigger|role|k=v,...
```

- `trigger` is the transition trigger/action ID;
- `role` is the actor role;
- optional comma-separated `k=v` inputs are parsed as signed 64-bit integers;
- malformed numeric values parse as `0` at the bridge boundary;
- lines without enough `|` segments are ignored.

---

## Canonical JSON responses

All successful responses include a `method` field. Error-only responses use `error`.

### `parse`

Top-level keys:

| Key | Meaning |
|---|---|
| `method` | `"parse"` |
| `entities` / `flows` / `rules` / `transitions` | Counts |
| `semanticDigest` | SHA-256 of the canonical semantic fingerprint |
| `diagnostics` | Validation diagnostics with `severity`, `code`, `message`, `line`, `col` |
| `entityList` | Entity IDs/names/lines, fields, invariants |
| `flowList` | Flow IDs/names/initial states, states, transitions |
| `ruleList` | Rule IDs/names/lines, when/then/reject clauses, decision-table metadata |
| `coverage` | IR coverage IDs, statuses, reasons, source lines |

Field entries expose `name`, `typeId`, `required`, `primaryKey`, `constraints`, `validValues`, and `line`. Transition entries expose `id`, `from`, `to`, `trigger`, `roles`, nullable `guard`, and `line`.

### `verify`

Top-level keys:

| Key | Meaning |
|---|---|
| `states`, `edges` | Explored counts |
| `exhausted`, `cutoff`, `zeroTransitions` | Exploration shape |
| `violationId`, `violationSteps` | First invariant violation and witness length |
| `verdict` | `exhaustive_finite`, `bounded`, `violated`, or `zero_transitions` |
| `maxDepthReached` | Deepest reached BFS depth |
| `rejectedCount`, `unsupportedCount` | Guard/reject and unsupported outcome counts |
| `profile` | Effective bounded profile echo |
| `initialStateKey` | Canonical initial state key |
| `exploredStates` | Detailed per-state array |
| `exploredEdges` | Accepted/invariant-violating transition edges, capped at 400 entries |
| `edgesTruncated` | Whether edge output was capped |
| `rejectedEdges` | Rejected attempts, capped at 120 entries |
| `flowReachability` | Declared/reachable/unreachable/terminal states per flow |
| `invariantsChecked` | Required, valid-value, field, entity, and reject invariants |
| `violationTrace` | Detailed witness path when present |
| `scenarios` | Generated reachability/boundary/counterexample/acceptance scenarios |

State entries include BFS index/key/depth, lifecycle and value maps, initial/terminal flags, invariant status/violation details, parent index/action, path, and outgoing count. Edge entries include from/to indexes, trigger, role, action key, integer args, and outcome.

### `explain`

Top-level keys:

| Key | Meaning |
|---|---|
| `markdownBytes`, `markdownSha256` | Generated business-document size/hash |
| `traceabilityBytes`, `traceabilitySha256` | Traceability JSON size/hash |
| `opaqueCount` | Number of opaque notes |
| `markdown` | Business document markdown |
| `traceability` | Parsed traceability JSON value |
| `opaqueNotes` | Opaque semantics notes |

### `step`

Top-level keys:

| Key | Meaning |
|---|---|
| `steps` | Number of parsed input events |
| `outcomesSha256` | SHA-256 of canonical line-oriented outcome text |
| `initialState` | Initial key/lifecycles/values |
| `finalState` | Final key/lifecycles/values plus invariant status |
| `trace` | Per-step detailed outcomes |
| `availableTransitions` | Transitions available from final state |
| `allTransitions` | All IR transitions |
| `numericInputs` | Numeric input names discovered from the IR |

Trace entries include step index, trigger, role, input object, outcome (`accepted`, `rejected`, `invariant_violated`, or `unsupported`), code, reason, invariant ID, fired rules, typed rule outputs, before-state, and after-state.

### `blueprint`

The request has an optional options block terminated by `--model--`:

```text
blueprint
blueprint=web-react-app
container=HelpDesk
--model--
<model text>
```

`blueprint` selects an explicit override; absent or `auto` uses each container’s `#blueprint(...)` tag. `container` is repeatable. The response is metadata only:

| Key | Meaning |
|---|---|
| `method` | `"blueprint"` |
| `availableBlueprints` | Sorted official blueprint names |
| `blueprintCapabilities` | Object keyed by blueprint name with the decoded `blueprint.json` manifest (kind, language, stack, playground mode, features, outputs, notes) |
| `requestedBlueprint` | `null` for auto or the explicit name |
| `assignments` | Selected container/blueprint pairs |
| `files` | Sorted metadata entries: `path`, `bytes`, `encoding`, `mode`, `executable`, `sha256` |
| `tree` | ASCII generated file tree |
| `fileCount`, `totalBytes` | Derived from `files` |
| `diagnostics` | Generation diagnostics |

`files` entries never include `content`. `encoding` is `"utf8"` or `"base64"`; `bytes` is the decoded byte length; `sha256` is the digest of the decoded bytes. Error diagnostics suppress `files` and `tree`.

### `blueprint-file`

```text
blueprint-file
blueprint=web-react-app
file=HelpDesk/index.html
--model--
<model text>
```

Fetches one generated file using the same `blueprint`/`container` options. The response includes `method`, `path`, `content`, `encoding`, `bytes`, `mode`, `executable`, `sha256`, and `diagnostics`. Missing `file=` returns an explicit error; a missing path returns `file not found: <path>`; generation errors return diagnostics without `content`.

---

## Native JavaScript API execution

The `api` method runs the generated `playground-mock-backend-js` `app.js` in the worker's native JavaScript engine, outside the WASM module, with simulated dependencies:

- The worker calls the WASM bridge's `blueprint` and `blueprint-file` methods to obtain the generated `app.js` (default options: `blueprint=playground-mock-backend-js`; pass `blueprint=...` in `optionsText` to override).
- It evaluates the ESM module (dynamic `import()` of a data URL, falling back to a `Function` factory when dynamic import is unavailable), calls `createApp()`, and caches the app per `(modelBytes, optionsText)`.
- Each `api` message carries `apiRequest` (`{ method, path, query, body, jwt, role }`) and an optional `reset: true` flag. The handler returns `{ status, body }`; the worker replies with `result: { status, body, state }`, where `state` is the in-memory store and lifecycle snapshot.
- Storage is in-memory, auth is the passed JWT object, and HTTP is the direct `handle(request)` call. No network, filesystem, or WASM changes are involved.

---

## WASM ABI

The playground bridge, WASM ABI, browser worker, and UI all live in `modelhike-blueprints/src/wasm/`; the core `modelhike` package keeps only compiler semantics and has no `@export` functions. The blueprint package supplies the official embedded bundles to `Playground.handle_with_blueprints`. Build the full artifact from the `modelhike-blueprints` package with:

```sh
blood build modelhike_blueprints.blueprints_playground --target wasm32-unknown-unknown --emit cdylib -o modelhike_playground.wasm
```

### `pg_run`

Logical signature:

```blood
@export("pg_run")
pub fn pg_run_export(input: [u8], mut out: [u8]) -> u32
```

At the JavaScript ABI boundary the worker passes input pointer/length and output pointer/length:

```text
pg_run(inPtr, inputLen, outPtr, outputCapacity) -> u32
```

Return-value contract:

- `n < 0x80000000`: success; exactly `n` bytes of UTF-8 canonical JSON were written to the output buffer;
- `0x80000000 | requiredLen`: output capacity was insufficient and no complete response is available; the low 31 bits are the required byte length.

The worker allocates a fixed maximum output buffer, so the high-bit truncation flag is surfaced as an output-cap error rather than silently truncating JSON.

### `pg_api_version`

```blood
@export("pg_api_version")
pub fn pg_api_version_export() -> u32
```

Returns exactly `1`.

### Memory exports

The module must also expose Blood runtime memory management exports:

- `blood_alloc(size, alignment)`;
- `blood_free(pointer, size)`;
- linear `memory`.

The worker checks for `pg_run` and `blood_alloc` during initialization and fails initialization if required exports are missing. If `__wasm_call_ctors` exists, it is invoked before use.

---

## Web Worker protocol

`src/wasm/web/worker.js` wraps the synchronous computational ABI in a versioned asynchronous message protocol.

Constants:

| Constant | Value |
|---|---|
| `PROTOCOL_VERSION` | `1` |
| `MAX_INPUT_BYTES` | `256 * 1024` (256 KiB) |
| `MAX_OUTPUT_BYTES` | `4 * 1024 * 1024` (4 MiB) |
| `DEFAULT_BUDGET_MS` | `2000` |
| budget cap | `10000` ms |

### Worker methods

| Method | Behavior |
|---|---|
| `init` | Instantiate the pinned WASM module and report `apiVersion` |
| `parse` | Run bridge method `parse` |
| `inspect` | Alias: runs bridge method `parse` |
| `explain` | Run bridge method `explain` |
| `verify` | Run bridge method `verify` with optional options text |
| `step` | Run bridge method `step` with optional event text |
| `replay` | Alias: runs bridge method `step` |
| `blueprint` | Run bridge method `blueprint` metadata with optional options text |
| `blueprint-file` | Run bridge method `blueprint-file` with `blueprint`/`container`/`file` options |
| `api` | Execute the generated `playground-mock-backend-js` app in the worker's native JavaScript engine with `apiRequest` and optional `reset` |
| `cancel` | Mark a request ID cancelled |

Every non-`init` compute message must include `protocolVersion: 1`, `requestId`, `method`, and `modelBytes`. `eventsText` is used by `step`/`replay`; `optionsText` is used by `verify`, `blueprint`, and `blueprint-file`; `budgetMs` is optional.

### Response statuses

| Status | Meaning |
|---|---|
| `ok` | Computation completed within budget; includes `method`, `result`, `elapsedMs`, `scope: "bounded"` |
| `error` | Protocol, input-cap, output-cap, module, or computation error |
| `timeout` | Elapsed time exceeded the effective cooperative budget |
| `cancelled` | Cancellation was observed for the target/current request |

Unsupported protocol versions and unknown methods are explicit errors. Inputs larger than `MAX_INPUT_BYTES` are rejected before WASM memory allocation. Outputs requiring more than `MAX_OUTPUT_BYTES` are rejected using the ABI truncation flag.

### Stale responses, cancellation, and budgeting

The worker tracks the newest `currentRequestId`. If a newer request supersedes an older one, the older response is dropped instead of being posted. `cancel` records `cancelRequestId`; when the currently executing request completes, the cancellation is consumed and a cancelled response is returned.

WASM execution is synchronous inside the worker, so timeout enforcement is cooperative: elapsed time is checked after the bounded computation returns. The bounded verifier profile and input/output caps are the hard resource controls; the millisecond budget is a responsiveness guard, not a preemptive termination mechanism.

### Browser and test embedding

In a browser worker, the script fetches `modelhike_playground.wasm` relative to itself and instantiates it once. No network service is involved after static asset delivery; computation itself is offline.

For non-browser tests, the file exports through CommonJS:

```text
initWorker, handleMessage, PROTOCOL_VERSION, MAX_INPUT_BYTES, DEFAULT_BUDGET_MS
```

This allows a host to inject scope/wasm bytes and exercise the exact protocol deterministically.

---

## Operational rules

1. Treat `Playground.handle` output as data, not as trusted executable markup.
2. Keep the WASM artifact and worker protocol versioned together.
3. Use bounded profiles; do not attempt unbounded verification in a browser worker.
4. Validate `apiVersion === 1` during initialization.
5. Surface output-cap errors to users rather than retrying with truncated JSON.
6. Use cancellation for UI responsiveness, but rely on bounded computation for resource safety.
7. Preserve canonical response bytes when comparing native and WASM behavior.
