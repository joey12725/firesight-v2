"""The voiceover script, read by ElevenLabs v4 (voice: Brian) in three takes per line; fit.py picks and places them.
Reads the API key from a header file, .h, containing `xi-api-key: ...` (never commit it)."""
import json, os, subprocess
from concurrent.futures import ThreadPoolExecutor
VOICE = 'nPczCjzI2devNBz1zQrb'
# id, direction, line. "FireSight" is spelled the way it is said.
LINES = [
    ('01', '[deep, hushed, full of wonder]', 'What if you could see your future?'),
    ('02', '[deep, hushed, full of wonder]', 'And know the day you could stop working?'),
    ('03', '[calm, confident narrator]', 'Most retirement calculators show you just one single line.'),
    ('04', '[calm, confident narrator]', 'They pretend that every year will be an average year.'),
    ('05', '[bold, epic movie trailer voice]', 'But real life doesn’t work that way.'),
    ('06', '[calm, confident narrator]', 'FireSight plays out your whole life, month by month. The good years, and the bad ones.'),
    ('07', '[punchy, building energy]', 'Then, it does it again.'),
    ('08', '[bold, epic movie trailer voice]', 'And again. A hundred thousand times.'),
    ('09', '[bold, epic movie trailer voice]', 'FireSight. It shows you how likely your retirement plan is to work.'),
    ('10', '[calm, confident narrator]', 'Others give you one guess. FireSight tests your plan against a hundred years of real history.'),
    ('list', '[punchy narrator, steady rhythm, building energy]', 'Change your job. Your family. Your home. Your health. Your taxes. Even the markets.'),
    ('17s', '[bold, epic movie trailer voice]', 'Over four hundred settings.'),
    ('18', '[punchy, building energy]', 'Any family. Any plan.'),
    ('19', '[curious, intense]', 'When could you stop working?'),
    ('20', '[curious, intense]', 'How good could it get? How bad?'),
    ('21', '[curious, intense]', 'How much could you lose, and still be okay?'),
    ('22', '[curious, intense]', 'Where will your money go?'),
    ('23', '[curious, intense]', 'What if your company fails? Or makes it big?'),
    ('24', '[curious, intense]', 'Which choices matter most?'),
    ('25', '[curious, intense]', 'What if you change just one thing?'),
    ('26', '[curious, intense]', 'You can even step inside a single life.'),
    ('27', '[bold, epic movie trailer voice]', 'A hundred thousand futures. All in one place.'),
    ('28', '[warm, slow, sincere]', 'You can’t know the future.'),
    ('29', '[warm, slow, sincere]', 'But now, you can see your odds.'),
    ('30', '[warm, slow, sincere]', 'FireSight. It’s free, it’s private, and it runs right in your browser.'),
]
TRIM = 'silenceremove=start_periods=1:start_threshold=-42dB,areverse,' * 2

def take(job):
    i, seed = job; k, direction, text = LINES[i]; f = f'v4/{k}_{seed}'
    body = dict(text=f'{direction} {text}', model_id='eleven_v4', seed=seed, voice_settings=dict(stability=0.45, similarity_boost=0.8, use_speaker_boost=True))
    if i: body['previous_text'] = LINES[i - 1][2]
    if i + 1 < len(LINES): body['next_text'] = LINES[i + 1][2]
    r = subprocess.run(['curl', '-sS', '-m', '90', '-H', '@.h', '-H', 'content-type: application/json', '-d', json.dumps(body), '-o', f + '.mp3', '-w', '%{http_code}',
                        f'https://api.elevenlabs.io/v1/text-to-speech/{VOICE}?output_format=mp3_44100_128'], capture_output=True, text=True)
    if r.stdout != '200': return f'{f}: HTTP {r.stdout}'
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', f + '.mp3', '-af', TRIM.rstrip(','), '-ac', '1', '-ar', '48000', f + '.wav'], check=True)
    return f

if __name__ == '__main__':
    os.makedirs('v4', exist_ok=True)
    with ThreadPoolExecutor(4) as ex: print(*ex.map(take, [(i, s) for i in range(len(LINES)) for s in (11, 22, 33)]), sep='\n')
