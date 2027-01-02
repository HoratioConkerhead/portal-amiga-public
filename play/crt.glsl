// 1084S glass model from the showcase renderer, adapted to PUAE's PAL frame.
#ifdef GL_ES
precision highp float;
#endif
#if defined(VERTEX)
attribute vec4 VertexCoord;
attribute vec2 TexCoord;
uniform mat4 MVPMatrix;
varying vec2 uv;
void main() {
  gl_Position = MVPMatrix * VertexCoord;
  uv = TexCoord;
}
#elif defined(FRAGMENT)
varying vec2 uv;
uniform sampler2D Texture;
uniform vec2 InputSize;
uniform vec2 TextureSize;
uniform vec2 OutputSize;
// Saturation delta, cooler white, signed mask strength (negative = grille), flat glass.
uniform vec4 Picture;
// Number of drawing-buffer pixels per mask stripe. Only the pattern scales.
uniform float Pitch;

// Keep the phosphors fixed on the glass while the scanlines follow the
// curved Amiga raster underneath.
vec3 phosphors(vec3 rgb, float mask) {
  float amount = abs(mask);
  if (amount == 0.) return rgb;
  float pitch = max(1.,Pitch);
  float column = floor(gl_FragCoord.x / pitch);
  // Grille: continuous vertical RGB strips. Each channel gets one bright
  // subpixel and two dim ones per triad, with no change to the mean.
  vec3 pattern = 1.5 * step(2.,mod(column + vec3(2.,1.,0.),3.)) - .5;
  if (mask > 0.) {
    // 1084S: stagger the ends of adjacent groups by half a slot.
    // Spread the light from each break over the three rows above it.
    float row = floor((OutputSize.y - gl_FragCoord.y) / pitch);
    float gap = step(3.,mod(row + 2.*floor(column/3.),4.));
    pattern = mix(.28 + .62*pattern, vec3(-.84), gap);
  }
  // Use only the available headroom. Clipping the bright side of a
  // balanced pattern would turn the strength slider into a dimmer.
  // Keep some colour in the neighbouring phosphors even at full strength.
  amount *= .94 - .32*amount;
  return rgb + pattern * min(rgb,1.-rgb) * amount;
}

void main() {
  vec2 scale = InputSize / TextureSize;
  vec2 xy = uv / scale - .5;
  float r = dot(xy, xy);
  bool curve = Picture.w < .5;
  vec2 screen = curve ? xy * (1. + vec2(.10,.25)*r) * .955 : xy;
  vec2 pos = clamp(screen + .5, .001, .999) * InputSize;
  // Retain the sharpness of PUAE's doubled pixels when uploading native lores.
  if (InputSize.x < 500.) {
    float x = pos.x + .5;
    pos.x = floor(x) - .5 + clamp(fract(x)*2. - .5, 0., 1.);
  }
  vec3 rgb = texture2D(Texture, pos / TextureSize).rgb;
  // Match the actual PAL rows on flat and curved glass. Fade out the beam
  // gaps when the output cannot resolve individual lines without aliasing.
  float lines = smoothstep(1.8,2.9,OutputSize.y/InputSize.y);
  float beam = (1.11-.14*r)*(1.-.108*lines*cos(6.2831853*pos.y));
  float edge = curve ? clamp((.504 - max(abs(screen.x),abs(screen.y))) * 170., 0., 1.) : 1.;
  rgb = vec3(3.,5.,7.)/255. + rgb * edge * beam;
  float grey = dot(rgb,vec3(.213,.715,.072));
  rgb = clamp(rgb + (rgb-grey)*Picture.x,0.,1.);
  rgb = min(rgb * (1. + vec3(-.16,-.07,.08)*Picture.y),1.);
  gl_FragColor = vec4(phosphors(rgb,Picture.z),1.);
}
#endif
