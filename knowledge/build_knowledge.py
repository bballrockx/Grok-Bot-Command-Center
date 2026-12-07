#!/usr/bin/env python3
"""Build the Combined copy's signed crew registry + encrypted shared knowledge with the real Local Orchestrator CLI.

Private material (publisher key, group key, SQLite stores, snapshots) lives in ../orch-private/ (mode 700)
and is never written into knowledge.js, the page, or the zip. Output: ../knowledge.js (display-only, no secrets).
"""
import json, os, shutil, subprocess, sys, tempfile, time, datetime
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ORCH = os.path.join(ROOT, 'orchestrator')
PRIV = os.path.join(ROOT, 'orch-private')
CLI = ['node', os.path.join(ORCH, 'bin', 'orch.mjs')]

def cli(args, home, agent='combined-a', key=True):
    env = dict(os.environ, ORCH_HOME=os.path.join(PRIV, home), ORCH_AGENT=agent)
    if key: env['ORCH_KEY_FILE'] = os.path.join(PRIV, 'team.secret')
    r = subprocess.run(CLI + args, env=env, capture_output=True, text=True, cwd=ORCH)
    if r.returncode != 0:
        raise SystemExit(f'orch {args[0]} failed: {r.stderr.strip()}')
    return json.loads(r.stdout) if r.stdout.strip() else None

def main():
    status = json.load(open(os.path.join(ROOT, 'status.json'), encoding='utf-8'))
    bots = status['bots']
    if os.path.isdir(PRIV): shutil.rmtree(PRIV)          # fresh run; only our own generated files
    os.makedirs(PRIV, mode=0o700)
    man = os.path.join(PRIV, 'manifests'); os.makedirs(man)
    # 1) publisher key + one signed descriptor per bot (namespace "crew", generic webhook driver, NO binding)
    cli(['author-key', os.path.join(PRIV, 'author.pem')], 'node-a', key=False)
    cli(['author-public', os.path.join(PRIV, 'author.pem'), os.path.join(PRIV, 'public.pem')], 'node-a', key=False)
    for b in bots:
        m = {'api': 1, 'id': 'crew.' + b['id'], 'version': '1.0.0', 'platforms': ['linux', 'darwin', 'win32'],
             'driver': 'webhook', 'input': 'object@1', 'output': 'object@1'}
        json.dump(m, open(os.path.join(man, b['id'] + '.json'), 'w'), indent=2)
    packed = cli(['pack', os.path.join(PRIV, 'author.pem'), os.path.join(PRIV, 'feed.json'), man], 'node-a', key=False)
    trust = cli(['trust', 'crew', os.path.join(PRIV, 'public.pem')], 'node-a', key=False)
    inst = cli(['install', os.path.join(PRIV, 'feed.json')], 'node-a', key=False)
    releases = cli(['list'], 'node-a', key=False)
    # 2) encrypted group state with real fleet knowledge from status.json
    cli(['group-key', os.path.join(PRIV, 'team.secret')], 'node-a', key=False)
    os.chmod(os.path.join(PRIV, 'team.secret'), 0o600); os.chmod(os.path.join(PRIV, 'author.pem'), 0o600)
    vals = os.path.join(PRIV, 'values'); os.makedirs(vals)
    put = {}
    for b in bots:
        put['brain.' + b['id']] = {k: b.get(k) for k in ('name', 'role', 'status', 'work', 'waitingOn')} | {
            'lastUpdated': b.get('lastUpdated'), 'source': 'status.json ' + str(status.get('generatedAt'))}
    put['fleet.summary'] = dict(status.get('summary') or {}) | {'generatedAt': status.get('generatedAt'),
                                                                 'inbox': status.get('inbox') or []}
    for k, v in put.items():
        p = os.path.join(vals, k + '.json'); json.dump(v, open(p, 'w'))
        cli(['state-put', k, p], 'node-a')
    # 3) peer sync: export encrypted snapshot from node-a, import into a second local store node-b
    snap = os.path.join(PRIV, 'from-a-' + time.strftime('%Y%m%d-%H%M%S') + '.snapshot')
    cli(['state-export', snap], 'node-a')
    imp = cli(['state-import', snap], 'node-b', agent='combined-b')
    again = cli(['state-import', snap], 'node-b', agent='combined-b')   # idempotency check
    records, mismatches = [], []
    for k in put:
        a = cli(['state-get', k], 'node-a'); bb = cli(['state-get', k], 'node-b', agent='combined-b')
        if a != bb: mismatches.append(k)
        heads = [h for h in bb.get('heads', []) if not h.get('deleted')]
        records.append({'key': k, 'state': bb.get('status'), 'heads': len(bb.get('heads', [])),
                        'author': heads[0].get('agent') if heads else None,
                        'value': heads[0].get('value') if len(heads) == 1 else [h.get('value') for h in heads]})
    name_by = {b['id']: b['name'] for b in bots}
    out = {
        'builtAt': datetime.datetime.now(datetime.timezone.utc).isoformat(),
        'statusGeneratedAt': status.get('generatedAt'),
        'engine': 'Local Orchestrator 0.1.0 (node bin/orch.mjs), run on the box',
        'trust': {'namespace': trust['namespace'], 'fingerprint': trust['fingerprint']},
        'packed': packed, 'install': inst,
        'releases': [{'ref': r['ref'], 'digest': r['digest'], 'botId': r['ref'].split('@')[0].split('.', 1)[1],
                      'name': name_by.get(r['ref'].split('@')[0].split('.', 1)[1]), 'driver': 'webhook',
                      'binding': None, 'connected': False} for r in releases],
        'peerSync': {'from': 'node-a', 'to': 'node-b', 'snapshotBytes': os.path.getsize(snap),
                     'firstImport': imp, 'repeatImport': again, 'recordsCompared': len(put), 'mismatches': mismatches},
        'records': records,
    }
    blob = json.dumps(out, ensure_ascii=False)
    for secret in ('team.secret', 'author.pem'):
        s = open(os.path.join(PRIV, secret)).read().strip()
        assert s not in blob, 'secret leaked'
    with open(os.path.join(ROOT, 'knowledge.js'), 'w', encoding='utf-8') as f:
        f.write('// Display-only export from the Local Orchestrator (no keys or secrets). Rebuild: python3 knowledge/build_knowledge.py\n')
        f.write('window.KNOWLEDGE = ' + blob + ';\n')
    json.dump(out, open(os.path.join(ROOT, 'knowledge.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print(json.dumps({'releases': len(out['releases']), 'records': len(records), 'trust': out['trust'],
                      'packed': packed, 'install': inst, 'peerSync': out['peerSync']}, indent=1))

main()
