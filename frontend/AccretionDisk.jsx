import React, {useEffect, useRef} from 'react';

// Sample the existing artwork along the disk and around the lensed arc.
// The shadow and the dark sky keep their original texture coordinates.
const vertex = `
attribute vec2 point;
varying vec2 uv;
void main() {
  uv = vec2(point.x * .5 + .5, .5 - point.y * .5);
  gl_Position = vec4(point, 0., 1.);
}`;
const fragment = `
precision highp float;
uniform sampler2D artwork;
uniform float time;
varying vec2 uv;
void main() {
  vec3 base = texture2D(artwork, uv).rgb;
  vec2 p = uv * vec2(1600., 900.) - vec2(1150., 704.);
  vec2 along = normalize(vec2(1., -.24));
  vec2 across = vec2(-along.y, along.x);
  float x = dot(p, along), y = dot(p, across);
  float lane = y - 35.;
  float disk = exp(-lane * lane / 1450.);
  float radius = length(p);
  float arc = exp(-pow(abs(radius - 157.) / 38., 2.));
  float light = dot(base, vec3(.3,.55,.15));
  float gas = smoothstep(.045,.36,light);
  float angle = atan(p.y, p.x);
  float stream = sin(x * .038 + sin(lane * .24) - time * 2.3);
  float ripple = sin(angle * 13. + radius * .17 - time * 1.7);
  vec2 tangent = vec2(-p.y,p.x) / max(1.,radius);
  vec2 offset = gas * (disk * along * stream * 7. + arc * tangent * ripple * 4.);
  vec3 color = texture2D(artwork, uv + offset / vec2(1600.,900.)).rgb;
  color *= 1. + gas * (.19 * disk * stream + .1 * arc * ripple);
  gl_FragColor = vec4(color,1.);
}`;

export default function AccretionDisk() {
  const ref = useRef(null);
  useEffect(() => {
    const canvas = ref.current;
    const gl = canvas.getContext('webgl', {alpha:false, antialias:false});
    if (!gl) return;
    const program = gl.createProgram();
    const shaders = [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]].map(([type,source])=>{
      const shader = gl.createShader(type);
      gl.shaderSource(shader,source);
      gl.compileShader(shader);
      gl.attachShader(program,shader);
      return shader;
    });
    gl.linkProgram(program);
    shaders.forEach(shader=>gl.deleteShader(shader));
    if (!gl.getProgramParameter(program,gl.LINK_STATUS)) { gl.deleteProgram(program); return; }
    gl.useProgram(program);
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
    const point = gl.getAttribLocation(program,'point');
    gl.enableVertexAttribArray(point);
    gl.vertexAttribPointer(point,2,gl.FLOAT,false,0,0);
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D,texture);
    for (const param of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D,param,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    const clock = gl.getUniformLocation(program,'time');
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    let frame, ready = false, last = -Infinity;
    function draw(time) {
      if (time-last >= 32 || reduced.matches) {
        gl.uniform1f(clock,reduced.matches ? 0 : time/1000);
        gl.drawArrays(gl.TRIANGLES,0,3);
        last=time;
      }
      if (!reduced.matches && !document.hidden) frame=requestAnimationFrame(draw);
    }
    function resume() {
      cancelAnimationFrame(frame);
      if (ready && !document.hidden) { last=-Infinity; draw(performance.now()); }
    }
    const img = new Image();
    img.onload = () => {
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,gl.RGB,gl.UNSIGNED_BYTE,img);
      gl.viewport(0,0,canvas.width,canvas.height);
      ready=true;
      resume();
      canvas.style.opacity='1';
    };
    img.src='/space.jpg';
    reduced.addEventListener('change',resume);
    document.addEventListener('visibilitychange',resume);
    return () => {
      img.onload=null;
      cancelAnimationFrame(frame);
      reduced.removeEventListener('change',resume);
      document.removeEventListener('visibilitychange',resume);
      gl.deleteBuffer(buffer); gl.deleteTexture(texture); gl.deleteProgram(program);
    };
  },[]);
  return <canvas ref={ref} className="disk-surface" width="1440" height="810"/>;
}
