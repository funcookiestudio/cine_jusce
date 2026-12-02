import json,sys
a=json.load(open(sys.argv[1]));b=json.load(open(sys.argv[2]));bad=0;tot=0
for k in a:
    if k not in b: print('falta',k); bad+=1; continue
    if len(a[k])!=len(b[k]): print('qtde elementos difere',k,len(a[k]),len(b[k])); bad+=1; continue
    for x,y in zip(a[k],b[k]):
        tot+=1
        if x!=y: bad+=1; print('DIFERE',k,x[:60],y[:60]) if bad<15 else None
print(f'{tot} elementos comparados, {bad} diferenças'); sys.exit(1 if bad else 0)
