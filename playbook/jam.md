---
title: JAM Disambiguation Playbook
scope: jam
write_policy: auto-on-ruling | accepted-plan | passed-audit (local-slm-read-only)
---

# JAM Disambiguation Playbook

Curated non-binary decision rules for sibling JAM APIs with overlapping roles.
Update rule: auto-updated without manual confirmation from ARCHITECT RULINGS, accepted PLAN/INVENTORY decisions, and Audit-verified corrections. Newer RULINGS supersede prior entries in place. Local SLMs read this file only.

### map (`jam_core`)
<!-- trigger: map, hashmap, bimap, lookup, table, dictionary, key-value, bidirectional, lut -->
<!-- replaces: std::map, std::unordered_map, juce::HashMap, constexpr switch -->
- `jam::LookupTable` [prod: 205] — USE WHEN keys are static/compile-time (generate via `cast`); zero runtime alloc, read-only.
- `jam::Bimap` [prod: 370] — USE WHEN runtime dynamic AND O(1) reverse lookup (`value -> key`) is required.
- `jam::HashMap` [prod: 1056] — USE WHEN runtime dynamic AND unidirectional (`key -> value`) lookup suffices.

### containers (`jam_core`)
<!-- trigger: container, array, vector, owner, union, variant, set, fifo, ring, buffer -->
<!-- replaces: std::vector, std::variant, std::unordered_set, juce::Array, juce::OwnedArray -->
- `jam::Union` [prod: 20478] — USE WHEN tagged sum type / heterogeneous value is needed (replaces `std::variant`).
- `jam::Array` [prod: 4020] — USE WHEN contiguous value sequence is needed (replaces `std::vector`, `juce::Array`).
- `jam::Owner` [prod: 54] — USE WHEN polymorphic heap-owned elements are needed (replaces `juce::OwnedArray`, `std::vector<std::unique_ptr<T>>`).
- `jam::HashSet` [prod: 78] — USE WHEN unique membership testing without associated values is needed (replaces `std::unordered_set`).

### string (`jam_core`, `jam_document`)
<!-- trigger: string, format, utf, utf8, text, attributed, reflow, line-break -->
<!-- replaces: std::string, std::format, fmt::, sprintf, juce::String::formatted -->
- `jam::Strings` [prod: 1146] — USE WHEN splitting, joining, trimming, or inspecting strings.
- `jam::Format` [prod: 923] — USE WHEN interpolating formatted strings (replaces `std::format`, `sprintf`).
- `jam::ReflowDocument` (`jam_document`) — USE WHEN UAX #14 Unicode line-break and width-based row wrapping is required.

### process (`jam_subprocess`)
<!-- trigger: process, subprocess, child, child-process, spawn, exec, pipe, stdout, stderr -->
<!-- replaces: juce::ChildProcess, popen, fork/exec -->
- `jam::ChildProcess` (`jam_subprocess`) [prod: 31] — USE WHEN low-level process launch, merged stdout/stderr pipe reading, or detached execution is needed.
- `jam::Subprocess` (`jam_subprocess`) — USE WHEN threaded async child-process execution with progress detection and capture capping is needed.

### ipc (`jam_model_context_protocol`, `jam_terminal`, `jam_data_structures`)
<!-- trigger: mcp, json-rpc, stdio, ipc, server, client, rpc, protocol, socket, loopback -->
<!-- replaces: raw JSON-RPC stdio, ad-hoc IPC -->
- `jam::ModelContextServer` / `jam::ModelContextClient` (`jam_model_context_protocol`) — USE WHEN speaking MCP JSON-RPC 2.0 over stdio with JSON Schema validation.
- `jam::StdioServer` / `jam::StdioClient` (`jam_terminal`) — USE WHEN raw stdio IPC framing is needed without MCP semantics (NOT for spawning child processes).
- `jam::ModelServer` / `jam::ModelConnection` (`jam_data_structures`) — USE WHEN synchronizing `juce::ValueTree` state over loopback/interprocess sockets.

### data-formats (`jam_core`, `jam_markdown`, `jam_web`, `jam_syntax_tree`)
<!-- trigger: json, xml, markdown, config, table, css, html, syntax, parser, writer -->
<!-- replaces: nlohmann::json, juce::JSON, ad-hoc regex parsers -->
- `jam::JsonDocument` [prod: 332] / `jam::JsonWriter` [prod: 405] — USE WHEN parsing, validating, or emitting JSON.
- `jam::MarkdownDocument` [prod: 67] / `jam::ConfigDocument` [prod: 36] / `jam::MarkdownWriter` [prod: 33] — USE WHEN parsing or writing CommonMark, GFM, YAML front-matter, or Pandoc grid tables (`## section` configs).
- `jam::CssDocument` / `jam::HtmlDocument` (`jam_web`) — USE WHEN parsing CSS or HTML trees.

### state-model (`jam_data_structures`, `jam_plugin_bootstrap`)
<!-- trigger: state, model, valuetree, parameter, apvts, settings, preset -->
<!-- replaces: raw juce::ValueTree wiring, manual APVTS boilerplate -->
- `jam::Model` [prod: 126] + `jam::Parameter<T>` [prod: 98] / `jam::ParameterText` — USE WHEN managing typed ValueTree state with lock-free atomic or triple-buffered text parameters.
- `jam::AudioModel` / `jam::ModelLayout` — USE WHEN constructing plugin APVTS or Markdown-driven parameter layouts.
