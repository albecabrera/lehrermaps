/** Neigt Elemente zum Mauszeiger. data-tilt gibt den groessten Winkel in Grad an. */
export function bindTilt(elements) {
  const releases = [...elements].map((element) => {
    const limit = Number(element.dataset.tilt) || 6;
    const names = ['--rx', '--ry', '--mx', '--my', '--px', '--py'];
    const move = (event) => {
      if (event.pointerType !== 'mouse') return;
      // offsetWidth statt der geneigten Box, damit die Neigung nicht auf sich selbst wirkt.
      const box = element.getBoundingClientRect();
      const x = Math.max(-1, Math.min(1, (event.clientX - box.left - box.width / 2) / (element.offsetWidth / 2)));
      const y = Math.max(-1, Math.min(1, (event.clientY - box.top - box.height / 2) / (element.offsetHeight / 2)));
      element.classList.add('is-tilting');
      const values = [`${-y * limit}deg`, `${x * limit}deg`, `${(x + 1) * 50}%`, `${(y + 1) * 50}%`, `${-x * 1.8}%`, `${-y * 1.8}%`];
      names.forEach((name, index) => element.style.setProperty(name, values[index]));
    };
    const reset = () => {
      element.classList.remove('is-tilting');
      names.forEach((name) => element.style.removeProperty(name));
    };
    element.addEventListener('pointermove', move);
    element.addEventListener('pointerleave', reset);
    return () => {
      element.removeEventListener('pointermove', move);
      element.removeEventListener('pointerleave', reset);
      reset();
    };
  });
  return () => releases.forEach((release) => release());
}
