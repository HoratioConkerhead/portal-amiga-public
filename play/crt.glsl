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
void main() {
  vec2 scale = InputSize / TextureSize;
  vec2 xy = uv / scale - .5;
  float r = dot(xy, xy);
  vec2 screen = xy * (1. + vec2(.10,.25)*r) * vec2(.955,.955);
  vec3 rgb = texture2D(Texture, clamp(screen + .5, .001, .999) * scale).rgb;
  float edge = clamp((.504 - max(abs(screen.x),abs(screen.y))) * 170., 0., 1.);
  float lines = smoothstep(330.,650.,OutputSize.y);
  float beam = (1.11-.14*r)*(1.+.108*lines*cos(6.2831853*(screen.y*288.-.5)));
  vec3 mask = .979 + .064*step(2.,mod(floor(gl_FragCoord.x)+vec3(0.,1.,2.),3.));
  gl_FragColor = vec4(vec3(3.,5.,7.)/255. + rgb * edge * beam * mask, 1.);
}
#endif
