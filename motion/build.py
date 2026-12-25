"""Сборка автономного проигрывателя."""
import json
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
ANALYSIS = ROOT / 'analysis'


def load(path):
    return path.read_text(encoding='utf-8')


def build():
    db = json.loads(load(ANALYSIS / 'muscles.json'))
    clips = json.loads(load(ANALYSIS / 'clips.json'))[:2]
    time = json.loads(load(ANALYSIS / 'timing.json'))[0]
    for clip, mid in zip(clips, (272,348), strict=True):
        assert clip['file'] == 1 and mid in [e[0] for e in clip['events']]
        clip['left'] = mid
        clip['duration'] = (clip['stop']-clip['start'])*time['step']/time['timebase']
    data = dict(db=db,clips=clips)
    page = load(HERE / 'template.html')
    atlas = ROOT / 'atlas'
    files = [atlas / 'shape.js', atlas / 'render.js'] + [HERE / name for name in
            ('kinematics.js','rig.js','coordination.js','chains.js','chart.js','viewport.js',
             'playback.js','transport.js','review.js','interface-check.js','app.js')]
    script = '\n'.join(load(path) for path in files)
    page = page.replace('__STYLE__', load(HERE / 'style.css')).replace('__SCRIPT__',script)
    payload = json.dumps(data, ensure_ascii=False,separators=(',',':')).replace('</','<\\/')
    page = page.replace('__DATA__', payload)
    check = load(HERE / 'check-template.html').replace('__DATA__', payload)
    (HERE / 'check.html').write_text(check, encoding='utf-8')
    path = ROOT / 'swim.html'
    path.write_text(page, encoding='utf-8')
    (ROOT / 'index.html').write_text(page, encoding='utf-8')
    return path


if __name__ == '__main__':
    print(build())
