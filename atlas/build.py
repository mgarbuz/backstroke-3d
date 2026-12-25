"""Assemble the standalone offline anatomy viewer."""
import json
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent

def build():
    db = json.loads((ROOT/'analysis/muscles.json').read_text(encoding='utf-8'))
    ids = json.loads((HERE/'bp3d.json').read_text(encoding='utf-8'))
    assert len(ids) == 162
    codes = set(db['muscles'])
    known = {name for name, _, _ in ids.values()} & codes
    assert codes - known == {'IO','RA','LD'}
    for key in known:
        assert {side for name, side, _ in ids.values() if name == key} == {'L','R'}
    template = (HERE/'template.html').read_text(encoding='utf-8')
    for src in ['shape','render','import','app','style']:
        file = src + ('.css' if src == 'style' else '.js')
        tag = 'CSS' if src == 'style' else src.upper()
        template = template.replace('__'+tag+'__',(HERE/file).read_text(encoding='utf-8'))
    for src in ('motion/kinematics','motion/rig','motion/coordination','motion/playback',
                'atlas/pose-model','atlas/pose-editor'):
        tag=Path(src).name.upper().replace('-','_')
        template=template.replace('__'+tag+'__',(ROOT/(src+'.js')).read_text(encoding='utf-8'))
    time=json.loads((ROOT/'analysis/timing.json').read_text(encoding='utf-8'))[0]
    clips=[]
    for clip,mid in zip(json.loads((ROOT/'analysis/clips.json').read_text(encoding='utf-8'))[:2],(272,348),strict=True):
        a,b=clip['start'],clip['stop']
        assert mid in [e[0] for e in clip['events']]
        clips.append(dict(start=a,stop=b,left=mid,duration=(b-a)*time['step']/time['timebase']))
    for key,obj in [('DB',db),('BP3D',ids),('POSE_CLIPS',clips)]:
        template=template.replace('__'+key+'__',json.dumps(obj,ensure_ascii=False,separators=(',',':')).replace('</','<\\/'))
    path=ROOT/'anatomy.html'
    path.write_text(template, encoding='utf-8')
    return path

if __name__ == '__main__':
    print(build())
