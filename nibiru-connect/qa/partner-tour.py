"""Rehearse the fictional partner journey. Never use a hosted origin.

Run 'npm --prefix apps/web run build' first. With the backend requirements,
playwright-core, Node, OpenSSL and CHROMIUM set to the browser executable:

    python qa/partner-tour.py                 # headless assertions
    python qa/partner-tour.py --interactive   # disposable window, 30 min max

The interactive browser starts directly on the artist's slide. Open Connect,
propose a price, accept the simulated response, then choose a contract template.
Closing the browser destroys the temporary database and session keys.
"""
import argparse
import os
import socket
import subprocess
import sys
import tempfile
import time
from pathlib import Path


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--interactive', action='store_true')
    args = parser.parse_args()
    base = Path(__file__).resolve().parent
    if not os.getenv('CHROMIUM') or not (base.parent / 'apps/web/dist/index.html').is_file():
        raise SystemExit('Build apps/web and set CHROMIUM first.')
    with tempfile.TemporaryDirectory() as working:
        folder = Path(working)
        key, cert = folder / 'key.pem', folder / 'cert.pem'
        subprocess.run(['openssl', 'req', '-x509', '-newkey', 'rsa:2048', '-nodes',
                        '-subj', '/CN=127.0.0.1', '-days', '1', '-keyout', str(key),
                        '-out', str(cert)], check=True, stderr=subprocess.DEVNULL)
        with socket.socket() as sock:
            sock.bind(('127.0.0.1', 0))
            port = sock.getsockname()[1]
        env = dict(os.environ, SYNQ_TEST_SESSION_DIR=str(folder / 'sessions'),
                   SYNQ_TEST_ORIGIN=f'https://127.0.0.1:{port}', SYNQ_TEST_PARTNERS='1',
                   SYNQ_TEST_TLS_KEY=str(key), SYNQ_TEST_TLS_CERT=str(cert), SYNQ_TEST_DEMO='0')
        with subprocess.Popen([sys.executable, str(base / 'test-server.py')], env=env) as server:
            try:
                for _ in range(150):
                    if server.poll() is not None:
                        raise SystemExit('QA server exited before startup.')
                    try:
                        with socket.create_connection(('127.0.0.1', port), timeout=.2):
                            break
                    except OSError:
                        time.sleep(.1)
                else:
                    raise SystemExit('QA server did not start.')
                launch = ['node', str(base / 'partner-flow.example.cjs')]
                if args.interactive:
                    launch.append('--interactive')
                subprocess.run(launch, env=env, check=True, timeout=1830 if args.interactive else 100)
            finally:
                server.terminate()


if __name__ == '__main__':
    main()
