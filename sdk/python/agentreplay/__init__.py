"""Read and replay AgentReplay v1 integration traces. No provider or tool execution."""
import hashlib
import json
import re
import os
import stat
from pathlib import Path
from typing import Any

MAX_BYTES = 1024 * 1024


def parse_trace(envelope: dict[str, Any]) -> dict[str, Any]:
    if not isinstance(envelope, dict) or type(envelope.get('version')) is not int or envelope['version'] != 1:
        raise ValueError('Invalid envelope')
    payload = envelope.get('payload')
    if not isinstance(payload, str):
        raise ValueError('Invalid payload')
    raw = payload.encode('utf-8')
    if len(raw) > MAX_BYTES or hashlib.sha256(raw).hexdigest() != envelope.get('sha256'):
        raise ValueError('Trace integrity mismatch')
    def reject_constant(value: str) -> None:
        raise ValueError("Invalid JSON constant: " + value)
    t = json.loads(payload, parse_constant=reject_constant)
    if not isinstance(t, dict) or type(t.get('version')) is not int or t['version'] != 1 or not isinstance(t.get('sessionId'), str) or not re.fullmatch('[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}', t['sessionId']) or type(t.get('captureText')) is not bool:
        raise ValueError('Invalid trace schema')
    events = t.get('events')
    if not isinstance(events, list) or len(events) > 4096:
        raise ValueError('Invalid trace events')
    for i, e in enumerate(events, 1):
        if not isinstance(e, dict) or type(e.get('seq')) is not int or e['seq'] != i or not isinstance(e.get('kind'), str) or not re.fullmatch('[a-zA-Z0-9][a-zA-Z0-9_.:/-]{0,127}', e['kind']) or not isinstance(e.get('data'), dict):
            raise ValueError('Invalid trace event')
    return t


def load_trace(path: str | Path) -> dict[str, Any]:
    path = Path(path)
    before = path.lstat()
    if not stat.S_ISREG(before.st_mode) or before.st_nlink != 1 or before.st_size > MAX_BYTES * 6:
        raise ValueError('Unsafe trace file')
    with path.open('rb') as f:
        opened = os.fstat(f.fileno())
        if not stat.S_ISREG(opened.st_mode) or opened.st_nlink != 1 or (opened.st_dev, opened.st_ino) != (before.st_dev, before.st_ino):
            raise ValueError('Unsafe trace file')
        raw = f.read(MAX_BYTES * 6 + 1)
        after = os.fstat(f.fileno())
        named = path.lstat()
        if len(raw) != opened.st_size or after.st_mtime_ns != opened.st_mtime_ns or after.st_ctime_ns != opened.st_ctime_ns or (named.st_dev, named.st_ino) != (opened.st_dev, opened.st_ino) or not stat.S_ISREG(named.st_mode) or named.st_nlink != 1:
            raise ValueError('Trace changed during read')
    if len(raw) > MAX_BYTES * 6:
        raise ValueError('Envelope too large')
    return parse_trace(json.loads(raw))


def replay_events(envelope: dict[str, Any]) -> list[dict[str, Any]]:
    return parse_trace(envelope)['events']


def replay_text(envelope: dict[str, Any]) -> list[str]:
    trace = parse_trace(envelope)
    if not trace['captureText']:
        raise ValueError('Text capture disabled')
    result = []
    for event in trace['events']:
        if event['kind'] == 'model.completed':
            text = event['data'].get('text')
            if not isinstance(text, str):
                raise ValueError('Missing recorded text')
            result.append(text)
    return result


def replay_request(envelope: dict[str, Any], request_id: str) -> str:
    """Read one recorded completion by opaque caller request ID; no execution."""
    if not isinstance(request_id, str) or not re.fullmatch('[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}', request_id):
        raise ValueError('Invalid request ID')
    t = parse_trace(envelope)
    if not t['captureText']:
        raise ValueError('Text capture disabled')
    matches = [e for e in t['events'] if e['kind'] == 'model.completed' and e['data'].get('requestId') == request_id]
    if len(matches) != 1 or not isinstance(matches[0]['data'].get('text'), str):
        raise ValueError('Missing or ambiguous recorded request')
    return matches[0]['data']['text']
