# Encrypted state and recovery

Each peer has an independent local SQLite home. Agents in one collaboration group share a random 32-byte AES key. Values, key names, author labels, parent links and tombstones are inside the encrypted payload. The registry and publisher public keys remain readable to the local operator.

## Provision and exchange

1. Set `ORCH_HOME` as shown in the README. Create the group key once with `node bin/orch.mjs group-key .local-orch/team.secret`. Provision the same file to each authorized peer through a separate authenticated secret channel. Keep a protected backup. Each key identifies one trust group and can read and author its state.
2. Point each peer at its copy of the key. In Bash use `export ORCH_KEY_FILE="$PWD/.local-orch/team.secret"` and `export ORCH_AGENT="worker-a"`. In PowerShell use `$env:ORCH_KEY_FILE = "$PWD/.local-orch/team.secret"` and `$env:ORCH_AGENT = "worker-a"`. Use a distinct label on the other peer. Labels are descriptive.
3. Write and export on peer A. Transfer only the resulting snapshot via the medium of your choice. A shared folder, Git or removable media can carry snapshots. Keep each live SQLite home on its own local disk.

```sh
node bin/orch.mjs state-put mission.note examples/question.json
node bin/orch.mjs state-export .local-orch/from-a.snapshot
```

4. On peer B, run `node bin/orch.mjs state-import .local-orch/from-a.snapshot` and `node bin/orch.mjs state-get mission.note`. After peer B edits state, reverse the exchange. For a same-machine test, change `ORCH_HOME` to a fresh directory for B. Export filenames must be new. A snapshot represents the complete bounded history. Peer discovery and scheduled transport are outside the core.

## Concurrent edits

Every edit has a random event ID and records the previous heads for its key. Imports union event histories in a transaction. A read returns `present`, `absent` or `conflict` plus the surviving heads in deterministic ID order. Independent keys merge. Concurrent writes or a concurrent write and delete preserve all candidate values. Clock synchronization is unnecessary.

To resolve a conflict, inspect the values and copy **all** observed head IDs into a JSON array in `heads.json`. Write the chosen value to `chosen.json` and run the following command.

```sh
node bin/orch.mjs state-put mission.note chosen.json heads.json
```

Use `state-delete mission.note heads.json` to choose deletion. A concurrent edit after your read yields `STALE`. Read again before resolving. The expected-heads argument also enables compare-and-set on ordinary edits. An empty array means the key has never had a revision. An ordinary write on a single head extends the latest committed revision. Old snapshots cannot resurrect a causally deleted value when imported into its existing history.

## Storage guarantees and limits

| Platform | Default store directory | Local protections |
| --- | --- | --- |
| Linux | `$XDG_STATE_HOME/local-orchestrator` or `~/.local/state/local-orchestrator` | Owner-private directory and database file. |
| macOS | `~/Library/Application Support/local-orchestrator` | Owner-private directory and database file. |
| Windows | `%LOCALAPPDATA%\local-orchestrator`, with the user home as fallback | Uses the user's directory ACLs. Select a private NTFS location and restrict access to the group key file using account ACLs. |

`ORCH_HOME` overrides the default. A versioned SQLite database stores trust pins, installed descriptors and one encrypted state blob. Mutations use `BEGIN IMMEDIATE` with a three-second lock timeout and full SQLite synchronization. Process crashes release locks through SQLite recovery. A snapshot import authenticates and validates the complete input before commit. Key and snapshot file publication uses a private temporary file, file sync and exclusive hard-link publication. POSIX also flushes the parent directory. On Windows, directory-entry power-loss durability follows the local filesystem. Use a local hard-link-capable output volume.

The bootstrap caps a group at 4,096 events, 4 MiB of serialized history and 256 KiB per value. Reads, merges and writes process the whole history. There is no history compaction, per-agent signing or automated key rotation. To establish a new group, explicitly provision a fresh key and home, resolve any conflicts, then carry forward the current values as new events. Preserve old snapshots and their original key if history is required.

## Failure recovery

| Error | Operator action |
| --- | --- |
| `STORE_BUSY` | Let the other writer finish and retry. Long-lived interactive transactions should be closed. |
| `DISK_FULL` / `PERMISSIONS` / `STORE_IO` | Restore space or local write access. Reopen the home and inspect state before retrying. On POSIX use mode 700 on the home and 600 on the database and secret files. On Windows check the owning account's ACLs. |
| `STATE_AUTH` / `STATE_FORMAT` | Retain the previous store. Verify the provisioned key and obtain a fresh copy of the snapshot. Authentication errors deliberately cover both a wrong key and modified bytes. |
| `STATE_CONFLICT` / `CONFLICT` / `STALE` | Conflicting content under the same event ID fails the import. Preserve peer copies and investigate. For ordinary concurrent edits, read all heads and resolve explicitly. |
| `STORE_CORRUPT` / `STORE_VERSION` | Preserve the original directory. Recover into a separate private home from a trusted encrypted snapshot or a compatible backup. Reinstall trusted feeds if starting from a snapshot. |
| `LIMIT` | Review the stated size bounds. To start a fresh history, carry forward resolved state into a new home with an explicit group transition. |
| `EXISTS` / `FILESYSTEM` / `PUBLISH_UNCERTAIN` | Select a fresh output name on a local hard-link-capable disk. After uncertain publication verify the existing file before retrying. |

A recovery test should import a backup into a fresh home with the correct group key and compare the resulting heads and values. A lost group key cannot be recovered from ciphertext. Filesystem recovery assumes working local locks and flushes. See [SQLite atomic commit](https://www.sqlite.org/atomiccommit.html).

