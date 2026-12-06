import json,subprocess,re,sys
caps=json.load(open('../caps.json')); out={}
def segs(f,d,noise=-38):
    e=subprocess.run(['ffmpeg','-hide_banner','-i',f,'-af',f'silencedetect=noise={noise}dB:d={d}','-f','null','-'],capture_output=True,text=True).stderr
    st=[float(x) for x in re.findall(r'silence_start: ([\d.]+)',e)]; en=[float(x) for x in re.findall(r'silence_end: ([\d.]+)',e)]
    dur=float(subprocess.check_output(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',f]).decode())
    pts=[0.0]; S=[]
    sil=list(zip(st,en+[dur]*(len(st)-len(en))))
    cur=0.0
    for a,b in sil:
        if a<=0.05: cur=b; continue
        if b>=dur-0.05: S.append((cur,a)); cur=None; break
        S.append((cur,a)); cur=b
    if cur is not None: S.append((cur,dur))
    return S,sil,dur
bad=0
for n in caps:
    for l in ['en','fr']:
        N=len(caps[n][l]); f=f'{n}-{l}.mp3'; best=None
        for d in [1.4,1.2,1.0,0.9,0.8,0.7,0.6,0.5,0.45,0.4]:
            S,sil,dur=segs(f,d)
            if len(S)==N: best=(d,S); break
        if not best:
            S,sil,dur=segs(f,0.5); bad+=1
            print('MISMATCH',n,l,'need',N,'got',len(S),[(round(a,2),round(b-a,2)) for a,b in sil])
        else:
            out[f'{n}-{l}']=[[round(a,3),round(b,3)] for a,b in best[1]]
            print(n,l,'ok d=',best[0],[round(b-a,1) for a,b in best[1]])
json.dump(out,open('segs.json','w'),indent=1); print('bad',bad)
