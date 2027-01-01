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
  float row = floor(OutputSize.y-gl_FragCoord.y);
  vec3 stripe = step(2.,mod(floor(gl_FragCoord.x)+vec3(2.,1.,0.),3.));
  if (curve) {
    float edge = clamp((.504 - max(abs(screen.x),abs(screen.y))) * 170., 0., 1.);
    float lines = smoothstep(330.,650.,OutputSize.y);
    float beam = (1.11-.14*r)*(1.+.108*lines*cos(6.2831853*(screen.y*288.-.5)));
    rgb = vec3(3.,5.,7.)/255. + rgb * edge * beam * (.979 + .064*stripe.bgr);
  } else {
    rgb *= mix(.867,1.,step(1.,mod(row,3.)));
  }
  float grey = dot(rgb,vec3(.213,.715,.072));
  rgb = clamp(rgb + (rgb-grey)*Picture.x,0.,1.);
  rgb *= 1. + vec3(-.16,-.07,.08)*Picture.y;
  bool grille = Picture.z < 0.;
  float ink = grille ? .33333 : .26667;
  float gap = grille ? 0. : .147*(1.-step(1.,mod(row,4.)));
  rgb *= 1. - abs(Picture.z)*(ink*(1.-stripe) + gap);
  gl_FragColor = vec4(rgb,1.);
}
#endif
