import json,re,sys,glob,os
files=sys.argv[1:]
for f in files:
    lines=open(f).read().split('\n')
    head=lines[0][:120]
    out=[];ts=None
    for l in lines[1:]:
        l=l.strip()
        if not l.startswith('{'): continue
        try: o=json.loads(l)
        except: continue
        m=o.get('message',{}); c=m.get('content')
        if isinstance(c,str): c=[{'type':'text','text':c}]
        for b in c or []:
            if b.get('type')=='text':
                t=re.search(r'<timestamp>(.*?)</timestamp>',b['text'])
                if t: ts=t.group(1)
                elif o['role']=='user': out.append((ts,'USER/AUTO',b['text'][:250]))
            if b.get('type')=='tool_use' and b.get('name')=='SendToUser':
                ct=b['input'].get('content')
                if ct: out.append((ts,'SAY',ct[:450]))
            if b.get('type')=='tool_use' and b.get('name') in('SetStatus','UpdateStatus'):
                out.append((ts,'STATUS',json.dumps(b['input'])[:200]))
    print('#####',head)
    for x in out[-5:]: print('  ',x[0],'|',x[1],'|',x[2].replace('\n',' '))
