// Eye-space reflection / refraction and glass inclusions. The mineral strokes
// are stored in lathe coordinates so a stroke turns and stretches with the skin.
export const vertex=`
attribute float warmth;
varying float heat;
varying vec3 norm,pos,local;
void main(){
    heat=warmth;
    local=position;
    norm=normalMatrix*normal;
    vec4 eye=modelViewMatrix*vec4(position,1.);
    pos=eye.xyz;
    gl_Position=projectionMatrix*eye;
}`;
export const fragment=`
varying float heat;
varying vec3 norm,pos,local;
uniform sampler2D room;
uniform vec2 screenSize,crop;
uniform float height,seed,pattern,flow,spin;
uniform float accent;
uniform vec4 brush[16];
uniform vec3 pigment[16];
uniform int count;
float hash(vec2 p){
    vec3 p3=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
    p3+=dot(p3,p3.yzx+33.33);
    return fract((p3.x+p3.y)*p3.z);
}
float spark(vec2 uv,float scale){
    vec2 p=uv*scale;float h=hash(floor(p)+seed*10.);
    vec2 q=fract(p)-.5;
    return smoothstep(.83,1.,h)*exp(-dot(q,q)*120.);
}
float strand(float d,float sharp){return exp(-abs(d)*sharp);}
void main(){
    vec3 n=normalize(norm)*(gl_FrontFacing?1.:-1.);
    vec3 v=vec3(0.,0.,1.);
    vec2 uv=gl_FragCoord.xy/screenSize;
    vec3 ray=refract(-v,n,1./1.5);
    vec3 r=reflect(-v,n);
    float facing=clamp(n.z,0.,1.);
    float edge=pow(1.-facing,2.2);
    float a=atan(local.x,local.z);
    float t=accent>.5?.4:.5-local.y/height;
    vec2 p=vec2(a,t);
    float time=flow+seed*6.28;
    float phase=a+sin(9.*t+time)*.8;
    float k=10.*t+2.5*sin(phase*2.+t*4.+time)+1.5*sin(10.*t-3.*phase+seed);
    if(pattern>.5)k=31.*t+phase*2.+sin(a+time);
    if(pattern>1.5)k=19.*t+sin(a*4.+time+11.*t)*2.+sin(15.*t+a*3.);
    if(pattern>2.5)k=17.*t+sin(7.*a+4.*t+time)*3.+cos(14.*a+3.*t+time);
    float swirl=k+.34*sin(2.7*k+t*7.+time)+.18*sin(19.*t+a*6.);
    vec2 uvRay=(uv-.5+ray.xy*.39+vec2(sin(swirl),cos(swirl))*.008)*crop+.5;
    vec3 thru=texture2D(room,uvRay).rgb;
    thru.r=texture2D(room,uvRay+ray.xy*.026).r;
    thru.b=texture2D(room,uvRay-ray.xy*.028).b;
    vec3 env=texture2D(room,r.xy*vec2(.49,.44)+.5).rgb;
    vec3 sea=vec3(.025,.33,.57),iris=vec3(.44,.07,.63);
    vec3 dye=mix(sea,iris,.5+.5*sin(k*.57+t*3.+seed));
    float power=0.;
    for(int i=0;i<16;i++){
        if(i>=count)break;
        vec4 b=brush[i];
        float delta=t-b.x+.056*sin(phase*2.+b.y+time)+.022*sin(k);
        float around=.69+.31*cos(a-b.y);
        float coat=exp(-delta*delta*19.)*around;
        vec3 ink=pigment[i];
        dye=mix(dye,ink,coat*.94);
        power=max(power,coat);
    }
    float cloud=.34+.26*sin(swirl)+.14*sin(swirl*2.+1.)+.08*cos(swirl*5.);
    vec3 base=thru*(.94-.37*power)+env*(.15+.65*edge);
    base+=dye*(.09+.74*cloud)+vec3(.012,.014,.035);
    float filament=strand(sin(swirl),18.)+strand(sin(swirl+1.2),47.)*.53;
    base+=dye*filament*.63;
    base+=vec3(1.,.57,.16)*strand(sin(swirl*.5+.12),67.)*(.5+.45*sin(k+t*14.));
    vec2 inner=(pos.xy+.25*n.xy*height)/height;
    inner.y*=1.7;
    inner=mat2(.89,.456,-.456,.89)*inner;
    float d=length(inner);
    float band=sin(atan(inner.y,inner.x)*2.+sqrt(d)*24.+spin+time);
    float spiral=exp(-d*6.)*(.58+.4*band);
    if(accent<.5 && pattern<.5){
        base+=mix(vec3(1.,.35,.08),vec3(.19,.28,1.),smoothstep(.04,.2,d))*spiral*1.35;
        base+=vec3(1.,.82,.4)*exp(-d*31.)*2.;
    }
    vec2 stars=vec2(cos(a)*.45+sin(a)*.58+t*.34,t+.06*sin(k)+.23*cos(a))+seed;
    base+=(spark(stars,56.)+spark(stars,22.))*vec3(1.9,1.26,.65);
    float hot=smoothstep(.32,1.,heat);
    vec3 furnace=mix(vec3(.84,.036,.004),vec3(1.28,.46,.024),clamp(heat*.76+.47*cloud,0.,1.));
    base=mix(base,base*.46+furnace*(.44+.53*facing+.32*filament),hot*(.86-.32*power));
    base+=vec3(.28,.76,.94)*edge*(.52+.46*sin(7.*a+2.*t));
    base+=vec3(1.,.62,.28)*pow(1.-facing,6.);
    // Softboxes, side lights and caustic crescents on the curved outer layer.
    float panel=smoothstep(.88,.96,r.y+.02)*smoothstep(-.6,.2,-r.z);
    float strip=strand(r.x+.84,39.)*smoothstep(-.4,.45,r.y+.32)*smoothstep(-.86,.1,r.z);
    float glint=pow(max(dot(r,normalize(vec3(-.69,.62,.37))),0.),68.);
    float cold=strand(r.x-.93,51.)*smoothstep(-.5,.12,r.y+.14);
    float gold=pow(max(dot(r,normalize(vec3(.69,-.55,-.58))),0.),16.);
    base+=vec3(.72,.91,1.)*(.26*panel+.62*strip+1.32*glint);
    base+=vec3(.38,.78,1.)*cold+vec3(1.,.54,.19)*gold*.92;
    base+=vec3(.55,.76,.91)*strand(facing-.24,39.)*.55;
    gl_FragColor=vec4(pow(max(base,vec3(0.)),vec3(.94)),1.);
}`;
