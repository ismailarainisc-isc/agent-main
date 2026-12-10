import hashlib,json,unittest,uuid
from agentreplay import replay_request

def env(events,capture=True):
    payload=json.dumps({'version':1,'sessionId':str(uuid.uuid4()),'captureText':capture,'events':[{'seq':i+1,'kind':'model.completed','data':e} for i,e in enumerate(events)]})
    return {'version':1,'payload':payload,'sha256':hashlib.sha256(payload.encode()).hexdigest()}
class RequestTests(unittest.TestCase):
    def test_match(self):
        a,b=str(uuid.uuid4()),str(uuid.uuid4());self.assertEqual(replay_request(env([{'requestId':a,'text':'سلام'},{'requestId':b,'text':'other'}]),a),'سلام')
    def test_duplicate(self):
        a=str(uuid.uuid4());e={'requestId':a,'text':'x'}
        with self.assertRaises(ValueError):replay_request(env([e,e]),a)
    def test_capture_disabled(self):
        a=str(uuid.uuid4())
        with self.assertRaises(ValueError):replay_request(env([{'requestId':a,'text':'x'}],False),a)
    def test_missing(self):
        with self.assertRaises(ValueError):replay_request(env([]),str(uuid.uuid4()))
