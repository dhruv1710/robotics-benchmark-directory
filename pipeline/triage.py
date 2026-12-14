"""Second-pass check of tier B arXiv candidates (run before build.py).

Reads data/arxiv_candidates.csv and the saved abstracts, and writes data/triage.json:
  title  - the title itself names a benchmark/arena/gym/testbed/suite/leaderboard/challenge
  alongside - a method paper whose abstract introduces a *named* benchmark ("we also introduce X, a benchmark")
Everything else stays a candidate. Entries must also mention robots/embodied/driving/etc. near the start.
"""
import json, csv, re, os
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))) + '/'
ab = dict(json.load(open(R + 'data/raw/abs.json')))
for k, v in json.load(open(R + 'data/raw/res2.json')).items():
    if v.get('s') and k not in ab: ab[k] = v['s']
rows = [r for r in csv.DictReader(open(R + 'data/arxiv_candidates.csv')) if r['tier'] == 'B']

REL = re.compile(r'robot|embodied|manipulat|humanoid|locomotion|legged|quadruped|navigation|autonomous (driving|vehicle)|self-driving|\bdriving\b|drone|\buavs?\b|grasp|gripper|\bvlas?\b|vision-language-action|world model|\bslam\b|physical (world|ai|agent|interaction|intelligence)', re.I)
TITLE_TERM = re.compile(r'bench|arena|\bgym\b|testbed|test bed|suite|leaderboard|challenge|\bexam\b|playground|\bevaluat', re.I)
NOUN = r'(benchmark|benchmarking (?:suite|platform|framework)|testbed|test bed|suite|arena|gym|leaderboard|evaluation (?:suite|framework|platform|protocol)|simulation (?:suite|platform|benchmark)|dataset and benchmark|playground)'
HEAD = re.compile(r'\b(introduce|present|propose|release|construct|build|curate|develop|establish|create|launch)s?\b[^.]{0,90}?\b(an? |the )((first|new|novel|large-scale|large scale|comprehensive|open-source|unified|diagnostic|simulation|real-world|real world|closed-loop|systematic|standardized|scalable|reproducible|public|multimodal|\w+-\w+|\w+) ){0,5}' + NOUN + r'\b', re.I)
SURVEY = re.compile(r'\b(survey|review|overview|perspective|tutorial|position paper|roadmap)\b', re.I)
NAME = re.compile(r'\b(?:introduce|present|propose|release|construct|build|curate|develop|establish|create|launch)s?\s+(?:the\s+|an?\s+)?(?:(?:first|new|novel|large-scale)\s+)*([A-Z][\w\-\.\+]*(?:\s+[A-Z][\w\-\.\+]*){0,4})\s*(\(([A-Za-z0-9\-\+]{2,20})\))?\s*,\s*(?:an?|the)\b')

def sentences(t): return re.split(r'(?<=[.!?])\s+(?=[A-Z])', re.sub(r'\s+', ' ', t).strip())

out = {'title': [], 'alongside': []}
for r in rows:
    i, title, t = r['arxiv_id'], r['title'], ab[r['arxiv_id']]
    ss = sentences(t)
    s = next((x for x in ss if HEAD.search(x)), None)
    if not REL.search(title + ' ' + t[:400]) or (SURVEY.search(title) and not re.search('bench', title, re.I)): continue
    if TITLE_TERM.search(title):
        out['title'].append({'id': i, 'title': title})
    elif s:
        m = NAME.search(s)
        if m:
            name = m.group(3) or m.group(1)
            out['alongside'].append({'id': i, 'title': title, 'name': name.strip()})
json.dump(out, open(R + 'data/triage.json', 'w'))
print({k: len(v) for k, v in out.items()})
