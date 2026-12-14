"""Build the directory dataset.

Reads the private crawl outputs in data/ and the curated markdown in curated/,
and writes api/_data.json (server-only) plus api/_data.sample.json (public sample).
Run: python3 pipeline/build.py
"""
import re,csv,json,glob,os
R=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))+'/'
rows=[];seen=set()
FILECAT={'01':'VLA & generalist eval','02':'Manipulation','03':'World models','04':'Embodied reasoning','05':'Nav / locomotion / humanoid / driving','06':'Datasets as benchmarks','07':'Niche verticals','08':'Competitions & leaderboards','09':'Simulators & infra','11':'Later additions'}
def yr(s):
    m=re.findall(r'20(2[2-7])',s); return int('20'+m[0]) if m else None
def add(name,cat,sub,year,ver,src,note,aid=None,tier=''):
    name=name.strip(' *·|')
    if not name or len(name)>70: return
    k=re.sub(r'\W','',name.lower())
    key=(k,src)
    if key in seen: return
    seen.add(key)
    if aid is None:
        m=re.search(r'(?:arXiv\s*)?(2[0-9]{3}\.[0-9]{5})',note); aid=m.group(1) if m else ''
    rows.append(dict(name=name,cat=cat,sub=sub,year=year,verified=ver,src=src,tier=tier,note=note.strip()[:240],url=('https://arxiv.org/abs/'+aid) if aid else ''))
for f in sorted(glob.glob(R+'curated/[0-9]*.md')):
    num=os.path.basename(f)[:2]
    if num not in FILECAT: continue
    cat=FILECAT[num]; sub=''
    for line in open(f):
        line=line.rstrip('\n')
        if line.startswith('#'): sub=re.sub(r'^#+\s*[\d.a-z]*\.?\s*','',line)[:60]; continue
        if line.startswith('|') and not line.startswith('|--'):
            cells=[c.strip() for c in line.strip('|').split('|')]
            if cells[0] in ('Benchmark','Vertical','Event','Name') or not cells: continue
            ver=any(c.strip()=='✔' for c in cells[-1:]) or '✔' in cells[-1]
            if num in('07','08'):
                label=cells[0].replace('*','')
                for part in re.split(r' · | / ',cells[1] if len(cells)>1 else ''):
                    nm=re.sub(r'\(.*','',part).strip(' *')
                    if 2<len(nm)<50: add(nm,cat,label,yr(line),'✔' in part or ver,'curated',part)
                continue
            names=re.findall(r'\*\*(.+?)\*\*',cells[0])
            nm=names[0] if names else None
            if nm: add(nm,cat,sub,yr(cells[1]) if len(cells)>1 else yr(line),ver,'curated',' | '.join(cells[1:-1]))
        else:
            for part in line.split(' · '):
                m=re.match(r'\s*[-*]?\s*\*\*(.+?)\*\*(.*)',part)
                if m: add(m.group(1),cat,sub,yr(part),'✔' in part,'curated',m.group(2))
n_cur=len(rows)
for r in csv.DictReader(open(R+'data/arxiv_candidates.csv')):
    aid=r['arxiv_id']; yy=int('20'+aid[:2]) if aid[:2].isdigit() else None
    rows.append(dict(name=r['title'][:110],cat='arXiv candidate',sub='',year=yy,verified=r['tier']=='A',src='arxiv',tier=r['tier'],note='',url=r['url']))
for fn,src in(('neurips2026_topic_robotics.csv','neurips'),('icra2026_benchmark_titles.csv','icra'),('iros2026_benchmark_titles.csv','iros')):
    for r in csv.DictReader(open(R+'data/'+fn)):
        t=r.get('title') or list(r.values())[0]
        rows.append(dict(name=t[:110],cat='Venue listing',sub=src.upper(),year=2026,verified=False,src=src,tier='',note='',url=''))
# topic tags
GREEK={'varepsilon':'ε','epsilon':'ε','alpha':'α','beta':'β','gamma':'γ','delta':'δ','Delta':'Δ','theta':'θ','Theta':'Θ','lambda':'λ','Lambda':'Λ','mu':'μ','pi':'π','Pi':'Π','sigma':'σ','Sigma':'Σ','tau':'τ','phi':'φ','varphi':'φ','Phi':'Φ','psi':'ψ','omega':'ω','Omega':'Ω','eta':'η','kappa':'κ','rho':'ρ','zeta':'ζ','xi':'ξ','chi':'χ','nabla':'∇','times':'×','infty':'∞','star':'*','pm':'±','rightarrow':'→','to':'→'}
SUB=str.maketrans('0123456789+-','₀₁₂₃₄₅₆₇₈₉₊₋');SUP=str.maketrans('0123456789+-','⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻')
def delatex(t):
    def conv(m):
        x=m.group(1)
        if x.count(' ')>2 or re.match(r'^\d[\d,\.]*(\s|$)',x): return m.group(0)
        x=re.sub(r'\\(?:text|textbf|mathrm|mathbf|mathcal|textit|mathsf|boldsymbol)\{([^}]*)\}',r'\1',x)
        for k in sorted(GREEK,key=len,reverse=True): x=re.sub(r'\\'+k+r'(?![A-Za-z])',GREEK[k],x)
        x=re.sub(r'_\{?([0-9+\-]+)\}?',lambda y:y.group(1).translate(SUB),x)
        x=re.sub(r'\^\{?([0-9+\-]+)\}?',lambda y:y.group(1).translate(SUP),x)
        x=re.sub(r'_\{?([A-Za-z]+)\}?',r'_\1',x)
        return x.replace('\\','').replace('{','').replace('}','')
    t=re.sub(r'\\textsubscript\{([^}]*)\}',r'_\1',t)
    return re.sub(r'\$([^$]{1,60})\$',conv,t)
for r in rows: r['name']=delatex(r['name']);r['note']=delatex(r['note'])
_ab=dict(json.load(open(R+'data/raw/abs.json')))
for k,v in json.load(open(R+'data/raw/res2.json')).items():
    if v.get('s') and k not in _ab: _ab[k]=v['s']
TAGS=[('World models',r'world[- ]model|world[- ]action|\\bwams?\\b|video generation|video world'),('VLA / policy',r'\\bvlas?\\b|vision-language-action|\\bpolic(y|ies)\\b|generalist'),('Manipulation',r'manipul|grasp|\\bpick\\b|assembl|dexter|insertion'),('Navigation',r'navig|\\bvln\\b|wayfind'),('Humanoid / locomotion',r'humanoid|locomot|legged|whole-body|quadruped'),('Driving',r'autonomous driving|self-driving|driving|autonomous vehicle|traffic'),('Reasoning / VLM',r'reasoning|spatial|\\bvlms?\\b|embodied question|task planning'),('Safety',r'safety|jailbreak|attack|\\brisk'),('Tactile',r'tactile|\\btouch'),('Aerial / drone',r'drone|aerial|\\buavs?\\b'),('Surgery / medical',r'\\bsurg|medical'),('Dataset',r'dataset|corpus|demonstration')]
for r in rows:
    s=(r['name']+' '+r['note']+' '+r['sub']).lower()
    aid=r['url'].rsplit('/',1)[-1] if 'arxiv.org' in r['url'] else ''
    abt=_ab.get(aid,'').lower()
    tp=[t for t,p in TAGS if re.search(p,s)]
    if 'World models' not in tp and len(re.findall(r'world[- ]model|world[- ]action model',abt))>=2: tp.append('World models')
    r['topics']=tp
from collections import Counter
print(len(rows),'curated',n_cur,Counter(r['src'] for r in rows),Counter(r['cat'] for r in rows if r['src']=='curated'))
print([r['name'] for r in rows[:8]])
# --- promote tier A to reviewed entries (summary + fields from abstracts) ---
RAW=R+'data/raw/'
ab=dict(json.load(open(RAW+'abs.json')))
for k,v in json.load(open(RAW+'res2.json')).items():
    if v.get('s') and k not in ab: ab[k]=v['s']
def first_sents(t,n=2):
    ss=re.split(r'(?<=[.!?])\s+(?=[A-Z])',re.sub(r'\s+',' ',t).strip()); return ss
INTRO=re.compile(r'\b(we|this (paper|work)|here,? we)\b[^.]{0,80}\b(introduce|present|propose|release|construct|build|curate|develop|establish|design|create|open-source|launch)s?\b',re.I)
def summary(t):
    ss=first_sents(t);i=next((k for k,x in enumerate(ss) if INTRO.search(x)),0)
    pick=ss[i] if ss else ''
    # keep context: prepend the sentence before a short / anaphoric intro sentence
    if i>0 and (len(pick)<110 or re.match(r'(To |Motivated|Towards|In this|Thus|Therefore|Hence)',pick)): pick=ss[i-1]+' '+pick
    if len(pick)>340: pick=pick[:340].rsplit(' ',1)[0]+'…'
    return pick
REL=re.compile(r'robot|embodied|manipulat|humanoid|locomot|navigation|autonomous driving|self-driving|autonomous vehicle|drone|\buav\b|grasp|physical|world model|\bvla\b|legged|quadruped|teleop|end-effector|gripper',re.I)
CATS=[('World models',r'world model|world-model|video generation|video model|world-action'),
 ('Niche verticals',r'surg|medical|agricultur|\bfarm|laborator|chemistry|warehouse|jailbreak'),
 ('Manipulation',r'manipulat|grasp|dexterous|bimanual|assembly|cloth|tactile|contact-rich'),
 ('Nav / locomotion / humanoid / driving',r'navigation|\bvln\b|humanoid|locomotion|legged|quadruped|driving|autonomous vehicle|drone|aerial|\buav\b'),
 ('VLA & generalist eval',r'\bvlas?\b|vision-language-action|generalist|policy evaluation|robot policies'),
 ('Embodied reasoning',r'embodied|spatial|\bvlms?\b|vision-language model'),
 ('Datasets as benchmarks',r'dataset|corpus|demonstrations|egocentric')]
def catof(t):
    t=t.lower()
    for c,p in CATS:
        if re.search(p,t): return c
    return 'Other / unsorted'
def setting(t):
    t=t.lower();sim=bool(re.search(r'simulat|\bsim\b|isaac|mujoco|maniskill|habitat|gazebo|carla',t));real=bool(re.search(r'real[- ]world|real[- ]robot|physical robot|real robots|hardware|real-to-sim|sim-to-real',t))
    return 'Sim + real' if sim and real else 'Simulation' if sim else 'Real-world' if real else ''
def tasks(t):
    m=re.search(r'(\d[\d,]*)\s*(?:\+\s*)?(?:diverse |distinct |long-horizon |manipulation |different )?(tasks|scenarios|environments|scenes|skills)',t,re.I)
    return (m.group(1).replace(',','')+' '+m.group(2).lower()) if m else ''
def norm(x): return re.sub(r'\W','',x.lower())
curnames={norm(r['name']) for r in rows if r['src']=='curated'}
curids=set(re.findall(r'2[0-9]{3}\.[0-9]{5}',' '.join(r['note']+r['url'] for r in rows if r['src']=='curated')))
abstracts={};keep=[];dropped=0;demoted=0
# second-pass (pipeline/triage.py): tier B papers whose title is a benchmark, or that introduce a named one, join the reviewed list
tri=json.load(open(R+'data/triage.json')) if os.path.exists(R+'data/triage.json') else {'title':[],'alongside':[]}
tids={d['id'] for d in tri['title']}|{d['id'] for d in tri['alongside']}
alias={d['id']:d['name'] for d in tri['alongside']}
for r in rows:
    if r['src']=='arxiv' and r['tier']=='B' and r['url'].rsplit('/',1)[-1] in tids: r['tier']='A'
for r in rows:
    if not(r['src']=='arxiv' and r['tier']=='A'): keep.append(r);continue
    aid=r['url'].rsplit('/',1)[-1];t=ab.get(aid,'')
    full=r['name']; nm=full.split(':')[0].strip() if ':' in full and len(full.split(':')[0])<=40 else full
    if aid in alias and len(alias[aid])>2: nm=alias[aid]
    if aid in curids or norm(nm) in curnames: dropped+=1;continue
    if not REL.search(full+' '+t): r['tier']='B';r['verified']=False;demoted+=1;keep.append(r);continue
    r.update(name=nm.strip('"“”\' ')[:110],sub=full if nm!=full else '',note=delatex(summary(t)) if t else '',cat=catof(full+' '+t),setting=setting(t),tasks=tasks(t),verified=True)
    if t: abstracts[aid]=delatex(t)
    keep.append(r)
rows=keep
print('demoted (no physical-AI signal):',demoted);print('tier A promoted',sum(1 for r in rows if r['src']=='arxiv' and r['tier']=='A'),'dropped as already curated',dropped)
from collections import Counter
print(Counter(r['cat'] for r in rows if r['src']=='arxiv' and r['tier']=='A'))
# --- final clean-up: drop entries that are not benchmarks or not physical-AI ---
STRICT=re.compile(r'robot|embodied|manipulat|humanoid|locomotion|legged|quadruped|navigation|autonomous (driving|vehicle|driv)|self-driving|\bdriving\b|\bdrone|\buavs?\b|aerial|grasp|gripper|dexterous|\bvlas?\b|vision-language-action|world model|world-action|\bslam\b|odometry|physical (world|ai|agent|interaction|intelligence|reasoning)|tactile|surgical|teleoperat|sim-to-real|egocentric|carla|nuscenes|lidar|point tracking|motion (generation|planning)|\bagent',re.I)
BTITLE=re.compile(r'bench|dataset|\bdata\b|arena|\bgym\b|suite|testbed|leaderboard|challenge|simulat|platform|evaluat|\bcorpus|\bexam\b|playground|environment|\bsim\b',re.I)
JUNK=re.compile(r'team description|\bYOLO\d*\b.*overview|overview of',re.I)
def keepable(r):
    if r['src']=='curated': return True
    aid=r['url'].rsplit('/',1)[-1]
    txt=r['name']+' '+r.get('sub','')+' '+r.get('note','')+' '+ab.get(aid,'')[:500]
    if JUNK.search(r['name']+' '+r.get('sub','')) or not STRICT.search(txt): return False
    if r['tier']=='A': return True
    return bool(BTITLE.search(r['name']))
# de-duplicate: venue listings that are also on arXiv, and arXiv rows already in the curated list
_ax={norm(r['name']) for r in rows if r['src']=='arxiv'}|{norm(r.get('sub','')) for r in rows if r['src']=='arxiv'}
_cu={r['url'] for r in rows if r['src']=='curated' and r['url']}
rows=[r for r in rows if not(r['src'] in('neurips','icra','iros') and norm(r['name']) in _ax) and not(r['src']=='arxiv' and r['url'] in _cu)]
n0=len(rows);rows=[r for r in rows if keepable(r)];print('cleaned out',n0-len(rows),'-> kept',len(rows))
# --- short abstract teaser for rows with no description ---
filled=0
for r in rows:
    if r['note']: continue
    aid=r['url'].rsplit('/',1)[-1] if 'arxiv.org' in r['url'] else ''
    t=_ab.get(aid,'')
    if not t: continue
    ss=first_sents(t);x=' '.join(ss[:2]) if ss and len(ss[0])<90 and len(ss)>1 else (ss[0] if ss else '')
    if len(x)>230: x=x[:230].rsplit(' ',1)[0]+'…'
    r['note']=delatex(x);filled+=1
print('teasers added:',filled)
# --- clean notes for display ---
def clean(n):
    n=n.replace('**','').replace('✔','').replace('◦','')
    n=re.sub(r'§\d+[a-z]?','',n)
    n=re.sub(r'^[\s,;:|·()\-\[\]]+|[\s,;:|·(\[\-]+$','',n)
    n=re.sub(r'^\d{4}(?:[–-]\d{2})?\s*\|\s*','',n)
    n=re.sub(r'\(\s*\)','',n)
    n=re.sub(r'\s{2,}',' ',n).strip(' ,;|()')
    if n.count('(')>n.count(')'): n+=')'
    return n if len(re.findall(r'[A-Za-z]{3,}',n))>=1 else ''
for r in rows:
    r['note']=clean(r['note']);r.setdefault('setting','');r.setdefault('tasks','')
# --- write server-side data (never shipped to the browser) ---
os.makedirs(R+'api',exist_ok=True)
out={'rows':rows,'abs':abstracts}
open(R+'api/_data.json','w').write(json.dumps(out,ensure_ascii=False,separators=(',',':')))
print('wrote api/_data.json:',len(rows),'rows,',len(abstracts),'abstracts')
# small public sample so the repo runs without the private dataset
import random
random.seed(1)
cur=[r for r in rows if r['src']=='curated' and r['verified']];rev=[r for r in rows if r['src']=='arxiv' and r['tier']=='A'];mined=[r for r in rows if r['src'] in('neurips','icra','iros')]
samp=random.sample(cur,16)+random.sample(rev,8)+random.sample(mined,6)
sab={u['url'].rsplit('/',1)[-1]:abstracts[u['url'].rsplit('/',1)[-1]] for u in samp if u['url'].rsplit('/',1)[-1] in abstracts}
open(R+'api/_data.sample.json','w').write(json.dumps({'rows':samp,'abs':sab},ensure_ascii=False,separators=(',',':')))
print('wrote api/_data.sample.json:',len(samp),'rows')

os.makedirs(R+'dataset',exist_ok=True)
with open(R+'dataset/benchmarks.csv','w',newline='') as f:
    w=csv.writer(f);w.writerow(['name','category','subsection','year','source','tier','description','url','topics','setting','tasks'])
    for r in rows: w.writerow([r['name'],r['cat'],r.get('sub',''),r.get('year') or '',r['src'],r['tier'],r['note'],r['url'],';'.join(r.get('topics',[])),r.get('setting',''),r.get('tasks','')])
print('wrote dataset/benchmarks.csv')
