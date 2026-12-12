"""Build the portable Nibiru Sync demo after npm run build. No secrets or network required."""
from pathlib import Path
from base64 import b64encode
from argparse import ArgumentParser

root = Path(__file__).resolve().parents[1]
web = root / 'apps/web'
dist = web / 'dist'


def encode(path):
    return b64encode(path.read_bytes()).decode('ascii')


def main():
    parser = ArgumentParser()
    parser.add_argument('output', type=Path)
    parser.add_argument('--tracks', nargs=2, type=Path, help='Two approved Nordic Spark MP4s, in track order')
    args = parser.parse_args()
    js, = (dist / 'assets').glob('*.js')
    css, = (dist / 'assets').glob('*.css')
    style = css.read_text(encoding='utf8')
    if '../festival.png' not in style:
        raise ValueError('Check Vite festival asset URL')
    style = style.replace('../festival.png', 'data:image/png;base64,' + encode(dist / 'festival.png'))
    script = js.read_text(encoding='utf8').replace('</script', '<\\/script')
    parts = ['<!doctype html><html lang="ro" data-nibiru-portable="true"><meta charset="utf-8">',
             '<meta name="viewport" content="width=device-width, initial-scale=1">',
             '<title>Nibiru Sync · Demo</title>', '<style>', style, '</style><body><div id="root"><p>Descarcă fișierul HTML și deschide-l în Safari sau Chrome pentru a activa aplicația.</p></div>']
    for i, track in enumerate(args.tracks or [], 1):
        parts.append(f'<script type="application/octet-stream" id="demo-track-{i}">{encode(track)}</script>')
    parts.extend(['<script type="module">', script, '</script>'])
    for package in ['react', 'react-dom', 'scheduler', 'lucide-react']:
        license_file = next((web / 'node_modules' / package).glob('LICENSE*'))
        notice = license_file.read_text(encoding='utf8').replace('--', '- -')
        parts.append(f'<!-- {package} {notice} -->')
    parts.append('</body></html>')
    args.output.write_text(''.join(parts), encoding='utf8')


if __name__ == '__main__':
    main()
