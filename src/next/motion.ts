/** True when the visitor has asked their device for less movement. Things then appear without turning or easing in. */
export const calm = () =>
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
