import * as T from 'three';
export function paintSky(scene){
  scene.background=new T.Color('#a9dbe0');scene.fog=new T.FogExp2('#d7e7d6',.007);
  const sky=new T.Mesh(new T.SphereGeometry(170,40,24),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,fog:false,
    vertexShader:'varying vec3 worldDir; void main(){ worldDir=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader:`
varying vec3 worldDir;
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.545);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
float fbm(vec2 p){return noise(p)*.55+noise(p*2.1+7.)*.27+noise(p*4.3)*.13+noise(p*8.7)*.05;}
void main(){vec3 d=normalize(worldDir);float y=d.y;
vec3 c=mix(vec3(.95,.88,.70),vec3(.29,.65,.74),smoothstep(-.08,.62,y));
float a=atan(d.x,-d.z);vec2 cloudUv=vec2(a*2.6,y*5.6);
float puff=fbm(cloudUv*3.+vec2(2.4,1.));
float cloud=smoothstep(.47,.72,puff)*smoothstep(.02,.18,y)*(1.-smoothstep(.55,.95,y));
c=mix(c,vec3(.99,.955,.83),cloud*.8);
vec3 sun=normalize(vec3(-.49,.36,-1.));float s=max(0.,dot(d,sun));c+=vec3(.20,.13,.06)*pow(s,43.);c=mix(c,vec3(1.,.94,.73),smoothstep(.9986,.9994,s));
float ridge=-.07+fbm(vec2(a*6.,21.))*.24;
c=mix(c,vec3(.63,.76,.72),(1.-smoothstep(ridge-.01,ridge+.004,y))*.7);
float fore=-.14+fbm(vec2(a*8.,93.))*.23;
c=mix(c,vec3(.52,.67,.64),(1.-smoothstep(fore-.008,fore+.003,y))*.65);
gl_FragColor=vec4(c,1.);}
`
  }));sky.renderOrder=-10;sky.frustumCulled=false;scene.add(sky);
}
