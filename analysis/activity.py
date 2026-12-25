"""Build a self-contained copy of the evidence catalogue for both HTML pages."""
import csv
import json
from pathlib import Path

base = Path(__file__).resolve().parent
root = base.parent


def load(name):
    return json.loads((base/name).read_text(encoding='utf-8'))


def build_activity(clips):
    db, links = load('muscles.json'), load('links.json')
    refs, muscles, claims = db['sources'], db['muscles'], db['claims']
    windows = {str(e[0]):(c,e) for c in clips for e in c['events']}
    assert len(windows) == sum(len(c['events']) for c in clips)
    assert set(links)==set(windows)
    assert list(db['phases'])==['entry','early','late','air','up','down']
    assert db['study']['phaseMeans']==[29.3,30.4,40.3], 'Обновите шкалу в model.html'
    assert all(ref['url'].startswith('https://') and ref['part'] for ref in refs.values())
    seen=set()
    for code,m in muscles.items():
        assert m['anatomy'] in refs and all(m.values()), code
    for claim in claims:
        src=refs[claim['source']]
        assert claim['code'] in muscles and claim['phase'] in db['phases']
        assert claim['intensity'] is None and claim['contraction'] is None
        key=(claim['code'],claim['phase'],claim['level'],claim['source'])
        assert key not in seen and claim['role'], key
        seen.add(key)
        assert all(src.get(k) for k in ['side','limit','method','scope'])
        if claim['level']=='A':
            assert claim['source']=='M' and src['side']=='Правая'
            assert db['study']['groups'][claim['group']]['phase']==claim['phase']
        else:
            assert claim['level']=='C' and claim['source'] in ('P','K')
    study=[]
    for code,m in muscles.items():
        groups=[x['group'] for x in claims if x['code']==code and x['level']=='A']
        if not groups:
            continue
        mask=sum({'I':1,'II':2}[g] for g in groups)
        study.append([code,m['short'],m['name'],m['latin'],mask,m['studyNote']])
    assert len(study)==11
    template=(base/'model.html').read_text(encoding='utf-8')
    (root/'cycle.html').write_text(template.replace('__STUDY_MUSCLES__',json.dumps(study,ensure_ascii=False)),encoding='utf-8')
    with (base/'activity.csv').open('w',encoding='utf-8-sig',newline='') as f:
        out=csv.writer(f,delimiter=';')
        out.writerow(['Код','Мышца','Латынь','Область','Начало','Прикрепление','Анатомическое действие','Источник анатомии','Этап','Уровень','Группа ЭМГ','Роль','Сторона источника','Метод','Применимость','Ограничение','Источник роли','Интенсивность','Тип сокращения'])
        for code,m in muscles.items():
            prefix=[code,m['name'],m['latin'],m['region'],m['origin'],m['insertion'],m['action'],refs[m['anatomy']]['url']]
            rows=[r for r in claims if r['code']==code]
            if not rows:
                out.writerow(prefix+['','Нет данных','','','','','','Фазовая привязка не установлена.','','',''])
            for r in rows:
                src=refs[r['source']]
                out.writerow(prefix+[db['phases'][r['phase']],r['level'],r.get('group',''),r['role'],src['side'],src['method'],src['scope'],src['limit'],src['url'],r['intensity'],r['contraction']])
    with (base/'video_roles.csv').open('w',encoding='utf-8-sig',newline='') as f:
        out=csv.writer(f,delimiter=';')
        out.writerow(['Видео','План','Кадр','От','До','Событие','Наблюдение','Сторона','Тема разбора','Коды для изучения','Объяснение','Применимость'])
        for key,link in links.items():
            c,event=windows[key]
            if 'other' in link:
                assert link['side']!=link['other']['side']
            for item in [link]+([link['other']] if 'other' in link else []):
                assert set(item['muscles'])<=muscles.keys()
                assert bool(item['muscles'])==(item['phase']!='unknown')
                assert len(item['muscles'])==len(set(item['muscles'])) and item['comment']
                assert item['side'] in ('R','L')
                topic={**db['phases'],'transition':'Переход','unknown':'Не определено'}[item['phase']]
                out.writerow([c['file'],c['title'],*event,{'R':'Правая','L':'Левая'}[item['side']],topic,', '.join(item['muscles']),item['comment'],'Визуальное наблюдение и учебная связь. ЭМГ в видео отсутствует.'])
    return dict(db=db,links=links)
