import hashlib, json, os, tempfile, unittest
from pathlib import Path
from agentreplay import load_trace, parse_trace

def envelope():
    payload='{"version":1,"sessionId":"01234567-1234-1234-1234-123456789abc","captureText":false,"events":[]}'
    return {'version':1,'payload':payload,'sha256':hashlib.sha256(payload.encode()).hexdigest()}

class SourceReadinessTests(unittest.TestCase):
    def test_reject_nonstandard_json(self):
        for value in ['NaN','Infinity','-Infinity']:
            e=envelope(); e['payload']=e['payload'][:-1]+',"other":'+value+'}'; e['sha256']=hashlib.sha256(e['payload'].encode()).hexdigest()
            with self.assertRaises(ValueError): parse_trace(e)
    def test_reject_hardlink(self):
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp)/'trace'; p.write_text(json.dumps(envelope())); alias=Path(tmp)/'alias'; os.link(p,alias)
            with self.assertRaises(ValueError): load_trace(alias)
    @unittest.skipIf(os.name=='nt','symlink permission varies on Windows')
    def test_reject_symlink(self):
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp)/'trace'; p.write_text(json.dumps(envelope())); alias=Path(tmp)/'alias'; alias.symlink_to(p)
            with self.assertRaises(ValueError): load_trace(alias)
