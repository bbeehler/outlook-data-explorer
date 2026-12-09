import subprocess,re,wave,numpy as np,sherpa_onnx,json
d='sherpa-onnx-whisper-small/'
rec=sherpa_onnx.OfflineRecognizer.from_whisper(encoder=d+'small-encoder.int8.onnx',decoder=d+'small-decoder.int8.onnx',tokens=d+'small-tokens.txt',language='fr',task='transcribe',num_threads=4)
w=wave.open('audio.wav'); sr=w.getframerate(); x=np.frombuffer(w.readframes(w.getnframes()),dtype=np.int16).astype(np.float32)/32768; dur=len(x)/sr
e=subprocess.run(['ffmpeg','-hide_banner','-i','audio.wav','-af','silencedetect=noise=-33dB:d=0.28','-f','null','-'],capture_output=True,text=True).stderr
st=[float(v) for v in re.findall(r'silence_start: ([\d.]+)',e)]; en=[float(v) for v in re.findall(r'silence_end: ([\d.]+)',e)]
sil=list(zip(st,en+[dur]*(len(st)-len(en)))); seg=[]; cur=0.0
for a,b in sil:
    if a-cur>0.15: seg.append((cur,a))
    cur=b
if dur-cur>0.15: seg.append((cur,dur))
out=[]
for a,b in seg:
    s=rec.create_stream(); s.accept_waveform(sr,x[int(max(0,a-0.1)*sr):int((b+0.15)*sr)]); rec.decode_stream(s)
    t=s.result.text.strip(); out.append([round(a,2),round(b,2),t]); print(f'{a:6.2f} {b:6.2f} {t}')
json.dump(out,open('asr.json','w'),indent=1,ensure_ascii=False)
