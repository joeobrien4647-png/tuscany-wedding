// Set sizes before the first URL so the browser can choose one file for the actual crop.
(() => {
  const originals = { 'hero-drone':1920, 'friday-pool':1200, 'saturday-night':1400, 'sunday-pool':1200, valley:1600 };
  function postcard(image, name, sizes, missing) {
    const evening = name === 'night';
    const scene = evening ? 'saturday-night' : name;
    const width = originals[scene];
    const file = n => '/images/postcards/' + scene + '-' + n + '.webp';
    const small = file(480);
    const network = navigator.connection;
    const light = network?.saveData || ['2g','slow-2g'].includes(network?.effectiveType);
    image.decoding = 'async';
    image.draggable = false;
    image.onerror = () => {
      if (image.srcset && !image.currentSrc.endsWith(small)) {
        image.removeAttribute('srcset');
        image.src = small;
      } else if (missing) missing();
      else image.hidden = true;
    };
    if (!light) {
      const widths = width > 1440 ? [480,960,1440] : [480,960];
      const sources = widths.map(n => file(n) + ' ' + n + 'w');
      const large = evening ? '/images/trailer/night.webp' : '/images/venue/' + scene + '.jpg';
      sources.push(large + ' ' + width + 'w');
      image.sizes = sizes;
      image.srcset = sources.join(', ');
    }
    image.src = small;
    return image;
  }
  window.sjFirst.postcard = postcard;
})();
