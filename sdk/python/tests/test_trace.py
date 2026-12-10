import hashlib
import json
import tempfile
import unittest
from pathlib import Path
from agentreplay import parse_trace, load_trace, replay_events, replay_text


def envelope(capture=True, events=None):
    payload = json.dumps({'version': 1, 'sessionId': '01234567-1234-1234-1234-123456789abc', 'captureText': capture, 'events': events if events is not None else [{'seq': 1, 'kind': 'model.completed', 'data': {'text': 'سلام 🌱'}}]}, ensure_ascii=False)
    return {'version': 1, 'payload': payload, 'sha256': hashlib.sha256(payload.encode()).hexdigest()}


class TraceTests(unittest.TestCase):
    def test_unicode_replay(self):
        self.assertEqual(replay_text(envelope()), ['سلام 🌱'])

    def test_metadata(self):
        self.assertEqual(replay_events(envelope(False, [])), [])
        with self.assertRaises(ValueError):
            replay_text(envelope(False, []))

    def test_corrupt(self):
        e = envelope()
        e['payload'] += ' '
        with self.assertRaises(ValueError):
            parse_trace(e)

    def test_sequence(self):
        with self.assertRaises(ValueError):
            parse_trace(envelope(events=[{'seq': 2, 'kind': 'event', 'data': {}}]))

    def test_file(self):
        with tempfile.TemporaryDirectory() as d:
            p = Path(d) / 'trace.json'
            p.write_text(json.dumps(envelope()), encoding='utf8')
            self.assertEqual(load_trace(p)['version'], 1)

    def test_missing_text(self):
        with self.assertRaises(ValueError):
            replay_text(envelope(events=[{'seq': 1, 'kind': 'model.completed', 'data': {}}]))

    def test_invalid_version(self):
        with self.assertRaises(ValueError):
            parse_trace({'version': True})

    def test_invalid_kind(self):
        with self.assertRaises(ValueError):
            parse_trace(envelope(events=[{'seq': 1, 'kind': 'bad kind', 'data': {}}]))
