/** Hero right-column scene - unDraw's "Online Learning" illustration
 * (free for commercial use, no attribution required: undraw.co), recolored
 * to the locked brand palette (navy/orange, no gradients/duotone - see
 * CLAUDE.md). Replaces the earlier hand-built open-book/graduation-cap SVG.
 * Asset lives at public/illustrations/hero-online-learning.svg. */
export function HeroGraphic() {
    return (
        // eslint-disable-next-line @next/next/no-img-element -- static SVG,
        // Next/Image's optimizer doesn't apply to vector assets like this.
        <img
            src="/illustrations/hero-online-learning.svg"
            alt="Student attending a live online class on a laptop"
            className="w-full h-full max-w-none object-contain"
        />
    );
}
