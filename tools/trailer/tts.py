"""The voiceover script and its timing. Reads the ElevenLabs key from a header file, .h, containing `xi-api-key: ...` (never commit it)."""
import json,sys,subprocess,os
V={'brian':'nPczCjzI2devNBz1zQrb','george':'JBFqnCBsd6RMkjVDRZzb'}
# id, start, latest end, text, speed
L=[('01',3.35,7.7,'What if you could see your future?',0.74),
('02',8.0,10.7,'And know the day you could stop working?',.98),
('03',11.5,14.8,'Most retirement calculators show you just one single line.',1.0),
('04',15.0,18.6,'They pretend that every year will be an average year.',1.0),
('05',19.45,21.8,'But real life doesn’t work that way.',0.9),
('06',22.1,27.0,'FireSight plays out your whole life, month by month. The good years, and the bad ones.',1.0),
('07',27.35,29.6,'Then, it does it again.',0.82),
('08',29.95,32.5,'And again. A hundred thousand times.',1.14),
('09',33.3,37.8,'FireSight. It shows you how likely your retirement plan is to work.',0.92),
('10',38.1,43.1,'Others give you one guess. FireSight tests your plan against a hundred years of real history.',1.08),
('11',43.3,44.2,'Change your job.',1.1),('12',44.3,45.2,'Your family.',1.05),('13',45.3,46.2,'Your home.',1.05),('14',46.3,47.2,'Your health.',1.05),('15',47.3,48.2,'Your taxes.',1.05),('16',48.25,49.3,'Even the markets.',1.1),
('17',49.4,51.5,'Over four hundred settings, all yours.',1.1),
('18',51.75,53.8,'Any family. Any plan.',0.9),
('19',54.2,56.4,'When could you stop working?',0.88),
('20',56.75,59.1,'How good could it get? How bad?',0.95),
('21',59.4,61.8,'How much could you lose, and still be okay?',1.08),
('22',62.05,64.4,'Where will your money go?',0.82),
('23',64.7,67.1,'What if your company fails? Or makes it big?',1.1),
('24',67.4,69.7,'Which choices matter most?',0.86),
('25',70.05,72.4,'What if you change just one thing?',0.86),
('26',72.7,75.1,'You can even step inside a single life.',1.05),
('27',75.6,78.3,'A hundred thousand futures. All in one place.',1.0),
('28',78.65,81.0,'You can’t know the future.',0.8),
('29',81.3,83.8,'But now, you can see your odds.',.92),
('30',84.1,89.0,'FireSight. It’s free, it’s private, and it runs right in your browser.',0.92)]
if __name__=='__main__':
  who=sys.argv[1]; ids=sys.argv[2].split(',') if len(sys.argv)>2 else [l[0] for l in L]; os.makedirs(who,exist_ok=True)
  for i,(k,a,b,t,s) in enumerate(L):
    if k not in ids: continue
    body=dict(text=t,model_id='eleven_multilingual_v2',seed=11,voice_settings=dict(stability=.5,similarity_boost=.8,style=.3,use_speaker_boost=True,speed=s))
    if i: body['previous_text']=L[i-1][3]
    if i+1<len(L): body['next_text']=L[i+1][3]
    f=f'{who}/{k}.mp3'
    r=subprocess.run(['curl','-sS','-m','60','-H','@.h','-H','content-type: application/json','-d',json.dumps(body),'-o',f,'-w','%{http_code}',f'https://api.elevenlabs.io/v1/text-to-speech/{V[who]}?output_format=mp3_44100_128'],capture_output=True,text=True)
    if r.stdout!='200': print(k,r.stdout,open(f,errors='ignore').read()[:300]); break
    subprocess.run(['ffmpeg','-y','-loglevel','error','-i',f,'-af','silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse','-ar','48000',f'{who}/{k}.wav'])
    d=float(subprocess.run(['ffprobe','-v','0','-show_entries','format=duration','-of','csv=p=0',f'{who}/{k}.wav'],capture_output=True,text=True).stdout); print(k,round(d,2),'/',round(b-a,2),'OVER' if d>b-a+.05 else '')
