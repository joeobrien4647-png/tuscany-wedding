// The villas' floor plans, redrawn for this site from the plans La Conca publishes (the link in `source`).
// Layout only: none of La Conca's drawings or photos are copied here. One apartment so far (the first slice).
// Sizes are plan units, not metres. Words here are plain placeholders until Joe writes his own.
(function (root) {
  'use strict';
  const PLANS = {
    vallorsaia: {
      name: 'Villa Vallorsaia',
      source: 'https://laconca.it/en/vallorsaia-guest/#floorplan',
      units: {
        '11': {
          title: 'Apartment 11',
          size: [342, 535],
          // The thick outside wall: everything between these two outlines.
          shell: {
            outer: [[0, 0], [342, 0], [342, 283], [189, 283], [189, 535], [0, 535]],
            inner: [[8, 8], [334, 8], [334, 275], [181, 275], [181, 527], [8, 527]]
          },
          // Thin inside walls, already split around their doorways.
          walls: [
            [184.5, 8, 184.5, 205], [184.5, 237, 184.5, 275],
            [125, 179, 135, 179], [170, 179, 184.5, 179],
            [125, 179, 125, 227], [125, 257, 125, 355],
            [8, 221, 125, 221], [8, 355, 125, 355]
          ],
          // Openings in the outside wall: [x, y, w, h, kind].
          gaps: [
            [247, 0, 38, 8, 'window'], [0, 122, 8, 32, 'window'], [0, 250, 8, 35, 'window'], [0, 452, 8, 36, 'window'],
            [26, 527, 61, 8, 'door']
          ],
          // Each door: where it hinges, where its leaf points when open, and the far side of the doorway.
          doors: [
            { hinge: [170, 179], open: [170, 144], end: [135, 179] },
            { hinge: [184.5, 205], open: [216.5, 205], end: [184.5, 237] },
            { hinge: [125, 227], open: [95, 227], end: [125, 257] },
            { hinge: [26, 529], open: [26, 499], end: [56, 529] },
            { hinge: [87, 529], open: [87, 499], end: [57, 529] }
          ],
          rooms: [
            {
              id: '11A', name: 'Bedroom 11A', tag: '11A', kind: 'bedroom', photo: true,
              shape: [[8, 8], [184.5, 8], [184.5, 179], [125, 179], [125, 221], [8, 221]],
              label: [100, 148],
              beds: [['double', 1], ['single', 1]],
              items: [['box', 10, 44, 45, 65], ['bed', 77, 42, 105, 68, 'right', true], ['bed', 13, 178, 104, 39, 'right', false]]
            },
            {
              id: '11-twin', name: 'Twin room', tag: 'Twin', kind: 'bedroom', photo: false,
              shape: [[184.5, 8], [334, 8], [334, 275], [184.5, 275]],
              label: [268, 208],
              beds: [['single', 2]],
              items: [['bed', 192, 61, 104, 41, 'left', false], ['bed', 192, 131, 104, 42, 'left', false], ['box', 258, 235, 72, 38]]
            },
            {
              id: '11-bath', name: 'Bathroom', tag: 'Bath', kind: 'bathroom', photo: true,
              shape: [[8, 221], [125, 221], [125, 355], [8, 355]],
              label: [66, 288],
              has: 'Shower, basin, loo and bidet',
              items: [['basin', 26, 224, 35, 22], ['wc', 16, 331, 19, 22], ['bidet', 43, 330, 19, 23], ['shower', 74, 315, 46, 37]]
            },
            {
              id: '11-kitchen', name: 'Kitchen and living room', tag: 'Kitchen', kind: 'living', photo: true,
              shape: [[125, 179], [184.5, 179], [184.5, 275], [181, 275], [181, 527], [8, 527], [8, 355], [125, 355]],
              label: [146, 400],
              has: 'Table, kitchen and a wood stove',
              items: [['table', 53, 358, 55, 96], ['stove', 146, 433, 33, 29], ['counter', 88, 507, 91, 20]]
            }
          ]
        }
      }
    }
  };

  const api = { PLANS };
  root.sjFirst = Object.assign(root.sjFirst || {}, { plansData: api });
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
