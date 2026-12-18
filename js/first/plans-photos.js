// La Conca's photos of the rooms, copied into images/first/rooms with La Conca's OK (Joe, 6 Dec 2026). Each one is
// the photo La Conca's own interactive plan shows for that room. Keyed villa/apartment/room, as plans.js asks.
(function (root) {
  'use strict';
  const DIR = 'images/first/rooms/';
  const FILES = {
    'vallorsaia/10/10-bath': 'vallorsaia-10-bath.jpg',
    'vallorsaia/10/10': 'vallorsaia-10.jpg',
    'vallorsaia/11/11A': 'vallorsaia-11a.jpg',
    'vallorsaia/11/11-bath': 'vallorsaia-11-bath.jpg',
    'vallorsaia/11/11-kitchen': 'vallorsaia-11-kitchen.jpg',
    'vallorsaia/12/12A': 'vallorsaia-12a.jpg',
    'vallorsaia/12/12-kitchen': 'vallorsaia-12-kitchen.jpg',
    'vallorsaia/12/12D': 'vallorsaia-12d.jpg',
    'vallorsaia/13/13-kitchen': 'vallorsaia-13-kitchen.jpg',
    'vallorsaia/13/13-bath': 'vallorsaia-13-bath.jpg',
    'vallorsaia/13/13': 'vallorsaia-13.jpg',
    'vallorsaia/29/29': 'vallorsaia-29.jpg',
    'vallorsaia/29/29-bath': 'vallorsaia-29-bath.jpg',
    'vallorsaia/29/29-kitchen': 'vallorsaia-29-kitchen.jpg',
    'vallorsaia/hobby/hobby': 'vallorsaia-hobby.jpg',
    'santarsa/3/3': 'santarsa-3.jpg',
    'santarsa/4/4-kitchen': 'santarsa-4-kitchen.jpg',
    'santarsa/4/4-dining': 'santarsa-4-dining.jpg',
    'santarsa/5/5B': 'santarsa-5b.jpg',
    'santarsa/5/5-bath': 'santarsa-5-bath.jpg',
    'santarsa/5/5-kitchen': 'santarsa-5-kitchen.jpg',
    'santarsa/6/6-kitchen': 'santarsa-6-kitchen.jpg',
    'santarsa/6/6-bath': 'santarsa-6-bath.jpg',
    'santarsa/6/6B': 'santarsa-6b.jpg',
    'santarsa/6/6A': 'santarsa-6a.jpg',
    'santarsa/7/7A': 'santarsa-7a.jpg',
    'santarsa/7/7B': 'santarsa-7b.jpg',
    'santarsa/7/7-kitchen': 'santarsa-7-kitchen.jpg',
    'santarsa/8/8-kitchen': 'santarsa-8-kitchen.jpg',
    'santarsa/8/8-bath-2': 'santarsa-8-bath-2.jpg',
    'santarsa/8/8C': 'santarsa-8c.jpg',
    'santarsa/8/8B': 'santarsa-8b.jpg',
    'santarsa/30/30-kitchen': 'santarsa-30-kitchen.jpg',
    'santarsa/30/30-bath-1': 'santarsa-30-bath-1.jpg',
    'santarsa/30/30-bath-3': 'santarsa-30-bath-3.jpg',
    'santarsa/30/30B': 'santarsa-30b.jpg',
    'santarsa/30/30C': 'santarsa-30c.jpg'
  };
  const plansPhotos = Object.fromEntries(Object.entries(FILES).map(([key, file]) => [key, DIR + file]));

  root.sjFirst = Object.assign(root.sjFirst || {}, { plansPhotos });
  if (typeof module !== 'undefined' && module.exports) module.exports = { plansPhotos };
})(typeof window !== 'undefined' ? window : globalThis);
