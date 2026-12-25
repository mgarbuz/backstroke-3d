"""Сборка статических страниц и таблиц из разметки. Видеофайлы не нужны."""
from pathlib import Path
import csv
import json
import math
import runpy
from activity import build_activity

base = Path(__file__).resolve().parent
root = base.parent
sources = json.loads((base/'timing.json').read_text(encoding='utf-8'))
clips = json.loads((base/'clips.json').read_text(encoding='utf-8'))


def pts(source, n):
    return (source['first_pts'] + n * source['step']) / source['timebase']


def elbow(points):
    a, b, d = points
    u, v = math.dist(a, b), math.dist(b, d)
    z = (u*u + v*v - math.dist(a, d)**2)/(2*u*v)
    return 5 * round(math.degrees(math.acos(max(-1, min(1, z)))) / 5)


def build():
    runpy.run_path(str(root/'atlas'/'build.py'))['build']()
    runpy.run_path(str(root/'motion'/'build.py'))['build']()
    activity = build_activity(clips)
    page = (base/'template.html').read_text(encoding='utf-8')
    page = page.replace('__DATA__',json.dumps(clips,ensure_ascii=False)).replace('__CLOCK__',json.dumps(sources))
    for name in ['html','css','js']:
        page = page.replace('__ACTIVITY_'+name.upper()+'__',(base/('activity.'+name)).read_text(encoding='utf-8'))
    page = page.replace('__ACTIVITY__',json.dumps(activity,ensure_ascii=False))
    (root/'analysis.html').write_text(page,encoding='utf-8')
    with (base/'events.csv').open('w',encoding='utf-8-sig',newline='') as f, (base/'marks.csv').open('w',encoding='utf-8-sig',newline='') as m:
        events = csv.writer(f,delimiter=';')
        marks = csv.writer(m,delimiter=';')
        common = ['Файл','План','Кадр от нуля','PTS, мс','От начала плана, мс','Доля отрезка, %']
        events.writerow(common+['Первый кадр оценки','Последний кадр оценки','Событие','Комментарий'])
        marks.writerow(common+['Сторона руки','Плечо X','Плечо Y','Локоть X','Локоть Y','Запястье X','Запястье Y',
            'Угол 2D, шаг 5°','Стопа A X','Стопа A Y','Стопа Б X','Стопа Б Y'])
        for c in clips:
            a,b = c['start'],c['stop']
            src = sources[c['file']-1]
            assert 0 <= a <= c['opening'] <= b < src['frames']
            def row(n):
                assert a <= n <= b
                return [src['file'],c['title'],n,round(1000*pts(src,n)),round(1000*(pts(src,n)-pts(src,a))),
                        f'{100*(n-a)/(b-a):.1f}'.replace('.',',')]
            for n,lo,hi,name,note in c['events']:
                assert a<=lo<=n<=hi<=b
                events.writerow(row(n)+[lo,hi,name,note])
            for frame in sorted(set(c['arm']) | set(c['feet']),key=int):
                arm, feet = c['arm'].get(frame), c['feet'].get(frame)
                for x,y in (arm or []) + (feet or []):
                    assert 0<=x<960 and 0<=y<540
                marks.writerow(row(int(frame))+([c['side']]+sum(arm,[])+[elbow(arm)] if arm else ['']*8)
                               +(sum(feet,[]) if feet else ['']*4))


if __name__=='__main__':
    build()
