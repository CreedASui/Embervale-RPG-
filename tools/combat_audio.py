"""Render Embervale's original combat sounds into one gapless Opus bank.
Run python3 tools/combat_audio.py with numpy, scipy and ffmpeg available.
Each entry specifies instrument, pitch, number of gestures and spacing.
"""
import base64
import json
import subprocess
import zlib
from pathlib import Path
import numpy as np
from scipy.signal import butter, sosfilt

RATE = 48000
SCORE = """
steel 426 w_blow
rush 165 w_charge
cut 711 w_rend 2 85
quake 88 w_slam
steel 324 w_finish 2 140
shield 264 w_iron 3 87
cut 359 w_arc 2 112
cut 478 w_cyclone 5 130
shield 191 w_bastion
sun 330 p_strike
grace 392 p_heal
sun 588 p_hammer
grace 196 p_consec 2 240
shield 490 p_ward 2 100
sun 294 p_zeal 3 155
sun 440 p_sunburst 2 145
shield 392 p_dawnwall 3 110
sun 220 p_noon 2 180
bow 159 h_quick
howl 345 h_wolf
venom 186 h_venom
bow 115 h_hobble 2 74
bow 172 h_volley 5 63
wind 880 h_focus
howl 270 h_pack 3 165
wind 365 h_gale 2 92
flame 173 h_trap
cut 824 r_gouge
steel 630 r_gut
smoke 335 r_shroud
cut 1180 r_knee 3 52
cut 682 r_whirl 4 107
wind 710 r_blur 3 85
venom 275 r_viper 2 104
cut 996 r_cuts 8 68
void 458 r_fang 2 141
sun 523 pr_bolt
grace 349 pr_mend
void 164 pr_blight
grace 294 pr_ward 2 116
bell 330 pr_terrify
void 640 pr_spike
glass 740 pr_prism 2 96
sun 262 pr_nova 3 117
void 138 pr_tendrils 3 130
spark 395 s_bolt
wind 249 s_jolt
spark 174 s_strike 2 90
water 540 s_heal
wood 164 s_totem 3 86
spark 610 s_static 3 164
spark 311 s_fork 4 91
quake 107 s_thunderhead 2 240
spark 494 s_tempest 5 109
water 330 s_tide 2 224
flame 128 m_fire
glass 1185 m_frost
glass 830 m_ring 3 80
rift 392 m_burst
rift 670 m_blink 2 105
flame 78 m_meteor 2 282
flame 236 m_phoenix 3 142
glass 621 m_glacial 4 116
rift 261 m_orb 3 157
bone 422 wl_bolt
bone 262 wl_imp 4 133
venom 131 wl_curse 2 172
void 250 wl_siphon
howl 416 wl_dread 2 188
bone 607 wl_rain 7 90
venom 220 wl_swarm 4 115
bone 201 wl_hands 3 155
void 104 wl_skull 2 230
wood 370 d_thorn
leaf 330 d_bloom
rift 492 d_moon
wood 107 d_bear 2 190
leaf 196 d_vines 3 112
wood 138 d_tempest 6 130
rift 174 d_moonfall 2 210
quake 131 d_maul
leaf 294 d_grove 2 214
strike 187 hit
strike 233 hit2
strike 157 hit3
steel 549 crit
glass 986 crit_spell
strike 113 hurt
strike 132 hurt2
rush 290 swing
rush 195 swing2
wind 446 whiff
bow 135 bow
quake 84 slam
quake 110 nova
wood 143 mat_stone
bone 530 mat_bone
venom 165 mat_slime
strike 93 die
bell 740 kill
flame 89 impact_fire
glass 1443 impact_frost
sun 349 impact_holy
void 126 impact_shadow
rift 311 impact_arcane
leaf 174 impact_nature
shield 380 block
"""

def sound(key, family, hz, count, gap):
    rng = np.random.default_rng(zlib.crc32(key.encode()))
    a = np.zeros(int(RATE*(1.35 + (count-1)*gap)))
    def add(x, start, duration, level, attack):
        i = int(start*RATE)
        t = np.arange(len(x))/RATE
        envelope = np.minimum(1,t/attack)*np.exp(-np.maximum(0,t-attack)*6/duration)
        a[i:i+len(t)] += x * envelope * level

    def ring(start, f, dur, amp, end=None, att=.001):
        t = np.arange(int(dur*RATE))/RATE
        # Fast initial pitch bend, then let the resonant body settle.
        phase = f*t if not end else end*t+(f-end)*dur/9*(1-np.exp(-9*t/dur))
        add(np.sin(2*np.pi*phase),start,dur,amp,att)

    def air(start, lo, hi, dur, amp, att=.002):
        x = rng.normal(size=int(dur*RATE))
        y = sosfilt(butter(2,[lo,hi],fs=RATE,btype='bandpass',output='sos'),x)
        add(y/(np.std(y)+1e-6),start,dur,amp,att)

    def debris(start, amount, lo, hi, interval):
        for dt in sorted(rng.uniform(0,interval,amount)):
            air(start+dt,lo,hi,rng.uniform(.009,.058),.23*(1-dt/interval)+.015,.0005)

    for i in range(count):
        at = i*gap
        f = hz * (rng.uniform(.94,1.06) if i else 1)
        if family in ('strike','steel','shield','quake','wood','bone'):
            air(at,520,6400,.042,.52,.0006)
            air(at+.009,70,570,.23,.36)
            ring(at,225, .27,.78,66)
            if family in ('shield','steel'):
                for n,k in enumerate([1,1.454,2.66,3.03,4.71,6.83]):
                    ring(at+.005, f*k,.78/(1+n*.24),.34/(1+n*.55))
                air(at+.02,1300,5500,.24,.12)
            elif family == 'quake':
                air(at,40,260,1.1,.82,.026)
                ring(at,f,.8,.88,42)
                debris(at,32,400,4400,.6)
            else:
                for n,k in enumerate([1,2.17,3.46,4.72]):
                    ring(at+.003*n,f*k,.14,.39/(n+1),f*k*.82)
                debris(at,8 if family=='bone' else 3,850,5100,.14)
        elif family in ('rush','cut','bow','wind','smoke'):
            for j,(lo,hi) in enumerate([(180,560),(420,1100),(850,3100),(2300,7700)]):
                air(at+j*.014,lo,hi,.23,.26-j*.037,.041)
            if family == 'bow':
                for n in range(1,9):
                    ring(at,f*n,.32/n**.4,.44/n,f*n*.81)
                air(at,800,6500,.048,.44)
            elif family == 'cut':
                ring(at+.055,f*2,.22,.18,f*1.76)
                air(at+.05,1600,7900,.075,.42)
            elif family == 'smoke':
                air(at,140,2200,.83,.31,.09)
                debris(at,11,1500,9200,.28)
            else:
                ring(at,f,.27,.15,f*.45,.05)
        elif family in ('sun','grace','bell','glass','leaf'):
            glass = family == 'glass'
            ratios = [1,1.59,2.31,2.83,3.18] if glass else [1,1.5,2,2.5,3]
            if family == 'bell': ratios = [.5,1,1.202,1.51,2.01,2.68,3.28]
            for n,k in enumerate(ratios):
                dt = .002 if family == 'bell' else .024 if glass else .05
                ring(at+n*dt,f*k,.98-n*.072,.38/(1+n*.45),att=.002 if glass or family=='bell' else .035)
            air(at,550,6300,.47,.09,.053)
            if glass or family == 'leaf': debris(at,14,2100,9100,.37)
            if family == 'sun': ring(at,280,.28,.52,112)
            if family == 'leaf': air(at,350,1190,.66,.23,.09)
        elif family in ('flame','spark'):
            ring(at,192,.42,.56,55)
            air(at,80,550,.68,.51,.025)
            if family == 'flame':
                air(at+.022,300,2600,.59,.32,.068)
                debris(at,32,1200,7800,.48)
                ring(at,f,.55,.32,f*1.4,.074)
            else:
                for j in range(9):
                    t = at + rng.uniform(0,.16)
                    air(t,1100,9600,.023,.41,.0003)
                    ring(t,f*rng.integers(2,8),.043,.22,f*.6)
                air(at+.08,65,260,.66,.32)
        elif family in ('water','venom'):
            air(at,250,2500,.49,.21,.07)
            for j in range(18):
                t = at + rng.uniform(0,.39)
                fq = f*rng.uniform(1,5)
                ring(t,fq,.082,.12,fq*1.85,.003)
            if family == 'venom': air(at,3000,9000,.43,.17)
        elif family in ('void','rift','howl'):
            for j,k in enumerate([.5,1,1.008,1.5,2,3.014]):
                end = f*k*(.43 if family=='void' else 1.86 if family=='rift' else .78)
                ring(at+j*.009,f*k,.85,.31/(1+j*.3),end,.16 if family=='howl' else .04)
            air(at,95,530,.55,.27,.04)
            air(at+.08,960,4600,.55,.1,.09)
        else: raise ValueError(family)
    # Very short stone-room reflections. The game provides the longer stereo tail.
    for delay,gain in [(.017,.16),(.029,-.13),(.046,.09)]:
        d = int(RATE*delay)
        a[d:] += gain*a[:-d]
    a = np.tanh(a*1.25)
    a = a[:np.flatnonzero(abs(a)>.00045)[-1]+1]
    peak = np.max(abs(a))
    rms = np.sqrt(np.mean(a[:int(RATE*.25)]**2))
    return a * min(.72/peak, .115/rms)

def main():
    parts, index, offset = [],{},0
    for line in SCORE.strip().splitlines():
        family, hz, key, *args = line.split()
        count, gap = map(int,args or [1,0])
        assert key not in index
        data = sound(key,family,int(hz),count,gap/1000)
        index[key] = [offset,len(data)]
        parts.extend([data,np.zeros(2400)])
        offset += len(data)+2400
    audio = subprocess.run(['ffmpeg','-v','error','-f','f32le','-ar',str(RATE),'-ac','1','-i','-',
        '-c:a','libopus','-b:a','96k','-application','audio','-f','ogg','-'],
        input=np.concatenate(parts).astype('<f4').tobytes(),stdout=subprocess.PIPE,check=True).stdout
    value = dict(index=index,rate=RATE,opus=base64.b64encode(audio).decode())
    out = Path(__file__).resolve().parents[1]/'assets'/'combat.js'
    out.write_text('window.EMBER_COMBAT = '+json.dumps(value,separators=(',',':'))+';\n')
    print(len(index),'cues,',round(offset/RATE,2),'seconds,',out.stat().st_size,'bytes')

if __name__ == '__main__':
    main()
