# builds tools/help_data.js and copies the clips into assets/help
import json, os, shutil, subprocess, time
import sys
SRC = sys.argv[1] if len(sys.argv) > 1 else 'out'
caps = json.load(open('caps.json')); order = ['overview', 'signin', 'reports', 'charts', 'data', 'ask', 'studio', 'language']
dst = '/home/claude/outlook-data-explorer/assets/help'; os.makedirs(dst, exist_ok=True); out = []
for n in order:
    e = {'id': n}
    for i, l in enumerate(['en', 'fr']):
        mp4 = f'{SRC}/{n}-{l}.mp4'
        dur = float(subprocess.check_output(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', mp4]).decode().strip())
        e[l] = {'t': caps[n]['t'][i], 's': int(round(dur)), 'steps': caps[n][l]}
        shutil.copy(mp4, f'{dst}/{n}-{l}.mp4'); shutil.copy(f'{SRC}/{n}-{l}.jpg', f'{dst}/{n}-{l}.jpg')
    out.append(e)
open('/home/claude/outlook-data-explorer/tools/help_data.js', 'w').write("// Generated with the demo clips: titles, lengths in seconds and the on-screen steps of each clip.\nconst HELP_VER = '%s';\nconst HELP_CLIPS = %s;\n" % (time.strftime('%Y%m%d%H%M'), json.dumps(out, ensure_ascii=False, indent=1)))
print('ok', [(e['id'], e['en']['s'], e['fr']['s']) for e in out]); print(subprocess.check_output(['du', '-sh', dst]).decode())
