//! A read-only window on a vault for an agent outside the app — a coding agent that
//! should work from the requirements and decisions written here — spoken as the
//! Model Context Protocol over stdio. `vemry mcp <vault folder>` runs this instead
//! of the application: no window, no Tauri, no network; the process reads requests
//! on stdin and answers on stdout until stdin closes.
//!
//! **It is the agent's own reading, not a new one.** The tools offered are the
//! in-app agent's read tools, the very definitions and the very executor
//! (`vemry_agent::tools::tool_defs` and `execute_read_tool`), cut down to the ones
//! that need nothing but the vault. So privacy holds exactly as it does in the app:
//! a private note does not exist, a private block is cut out of what is read, and
//! nothing in an answer says that anything is missing. An outside agent pointed at
//! the vault's folder reads every file in it; pointed here, it reads what the user's
//! own AI may read.
//!
//! **It writes nothing.** No write tool is listed or accepted, the vault is opened
//! with `Vault::open_read_only` (no history pruning, no cache written — the app,
//! which may be running beside this process, owns the vault's housekeeping), and
//! the index is brought up to date by rescanning before a call when the last scan
//! is a couple of seconds old. Getting what the outside agent did back into the
//! vault stays the user's act, through the app and its write gate.
//!
//! **It is not a network exit.** The transport is the pipe to the process that
//! started this one. Where what is read goes from there is that agent's matter, as
//! it is for any file the user hands a tool.

use std::io::{BufRead, Write};
use std::path::{Path, PathBuf};
use std::time::{Duration, Instant};

use serde_json::{json, Value};
use vemry_core::Vault;

/// The read tools offered, by the names the in-app agent knows them by. Left out:
/// every write and session tool, `read_skill` (the app's own playbooks) and
/// `read_file` (attachments, which bring a PDF extraction cache with them).
const TOOLS: &[&str] = &[
    "list_notes",
    "query_notes",
    "search_notes",
    "read_note",
    "read_block",
    "query_blocks",
    "aggregate_blocks",
    "get_links",
    "recent_changes",
    "list_files",
    "audit_links",
    "clips_lookup",
];

/// The protocol revisions this server speaks, newest first; a client asking for
/// another one is answered with the newest and decides for itself.
const PROTOCOLS: &[&str] = &["2025-06-18", "2025-03-26", "2024-11-05"];

/// A scan older than this is redone before the next tool call.
const STALE: Duration = Duration::from_secs(2);

const INSTRUCTIONS: &str = "A read-only view of one vemry vault: Markdown notes indexed block by block. \
Start with search_notes or list_notes, read with read_note, and use query_blocks for typed blocks \
(tasks, claims, evidence, blocks carrying a field such as status or iteration). A line ending in ` ^id` \
names a block: cite it as [[path#^id]]. Nothing can be written through this server.";

/// `vemry mcp <vault>`: the vault folder when the process was started that way.
pub fn requested() -> Option<Result<PathBuf, String>> {
    let mut args = std::env::args().skip(1);
    if args.next().as_deref() != Some("mcp") {
        return None;
    }
    Some(args.next().map(PathBuf::from).ok_or_else(|| "usage: vemry mcp <vault folder>".to_string()))
}

/// Serve the vault at `root` on stdin/stdout until stdin closes; the process's exit code.
pub fn serve(root: &Path) -> i32 {
    // A folder is a vault by its `.vemry/` mark, here as in the app: a server started on
    // an arbitrary folder would index whatever it was pointed at
    if !root.join(".vemry").is_dir() {
        eprintln!("vemry mcp: not a vault (no .vemry folder): {}", root.display());
        return 2;
    }
    let mut vault = match Vault::open_read_only(root) {
        Ok(v) => v,
        Err(e) => {
            eprintln!("vemry mcp: {e}");
            return 2;
        }
    };
    let mut scanned = Instant::now();
    let stdin = std::io::stdin();
    let mut stdout = std::io::stdout();
    for line in stdin.lock().lines() {
        let Ok(line) = line else { break };
        if line.trim().is_empty() {
            continue;
        }
        let reply = match serde_json::from_str::<Value>(&line) {
            Ok(request) => {
                if request.get("method").and_then(Value::as_str) == Some("tools/call") && scanned.elapsed() >= STALE {
                    // A failed rescan leaves the previous index: stale answers over no answers
                    let _ = vault.rescan();
                    scanned = Instant::now();
                }
                handle(&vault, &request)
            }
            Err(e) => Some(error(Value::Null, -32700, &format!("parse error: {e}"))),
        };
        if let Some(reply) = reply {
            // One message a line; a client that is gone ends the loop
            if writeln!(stdout, "{reply}").and_then(|()| stdout.flush()).is_err() {
                break;
            }
        }
    }
    0
}

fn error(id: Value, code: i64, message: &str) -> Value {
    json!({ "jsonrpc": "2.0", "id": id, "error": { "code": code, "message": message } })
}

fn result(id: Value, result: Value) -> Value {
    json!({ "jsonrpc": "2.0", "id": id, "result": result })
}

/// One request answered; None for a notification, which takes no answer.
fn handle(vault: &Vault, request: &Value) -> Option<Value> {
    let method = request.get("method").and_then(Value::as_str).unwrap_or("");
    // A message without an id is a notification (`notifications/initialized`, a cancellation)
    let id = request.get("id").cloned()?;
    let params = request.get("params").cloned().unwrap_or(Value::Null);
    Some(match method {
        "initialize" => {
            let asked = params.get("protocolVersion").and_then(Value::as_str).unwrap_or("");
            let version = PROTOCOLS.iter().find(|p| **p == asked).unwrap_or(&PROTOCOLS[0]);
            result(
                id,
                json!({
                    "protocolVersion": version,
                    "capabilities": { "tools": {} },
                    "serverInfo": { "name": "vemry", "version": env!("CARGO_PKG_VERSION") },
                    "instructions": INSTRUCTIONS,
                }),
            )
        }
        "ping" => result(id, json!({})),
        "tools/list" => result(id, json!({ "tools": tools() })),
        "tools/call" => {
            let name = params.get("name").and_then(Value::as_str).unwrap_or("");
            if !TOOLS.contains(&name) {
                return Some(error(id, -32602, &format!("unknown tool: {name}")));
            }
            let args = params.get("arguments").cloned().unwrap_or_else(|| json!({}));
            // A tool's own failure (a note that is not there) is a result the model reads
            // and adjusts to, not a protocol error — and a private path's wording is the
            // missing path's, as everywhere the agent reads
            let (text, failed) = match vemry_agent::tools::execute_read_tool(vault, name, &args) {
                Ok(outcome) => (outcome.text, false),
                Err(e) => (e.to_string(), true),
            };
            result(id, json!({ "content": [{ "type": "text", "text": text }], "isError": failed }))
        }
        _ => error(id, -32601, &format!("method not found: {method}")),
    })
}

/// The offered tools as MCP describes one: the in-app agent's own name, description
/// and JSON Schema, in the order of `TOOLS`.
fn tools() -> Vec<Value> {
    let defs = vemry_agent::tools::tool_defs();
    TOOLS
        .iter()
        .filter_map(|name| defs.iter().filter_map(|d| d.as_function()).find(|f| f.name == *name))
        .map(|f| json!({ "name": f.name, "description": f.description, "inputSchema": f.parameters, "annotations": { "readOnlyHint": true } }))
        .collect()
}

/// What a client is given to start this server for the vault at `root`: the standard
/// `mcpServers` entry, with this very executable as the command.
pub fn client_config(root: &Path) -> Result<String, String> {
    let exe = std::env::current_exe().map_err(|e| e.to_string())?;
    let config = json!({
        "mcpServers": {
            "vemry": { "command": exe.to_string_lossy(), "args": ["mcp", root.to_string_lossy()] }
        }
    });
    serde_json::to_string_pretty(&config).map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn vault() -> (PathBuf, Vault) {
        let dir = std::env::temp_dir().join(format!("vemry-mcp-test-{}-{:?}", std::process::id(), std::thread::current().id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(dir.join(".vemry")).unwrap();
        std::fs::create_dir_all(dir.join("secret")).unwrap();
        std::fs::write(dir.join(".vemry/privacy"), "secret/\n").unwrap();
        std::fs::write(dir.join("Spec.md"), "# Spec\n\n> [!requirement] Export ten questions\n> [priority:: P0] [status:: accepted] ^r1\n\n> [!private]\n> the budget is 400\n").unwrap();
        std::fs::write(dir.join("secret/Salary.md"), "# Salary\n\nnegotiation notes\n").unwrap();
        let v = Vault::open_read_only(&dir).unwrap();
        (dir, v)
    }

    fn call(vault: &Vault, method: &str, params: Value) -> Value {
        handle(vault, &json!({ "jsonrpc": "2.0", "id": 1, "method": method, "params": params })).unwrap()
    }

    fn text(reply: &Value) -> String {
        reply["result"]["content"][0]["text"].as_str().unwrap_or_default().to_string()
    }

    #[test]
    fn it_speaks_the_handshake_and_lists_only_read_tools() {
        let (dir, v) = vault();
        let init = call(&v, "initialize", json!({ "protocolVersion": "2025-03-26", "capabilities": {} }));
        assert_eq!(init["result"]["protocolVersion"], "2025-03-26");
        assert_eq!(init["result"]["serverInfo"]["name"], "vemry");
        // an unknown revision is answered with the newest this server speaks
        assert_eq!(call(&v, "initialize", json!({ "protocolVersion": "1999-01-01" }))["result"]["protocolVersion"], PROTOCOLS[0]);
        // a notification takes no answer
        assert!(handle(&v, &json!({ "jsonrpc": "2.0", "method": "notifications/initialized" })).is_none());
        let listed = call(&v, "tools/list", Value::Null);
        let names: Vec<&str> = listed["result"]["tools"].as_array().unwrap().iter().map(|t| t["name"].as_str().unwrap()).collect();
        assert_eq!(names, TOOLS, "every offered tool is one the agent defines");
        for name in &names {
            assert!(!vemry_agent::tools::is_write_tool(name) && !vemry_agent::tools::is_session_tool(name), "{name}");
        }
        assert!(listed["result"]["tools"][0]["inputSchema"].is_object());
        assert_eq!(call(&v, "nonsense", Value::Null)["error"]["code"], -32601);
        let _ = std::fs::remove_dir_all(dir);
    }

    #[test]
    fn a_call_reads_what_the_apps_own_agent_may_read_and_writes_nothing() {
        let (dir, v) = vault();
        let read = call(&v, "tools/call", json!({ "name": "read_note", "arguments": { "path": "Spec.md" } }));
        assert_eq!(read["result"]["isError"], false);
        let body = text(&read);
        assert!(body.contains("Export ten questions"), "{body}");
        // the private block is cut out, and the private note is a note that is not there
        assert!(!body.contains("budget"), "{body}");
        let gone = call(&v, "tools/call", json!({ "name": "read_note", "arguments": { "path": "secret/Salary.md" } }));
        assert_eq!(gone["result"]["isError"], true);
        let missing = call(&v, "tools/call", json!({ "name": "read_note", "arguments": { "path": "secret/Nothing.md" } }));
        assert_eq!(text(&gone).replace("Salary", "X"), text(&missing).replace("Nothing", "X"), "a private note reads as a missing one");
        assert!(!text(&call(&v, "tools/call", json!({ "name": "list_notes", "arguments": {} }))).contains("Salary"));
        assert!(!text(&call(&v, "tools/call", json!({ "name": "search_notes", "arguments": { "query": "negotiation" } }))).contains("Salary"));
        // a write tool is not a tool here at all
        let write = call(&v, "tools/call", json!({ "name": "write_note", "arguments": { "path": "New.md", "content": "x" } }));
        assert_eq!(write["error"]["code"], -32602);
        assert!(!dir.join("New.md").exists());
        let _ = std::fs::remove_dir_all(dir);
    }
}
