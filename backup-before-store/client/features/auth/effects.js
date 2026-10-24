// Landing page motion: scroll parallax on the hero, reveal-on-scroll for sections and a slight tilt on the feature photos.
// Everything here is decoration, so it does nothing outside a browser or when the reader asks for reduced motion.

let stopCurrent = () => {};

function startLandingEffects(root) {
  stopCurrent();
  if (typeof window === "undefined" || !root.querySelector) return;
  const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  const cleanups = [];

  const reveals = root.querySelectorAll(".rv");
  if (reducedMotion || !("IntersectionObserver" in window))
    reveals.forEach((element) => element.classList.add("in"));
  else {
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries)
          if (entry.isIntersecting) {
            entry.target.classList.add("in");
            observer.unobserve(entry.target);
          }
      },
      { threshold: 0.15 },
    );
    reveals.forEach((element) => observer.observe(element));
    cleanups.push(() => observer.disconnect());
  }
  if (!reducedMotion) addMotion(root, cleanups);

  stopCurrent = () => {
    cleanups.forEach((cleanup) => cleanup());
    stopCurrent = () => {};
  };
}

function addMotion(root, cleanups) {
  const hero = root.querySelector(".ld-hero");
  let frame = 0;
  const onScroll = () => {
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      const offset = Math.min(window.scrollY, hero.offsetHeight);
      hero.style.setProperty("--scroll", offset + "px");
      hero.style.setProperty("--fade", String(Math.max(0, 1 - offset / 700)));
    });
  };
  window.addEventListener("scroll", onScroll, { passive: true });
  cleanups.push(() => {
    window.removeEventListener("scroll", onScroll);
    cancelAnimationFrame(frame);
  });

  const onPointerMove = (event) => {
    const card = event.target.closest?.(".ld-feature");
    if (!card) return;
    const bounds = card.getBoundingClientRect();
    card.style.setProperty("--rx", ((event.clientY - bounds.top) / bounds.height - 0.5) * -8 + "deg");
    card.style.setProperty("--ry", ((event.clientX - bounds.left) / bounds.width - 0.5) * 8 + "deg");
  };
  const onPointerOut = (event) => {
    const card = event.target.closest?.(".ld-feature");
    if (card && !card.contains(event.relatedTarget)) {
      card.style.removeProperty("--rx");
      card.style.removeProperty("--ry");
    }
  };
  root.addEventListener("pointermove", onPointerMove);
  root.addEventListener("pointerout", onPointerOut);
  cleanups.push(() => {
    root.removeEventListener("pointermove", onPointerMove);
    root.removeEventListener("pointerout", onPointerOut);
  });
}

const stopLandingEffects = () => stopCurrent();

export { startLandingEffects, stopLandingEffects };
