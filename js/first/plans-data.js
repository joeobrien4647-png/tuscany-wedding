// The villas' floor plans, redrawn for this site from the plans La Conca publishes (the link in `source`).
// Layout only: none of La Conca's drawings are copied here; their room photos are listed in plans-photos.js. Sizes are plan units, not metres.
// A room's id is La Conca's own label where it has one (11A, 12D), so a guest's room can be named the same way.
// Words here are plain placeholders until Joe writes his own.
//
// Each floor: size [w, h]; shell (the thick outside wall, between two outlines); solids (thick inside walls,
// [x, y, w, h]); walls (thin inside walls, already split around doorways); gaps (openings in the outside wall,
// [x, y, w, h, kind]); doors (hinge, the open leaf's tip, the far side of the doorway); extras (things drawn that
// are not in a room); rooms. A room's items are [kind, x, y, w, h, ...] and are drawn by js/first/plans.js.
// One number is never used as a size here: the tests keep the share's amount out of every file in js/first but core.js.
(function (root) {
  'use strict';
  const box = (w, h, wall) => ({ outer: [[0, 0], [w, 0], [w, h], [0, h]], inner: [[wall, wall], [w - wall, wall], [w - wall, h - wall], [wall, h - wall]] });
  const BATH = 'Bath, basin, loo and bidet', SHOWER = 'Shower, basin, loo and bidet';

  const vallorsaia = {
    name: 'Villa Vallorsaia',
    source: 'https://laconca.it/en/vallorsaia-guest/#floorplan',
    order: ['9', '10', '11', '12', '13', '29', 'hobby'],
    units: {
      '9': {
        title: 'Apartment 9',
        floors: [{
          size: [152, 493], shell: box(152, 493, 9),
          walls: [[91, 99, 101, 99], [127, 99, 143, 99], [91, 99, 91, 135], [9, 135, 91, 135]],
          gaps: [[52, 0, 28, 9, 'window'], [53, 484, 42, 9, 'door']],
          doors: [{ hinge: [127, 99], open: [127, 73], end: [101, 99] }, { hinge: [53, 486], open: [53, 465], end: [74, 486] }, { hinge: [95, 486], open: [95, 465], end: [74, 486] }],
          rooms: [
            { id: '9-bath', name: 'Bathroom', tag: 'Bath', kind: 'bathroom', photo: false, has: BATH,
              shape: [[9, 9], [143, 9], [143, 99], [91, 99], [91, 135], [9, 135]], label: [75, 60],
              items: [['wc', 11, 31, 22, 17, 'l'], ['bidet', 11, 62, 25, 14], ['basin', 118, 23, 24, 31], ['bath', 13, 100, 76, 33]] },
            { id: '9', name: 'Studio 9', tag: '9', kind: 'bedroom', photo: false, beds: [['single', 2]],
              shape: [[91, 99], [143, 99], [143, 484], [9, 484], [9, 135], [91, 135]], label: [118, 250],
              items: [['stairs', 9, 137, 88, 42, 'x'], ['box', 9, 182, 30, 25], ['bed', 11, 221, 96, 41, 'left', false], ['bed', 11, 265, 96, 42, 'left', false],
                ['rail', 11, 334, 86, 0], ['fridge', 11, 358, 28, 27], ['counter', 11, 392, 30, 92], ['sink', 13, 413, 26, 27], ['hob', 13, 460, 26, 22],
                ['table', 93, 382, 49, 55], ['box', 99, 464, 43, 19]] }
          ]
        }]
      },
      '10': {
        title: 'Apartment 10',
        floors: [{
          size: [171, 526], shell: { outer: [[0, 0], [171, 0], [171, 526], [0, 526]], inner: [[11, 9], [161, 9], [161, 515], [11, 515]] },
          walls: [[123, 45, 161, 45], [123, 45, 123, 67], [123, 97, 123, 108], [11, 108, 123, 108], [11, 332, 116, 332], [152, 332, 161, 332]],
          gaps: [[71, 515, 35, 11, 'window'], [161, 201, 10, 57, 'door']],
          doors: [{ hinge: [123, 97], open: [93, 97], end: [123, 67] }, { hinge: [152, 332], open: [152, 368], end: [116, 332] },
            { hinge: [164, 201], open: [136, 201], end: [164, 229] }, { hinge: [164, 258], open: [136, 258], end: [164, 230] }],
          rooms: [
            { id: '10-bath', name: 'Bathroom', tag: 'Bath', kind: 'bathroom', photo: true, has: SHOWER,
              shape: [[11, 9], [161, 9], [161, 45], [123, 45], [123, 108], [11, 108]], label: [78, 50],
              items: [['wc', 14, 19, 23, 18, 'l'], ['bidet', 14, 43, 25, 18], ['basin', 14, 70, 27, 31], ['shower', 123, 12, 38, 33]] },
            { id: '10-kitchen', name: 'Kitchen and living room', tag: 'Kitchen', kind: 'living', photo: false, has: 'Table, kitchen, sofa and a wood stove',
              shape: [[123, 45], [161, 45], [161, 332], [11, 332], [11, 108], [123, 108]], label: [100, 268],
              items: [['counter', 12, 111, 111, 29], ['hob', 14, 114, 26, 23], ['sink', 70, 115, 26, 21], ['table', 14, 177, 82, 38], ['stove', 14, 242, 31, 29], ['sofa', 16, 302, 76, 26]] },
            { id: '10', name: 'Bedroom 10', tag: '10', kind: 'bedroom', photo: true, beds: [['double', 1]],
              shape: [[11, 332], [161, 332], [161, 515], [11, 515]], label: [62, 370],
              items: [['bed', 14, 396, 96, 69, 'left', true], ['box', 133, 401, 28, 57]] }
          ]
        }]
      },
      '11': {
        title: 'Apartment 11',
        floors: [{
          size: [342, 535],
          shell: {
            outer: [[0, 0], [342, 0], [342, 283], [189, 283], [189, 535], [0, 535]],
            inner: [[8, 8], [334, 8], [334, 275], [181, 275], [181, 527], [8, 527]]
          },
          walls: [
            [184.5, 8, 184.5, 205], [184.5, 237, 184.5, 275],
            [125, 179, 135, 179], [170, 179, 184.5, 179],
            [125, 179, 125, 227], [125, 257, 125, 355],
            [8, 221, 125, 221], [8, 355, 125, 355]
          ],
          gaps: [
            [247, 0, 38, 8, 'window'], [0, 122, 8, 32, 'window'], [0, 250, 8, 35, 'window'], [0, 452, 8, 36, 'window'],
            [26, 527, 61, 8, 'door']
          ],
          doors: [
            { hinge: [170, 179], open: [170, 144], end: [135, 179] },
            { hinge: [184.5, 205], open: [216.5, 205], end: [184.5, 237] },
            { hinge: [125, 227], open: [95, 227], end: [125, 257] },
            { hinge: [26, 529], open: [26, 499], end: [56, 529] },
            { hinge: [87, 529], open: [87, 499], end: [57, 529] }
          ],
          rooms: [
            { id: '11A', name: 'Bedroom 11A', tag: '11A', kind: 'bedroom', photo: true, beds: [['double', 1], ['single', 1]],
              shape: [[8, 8], [184.5, 8], [184.5, 179], [125, 179], [125, 221], [8, 221]], label: [100, 148],
              items: [['box', 10, 44, 45, 65], ['bed', 77, 42, 105, 68, 'right', true], ['bed', 13, 178, 104, 39, 'right', false]] },
            { id: '11', name: 'Bedroom 11', tag: '11', kind: 'bedroom', photo: false, beds: [['single', 2]],
              shape: [[184.5, 8], [334, 8], [334, 275], [184.5, 275]], label: [268, 208],
              items: [['bed', 192, 61, 104, 41, 'left', false], ['bed', 192, 131, 104, 42, 'left', false], ['box', 258, 235, 72, 38]] },
            { id: '11-bath', name: 'Bathroom', tag: 'Bath', kind: 'bathroom', photo: true, has: SHOWER,
              shape: [[8, 221], [125, 221], [125, 355], [8, 355]], label: [66, 288],
              items: [['basin', 26, 224, 35, 22], ['wc', 16, 331, 19, 22], ['bidet', 43, 330, 19, 23], ['shower', 74, 315, 46, 37]] },
            { id: '11-kitchen', name: 'Kitchen and living room', tag: 'Kitchen', kind: 'living', photo: true, has: 'Table, kitchen and a wood stove',
              shape: [[125, 179], [184.5, 179], [184.5, 275], [181, 275], [181, 527], [8, 527], [8, 355], [125, 355]], label: [146, 400],
              items: [['table', 53, 358, 55, 96], ['stove', 146, 433, 33, 29], ['counter', 88, 507, 91, 20], ['sink', 118, 510, 22, 14], ['hob', 157, 509, 20, 16]] }
          ]
        }]
      },
      '12': {
        title: 'Apartment 12',
        floors: [{
          name: 'Downstairs',
          size: [363, 455], shell: { outer: [[0, 0], [363, 0], [363, 455], [0, 455]], inner: [[10, 11], [354, 11], [354, 444], [10, 444]] },
          solids: [[128, 379, 83, 10], [274, 379, 80, 10]],
          walls: [[127, 11, 127, 178], [10, 178, 90, 178], [121, 178, 203, 178], [231, 178, 354, 178],
            [89, 178, 89, 186], [89, 214, 89, 288], [89, 313, 89, 315], [10, 247, 89, 247],
            [10, 315, 94, 315], [121, 315, 128, 315], [128, 178, 128, 183], [128, 206, 128, 444]],
          gaps: [[0, 131, 10, 24, 'window'], [237, 0, 23, 11, 'window'], [51, 444, 27, 11, 'window']],
          doors: [{ hinge: [121, 178], open: [121, 147], end: [90, 178] }, { hinge: [203, 178], open: [203, 151], end: [231, 178] },
            { hinge: [89, 186], open: [61, 186], end: [89, 214] }, { hinge: [89, 288], open: [61, 288], end: [89, 313] },
            { hinge: [121, 315], open: [121, 342], end: [94, 315] },
            { hinge: [211, 384], open: [211, 353], end: [242, 384] }, { hinge: [274, 384], open: [274, 353], end: [243, 384] }],
          extras: [['stairs', 305, 180, 49, 27, 'x'], ['table', 137, 403, 70, 35]],
          rooms: [
            { id: '12B', name: 'Bedroom 12B', tag: '12B', kind: 'bedroom', photo: false, beds: [['double', 1]],
              shape: [[10, 11], [127, 11], [127, 178], [10, 178]], label: [70, 142],
              items: [['bed', 43, 64, 78, 54, 'right', true], ['box', 16, 155, 33, 17]] },
            { id: '12A', name: 'Bedroom 12A', tag: '12A', kind: 'bedroom', photo: true, beds: [['single', 4]],
              shape: [[127, 11], [354, 11], [354, 178], [127, 178]], label: [243, 88],
              items: [['bed', 133, 47, 77, 34, 'left', false], ['bed', 133, 98, 77, 34, 'left', false], ['bed', 276, 46, 77, 33, 'right', false], ['bed', 276, 98, 77, 34, 'right', false], ['box', 143, 157, 35, 15]] },
            { id: '12-bath-1', name: 'Shower room', tag: 'Bath', kind: 'bathroom', photo: false, has: SHOWER,
              shape: [[10, 178], [89, 178], [89, 247], [10, 247]], label: [38, 208],
              items: [['basin', 21, 181, 29, 16], ['bidet', 11, 214, 19, 14], ['wc', 11, 229, 19, 16, 'l'], ['shower', 52, 216, 35, 30]] },
            { id: '12-bath-2', name: 'Shower room', tag: 'Bath', kind: 'bathroom', photo: false, has: SHOWER,
              shape: [[10, 247], [89, 247], [89, 315], [10, 315]], label: [40, 288],
              items: [['wc', 11, 250, 19, 15, 'l'], ['bidet', 11, 266, 19, 14], ['shower', 52, 250, 35, 31], ['basin', 14, 297, 27, 16]] },
            { id: '12C', name: 'Bedroom 12C', tag: '12C', kind: 'bedroom', photo: false, beds: [['single', 2]],
              shape: [[10, 315], [128, 315], [128, 444], [10, 444]], label: [28, 372],
              items: [['bed', 43, 349, 77, 33, 'right', false], ['bed', 43, 389, 77, 33, 'right', false], ['box', 18, 319, 33, 18]] },
            { id: '12-kitchen', name: 'Kitchen and living room', tag: 'Kitchen', kind: 'living', photo: true, has: 'Long table, kitchen, sofa and a fireplace',
              shape: [[128, 178], [354, 178], [354, 379], [128, 379]], label: [198, 300],
              items: [['table', 240, 182, 56, 153], ['sofa', 133, 220, 24, 41], ['stove', 132, 268, 25, 71], ['box', 132, 181, 52, 13],
                ['counter', 332, 224, 22, 132], ['fridge', 333, 225, 20, 21], ['hob', 333, 272, 20, 22], ['sink', 333, 311, 20, 24]] }
          ]
        }, {
          name: 'Upstairs',
          size: [364, 262], shell: { outer: [[0, 0], [364, 0], [364, 262], [0, 262]], inner: [[10, 9], [354, 9], [354, 253], [10, 253]] },
          walls: [[10, 179, 118, 179], [143, 179, 231, 179]],
          gaps: [[0, 112, 10, 26, 'window'], [0, 184, 10, 25, 'window']],
          doors: [{ hinge: [118, 179], open: [118, 154], end: [143, 179] }],
          extras: [['stairs', 231, 183, 123, 32, 'x']],
          rooms: [
            { id: '12D', name: 'Bedroom 12D', tag: '12D', kind: 'bedroom', photo: true, beds: [['double', 1], ['single', 2]],
              shape: [[10, 9], [354, 9], [354, 179], [10, 179]], label: [182, 96],
              items: [['bed', 12, 13, 74, 35, 'left', false], ['bed', 274, 17, 78, 33, 'right', false], ['bed', 274, 93, 78, 55, 'right', true], ['box', 10, 76, 41, 50]] }
          ]
        }]
      },
      '13': {
        title: 'Apartment 13',
        floors: [{
          name: 'Downstairs',
          size: [234, 172], shell: { outer: [[0, 0], [234, 0], [234, 172], [0, 172]], inner: [[12, 9], [223, 9], [223, 161], [12, 161]] },
          walls: [],
          gaps: [[223, 100, 11, 39, 'window'], [94, 161, 65, 11, 'door']],
          doors: [{ hinge: [94, 165], open: [94, 133], end: [126, 165] }, { hinge: [159, 165], open: [159, 133], end: [127, 165] }],
          rooms: [
            { id: '13-kitchen', name: 'Kitchen and living room', tag: 'Kitchen', kind: 'living', photo: true, has: 'Table, kitchen, sofa and a wood stove',
              shape: [[12, 9], [223, 9], [223, 161], [12, 161]], label: [120, 127],
              items: [['sofa', 18, 15, 33, 61], ['stove', 101, 11, 38, 30], ['fridge', 164, 10, 28, 25], ['counter', 192, 49, 31, 112], ['hob', 194, 51, 27, 25], ['sink', 195, 104, 26, 32],
                ['table', 82, 70, 74, 41], ['stairs', 16, 86, 49, 75, 'y']] }
          ]
        }, {
          name: 'Upstairs',
          size: [234, 254], shell: box(234, 254, 10),
          walls: [[10, 103, 18, 103], [55, 103, 189, 103], [219, 103, 224, 103], [182, 10, 182, 103]],
          gaps: [[76, 0, 37, 10, 'window'], [76, 244, 40, 10, 'window']],
          doors: [{ hinge: [18, 103], open: [18, 66], end: [55, 103] }, { hinge: [219, 103], open: [219, 73], end: [189, 103] }],
          rooms: [
            { id: '13-bath', name: 'Bathroom', tag: 'Bath', kind: 'bathroom', photo: true, has: BATH,
              shape: [[10, 10], [182, 10], [182, 103], [10, 103]], label: [92, 72],
              items: [['basin', 22, 14, 39, 19], ['bidet', 75, 16, 21, 25], ['wc', 100, 16, 23, 23, 't'], ['bath', 137, 12, 43, 84]] },
            { id: '13', name: 'Bedroom 13', tag: '13', kind: 'bedroom', photo: true, beds: [['double', 1]],
              shape: [[10, 103], [182, 103], [182, 10], [224, 10], [224, 244], [10, 244]], label: [86, 128],
              items: [['stairs', 14, 139, 47, 66, 'y'], ['bed', 108, 141, 111, 72, 'right', true]] }
          ]
        }]
      },
      '29': {
        title: 'Apartment 29',
        floors: [{
          size: [252, 426],
          shell: {
            outer: [[0, 0], [252, 0], [252, 226], [148, 226], [148, 426], [0, 426]],
            inner: [[9, 10], [241, 10], [241, 216], [138, 216], [138, 415], [9, 415]]
          },
          walls: [[142, 10, 142, 41], [142, 86, 142, 160], [142, 160, 241, 160]],
          gaps: [[99, 0, 32, 10, 'window'], [167, 0, 49, 10, 'window'], [0, 93, 9, 28, 'window'], [0, 343, 9, 28, 'window'], [0, 232, 9, 43, 'door']],
          doors: [{ hinge: [142, 41], open: [164, 41], end: [142, 63] }, { hinge: [142, 86], open: [164, 86], end: [142, 64] },
            { hinge: [4, 232], open: [26, 232], end: [4, 254] }, { hinge: [4, 275], open: [26, 275], end: [4, 253] }],
          rooms: [
            { id: '29', name: 'Studio 29', tag: '29', kind: 'bedroom', photo: true, beds: [['double', 1], ['single', 1]],
              shape: [[9, 10], [142, 10], [142, 160], [241, 160], [241, 216], [138, 216], [138, 283], [9, 283]], label: [118, 110],
              items: [['bed', 9, 35, 88, 62, 'left', true], ['bed', 9, 122, 88, 39, 'left', false], ['box', 9, 181, 86, 22], ['sofa', 109, 220, 27, 59], ['box', 9, 283, 127, 14]] },
            { id: '29-bath', name: 'Bathroom', tag: 'Bath', kind: 'bathroom', photo: true, has: SHOWER,
              shape: [[142, 10], [241, 10], [241, 160], [142, 160]], label: [182, 80],
              items: [['basin', 219, 19, 22, 30], ['bidet', 215, 64, 21, 16], ['wc', 216, 88, 22, 19, 'r'], ['shower', 205, 126, 33, 30]] },
            { id: '29-kitchen', name: 'Kitchen', tag: 'Kitchen', kind: 'living', photo: true, has: 'Table and kitchen',
              shape: [[9, 297], [138, 297], [138, 415], [9, 415]], label: [78, 400],
              items: [['fridge', 9, 300, 28, 26], ['counter', 9, 326, 28, 89], ['sink', 11, 346, 25, 25], ['hob', 10, 390, 26, 24], ['table', 60, 325, 35, 63], ['box', 117, 332, 21, 47]] }
          ]
        }]
      },
      hobby: {
        title: 'Hobby room',
        floors: [{
          size: [252, 492], shell: box(252, 492, 10),
          solids: [[10, 193, 62, 12], [190, 193, 52, 12]],
          walls: [[72, 196, 190, 196], [72, 202, 190, 202]],
          gaps: [[112, 0, 35, 10, 'window'], [27, 482, 38, 10, 'window'], [190, 482, 38, 10, 'window'], [87, 482, 90, 10, 'door']],
          doors: [{ hinge: [87, 485], open: [87, 440], end: [132, 485] }, { hinge: [177, 485], open: [177, 440], end: [132, 485] }],
          rooms: [
            { id: 'hobby', name: 'Hobby room', tag: 'Hobby', kind: 'common', photo: true, has: 'Long table and table football',
              shape: [[10, 10], [242, 10], [242, 482], [10, 482]], label: [50, 110],
              items: [['table', 93, 45, 79, 327], ['stairs', 202, 138, 40, 47, 'x'], ['foosball', 97, 395, 72, 40], ['counter', 17, 462, 58, 20]] }
          ]
        }]
      }
    }
  };

  const FIRE = 'Table, kitchen, sofa and a fireplace';
  const santarsa = {
    name: 'Villa Santarsa',
    source: 'https://laconca.it/en/santarsa-guest/#floorplan',
    order: ['3', '5', '6', '7', '8', '30', '4'],
    units: {
      '3': {
        title: 'Apartment 3',
        floors: [{
          size: [353, 372],
          shell: {
            outer: [[0, 0], [353, 0], [353, 205], [273, 205], [273, 372], [0, 372]],
            inner: [[7, 10], [343, 10], [343, 195], [263, 195], [263, 362], [7, 362]]
          },
          walls: [[272, 10, 272, 126], [272, 126, 295, 126], [323, 126, 343, 126]],
          gaps: [[185, 362, 40, 10, 'window'], [8, 362, 88, 10, 'door']],
          doors: [{ hinge: [323, 126], open: [323, 98], end: [295, 126] }, { hinge: [8, 364], open: [8, 320], end: [52, 364] }, { hinge: [96, 364], open: [96, 320], end: [52, 364] }],
          rooms: [
            { id: '3', name: 'Studio 3', tag: '3', kind: 'bedroom', photo: true, beds: [['double', 1]],
              shape: [[7, 10], [272, 10], [272, 126], [343, 126], [343, 195], [263, 195], [263, 362], [7, 362]], label: [80, 185],
              items: [['bed', 168, 22, 102, 76, 'right', true], ['rail', 165, 117, 105, 0], ['box', 8, 85, 40, 40], ['table', 135, 243, 62, 84],
                ['counter', 235, 198, 28, 164], ['sink', 238, 268, 24, 45], ['hob', 238, 340, 24, 20]] },
            { id: '3-bath', name: 'Shower room', tag: 'Bath', kind: 'bathroom', photo: false, has: SHOWER,
              shape: [[272, 10], [343, 10], [343, 126], [272, 126]], label: [293, 92],
              items: [['shower', 308, 12, 34, 32], ['basin', 274, 48, 27, 30], ['wc', 320, 50, 22, 18, 'r'], ['bidet', 320, 75, 22, 18]] }
          ]
        }]
      },
      '4': {
        title: 'Dining room and kitchen',
        floors: [{
          size: [548, 372],
          shell: {
            outer: [[77, 0], [548, 0], [548, 372], [0, 372], [0, 198], [77, 198]],
            inner: [[84, 10], [540, 10], [540, 362], [7, 362], [7, 205], [84, 205]]
          },
          solids: [[84, 198, 110, 7]],
          walls: [[187, 10, 187, 125], [84, 125, 130, 125], [160, 125, 187, 125], [194, 205, 194, 240], [194, 270, 194, 362]],
          gaps: [[237, 362, 45, 10, 'window'], [450, 362, 42, 10, 'window'], [332, 362, 77, 10, 'door'], [64, 362, 50, 10, 'door']],
          doors: [{ hinge: [160, 125], open: [160, 95], end: [130, 125] }, { hinge: [194, 240], open: [224, 240], end: [194, 270] },
            { hinge: [332, 364], open: [332, 326], end: [370, 364] }, { hinge: [409, 364], open: [409, 326], end: [371, 364] },
            { hinge: [64, 364], open: [64, 339], end: [89, 364] }, { hinge: [114, 364], open: [114, 339], end: [89, 364] }],
          rooms: [
            { id: '4-bath', name: 'Shower room', tag: 'Bath', kind: 'bathroom', photo: false, has: SHOWER,
              shape: [[84, 10], [187, 10], [187, 125], [84, 125]], label: [128, 80],
              items: [['shower', 142, 12, 40, 32], ['basin', 86, 55, 28, 33], ['wc', 157, 52, 25, 21, 'r'], ['bidet', 152, 80, 28, 20]] },
            { id: '4-dining', name: 'Dining room', tag: 'Dining', kind: 'common', photo: true, has: 'Long table, sofas and a fireplace',
              shape: [[187, 10], [540, 10], [540, 362], [194, 362], [194, 205], [84, 205], [84, 125], [187, 125]], label: [362, 270],
              items: [['stove', 297, 15, 112, 37], ['box', 424, 35, 105, 50], ['table', 227, 125, 278, 77], ['sofa', 217, 325, 77, 33], ['sofa', 435, 325, 77, 33]] },
            { id: '4-kitchen', name: 'Kitchen', tag: 'Kitchen', kind: 'common', photo: true, has: 'Cooker, sink, fridge and a table',
              shape: [[7, 205], [194, 205], [194, 362], [7, 362]], label: [112, 258],
              items: [['box', 9, 208, 28, 24], ['sink', 8, 242, 29, 40], ['fridge', 10, 288, 27, 27], ['hob', 8, 322, 31, 36], ['box', 80, 206, 110, 28], ['table', 72, 270, 80, 42], ['fridge', 147, 330, 30, 30]] }
          ]
        }]
      },
      '5': {
        title: 'Apartment 5',
        floors: [{
          size: [505, 498],
          shell: {
            outer: [[0, 0], [505, 0], [505, 498], [250, 498], [250, 360], [0, 360]],
            inner: [[8, 10], [495, 10], [495, 488], [260, 488], [260, 350], [8, 350]]
          },
          solids: [[255, 210, 97, 30], [250, 240, 10, 110]],
          walls: [[255, 10, 255, 170], [255, 198, 255, 210], [350, 10, 350, 168], [350, 195, 350, 210],
            [255, 138, 278, 138], [305, 138, 350, 138], [350, 152, 365, 152], [392, 152, 495, 152]],
          gaps: [[55, 0, 35, 10, 'window'], [310, 0, 30, 10, 'window'], [372, 0, 30, 10, 'window'], [182, 350, 48, 10, 'window'], [440, 488, 40, 10, 'window'], [250, 410, 10, 55, 'door']],
          doors: [{ hinge: [255, 198], open: [229, 198], end: [255, 170] }, { hinge: [305, 138], open: [305, 112], end: [278, 138] },
            { hinge: [350, 195], open: [324, 195], end: [350, 168] }, { hinge: [365, 152], open: [365, 125], end: [392, 152] },
            { hinge: [256, 410], open: [283, 410], end: [256, 437] }, { hinge: [256, 465], open: [283, 465], end: [256, 438] }],
          rooms: [
            { id: '5B', name: 'Bedroom 5B', tag: '5B', kind: 'bedroom', photo: true, beds: [['single', 3]],
              shape: [[8, 10], [255, 10], [255, 350], [8, 350]], label: [110, 190],
              items: [['bed', 151, 30, 95, 40, 'right', false], ['bed', 151, 88, 95, 40, 'right', false], ['bed', 152, 250, 96, 42, 'right', false], ['box', 10, 58, 38, 72], ['box', 10, 232, 40, 80]] },
            { id: '5-bath', name: 'Bathroom', tag: 'Bath', kind: 'bathroom', photo: true, has: BATH,
              shape: [[255, 10], [350, 10], [350, 138], [255, 138]], label: [322, 100],
              items: [['bath', 262, 12, 30, 63], ['wc', 315, 33, 23, 19, 'r'], ['bidet', 315, 60, 25, 18]] },
            { id: '5A', name: 'Bedroom 5A', tag: '5A', kind: 'bedroom', photo: false, beds: [['single', 2]],
              shape: [[350, 10], [495, 10], [495, 152], [350, 152]], label: [374, 62],
              items: [['bed', 398, 25, 94, 40, 'right', false], ['bed', 398, 80, 94, 42, 'right', false]] },
            { id: '5-kitchen', name: 'Kitchen and living room', tag: 'Kitchen', kind: 'living', photo: true, has: 'Table, kitchen and a sofa',
              shape: [[352, 152], [495, 152], [495, 488], [260, 488], [260, 240], [352, 240]], label: [440, 250],
              items: [['box', 262, 242, 90, 28], ['counter', 262, 275, 33, 123], ['sink', 263, 277, 31, 43], ['hob', 263, 342, 31, 20], ['table', 342, 305, 70, 102], ['sofa', 465, 310, 27, 70], ['box', 330, 460, 90, 28]] }
          ]
        }]
      },
      '6': {
        title: 'Apartment 6',
        floors: [{
          size: [510, 499], shell: box(510, 499, 10),
          walls: [[258, 10, 258, 240], [258, 287, 258, 489], [331, 10, 331, 175], [331, 215, 331, 234], [331, 277, 331, 489],
            [258, 162, 270, 162], [310, 162, 331, 162], [331, 228, 500, 228], [10, 358, 13, 358], [90, 358, 258, 358]],
          gaps: [[103, 0, 55, 10, 'window'], [268, 0, 50, 10, 'window'], [368, 0, 50, 10, 'window'], [63, 489, 55, 10, 'window'], [158, 489, 50, 10, 'window'], [383, 489, 50, 10, 'window'], [0, 397, 10, 80, 'door']],
          doors: [{ hinge: [310, 162], open: [310, 124], end: [270, 162] }, { hinge: [331, 175], open: [369, 175], end: [331, 215] }, { hinge: [331, 234], open: [372, 234], end: [331, 277] },
            { hinge: [13, 358], open: [13, 320], end: [51, 358] }, { hinge: [90, 358], open: [90, 320], end: [52, 358] },
            { hinge: [6, 397], open: [46, 397], end: [6, 437] }, { hinge: [6, 477], open: [46, 477], end: [6, 437] }],
          extras: [['stairs', 261, 365, 62, 77, 'y'], ['box', 98, 364, 85, 38]],
          rooms: [
            { id: '6-kitchen', name: 'Kitchen and living room', tag: 'Kitchen', kind: 'living', photo: true, has: 'Long table, kitchen, sofa and a fireplace',
              shape: [[10, 10], [258, 10], [258, 358], [10, 358]], label: [80, 290],
              items: [['counter', 13, 10, 43, 220], ['sink', 15, 44, 38, 38], ['hob', 15, 122, 38, 35], ['fridge', 181, 10, 29, 27], ['table', 106, 77, 60, 157], ['stove', 215, 129, 43, 93], ['box', 113, 322, 45, 35], ['sofa', 170, 322, 78, 35]] },
            { id: '6-bath', name: 'Bathroom', tag: 'Bath', kind: 'bathroom', photo: true, has: BATH,
              shape: [[258, 10], [331, 10], [331, 162], [258, 162]], label: [282, 112],
              items: [['bath', 261, 10, 25, 57], ['wc', 300, 30, 23, 17, 'r'], ['bidet', 296, 60, 27, 17], ['basin', 300, 92, 28, 38]] },
            { id: '6B', name: 'Bedroom 6B', tag: '6B', kind: 'bedroom', photo: true, beds: [['double', 1]],
              shape: [[331, 10], [500, 10], [500, 228], [331, 228]], label: [425, 175],
              items: [['bed', 338, 32, 87, 78, 'left', true], ['box', 476, 70, 24, 67]] },
            { id: '6A', name: 'Bedroom 6A', tag: '6A', kind: 'bedroom', photo: true, beds: [['single', 3]],
              shape: [[331, 228], [500, 228], [500, 489], [331, 489]], label: [392, 265],
              items: [['box', 440, 230, 60, 40], ['bed', 336, 294, 97, 46, 'left', false], ['bed', 336, 350, 97, 47, 'left', false], ['bed', 456, 390, 44, 97, 'bottom', false], ['box', 333, 427, 30, 60]] }
          ]
        }]
      },
      '7': {
        title: 'Apartment 7',
        floors: [{
          size: [590, 555], shell: box(590, 555, 10),
          solids: [[10, 75, 7, 8], [60, 75, 222, 8], [377, 305, 10, 180], [287, 473, 100, 12]],
          walls: [[242, 10, 242, 75], [282, 83, 282, 258], [282, 300, 282, 545], [392, 10, 392, 203], [392, 245, 392, 255],
            [282, 188, 300, 188], [340, 188, 392, 188], [282, 255, 300, 255], [345, 255, 580, 255]],
          gaps: [[40, 0, 35, 10, 'window'], [317, 0, 50, 10, 'window'], [434, 0, 58, 10, 'window'], [0, 125, 10, 60, 'window'], [117, 545, 60, 10, 'window'], [467, 545, 55, 10, 'window']],
          doors: [{ hinge: [17, 79], open: [17, 36], end: [60, 79] }, { hinge: [282, 300], open: [240, 300], end: [282, 258] },
            { hinge: [300, 188], open: [300, 149], end: [340, 188] }, { hinge: [392, 203], open: [432, 203], end: [392, 245] }],
          extras: [['stairs', 287, 310, 85, 163, 'y']],
          rooms: [
            { id: '7-bath-1', name: 'Shower room', tag: 'Bath', kind: 'bathroom', photo: false, has: SHOWER,
              shape: [[10, 10], [242, 10], [242, 75], [10, 75]], label: [118, 60],
              items: [['basin', 67, 13, 40, 22], ['bidet', 130, 16, 20, 25], ['wc', 164, 13, 23, 25, 't'], ['shower', 202, 13, 38, 60]] },
            { id: '7A', name: 'Bedroom 7A', tag: '7A', kind: 'bedroom', photo: true, beds: [['single', 4]],
              shape: [[10, 83], [282, 83], [282, 545], [10, 545]], label: [100, 160],
              items: [['bed', 170, 115, 107, 50, 'right', false], ['bed', 170, 185, 107, 55, 'right', false], ['bed', 172, 325, 107, 52, 'right', false], ['bed', 167, 410, 110, 55, 'right', false], ['box', 17, 233, 65, 104]] },
            { id: '7-bath-2', name: 'Bathroom', tag: 'Bath', kind: 'bathroom', photo: false, has: BATH,
              shape: [[242, 10], [392, 10], [392, 188], [282, 188], [282, 75], [242, 75]], label: [322, 62],
              items: [['bath', 247, 13, 35, 60], ['wc', 360, 37, 24, 18, 'r'], ['bidet', 354, 73, 30, 20], ['basin', 357, 118, 30, 37]] },
            { id: '7B', name: 'Bedroom 7B', tag: '7B', kind: 'bedroom', photo: true, beds: [['double', 1]],
              shape: [[392, 10], [580, 10], [580, 255], [392, 255]], label: [468, 205],
              items: [['bed', 402, 67, 108, 83, 'left', true], ['box', 540, 53, 40, 112], ['box', 517, 190, 60, 57]] },
            { id: '7-kitchen', name: 'Kitchen and living room', tag: 'Kitchen', kind: 'living', photo: true, has: FIRE,
              shape: [[387, 255], [580, 255], [580, 545], [287, 545], [287, 485], [387, 485]], label: [485, 500],
              items: [['box', 462, 260, 50, 40], ['sofa', 394, 327, 40, 130], ['table', 462, 340, 55, 112], ['stove', 550, 340, 30, 103], ['counter', 287, 508, 117, 32], ['hob', 289, 510, 28, 28], ['sink', 347, 512, 30, 26]] }
          ]
        }]
      },
      '8': {
        title: 'Apartment 8',
        floors: [{
          name: 'Downstairs',
          size: [275, 498], shell: box(275, 498, 10),
          solids: [[10, 163, 10, 7], [50, 163, 215, 7]],
          walls: [[80, 170, 80, 198], [80, 225, 80, 228], [10, 228, 22, 228], [60, 228, 210, 228], [210, 170, 210, 228]],
          gaps: [[265, 35, 10, 55, 'window'], [143, 488, 40, 10, 'window'], [40, 488, 56, 10, 'door']],
          doors: [{ hinge: [50, 167], open: [50, 137], end: [20, 167] }, { hinge: [80, 198], open: [107, 198], end: [80, 225] },
            { hinge: [40, 490], open: [40, 462], end: [68, 490] }, { hinge: [96, 490], open: [96, 462], end: [68, 490] }],
          extras: [['stairs', 212, 171, 53, 55, 'x']],
          rooms: [
            { id: '8A', name: 'Bedroom 8A', tag: '8A', kind: 'bedroom', photo: false, beds: [['single', 3]],
              shape: [[10, 10], [265, 10], [265, 163], [10, 163]], label: [38, 100],
              items: [['bed', 68, 66, 45, 97, 'bottom', false], ['bed', 126, 66, 45, 97, 'bottom', false], ['bed', 183, 66, 45, 97, 'bottom', false], ['box', 10, 13, 73, 27], ['box', 136, 13, 67, 20]] },
            { id: '8-bath-1', name: 'Shower room', tag: 'Bath', kind: 'bathroom', photo: false, has: 'Shower, basin and loo',
              shape: [[80, 170], [210, 170], [210, 228], [80, 228]], label: [118, 216],
              items: [['basin', 100, 173, 30, 18], ['shower', 137, 173, 40, 45], ['wc', 182, 183, 26, 25, 'r']] },
            { id: '8-kitchen', name: 'Kitchen and living room', tag: 'Kitchen', kind: 'living', photo: true, has: FIRE,
              shape: [[10, 228], [265, 228], [265, 488], [10, 488]], label: [140, 430],
              items: [['stove', 86, 229, 92, 22], ['box', 10, 303, 32, 70], ['table', 83, 328, 107, 55], ['sofa', 10, 390, 32, 56],
                ['counter', 226, 300, 39, 188], ['sink', 228, 383, 35, 35], ['hob', 228, 456, 35, 30], ['fridge', 116, 461, 30, 27]] }
          ]
        }, {
          name: 'Upstairs',
          size: [284, 498], shell: box(284, 498, 10),
          solids: [[10, 228, 10, 6], [57, 228, 217, 6]],
          walls: [[93, 10, 93, 166], [10, 166, 40, 166], [77, 166, 111, 166], [151, 166, 274, 166]],
          gaps: [[274, 30, 10, 50, 'window'], [37, 488, 50, 10, 'window']],
          doors: [{ hinge: [77, 166], open: [77, 129], end: [40, 166] }, { hinge: [111, 166], open: [111, 126], end: [151, 166] }, { hinge: [20, 232], open: [20, 269], end: [57, 232] }],
          extras: [['stairs', 157, 170, 117, 56, 'x']],
          rooms: [
            { id: '8-bath-2', name: 'Bathroom', tag: 'Bath', kind: 'bathroom', photo: true, has: BATH,
              shape: [[10, 10], [93, 10], [93, 166], [10, 166]], label: [64, 100],
              items: [['bath', 12, 13, 77, 37], ['wc', 12, 56, 25, 22, 'l'], ['bidet', 12, 88, 28, 20], ['basin', 12, 116, 24, 34]] },
            { id: '8B', name: 'Bedroom 8B', tag: '8B', kind: 'bedroom', photo: true, beds: [['double', 1]],
              shape: [[93, 10], [274, 10], [274, 166], [93, 166]], label: [153, 92],
              items: [['bed', 180, 63, 77, 100, 'bottom', true], ['box', 100, 50, 27, 60], ['box', 187, 13, 50, 25]] },
            { id: '8C', name: 'Bedroom 8C', tag: '8C', kind: 'bedroom', photo: true, beds: [['single', 3]],
              shape: [[10, 234], [274, 234], [274, 488], [10, 488]], label: [140, 400],
              items: [['bed', 77, 243, 50, 100, 'top', false], ['bed', 147, 243, 47, 100, 'top', false], ['bed', 209, 243, 48, 100, 'top', false], ['box', 10, 400, 34, 70], ['box', 164, 448, 60, 40]] }
          ]
        }]
      },
      '30': {
        title: 'Apartment 30',
        floors: [{
          name: 'Downstairs',
          size: [270, 647], shell: box(270, 647, 10),
          solids: [[58, 183, 202, 10], [103, 237, 10, 50], [58, 287, 202, 10], [58, 423, 35, 12], [180, 423, 80, 12]],
          walls: [],
          gaps: [[260, 105, 10, 45, 'window'], [260, 240, 10, 40, 'window'], [260, 370, 10, 45, 'window'], [260, 560, 10, 50, 'window'], [93, 637, 90, 10, 'door']],
          doors: [{ hinge: [53, 188], open: [53, 148], end: [13, 188] }, { hinge: [108, 197], open: [145, 197], end: [108, 237] },
            { hinge: [93, 639], open: [93, 594], end: [138, 639] }, { hinge: [183, 639], open: [183, 594], end: [138, 639] }],
          extras: [['stairs', 10, 343, 46, 92, 'y']],
          rooms: [
            { id: '30A', name: 'Bedroom 30A', tag: '30A', kind: 'bedroom', photo: false, beds: [['single', 2]],
              shape: [[10, 10], [260, 10], [260, 183], [10, 183]], label: [62, 55],
              items: [['bed', 100, 83, 53, 100, 'bottom', false], ['bed', 163, 83, 50, 100, 'bottom', false], ['box', 10, 70, 32, 55]] },
            { id: '30-bath-1', name: 'Shower room', tag: 'Bath', kind: 'bathroom', photo: true, has: SHOWER,
              shape: [[113, 193], [260, 193], [260, 287], [113, 287]], label: [185, 242],
              items: [['basin', 193, 198, 40, 20], ['shower', 118, 240, 45, 45], ['bidet', 190, 258, 20, 27], ['wc', 222, 260, 22, 25]] },
            { id: '30-kitchen', name: 'Kitchen and living room', tag: 'Kitchen', kind: 'living', photo: true, has: FIRE,
              shape: [[10, 297], [260, 297], [260, 637], [10, 637]], label: [130, 600],
              items: [['box', 108, 300, 60, 28], ['counter', 226, 300, 34, 123], ['hob', 228, 301, 30, 28], ['sink', 228, 360, 30, 35], ['fridge', 58, 390, 32, 32],
                ['sofa', 223, 440, 33, 73], ['table', 113, 457, 45, 103], ['stove', 10, 480, 23, 95], ['sofa', 223, 587, 33, 40]] }
          ]
        }, {
          name: 'Upstairs',
          size: [275, 647], shell: box(275, 647, 12),
          solids: [[12, 175, 45, 12], [105, 175, 158, 12], [12, 423, 51, 12], [155, 423, 108, 12]],
          walls: [[112, 187, 112, 190], [112, 230, 112, 423], [112, 283, 263, 283], [105, 429, 115, 429]],
          gaps: [[263, 115, 12, 45, 'window'], [263, 330, 12, 45, 'window'], [263, 520, 12, 50, 'window'], [0, 225, 12, 50, 'window'], [133, 635, 62, 12, 'window']],
          doors: [{ hinge: [57, 181], open: [57, 133], end: [105, 181] }, { hinge: [112, 190], open: [151, 190], end: [112, 230] },
            { hinge: [115, 429], open: [115, 389], end: [155, 429] }, { hinge: [63, 429], open: [63, 471], end: [105, 429] }],
          extras: [['stairs', 15, 280, 42, 70, 'y']],
          rooms: [
            { id: '30B', name: 'Bedroom 30B', tag: '30B', kind: 'bedroom', photo: true, beds: [['single', 3]],
              shape: [[12, 12], [263, 12], [263, 175], [12, 175]], label: [135, 148],
              items: [['bed', 23, 14, 52, 97, 'top', false], ['bed', 113, 14, 50, 97, 'top', false], ['bed', 190, 14, 50, 97, 'top', false], ['box', 185, 147, 60, 28]] },
            { id: '30-bath-2', name: 'Shower room', tag: 'Bath', kind: 'bathroom', photo: false, has: SHOWER,
              shape: [[112, 187], [263, 187], [263, 283], [112, 283]], label: [172, 228],
              items: [['basin', 193, 190, 37, 22], ['shower', 117, 238, 43, 41], ['bidet', 185, 248, 22, 30], ['wc', 215, 255, 22, 24]] },
            { id: '30-bath-3', name: 'Shower room', tag: 'Bath', kind: 'bathroom', photo: true, has: SHOWER,
              shape: [[112, 283], [263, 283], [263, 423], [112, 423]], label: [188, 362],
              items: [['shower', 117, 287, 43, 42], ['bidet', 185, 288, 25, 29], ['wc', 215, 288, 22, 27, 't'], ['basin', 195, 396, 38, 24]] },
            { id: '30C', name: 'Bedroom 30C', tag: '30C', kind: 'bedroom', photo: true, beds: [['single', 2]],
              shape: [[12, 435], [263, 435], [263, 635], [12, 635]], label: [192, 520],
              items: [['bed', 15, 480, 105, 50, 'left', false], ['bed', 15, 557, 108, 50, 'left', false], ['box', 205, 605, 52, 30]] }
          ]
        }]
      }
    }
  };

  const PLANS = { vallorsaia, santarsa };

  const api = { PLANS };
  root.sjFirst = Object.assign(root.sjFirst || {}, { plansData: api });
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
