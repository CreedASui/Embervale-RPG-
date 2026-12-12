'use strict';
// The look ladder. Every painted look of a weapon, shield or off-hand piece, sorted by eye into five
// tiers of finery, so that early gear looks ordinary and only a legendary looks legendary:
//   1 plain and honest (worn iron, wood, a leather wrap), 2 well made (clean steel, brass, dyed cloth),
//   3 ornate (engraving, a gem, coloured metal), 4 exotic and powerful (crystal, obsidian, bone and
//   gold, lit runes), 5 legendary (a silhouette and a living material of its own).
// LOOK_TIERS[type][tier - 1] lists the looks; each is the name of a painting in assets/icons.
// Every shield look has a painted back beside it (<look>_back), shown when its bearer faces left.
const LOOK_TIERS = {
  sword: [
    ['sword', 'sword6', 'sword17', 'sword18', 'sword19', 'sword20'],
    ['sword5', 'sword9', 'sword21', 'sword22', 'sword23', 'sword24'],
    ['sword2', 'sword7', 'sword8', 'sword10', 'sword11', 'sword12'],
    ['sword3', 'sword13', 'sword14', 'sword15', 'sword16'],
    ['sword4', 'sword25', 'sword26', 'sword27'],
  ],
  dagger: [
    ['dagger', 'dagger14', 'dagger16', 'dagger17', 'dagger18', 'dagger19'],
    ['dagger5', 'dagger9', 'dagger11', 'dagger20', 'dagger21', 'dagger22', 'dagger23'],
    ['dagger2', 'dagger6', 'dagger7', 'dagger8', 'dagger10'],
    ['dagger3', 'dagger12', 'dagger13', 'dagger15', 'dagger24', 'dagger25'],
    ['dagger4', 'dagger26', 'dagger27', 'dagger28', 'dagger29', 'dagger30'],
  ],
  axe: [
    ['axe', 'axe6', 'axe14', 'axe15', 'axe16', 'axe17'],
    ['axe5', 'axe9', 'axe18', 'axe19', 'axe20', 'axe21'],
    ['axe2', 'axe7', 'axe10', 'axe11', 'axe13'],
    ['axe3', 'axe8', 'axe12', 'axe22', 'axe23', 'axe24'],
    ['axe4', 'axe25', 'axe26', 'axe27', 'axe28'],
  ],
  mace: [
    ['mace', 'mace6', 'mace10', 'mace13', 'mace14', 'mace15', 'mace16'],
    ['mace5', 'mace7', 'mace9', 'mace17', 'mace18', 'mace19', 'mace20'],
    ['mace2', 'mace11', 'mace12', 'mace21', 'mace22', 'mace23'],
    ['mace3', 'mace8', 'mace24', 'mace25', 'mace26'],
    ['mace4', 'mace27', 'mace28', 'mace29', 'mace30'],
  ],
  staff: [
    ['staff16', 'staff17', 'staff18', 'staff19', 'staff20', 'staff21'],
    ['staff22', 'staff23', 'staff24', 'staff25', 'staff30', 'staff31', 'staff32', 'staff33', 'staff34', 'staff35', 'staff36', 'staff37', 'staff38'],
    ['staff', 'staff5', 'staff2', 'staff6', 'staff7', 'staff8', 'staff9', 'staff13'],
    ['staff3', 'staff10', 'staff11', 'staff12', 'staff14', 'staff15'],
    ['staff4', 'staff26', 'staff27', 'staff28', 'staff29'],
  ],
  bow: [
    ['bow', 'bow5', 'bow12', 'bow13', 'bow14', 'bow15'],
    ['bow9', 'bow16', 'bow17', 'bow18', 'bow19', 'bow20'],
    ['bow2', 'bow6', 'bow7', 'bow10', 'bow21', 'bow22'],
    ['bow3', 'bow8', 'bow11', 'bow23', 'bow24', 'bow25'],
    ['bow4', 'bow26', 'bow27', 'bow28'],
  ],
  greatsword: [
    ['greatsword1', 'greatsword2', 'greatsword12', 'greatsword13', 'greatsword14'],
    ['greatsword4', 'greatsword15', 'greatsword16', 'greatsword17', 'greatsword18'],
    ['greatsword5', 'greatsword10', 'greatsword11', 'greatsword19', 'greatsword20'],
    ['greatsword3', 'greatsword6', 'greatsword7', 'greatsword9', 'greatsword21', 'greatsword22'],
    ['greatsword8', 'greatsword23', 'greatsword24', 'greatsword25', 'greatsword26'],
  ],
  greatmace: [
    ['greatmace1', 'greatmace5', 'greatmace12', 'greatmace13', 'greatmace14'],
    ['greatmace2', 'greatmace6', 'greatmace9', 'greatmace15', 'greatmace16', 'greatmace17'],
    ['greatmace3', 'greatmace4', 'greatmace10', 'greatmace18', 'greatmace19'],
    ['greatmace7', 'greatmace11', 'greatmace20', 'greatmace21', 'greatmace22'],
    ['greatmace8', 'greatmace23', 'greatmace24', 'greatmace25'],
  ],
  shield: [
    ['shield', 'shield5', 'shield6', 'shield7', 'shield8'],
    ['shield9', 'shield10', 'shield11', 'shield12', 'shield13'],
    ['shield2', 'shield14', 'shield15', 'shield16', 'shield17', 'shield18'],
    ['shield3', 'shield19', 'shield20', 'shield21', 'shield22'],
    ['shield4', 'shield23', 'shield24', 'shield25', 'shield26'],
  ],
  orb: [
    ['orb9', 'orb10', 'orb11', 'orb12', 'orb13', 'orb14'],
    ['orb15', 'orb16', 'orb17', 'orb18', 'orb19'],
    ['orb', 'orb2', 'orb5', 'orb7', 'orb20', 'orb21'],
    ['orb3', 'orb6', 'orb8', 'orb22', 'orb23', 'orb24'],
    ['orb4', 'orb25', 'orb26', 'orb27', 'orb28', 'orb29'],
  ],
};

// The painting each named legendary carries: one of the fifth tier, made for it or matching its element.
const UNIQUE_LOOKS = {
  mountainfall: 'greatmace23', tempestanvil: 'greatmace24', lastoath: 'greatsword26', crownfall: 'greatsword23', redwinter: 'greatsword24',
  dawnchoir: 'staff26', emberspire: 'staff4', rootmother: 'staff27', gravebloom: 'staff28', stormwake: 'staff29',
  skysplitter: 'bow26', wintersbreath: 'bow27', longwatch: 'bow28', emberfang: 'sword4', duskrazor: 'sword25',
  ninthstar: 'sword26', unbroken: 'mace27', morninglight: 'mace4', gravebell: 'mace28', thunderhead: 'mace29',
  knucklebone: 'mace30', reaversgrin: 'axe26', galecleaver: 'axe25', hollowmoon: 'dagger26', patientneedle: 'dagger27',
  unspoken: 'dagger28', starlessnight: 'dagger29', thornkiss: 'dagger30', sleepingking: 'shield23', sunwall: 'shield4',
  tideturner: 'shield24', eyeninth: 'orb25', kindghosts: 'orb26', firstliar: 'orb27', greenheart: 'orb28',
};
// A few named legendaries come in a second painting for one of the classes that find them (each find of a
// legendary is the same piece for its class): of the same element, and one the name fits as well.
const UNIQUE_CLASS_LOOKS = {
  lastoath: { paladin: 'greatsword8' }, // the winged blade of the old oaths, for a Dawnknight
  reaversgrin: { shaman: 'axe4' }, // a burning double grin, for a Stormcaller
  tideturner: { paladin: 'shield25' }, // the moon that turns the tide, for a Dawnknight
};
// The second painting a named legendary takes for a class, or null for its own (UNIQUE_LOOKS).
function uniqueLook(id, cls) { return (UNIQUE_CLASS_LOOKS[id] && UNIQUE_CLASS_LOOKS[id][cls]) || null; }

// Where the hand holds each look added with the ladder and where it points: grip and tip as fractions
// of the image, as in WEAPON_GRIP (js/render/hero.js), which takes these in. All lie handle bottom-left,
// head top-right; a bow adds a 1 (mirror it so the wood faces forward). Measured from the alpha mask.
const LOOK_GRIPS = {
  sword17: [0.235, 0.774, 0.992, 0.01], sword18: [0.23, 0.779, 0.992, 0.01], sword19: [0.209, 0.824, 0.982, 0.018], sword20: [0.227, 0.776, 0.99, 0.009],
  sword21: [0.193, 0.812, 0.991, 0.009], sword22: [0.252, 0.819, 0.99, 0.015], sword23: [0.19, 0.808, 0.99, 0.009], sword24: [0.218, 0.806, 0.992, 0.008],
  sword25: [0.171, 0.855, 0.977, 0.015], sword26: [0.152, 0.846, 0.988, 0.012], sword27: [0.183, 0.84, 0.99, 0.009],
  dagger16: [0.209, 0.758, 0.87, -0.075], dagger17: [0.238, 0.762, 0.992, 0.01], dagger18: [0.222, 0.769, 0.93, -0.042], dagger19: [0.249, 0.782, 0.946, -0.028],
  dagger20: [0.244, 0.756, 0.993, 0.01], dagger21: [0.238, 0.762, 0.993, 0.01], dagger22: [0.244, 0.756, 0.993, 0.01], dagger23: [0.216, 0.751, 0.864, -0.082],
  dagger24: [0.235, 0.773, 0.992, 0.01], dagger25: [0.268, 0.774, 0.891, 0.072], dagger26: [0.238, 0.766, 0.991, 0.03], dagger27: [0.15, 0.832, 0.99, 0.007],
  dagger28: [0.254, 0.727, 0.99, 0.007], dagger29: [0.221, 0.778, 0.992, 0.008], dagger30: [0.201, 0.78, 0.992, 0.008],
  axe14: [0.222, 0.738, 0.702, 0.013], axe15: [0.24, 0.735, 0.781, -0.004], axe16: [0.214, 0.736, 0.687, 0.01], axe17: [0.215, 0.738, 0.698, 0.021],
  axe18: [0.215, 0.727, 0.745, -0.02], axe19: [0.218, 0.731, 0.767, -0.008], axe20: [0.217, 0.72, 0.726, -0.045], axe21: [0.232, 0.755, 0.8, 0.09],
  axe22: [0.223, 0.738, 0.791, -0.006], axe23: [0.216, 0.734, 0.792, -0.044], axe24: [0.205, 0.754, 0.707, 0.042], axe25: [0.226, 0.753, 0.855, 0.032],
  axe26: [0.209, 0.733, 0.808, -0.05], axe27: [0.221, 0.758, 0.805, 0.049], axe28: [0.219, 0.743, 0.784, -0.005],
  mace13: [0.246, 0.739, 0.929, -0.013], mace14: [0.237, 0.764, 0.859, 0.096], mace15: [0.253, 0.749, 0.952, 0.028], mace16: [0.231, 0.759, 0.855, 0.049],
  mace17: [0.208, 0.77, 0.797, 0.07], mace18: [0.245, 0.753, 0.957, 0.008], mace19: [0.247, 0.749, 0.936, 0.02], mace20: [0.245, 0.745, 0.932, 0.003],
  mace21: [0.248, 0.759, 0.996, 0.011], mace22: [0.242, 0.76, 0.951, 0.046], mace23: [0.244, 0.761, 1.001, 0.016], mace24: [0.236, 0.763, 0.929, 0.034],
  mace25: [0.243, 0.755, 0.918, 0.02], mace26: [0.241, 0.764, 0.909, 0.058], mace27: [0.213, 0.784, 0.813, 0.124], mace28: [0.255, 0.755, 0.991, 0.007],
  mace29: [0.233, 0.756, 0.891, 0.005], mace30: [0.235, 0.761, 0.924, 0.023],
  staff16: [0.307, 0.689, 0.975, 0.007], staff17: [0.314, 0.703, 0.987, 0.049], staff18: [0.294, 0.692, 0.932, 0.015], staff19: [0.311, 0.691, 0.99, 0.014],
  staff20: [0.311, 0.699, 0.975, 0.033], staff21: [0.3, 0.694, 0.971, 0.006], staff22: [0.307, 0.696, 0.983, 0.022], staff23: [0.307, 0.696, 0.982, 0.022],
  staff24: [0.306, 0.698, 0.981, 0.028], staff25: [0.308, 0.695, 0.977, 0.024], staff26: [0.297, 0.699, 0.958, 0.022], staff27: [0.294, 0.701, 0.948, 0.048],
  staff28: [0.301, 0.704, 0.967, 0.053], staff29: [0.291, 0.699, 0.939, 0.021], staff30: [0.292, 0.703, 0.941, 0.036], staff31: [0.293, 0.698, 0.947, 0.021],
  staff32: [0.289, 0.69, 0.919, -0.005], staff33: [0.291, 0.706, 0.933, 0.04], staff34: [0.3, 0.694, 0.957, 0.011], staff35: [0.281, 0.686, 0.902, -0.01],
  staff36: [0.298, 0.697, 0.948, 0.019], staff37: [0.307, 0.698, 0.984, 0.016], staff38: [0.315, 0.697, 1.011, 0.015],
  bow12: [0.377, 0.409, 0.861, -0.082, 1], bow13: [0.409, 0.442, 0.884, -0.045, 1], bow14: [0.399, 0.419, 0.881, -0.07, 1], bow15: [0.388, 0.42, 0.871, -0.071, 1],
  bow16: [0.403, 0.426, 0.889, -0.063, 1], bow17: [0.39, 0.423, 0.876, -0.069, 1], bow18: [0.416, 0.437, 0.903, -0.054, 1], bow19: [0.444, 0.456, 0.923, -0.033, 1],
  bow20: [0.473, 0.476, 0.958, -0.013, 1], bow21: [0.413, 0.445, 0.902, -0.048, 1], bow22: [0.409, 0.446, 0.898, -0.047, 1], bow23: [0.338, 0.402, 0.828, -0.091, 1],
  bow24: [0.356, 0.422, 0.836, -0.07, 1], bow25: [0.327, 0.385, 0.812, -0.106, 1], bow26: [0.363, 0.429, 0.851, -0.064, 1], bow27: [0.422, 0.448, 0.912, -0.044, 1],
  bow28: [0.462, 0.452, 0.937, -0.029, 1],
  greatsword12: [0.153, 0.844, 0.99, 0.009], greatsword13: [0.188, 0.827, 0.99, 0.009], greatsword14: [0.182, 0.819, 0.99, 0.009], greatsword15: [0.165, 0.835, 0.99, 0.009],
  greatsword16: [0.161, 0.84, 0.992, 0.01], greatsword17: [0.147, 0.853, 0.992, 0.01], greatsword18: [0.205, 0.81, 0.983, 0.018], greatsword19: [0.173, 0.82, 0.992, 0.008],
  greatsword20: [0.183, 0.82, 0.993, 0.01], greatsword21: [0.16, 0.84, 0.993, 0.01], greatsword22: [0.241, 0.774, 0.991, 0.008], greatsword23: [0.18, 0.827, 0.982, 0.009],
  greatsword24: [0.17, 0.825, 0.99, 0.009], greatsword25: [0.162, 0.833, 0.971, 0.02], greatsword26: [0.173, 0.761, 0.989, 0.007],
  greatmace12: [0.275, 0.714, 0.87, 0.092], greatmace13: [0.279, 0.711, 0.882, 0.081], greatmace14: [0.297, 0.7, 0.938, 0.042], greatmace15: [0.274, 0.715, 0.872, 0.085],
  greatmace16: [0.305, 0.69, 0.975, 0.001], greatmace17: [0.291, 0.7, 0.914, 0.039], greatmace18: [0.26, 0.73, 0.799, 0.129], greatmace19: [0.274, 0.719, 0.865, 0.091],
  greatmace20: [0.258, 0.728, 0.825, 0.112], greatmace21: [0.256, 0.73, 0.809, 0.114], greatmace22: [0.268, 0.709, 0.865, 0.042], greatmace23: [0.263, 0.724, 0.838, 0.095],
  greatmace24: [0.261, 0.731, 0.84, 0.11], greatmace25: [0.275, 0.709, 0.893, 0.058],
};

// What a look is made of, for the pieces whose name says so: a rare "Emberforged" blade or a drop of
// Ignaroth's takes a fiery look where its tier has one. A look may be listed under several themes.
const LOOK_THEMES = {
  fire: ['sword14', 'axe8', 'axe12', 'mace23', 'mace24', 'staff9', 'bow23', 'greatsword3', 'greatsword9', 'greatmace19', 'greatmace21', 'shield19'],
  frost: ['sword13', 'axe11', 'axe23', 'dagger25', 'staff10', 'bow8', 'bow22', 'greatsword6', 'shield20', 'orb6', 'orb7'],
  sea: ['dagger13', 'axe22', 'mace22', 'staff8', 'greatmace22', 'shield15'],
  nature: ['sword7', 'sword11', 'dagger6', 'dagger10', 'dagger15', 'mace12', 'staff5', 'staff12', 'staff13', 'staff14', 'bow6', 'bow10', 'bow21', 'bow25',
    'greatsword20', 'greatsword22', 'greatmace18', 'shield16', 'orb5', 'orb8'],
  shadow: ['sword8', 'sword15', 'dagger7', 'dagger12', 'dagger24', 'mace8', 'staff6', 'greatsword7', 'greatsword21', 'greatmace7', 'greatmace20', 'shield17', 'orb22'],
  arcane: ['sword2', 'sword10', 'sword3', 'dagger2', 'dagger3', 'axe3', 'mace2', 'mace21', 'mace3', 'staff', 'staff2', 'staff3', 'bow2', 'bow3',
    'greatsword19', 'greatmace3', 'shield3', 'shield22', 'orb', 'orb2', 'orb3', 'orb20'],
  moon: ['dagger25', 'staff7', 'staff30', 'shield14', 'orb20', 'orb24'],
  sun: ['sword16', 'dagger8', 'axe2', 'mace11', 'staff11', 'bow11', 'greatsword5', 'greatmace4', 'greatmace11', 'shield2', 'shield18', 'orb21'],
  bone: ['dagger5', 'dagger11', 'dagger14', 'dagger19', 'axe10', 'axe13', 'axe24', 'mace26', 'staff6', 'staff15', 'staff33', 'bow7', 'bow9', 'bow24',
    'greatsword10', 'greatsword11', 'greatmace10', 'shield21', 'orb23'],
  storm: ['mace25', 'shield22'],
};
// The words in a name that call for a theme, each with the themes to try in turn.
const NAME_THEMES = [
  ['Emberforged', ['fire']], ["Ignaroth's", ['fire']],
  ['Frostbitten', ['frost']], ['Tidebound', ['sea', 'frost']], ["Brinescale's", ['sea', 'frost']], ["Bramm's", ['sea', 'frost']],
  ['Thornwoven', ['nature']], ["Hydrax's", ['nature', 'sea']],
  ['Duskwoven', ['shadow', 'arcane']], ["Malgrath's", ['shadow', 'bone']], ["Morvane's", ['shadow', 'bone']], ["Vhalor's", ['shadow', 'arcane']], ["Voidmaw's", ['shadow', 'arcane']], ['Riftworn', ['arcane', 'shadow']],
  ['Gravewarden', ['bone', 'shadow']], ['Ancestral', ['bone']], ["Gnawbone's", ['bone']], ["Tyrannox's", ['bone', 'nature']],
  ['Moonlit', ['moon', 'arcane']], ['Sunblessed', ['sun']], ["Zephyra's", ['storm', 'frost']], ["Rimefang's", ['frost']],
  // what a crafter made it of
  ['Embersteel', ['fire']], ['Fire Opal', ['fire']], ['Rimesilver', ['frost']], ['Frostpelt', ['frost']], ['Frostwool', ['frost']], ['Sapphire', ['frost', 'sea']], ['Aquamarine', ['sea', 'frost']],
  ['Obsidium', ['shadow']], ['Shadowscale', ['shadow']], ['Shadowsilk', ['shadow']], ['Bloodstone', ['shadow', 'fire']], ['Duskiron', ['shadow']], ['Duskweave', ['shadow', 'arcane']],
  ['Starmetal', ['arcane', 'moon']], ['Starweave', ['arcane', 'moon']], ['Starstone', ['arcane', 'moon']], ['Celestial', ['moon', 'arcane']], ['Amethyst', ['arcane']],
  ['Jade', ['nature']], ['Fenstalker', ['nature']], ['Wyrmhide', ['bone', 'nature']],
];
// The plain look a recruit's first weapon has, where the type's first painting is no longer the plainest.
const RECRUIT_LOOKS = { staff: 'staff16' };

// The living material of each fifth-tier look, which colours its light in the hand.
const LOOK_ELEMENT = {
  sword4: 'flame', sword25: 'shadow', sword26: 'frost', sword27: 'storm',
  dagger4: 'flame', dagger26: 'shadow', dagger27: 'frost', dagger28: 'shadow', dagger29: 'frost', dagger30: 'life',
  axe4: 'flame', axe25: 'storm', axe26: 'flame', axe27: 'frost', axe28: 'shadow',
  mace4: 'dawn', mace27: 'life', mace28: 'shadow', mace29: 'storm', mace30: 'frost',
  staff4: 'flame', staff26: 'dawn', staff27: 'life', staff28: 'shadow', staff29: 'storm',
  bow4: 'flame', bow26: 'storm', bow27: 'frost', bow28: 'life',
  greatsword8: 'dawn', greatsword23: 'shadow', greatsword24: 'frost', greatsword25: 'storm', greatsword26: 'dawn',
  greatmace8: 'dawn', greatmace23: 'flame', greatmace24: 'storm', greatmace25: 'storm',
  shield4: 'dawn', shield23: 'life', shield24: 'frost', shield25: 'frost', shield26: 'storm',
  orb4: 'flame', orb25: 'frost', orb26: 'life', orb27: 'shadow', orb28: 'life', orb29: 'frost',
};
const ELEMENT_LIGHT = { flame: '#ff8a2a', frost: '#8fd4ff', storm: '#a8b8ff', shadow: '#a45cff', life: '#6fe07a', dawn: '#ffd86a' };
// The light an off-hand piece gives of its own: colour and strength. A book, a stone or a bunch of herbs
// gives none; a candle or a lantern a little; a fifth-tier piece shines in its element.
const ORB_LIGHT = {
  orb10: ['#ffc870', 0.4], orb12: ['#ffb860', 0.35], orb: ['#6aa0ff', 0.4], orb15: ['#ffc870', 0.4],
  orb2: ['#b070ff', 0.5], orb5: ['#60e090', 0.3], orb7: ['#60c8ff', 0.5], orb20: ['#80a8ff', 0.3], orb21: ['#ffd070', 0.35],
  orb3: ['#c070ff', 0.6], orb6: ['#60b0ff', 0.6], orb8: ['#e8c050', 0.4], orb22: ['#a060ff', 0.55], orb23: ['#50d0c0', 0.45], orb24: ['#e8f0ff', 0.6],
  orb4: ['#ff8a2a', 0.7], orb25: ['#7ab8ff', 0.7], orb26: ['#70f0d8', 0.7], orb27: ['#a45cff', 0.7], orb28: ['#6fe07a', 0.7], orb29: ['#9ab8ff', 0.7],
};
const ORB_DARK = ['#000000', 0];
function orbLight(key) { return ORB_LIGHT[key] || ORB_DARK; }

// What a shield or an off-hand piece is called, by what its painting shows: the word in its name is
// one of the item table's own (OFFHAND_NAMES), so a tome is named a tome and a lantern a lantern.
// 'Focus' and 'Aegis' are the words for the pieces that are none of the plain kinds.
const LOOK_WORDS = {
  shield: {
    'Buckler': ['shield5', 'shield7'],
    'Round Shield': ['shield', 'shield9', 'shield12', 'shield15', 'shield18', 'shield24'],
    'Kite Shield': ['shield8', 'shield10', 'shield11', 'shield2', 'shield14', 'shield16', 'shield3'],
    'Tower Shield': ['shield6', 'shield13', 'shield22', 'shield25'],
    'Aegis': ['shield17', 'shield19', 'shield20', 'shield21', 'shield4', 'shield23', 'shield26'],
  },
  orb: {
    'Orb': ['orb', 'orb2', 'orb3', 'orb4', 'orb25'],
    'Tome': ['orb9', 'orb14', 'orb16', 'orb5', 'orb20', 'orb29'],
    'Crystal': ['orb11', 'orb6', 'orb22'],
    'Lantern': ['orb10', 'orb12', 'orb15', 'orb7', 'orb24', 'orb26'],
    'Focus': ['orb13', 'orb17', 'orb18', 'orb19', 'orb21', 'orb8', 'orb23', 'orb27', 'orb28'],
  },
};
const LOOK_WORD = {};
for (const t in LOOK_WORDS) for (const w in LOOK_WORDS[t]) for (const k of LOOK_WORDS[t][w]) LOOK_WORD[k] = w;
const LOOK_WORD_RE = /\b(Buckler|Round Shield|Kite Shield|Tower Shield|Aegis|Orb|Tome|Crystal|Lantern|Focus|Relic)\b/;
// The word for a new piece's name (null for weapons and named legendaries). A focus 'of Focus' is a relic.
function lookWord(it) {
  if (it.uq || !LOOK_WORDS[it.sub]) return null;
  const w = LOOK_WORD[ladderLook(it, true)];
  return w === 'Focus' && / of Focus$/.test(it.name || '') ? 'Relic' : w || null;
}

// ---- which look an item wears
// Each look's place on the ladder, and the looks an item may draw from: per type and tier, all of them
// and those of each theme. The fifth tier's named looks are kept for their legendaries.
const LOOK_AT = {}, LOOK_POOLS = {};
for (const type in LOOK_TIERS) {
  const named = Object.values(UNIQUE_LOOKS).concat(...Object.values(UNIQUE_CLASS_LOOKS).map(Object.values));
  LOOK_POOLS[type] = LOOK_TIERS[type].map((looks, i) => {
    for (const k of looks) LOOK_AT[k] = i + 1;
    const spare = looks.filter((k) => !named.includes(k));
    const pool = { all: i === 4 && spare.length ? spare : looks };
    for (const th in LOOK_THEMES) { const m = pool.all.filter((k) => LOOK_THEMES[th].includes(k)); if (m.length) pool[th] = m; }
    return pool;
  });
}
// The tier of a look (0 for a painting that is not on the ladder), and the element of a fifth-tier one.
function lookTierOf(key) { return LOOK_AT[key] || 0; }
function lookElement(key) { return LOOK_ELEMENT[key] || null; }
// An item's own number, the same on every load: from its name (its uid when it has none), its level and
// the tint it was made with, so that two pieces of one name need not look alike.
function lookSeed(it) {
  // (a shield's or off-hand piece's kind word is left out: it is chosen after the look, see lookWord)
  const s = LOOK_WORDS[it.sub] ? String(it.name || it.uid || '').replace(LOOK_WORD_RE, '') : String(it.name || it.uid || ''), c = String(it.color || '');
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  for (let i = 0; i < c.length; i++) h = (h * 31 + c.charCodeAt(i)) | 0;
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) + Math.imul(it.ilvl || 1, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 13), 0x297a2d39);
  return (h ^ (h >>> 16)) >>> 0;
}
// The look of a weapon, shield or off-hand piece: a named legendary's own painting, otherwise one of its
// tier (lookTier), by the item's own number so that it never changes, and of the theme its name calls
// for when the tier has such a look. Null for anything the ladder does not cover.
const _lookMemo = new WeakMap();
function ladderLook(it, fresh) {
  if (it.slot !== 'weapon' && it.slot !== 'offhand') return null;
  const pools = LOOK_POOLS[it.sub];
  if (!pools) return null;
  if (it.uq && UNIQUE_LOOKS[it.uq]) return UNIQUE_LOOKS[it.uq];
  const m = fresh ? null : _lookMemo.get(it);
  if (m && m.n === it.name && m.l === it.ilvl && m.q === it.q) return m.k;
  const pool = pools[lookTier(it) - 1], name = String(it.name || '');
  let from = pool.all;
  for (let i = 0; i < NAME_THEMES.length && from === pool.all; i++) {
    if (name.indexOf(NAME_THEMES[i][0]) < 0) continue;
    for (const th of NAME_THEMES[i][1]) if (pool[th]) { from = pool[th]; break; }
  }
  const seed = lookSeed(it);
  let k = from[seed % from.length];
  // a piece named before its look was chosen (an old save, a set name): the kind its name says, where the tier has one
  // (fresh: a piece being made, whose name is about to follow its look)
  const word = !fresh && LOOK_WORDS[it.sub] && LOOK_WORD_RE.exec(name);
  const said = word && (word[1] === 'Relic' ? 'Focus' : word[1]);
  if (said && LOOK_WORD[k] !== said) {
    let fit = from.filter((x) => LOOK_WORD[x] === said);
    if (!fit.length) fit = pool.all.filter((x) => LOOK_WORD[x] === said);
    if (fit.length) k = fit[seed % fit.length];
  }
  if (fresh) return k;
  _lookMemo.set(it, { n: it.name, l: it.ilvl, q: it.q, k });
  return k;
}
