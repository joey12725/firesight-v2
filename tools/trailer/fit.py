"""Place the chosen takes on the timeline: (line, take, start, tempo, optional slice). Tempo only nudges, never above 1.1."""
import subprocess, soundfile as sf, os
P=[('01','01_22',3.35,1),('02','02_11',8.0,1),('03','03_22',11.45,1),('04','04_11',15.05,1),('05','05_22',19.42,1),('06','06_22',22.0,1.08),('07','07_22',27.4,1),('08','08_11',29.6,1.07),
('09','09_11',33.3,1),('10','10_11',37.95,1.06),
('11','list_22',43.23,1,(0,.98)),('12','list_22',44.25,1,(1.2,2.02)),('13','list_22',45.23,1,(2.16,2.92)),('14','list_22',46.23,1,(3.13,3.82)),('15','list_22',47.23,1,(4.05,5.0)),('16','list_22',48.25,1,(5.21,6.2)),
('17','17s_11',49.35,1),('18','18_11',51.55,1),('19','19_11',54.2,1),('20','20_11',56.7,1),('21','21_11',59.35,1.02),('22','22_11',62.1,1),('23','23_11',64.62,1.08),('24','24_11',67.45,1),('25','25_11',70.05,1),('26','26_22',72.68,1),
('27','27_22',75.35,1.06),('28','28_33',78.85,1),('29','29_11',81.25,1),('30','30_22',83.95,1.02)]
os.makedirs('fit',exist_ok=True); end=0
for k,f,a,tempo,*s in P:
  x,sr=sf.read(f'v4/{f}.wav')
  if s: x=x[int(s[0][0]*sr):int(s[0][1]*sr)]
  n=int(.012*sr); r=[i/n for i in range(n)]; x[:n]*=r; x[-n:]*=r[::-1]; sf.write('fit/_.wav',x,sr)
  subprocess.run(['ffmpeg','-y','-loglevel','error','-i','fit/_.wav','-af',f'rubberband=tempo={tempo}:formant=preserved' if tempo!=1 else 'anull','-ar','48000',f'fit/{k}.wav'],check=True)
  d=sf.info(f'fit/{k}.wav').duration
  if a<end+.05: print(k,'tight after previous',round(a-end,2))
  end=a+d
print('last word ends',round(end,2))
