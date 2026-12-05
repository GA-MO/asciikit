export const RECOMMENDED = {
  method: "13-hillclimb",
  variant: "tone",
  title: "SDF scene, density ramp with the hill-climbed tone",
  why: "The model writes the scene as signed distance functions lit by a point light; Bun raymarches it on any OS. Each cell takes its character from the ramp .:-=+*# with the tone curve, glyph greys and line pass that 28 hill-climb rounds tuned against the reference, where a blind judge preferred ours. Shape-matched silhouettes stay an option. {fullSolid} ms per picture for a 3D scene on the measuring machine (lab/timings.json).",
};

export const VERDICTS: Record<string, string> = {
  "01-density": "Keep as the tone layer. Calm and cheap, but silhouettes step and thin lines turn to dots. The 70-character ramp reads as text.",
  "02-shape": "Pure matching turns shaded surfaces into letter texture. Used only on the silhouette (hybrid) it gives crisp edges and thin lines, but against the reference look plain density with a tuned tone won (13), so it stays an option.",
  "03-edge": "Crisp outlines, but the Sobel kernel makes lines two or three cells thick. Worth keeping as an optional outline style.",
  "04-dither": "At 64 columns it adds speckle instead of removing banding. Not worth it at this size.",
  "05-unicode": "More resolution, but it stops looking like ASCII. Half blocks are the clearest photo, so keep them as a photo mode.",
  "06-sdf": "The source for the skill: a model can write it from a prompt, exact and repeatable. A directional light flattens faces, as v0 found.",
  "07-mesh": "Same picture {sdfOverMesh} times faster per torus frame, with no soft shadows. Keep it as the animation path.",
  "08-vector": "Exact for letters and words, flat for 3D. Accept SVG and text as input and extrude them through the SDF path.",
  "09-photo": "Vision cuts subjects cleanly, but a photo at 64 columns is a blob in ASCII. No depth API, so relighting uses a silhouette pillow.",
  "10-colour": "Grey is the reference look. One accent hue on the highlights works. Opacity only differs from grey on a non-flat background.",
  "11-animation": "Mesh frames at {meshFps64} fps in Bun and {dom64} ms per swap in Chrome at 64×36. Pre-render, play as text.",
  "12-handtyped": "2 to 3 minutes per scene, stepped shading, drifting lines, not repeatable. A renderer is needed.",
};
