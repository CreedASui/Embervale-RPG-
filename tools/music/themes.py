"""Songs of the Vale. Each tune has two eight-bar strains, written in scale degrees
(8 = upper tonic, 9 = upper second). Each space starts a bar. The accompaniment
follows the melody, with different settings for dance, lament, hymn and march."""
from engine import Theme

# Map, tonic, mode, pulse, setting, soloist, answering voice, plucked strings,
# two strains. The last return leaves space before the loop restarts.
BOOK = """
title 62 dorian 82 march horns strings harp 158 76 5653 4 356 543 232 1 856 987 654 5 468 765 2342 1
meadow 65 ionian 110 reel recorder fiddle lute 135 656 5342 3 4565 321 232 1 568 9876 565 3 465 3432 275 1
forest 64 dorian 76 air flute oboe harp 153 2 351 67 865 432 32 1 586 54 3532 4 643 532 27 1
savanna 57 phrygian 100 march horns shenai dulcimer 115 654 32 1 435 42 232 1 558 765 434 2 641 345 32 1
dunes 62 phrygian 74 air oboe flute lute 1232 1 456 54 342 31 212 1 565 87 6564 5 454 32 312 1
beach 62 mixolydian 126 reel fiddle recorder mandolin 155 6876 532 3 456 571 232 1 887 658 765 5 468 534 3212 1
swamp 57 dorian 72 lament clarinet bassoon lute 132 1 467 5 645 31 27 1 536 75 432 3 265 432 32 1
volcanic 50 aeolian 108 march brass horns dulcimer 1151 276 345 2 666 543 242 1 587 658 7654 5 433 256 352 1
snow 67 ionian 78 air flute celesta harp 531 2 356 8 765 343 21 1 856 9 8785 6 453 212 35 1
graveyard 62 aeolian 66 lament oboe choir harp 531 7 612 3 432 31 27 1 656 8 763 5 421 32 72 1
crypt 57 phrygian 62 hymn choir bassoon lute 12 13 432 1 54 31 2 1 45 64 53 2 341 32 21 1
cave 55 dorian 64 lament bassoon flute harp 15 6 53 2 43 12 7 1 68 75 32 4 62 31 27 1
hold 55 mixolydian 88 march horns trombone lute 155 78 565 3 441 53 27 1 885 68 753 5 654 31 25 1
temple 60 dorian 70 hymn choir oboe harp 135 4 32 1 567 65 42 1 85 76 543 6 45 32 35 1
citadel 50 phrygian 96 march trombone choir dulcimer 121 55 6543 2 141 35 42 1 565 87 654 3 424 32 52 1
boss 57 aeolian 138 march strings brass dulcimer 1158 765 656 5 4332 31 252 1 888 9876 5358 7 643 542 3232 1
town_abbey 65 ionian 78 hymn oboe choir harp 135 8 76 5 465 31 23 1 568 9 853 4 62 35 32 1
town_village 62 ionian 114 reel fiddle flute lute 1353 456 535 2 343 165 232 1 586 7876 535 3 468 532 3212 1
town_tents 57 mixolydian 96 reel oboe horns lute 151 347 654 5 431 23 275 1 568 765 4342 3 625 432 321 1
town_port 67 mixolydian 132 reel recorder fiddle mandolin 531 155 687 5 3456 543 272 1 8876 567 853 2 465 321 235 1
town_stilts 60 dorian 92 reel clarinet recorder lute 134 65 531 2 454 321 252 1 568 787 654 3 425 343 232 1
town_forge 55 dorian 104 march horns fiddle lute 151 353 456 5 776 543 252 1 556 875 676 5 435 323 27 1
town_lodge 62 ionian 84 air violin flute harp 351 23 468 5 653 423 32 1 858 76 535 6 431 23 52 1
town_oasis 64 phrygian 86 air flute oboe lute 1321 2 4565 3 542 31 23 1 565 68 754 5 643 212 32 1
sky 65 lydian 82 air flute strings harp 158 97 653 5 354 32 57 1 865 78 953 6 531 23 52 1
astral 57 aeolian 88 hymn choir violin harp 15 75 68 3 426 53 27 1 589 87 653 4 625 32 75 1
town_skyport 67 ionian 94 air recorder flute harp 358 65 321 2 468 53 25 1 986 78 565 3 645 31 232 1
jungle 60 dorian 112 march panflute horns dulcimer 156 531 434 6 765 423 232 1 885 656 4532 3 642 351 27 1
town_canopy 65 mixolydian 102 reel flute recorder lute 153 456 787 5 346 532 23 1 865 756 531 3 464 321 275 1
autumn 62 dorian 88 air violin oboe lute 315 6 853 4 653 21 72 1 568 76 534 3 465 31 232 1
town_lantern 65 ionian 86 air oboe violin harp 135 65 321 4 645 32 25 1 853 62 353 5 465 31 232 1
"""

def strain(bars, meter, style):
    notes, chords = [], []
    for i, bar in enumerate(bars):
        deg = list(map(int, bar))
        # Vary harmonies on the return to the same scale tone.
        choices = ['1141','2525','1316','4244','1553','6464','5355'][(deg[0]-1)%7]
        chords.append('1' if i == 7 else choices[i%4])
        lengths = {1:[8], 2:[5,3] if i%2 else [4,4], 3:[4,2,2] if i%2 else [2,2,4],
                   4:[2,2,2,2]}[len(bar)]
        if meter == 3:
            lengths = {1:[6], 2:[4,2], 3:[2,2,2] if style == 'air' or i%2 else [3,1,2],
                       4:[2,1,1,2]}[len(bar)]
        pos = i*meter
        for j,(d,length) in enumerate(zip(deg,lengths)):
            dur = length/2
            release = 0.5 if i in (3,7) and j == len(deg)-1 else 0
            if meter == 4 and pos == i*meter + 2 and (d - int(chords[-1])) % 7 not in (0, 2, 4):
                chords[-1] += "/" + "1234565"[(d-1)%7]
            notes.append((pos, dur-release, d, 0, 0, False))
            pos += dur
    return (notes, 8*meter), ' '.join(chords)

def score(row):
    name, key, mode, bpm, style, lead, reply, pluck, *bars = row.split()
    assert len(bars) == 16
    dance, march = style == 'reel', style == 'march'
    meter = 3 if style in ('reel','air') else 4
    a, ca = strain(bars[:8], meter, style)
    b, cb = strain(bars[8:], meter, style)
    grid = {'reel':'012321','air':'0.2132','march':'0.21.20.','hymn':'0..2..1.','lament':'0...2.1.'}[style]
    choir = 'oohs' if style in ('lament','hymn') else 'stringsSlow'
    parts = [
        dict(type='mel', inst=lead, on=['A1','B2','A2'], vel=85, dyn={'A1':.84,'A2':.76,'B2':1.08}),
        dict(type='mel', inst=reply, on=['B1'], vel=85),
        dict(type='arp', inst=pluck, grid={'*':grid,'I':'0..2..','C':'0.213.'}, low=48, vel=74, ring=2.4),
        dict(type='bass', inst='celliPizz' if dance else 'celliSlow', low=36,
             grid='R..F..' if dance else 'R..R..F.' if march else 'R...', vel=70, on=['A','B']),
        dict(type='pad', inst=choir, range=(49,70), n=3, vel=59, on=['I','B2','C','A2']),
        dict(type='drone', inst='violas', low=48, on=['A1','C'], vel=49, iv=[0,7])]
    if dance or march:
        parts.append(dict(type='drums', groove={'*':{'tomlo':'x..o..','tamb':'..o..o'} if dance else
                          {'tomlo':'x..o..x.','tommid':'....o..g'}}, on=['B','A2'], vel=80))
    if name in ('title','boss','citadel','volcanic','hold'):
        parts.append(dict(type='perc', inst='timpani', grid='x..o..x.', on=['B2','A2'], vel=85))
    fight = None
    if name not in ('boss','title') and not name.startswith('town_'):
        groove = {'tomlo':'x..o..','tommid':'..o..g','tamb':'o.o.o.'} if meter==3 else {
            'tomlo':'x..o..x.','tommid':'..g.x..o','tamb':'o...o.o.'}
        fight = [dict(type='drums', groove={'*':groove}, fill={'tomhi':'....goxo'}, vel=90)]
    return Theme(name,int(key),mode,int(bpm),meter,['I','A1','B1','C','B2','A2'],
                 {'I':'1 1 4 5','A':ca,'B':cb,'C':'6 4 1 5'},parts,mel={'A':a,'B':b},
                 fight=fight, beat=-7 if march else -10, fight_lu=-6, gain=-1)

THEMES = [score(row) for row in BOOK.strip().splitlines()]
BY_NAME = {t.name:t for t in THEMES}
