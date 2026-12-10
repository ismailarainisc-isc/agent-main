"""Verify a recorded local trace and display metadata (never execute tools)."""
import argparse
import json
import sys
from . import load_trace


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--version', action='version', version='0.8.0rc3')
    parser.add_argument('trace', help='Local trace envelope file')
    args = parser.parse_args()
    try:
        trace = load_trace(args.trace)
        print(json.dumps({'valid': True, 'sessionId': trace['sessionId'], 'events': len(trace['events']), 'captureText': trace['captureText']}))
        return 0
    except (OSError, ValueError, TypeError, KeyError) as exc:
        print(f'Trace verification failed: {type(exc).__name__}', file=sys.stderr)
        return 1


if __name__ == '__main__':
    sys.exit(main())
