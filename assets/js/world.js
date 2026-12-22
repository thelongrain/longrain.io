/* The weather. Takes the shapes of scene.js and village.js as masks and paints
   them on the graphics card, where the mist can drift, the rain can fall at
   several depths and the river can answer: one field of ripples, as large as
   the screen, moves all of its water.
   Positions are CSS pixels, y down, unless they say "world" (the landscape's
   units) or "units" (those of the village drawing).
   LR.world(canvas) gives null where there is no WebGL 2. */
(function () {
  "use strict";
  var LR = (window.LR = window.LR || {});

  /* ---------- shaders ---------- */
  var HEAD = "#version 300 es\nprecision highp float;precision highp int;\n" +
    "uniform vec2 uView;uniform float uT;uniform sampler2D uNoise,uRip;uniform vec4 uCell;\n";
  var QUAD = HEAD + "uniform vec4 uRect;out vec2 p;void main(){vec2 c=vec2(gl_VertexID&1,gl_VertexID>>1);p=mix(uRect.xy,uRect.zw,c);gl_Position=vec4(p.x/uView.x*2.-1.,1.-p.y/uView.y*2.,0.,1.);}";
  var FRAG = HEAD + "in vec2 p;out vec4 o;\n" +
    // four clouds of noise that tile, one to a channel
    "vec4 N(vec2 q){return texture(uNoise,q);}\n" +
    // a grain finer than the eye, so that long dark fades do not break into steps
    "float grain(){return (fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5)/200.;}\n" +
    // how the water leans at a point of the screen
    "vec2 lean(vec2 q){vec2 u=q/uView+uCell.zw,e=uCell.xy;return vec2(texture(uRip,u+vec2(e.x,0.)).r-texture(uRip,u-vec2(e.x,0.)).r,texture(uRip,u+vec2(0.,e.y)).r-texture(uRip,u-vec2(0.,e.y)).r);}\n" +
    "const vec3 NIGHT=vec3(4.,14.,29.)/255.;\n";
  var WORLD = "uniform vec4 uCam;uniform float uS;vec2 W(){return uCam.xy+(p-uCam.zw)/uS;}\n" +
    "uniform vec4 uStops[10];uniform int uNs;vec3 grad(float y){vec3 c=uStops[0].rgb;for(int i=1;i<uNs;i++){vec4 a=uStops[i-1],b=uStops[i];c=mix(c,b.rgb,clamp((y-a.w)/max(b.w-a.w,.001),0.,1.));}return c;}\n" +
    // the cloud the first words are written on: dark, ragged, and part of the sky
    "uniform vec4 uCloud;uniform vec3 uCloudK;float cloud(){vec2 d=max(max(uCloud.xy-p,p-uCloud.zw),0.)/uCloudK.xy;vec4 n=N(p*vec2(.00042,.0009)+vec2(uT*.0022,0.)),m=N(p*vec2(.0011,.0021)+vec2(uT*.004,.3));return uCloudK.z*(1.-smoothstep(.1,1.25,length(d)+(n.r-.5)*1.3+(m.g-.5)*.5));}\n";

  var SRC = {
    // the sky, and the floor of the valley, which comes out of the mist with no line to it
    sky: [QUAD, FRAG + WORLD +
      "uniform float uTop;void main(){vec2 w=W();vec2 q=w*vec2(.00033,.00078)+vec2(uT*.0016,0.);float a=N(q).r,b=N(q*2.7+vec2(uT*.002,.4)).g;float f=(a-.5)*.7+(b-.5)*.3;" +
      "vec3 c=grad(w.y+f*330.);c*=1.+f*.34*smoothstep(760.,330.,w.y);c=mix(c,vec3(.098,.172,.235),cloud()*.86);o=vec4(c+grain(),1.)*smoothstep(uTop,uTop+34.,w.y);}"],
    band: [QUAD, FRAG + WORLD +
      "uniform sampler2D uMask;uniform vec4 uBox;uniform vec4 uFog;uniform vec2 uGone;uniform float uDim;uniform vec3 uLamp[3];uniform float uLampK;\n" +
      "void main(){vec2 w=W(),v=(w-uBox.xy)*uBox.zw;vec4 m=texture(uMask,v);float a=v.y<0.?0.:m.r;a*=1.-smoothstep(uGone.x,uGone.y,w.y);if(a<.003)discard;" +
      // mist is the fade of the band itself, pushed up and down by the noise
      "vec2 q=w*vec2(uFog.y,uFog.y*2.4)+vec2(uT*uFog.z,uFog.w);float f=(N(q).r-.5)*.72+(N(q*2.6+.37).g-.5)*.28;" +
      "vec3 c=grad(w.y+f*uFog.x);c=mix(c,vec3(.098,.172,.235),cloud()*uDim);" +
      "for(int i=0;i<3;i++){float d=length((w-uLamp[i].xy)*vec2(1.,1.25));c+=vec3(1.,.6,.25)*uLampK*uLamp[i].z*(.2*exp(-d/15.)+.09*exp(-d/50.));}c=mix(c,vec3(.965,.66,.31)*(.55+.45*uLampK),m.g*uLampK);" +
      "o=vec4(c+grain(),1.)*a;}"],
    mist: [QUAD, FRAG + WORLD +
      "uniform vec4 uOval;uniform vec4 uInk;void main(){vec2 w=W(),e=(w-uOval.xy)/uOval.zw;float r=1.-smoothstep(0.,1.,length(e));if(r<=0.)discard;" +
      "vec2 q=w*vec2(.00062,.0019)+vec2(uT*.0045,uOval.y*.01);float f=N(q).b*.65+N(q*2.3+vec2(uT*.003,.2)).a*.35;o=vec4(uInk.rgb,1.)*min(1.,uInk.a*r*smoothstep(.26,.74,f)*1.9);}"],
    river: [QUAD, FRAG + WORLD +
      "uniform sampler2D uMask;uniform vec4 uBox;void main(){vec2 w=W();float a=texture(uMask,(w-uBox.xy)*uBox.zw).r;if(a<.003)discard;" +
      // the flat of the valley, in perspective: x across it, z into it
      "float t=max(.012,(w.y-1900.)/430.),z=1./t;vec2 g=vec2((w.x-800.)*z,z*1000.);" +
      "float n1=N(vec2(g.x*.0011,g.y*.0016+uT*.018)).r,n2=N(vec2(g.x*.0034+uT*.004,g.y*.0052+uT*.03)).g;float n=(n1-.5)*.6+(n2-.5)*.7;" +
      "vec2 s=lean(p);float near=smoothstep(.12,.9,t);vec3 c=grad(w.y);c*=1.+n*mix(.08,.34,near);c+=vec3(.7,.83,.9)*smoothstep(.16,.4,n)*.08*near;c+=vec3(.8,.88,.92)*s.y*.8*near;" +
      "o=vec4(c+grain(),1.)*a;}"],
    matte: [QUAD, FRAG + "uniform vec4 uArch;void main(){vec2 d=p-uArch.xy;float r=max(length(d)-uArch.z,d.y-uArch.w);o=vec4(NIGHT,1.)*smoothstep(-.7,.7,r);}"],

    village: [QUAD, FRAG +
      "uniform sampler2D uArt,uMask,uShore,uGlint;uniform vec4 uMap,uCrop;uniform float uK,uDusk,uOn;uniform vec3 uShip;\n" +
      // the mask: water, lit window, and when that window is lit
      "float lit(vec4 m){float id=m.b/max(m.g,.02);float k=smoothstep(id*.86,id*.86+.05,uDusk);float w=.5+.5*sin(uT*(.7+id*3.)+id*40.);return m.g*k*(.93+.07*w);}\n" +
      "float halo(vec2 v){return textureLod(uMask,v,3.2).g*.55+textureLod(uMask,v,4.4).g*.8+textureLod(uMask,v,5.6).g*.95;}\n" +
      "void main(){vec2 u=uMap.xy+p*uMap.z;vec2 v=(u-uCrop.xy)*uCrop.zw;if(v.x<0.||v.x>1.)discard;" +
      "vec4 m=texture(uMask,v);vec3 art=texture(uArt,v).rgb,c=art;float dusk=smoothstep(.15,.9,uDusk);float sea=smoothstep(2230.,2420.,u.y);" +
      "c*=mix(1.04,.84,dusk);" +
      "if(m.r>.004){" +
        "vec2 s=lean(p);" +
        // the current: long soft marks that slide downriver, shorter and wider on the sea
        "float a=N(vec2(u.x*.0013,u.y*.0105-uT*.021)).r,b=N(vec2(u.x*.0042+uT*.004,u.y*.031-uT*.05)).g,d2=N(vec2(u.x*.0009+uT*.003,u.y*.0062+uT*.006)).b;float n=mix((a-.5)*.62+(b-.5)*.62,(d2-.5)*.85+(b-.5)*.5,sea);" +
        "vec3 w=art*vec3(.9,.985,1.05)*mix(.98,.8,dusk);w*=1.+n*.4;w+=vec3(.66,.8,.88)*smoothstep(.15,.34,n)*.12;w+=vec3(.7,.85,.94)*clamp(s.y*1.15-s.x*.3,-.07,.3);" +
        // what stands on the bank above, upside down, and its lights, drawn out towards us
        "vec2 j=vec2((a-.5)*20.+(b-.5)*16.+s.x*70.,(b-.5)*20.+s.y*90.)*uCrop.zw;vec4 up=texture(uShore,v+j);w=w*(1.-up.a)+up.rgb*mix(1.,.86,dusk)*(1.+n*.5);" +
        "w+=vec3(1.,.6,.24)*texture(uGlint,v+j*1.3).r*uDusk*max(0.,1.+n*2.2);" +
        "vec2 bs=u-uShip.xy;w+=vec3(1.,.62,.27)*uDusk*.2*exp(-abs(bs.x+j.x*.5)/9.)*exp(-max(bs.y,0.)/42.)*step(0.,bs.y)*(1.+n*3.);" +
        "c=mix(c,w,m.r);}" +
      "float e=lit(m),h=halo(v)*smoothstep(.02,.8,uDusk);c=mix(c,mix(vec3(.91,.62,.28),vec3(1.,.8,.48),e*.5),e);c+=vec3(1.,.6,.25)*h*(1.-m.g)*(.62+.38*m.r);" +
      // rain landing on roofs and ground
      "vec2 g=p/vec2(17.,13.);vec2 gi=floor(g+vec2(N(vec2(floor(g.y)*.137,.2)).r*9.,0.));vec2 gh=fract(sin(vec2(dot(gi,vec2(127.1,311.7)),dot(gi,vec2(269.5,183.3))))*43758.5);float gt=fract(uT*(.7+gh.x*.8)+gh.y);" +
      "vec2 gc=fract(g+vec2(N(vec2(floor(g.y)*.137,.2)).r*9.,0.))-(.2+.6*gh);c+=vec3(.62,.74,.8)*.16*uOn*(1.-m.r)*step(.55,gh.x)*smoothstep(.12,.0,length(gc*vec2(1.,1.3)))*(1.-smoothstep(0.,.16,gt));" +
      // the lamp of the lighthouse, sweeping the rain
      "vec2 L=(u-vec2(1091.,2376.))*vec2(1.,2.6);float r=length(L),an=atan(L.y,L.x)-uT*.62;float beam=pow(abs(cos(an*.5)),420.)+pow(abs(sin(an*.5)),420.);float air=.55+.9*N(u*.0011+vec2(uT*.006,0.)).r;" +
      "c+=vec3(1.,.8,.52)*uDusk*(beam*.3*exp(-r/420.)*smoothstep(4.,40.,r)*air+.55*exp(-length(u-vec2(1091.,2376.))/13.)+.12*exp(-length(u-vec2(1091.,2376.))/60.));" +
      // mist off the hills, and the night above and below
      "vec2 q=u*vec2(.00052,.0015)+vec2(uT*.005,0.);float f=N(q).r*.6+N(q*2.4+vec2(uT*.004,.3)).g*.4;float hi=smoothstep(960.,1150.,u.y)*(1.-smoothstep(1240.,1640.,u.y));c=mix(c,vec3(.5,.6,.66),smoothstep(.42,.78,f)*(hi*.46+.05));" +
      "c=mix(NIGHT,c,smoothstep(900.,1010.,u.y));c=mix(c,NIGHT,smoothstep(2440.,2690.,u.y));o=vec4(mix(NIGHT,c,uOn)+grain(),1.);}"],
    boat: [HEAD + "uniform vec4 uRect,uCellAt;uniform vec2 uRock;out vec2 p,u;out float vF;void main(){int k=gl_VertexID%6;vec2 c=vec2(k==1||k==2||k==4?1.:0.,k==2||k==4||k==5?1.:0.);float flip=gl_VertexID<6?1.:0.;vF=flip;vec2 q=mix(uRect.xy,uRect.zw,c);u=mix(uCellAt.xy,uCellAt.zw,c);" +
      "vec2 piv=vec2((uRect.x+uRect.z)*.5,uRect.w);vec2 d=q-piv;if(flip>.5)d.y*=-.62;else{d.y+=uRock.y;d=mat2(cos(uRock.x),sin(uRock.x),-sin(uRock.x),cos(uRock.x))*d;}p=piv+d;if(flip>.5)p.y-=uRect.w*0.+(uRect.w-uRect.y)*.11;gl_Position=vec4(p.x/uView.x*2.-1.,1.-p.y/uView.y*2.,0.,1.);}",
      FRAG + "in vec2 u;in float vF;uniform sampler2D uCard;uniform float uOn;uniform vec4 uCellAt;void main(){vec2 q=u;if(vF>.5){vec2 s=lean(p);float b=N(vec2(p.x*.006+uT*.004,p.y*.04-uT*.06)).g-.5;q.x+=(b*.22+s.x*1.2)*(uCellAt.z-uCellAt.x)*.5;q=clamp(q,uCellAt.xy,uCellAt.zw);o=textureLod(uCard,q,1.4)*.46*uOn;}else o=texture(uCard,q)*uOn;}"],
    smoke: [HEAD + "uniform vec4 uMap;uniform float uPx;out float a;void main(){int c=gl_VertexID/16,i=gl_VertexID%16;vec3 at=c==0?vec3(590.,1209.,.4):c==1?vec3(311.,1457.,.78):c==2?vec3(1318.,1199.,.36):vec3(1250.,1345.,.56);" +
      "float l=fract(uT*.075+float(i)/16.+float(c)*.13),s=sin(float(i)*12.9+float(c)*3.)*.5;vec2 q=at.xy+at.z*vec2(-90.*pow(l,1.35)+s*22.*l+sin(uT*.5+l*7.)*5.*l,-150.*l);a=.3*smoothstep(0.,.08,l)*(1.-l)*(1.-l);" +
      "vec2 p=(q-uMap.xy)/uMap.z;gl_Position=vec4(p.x/uView.x*2.-1.,1.-p.y/uView.y*2.,0.,1.);gl_PointSize=at.z*(9.+58.*l)/uMap.z*uPx;}",
      HEAD + "in float a;out vec4 o;uniform float uOn;void main(){float r=length(gl_PointCoord-.5)*2.;o=vec4(.72,.79,.83,1.)*a*uOn*(1.-smoothstep(0.,1.,r));}"],

    rain: [HEAD + "uniform vec4 uKind;uniform vec4 uMove;uniform float uSeed;out vec2 e;out float a;out float y;\n" +
      "float h(float n){return fract(sin(n*12.9898+uSeed)*43758.5453);}\n" +
      "void main(){float i=float(gl_InstanceID)+1.;float r=h(i),len=mix(uKind.x,uKind.y,h(i+.37)*h(i+.71))*uMove.w;float span=uView.y+len*2.;float d=h(i+.13)*span*7.+uMove.x*(.82+.36*r)-uMove.z;" +
      "float n=floor(d/span),top=d-n*span-len;float x=fract(sin(i*78.233+n*37.719+uSeed)*24634.6345)*(uView.x+360.)-40.;vec2 q0=vec2(x+uMove.y*top,top),dir=vec2(uMove.y,1.);" +
      "vec2 c=vec2(float(gl_VertexID&1)*2.-1.,float(gl_VertexID>>1));vec2 nrm=normalize(vec2(1.,-uMove.y));vec2 q=q0+dir*len*c.y+nrm*c.x*uKind.z;e=c;a=uKind.w*(.45+.75*h(i+.91));y=q.y;gl_Position=vec4(q.x/uView.x*2.-1.,1.-q.y/uView.y*2.,0.,1.);}",
      HEAD + "in vec2 e;in float a,y;out vec4 o;uniform vec4 uDry;uniform float uUp;void main(){float s=(1.-abs(e.x));s=min(1.,s*1.6)*smoothstep(0.,.35,e.y)*smoothstep(1.,.93,e.y);float in_=smoothstep(uDry.x,uDry.y,y)*(1.-smoothstep(uDry.z,uDry.w,y));o=vec4(.87,.92,.94,1.)*a*s*(1.-in_)*uUp;}"],
    splash: [HEAD + "uniform vec3 uEdge[8];uniform float uPx;out float a;float h(float n){return fract(sin(n*12.9898)*43758.5453);}void main(){int s=gl_VertexID/90,k=gl_VertexID%90,g=k/3;vec3 e=uEdge[s];float w=e.y-e.x;" +
      "float i=float(g)+float(s)*31.,T=uT*(1.5+h(i)*.7)+h(i+.5),n=floor(T),t=fract(T)*.62;float x=e.x+w*h(i*1.7+n*3.1);float b=h(float(k)+n*1.3),v=(b-.5)*150.;a=float(g)<w*.034?(1.-t/.5)*step(t,.5)*.75:0.;" +
      "vec2 q=vec2(x+v*t,e.z-(62.+70.*h(b*9.+n))*t+330.*t*t);gl_Position=vec4(q.x/uView.x*2.-1.,1.-q.y/uView.y*2.,0.,1.);gl_PointSize=(1.6+b)*uPx;}",
      HEAD + "in float a;out vec4 o;uniform float uUp;void main(){float r=length(gl_PointCoord-.5)*2.;o=vec4(.9,.95,.97,1.)*a*uUp*(1.-smoothstep(.55,1.,r));}"],
    // the ripples: height in r, speed in g
    wave: ["#version 300 es\nprecision highp float;out vec2 u;void main(){u=vec2(gl_VertexID&1,gl_VertexID>>1);gl_Position=vec4(u*2.-1.,0.,1.);}",
      "#version 300 es\nprecision highp float;in vec2 u;out vec4 o;uniform sampler2D uRip;uniform vec2 uE,uMoved;void main(){vec2 q=u+uMoved;if(q.y<0.||q.y>1.){o=vec4(0.);return;}vec2 c=texture(uRip,q).rg;" +
      "float l=texture(uRip,q+vec2(uE.x,0.)).r+texture(uRip,q-vec2(uE.x,0.)).r+texture(uRip,q+vec2(0.,uE.y)).r+texture(uRip,q-vec2(0.,uE.y)).r-4.*c.r;float v=(c.g+l*.21)*.982;o=vec4((c.r+v)*.9965,v,0.,1.);}"],
    drop: ["#version 300 es\nprecision highp float;uniform vec4 uD[40];out float a;void main(){vec4 d=uD[gl_VertexID];a=d.w;gl_Position=vec4(d.xy*2.-1.,0.,1.);gl_PointSize=d.z;}",
      "#version 300 es\nprecision highp float;in float a;out vec4 o;void main(){vec2 d=(gl_PointCoord-.5)*2.;float r=dot(d,d);o=vec4(r<1.?a*(1.-r)*(1.-r):0.,0.,0.,0.);}"]
  };

  function hex(c) { return [1, 3, 5].map(function (k) { return parseInt(c.substr(k, 2), 16) / 255; }); }
  function canvas(w, h) { var c = document.createElement("canvas"); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }
  function picture(src) {
    return new Promise(function (ok, no) { var i = new Image(); i.onload = function () { ok(i); }; i.onerror = no; i.src = src; });
  }

  LR.world = function (cv) {
    var gl = cv.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: "high-performance" });
    if (!gl || !(gl.getExtension("EXT_color_buffer_float") || gl.getExtension("EXT_color_buffer_half_float"))) return null;
    var P = {}, asking = {}, vw = 1, vh = 1, dpr = 1, big = Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE), 4096);

    /* --- programs. Asking for one is quick; asking whether it is done makes the
       page wait. So they are all asked for at the start, and nothing is drawn
       until those of the first view are done. --- */
    var side = gl.getExtension("KHR_parallel_shader_compile");
    function ask(name) {
      if (asking[name]) return asking[name];
      var pr = gl.createProgram();
      var sh = [gl.VERTEX_SHADER, gl.FRAGMENT_SHADER].map(function (type, i) {
        var x = gl.createShader(type);
        gl.shaderSource(x, SRC[name][i]);
        gl.compileShader(x);
        gl.attachShader(pr, x);
        return x;
      });
      gl.linkProgram(pr);
      return (asking[name] = { p: pr, sh: sh });
    }
    function done(name) { return !side || gl.getProgramParameter(ask(name).p, side.COMPLETION_STATUS_KHR); }
    function program(name) {
      if (P[name]) return P[name];
      var a = ask(name), pr = a.p;
      if (!gl.getProgramParameter(pr, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(name + ": " + [gl.getProgramInfoLog(pr)].concat(a.sh.map(function (x) { return gl.getShaderInfoLog(x); })).join(" "));
      var u = {}, n = gl.getProgramParameter(pr, gl.ACTIVE_UNIFORMS);
      for (var i = 0; i < n; i++) { var v = gl.getActiveUniform(pr, i); u[v.name.replace("[0]", "")] = gl.getUniformLocation(pr, v.name); }
      return (P[name] = { p: pr, u: u });
    }

    /* --- textures --- */
    function texture(src, o) {
      o = o || {};
      var t = o.into || gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, !!o.alpha);
      if (src.data) gl.texImage2D(gl.TEXTURE_2D, 0, src.inner, src.w, src.h, 0, src.format, src.type, src.data);
      else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, src);
      if (o.mips) gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, o.mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      var wrap = o.tile ? gl.REPEAT : gl.CLAMP_TO_EDGE;
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
      return t;
    }
    function noise() {
      var S = 256, d = new Uint8Array(S * S * 4);
      for (var ch = 0; ch < 4; ch++) {
        var sum = new Float32Array(S * S), amp = 0.5, lo = 9, hi = -9, i;
        for (var oct = 0, f = 4; oct < 5; oct++, f *= 2, amp *= 0.52) {
          var r = LR.rng(ch * 97 + oct * 13 + 5), g = new Float32Array(f * f);
          for (i = 0; i < g.length; i++) g[i] = r() - 0.5;
          for (var y = 0; y < S; y++) for (var x = 0; x < S; x++) {
            var u = (x / S) * f, v = (y / S) * f, xi = u | 0, yi = v | 0, a = u - xi, b = v - yi;
            a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b);
            var x1 = (xi + 1) % f, y1 = (yi + 1) % f, p = g[yi * f + xi], q = g[yi * f + x1], s = g[y1 * f + xi], t = g[y1 * f + x1];
            sum[y * S + x] += amp * (p + (q - p) * a + (s - p) * b + (p - q - s + t) * a * b);
          }
        }
        for (i = 0; i < sum.length; i++) { lo = Math.min(lo, sum[i]); hi = Math.max(hi, sum[i]); }
        for (i = 0; i < sum.length; i++) d[i * 4 + ch] = (255 * (sum[i] - lo)) / (hi - lo);
      }
      return texture({ data: d, w: S, h: S, inner: gl.RGBA8, format: gl.RGBA, type: gl.UNSIGNED_BYTE }, { tile: true, mips: true });
    }

    /* --- the ripples --- */
    var CX = 3, CY = 1.5, rip = null, moved = 0, owed = 0, wet = 0, drops = [];
    function ripples() {
      if (rip) rip.t.concat(rip.f).forEach(function (x, i) { if (i < 2) gl.deleteTexture(x); else gl.deleteFramebuffer(x); });
      rip = { w: Math.min(900, Math.round(vw / CX)), h: Math.min(1100, Math.round(vh / CY)), t: [], f: [], i: 0 };
      for (var k = 0; k < 2; k++) {
        var t = gl.createTexture(), f = gl.createFramebuffer();
        gl.bindTexture(gl.TEXTURE_2D, t);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, rip.w, rip.h, 0, gl.RGBA, gl.HALF_FLOAT, null);
        [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]].forEach(function (q) { gl.texParameteri(gl.TEXTURE_2D, q[0], q[1]); });
        gl.bindFramebuffer(gl.FRAMEBUFFER, f);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
        gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
        rip.t.push(t); rip.f.push(f);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      moved = 0;
    }
    // x, y on the screen; r in cells; how hard
    function drop(x, y, r, k) { if (drops.length < 40) drops.push([x / vw, y / vh, r, k]); }
    function step(dt, scrolled) {
      moved += scrolled / vh * rip.h;
      owed = Math.min(owed + dt * 60, 3);
      gl.viewport(0, 0, rip.w, rip.h);
      while (owed >= 1) {
        owed--;
        var whole = Math.round(moved), w = program("wave"), to = 1 - rip.i;
        moved -= whole;
        gl.bindFramebuffer(gl.FRAMEBUFFER, rip.f[to]);
        gl.disable(gl.BLEND);
        gl.useProgram(w.p);
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, rip.t[rip.i]);
        gl.uniform1i(w.u.uRip, 1);
        gl.uniform2f(w.u.uE, 1 / rip.w, 1 / rip.h);
        gl.uniform2f(w.u.uMoved, 0, whole / rip.h);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        if (drops.length) {
          var d = program("drop"), a = new Float32Array(160);
          drops.forEach(function (q, i) { a.set(q, i * 4); });
          gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
          gl.useProgram(d.p);
          gl.uniform4fv(d.u.uD, a);
          gl.drawArrays(gl.POINTS, 0, drops.length);
          drops = [];
        }
        rip.i = to;
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }

    /* --- the landscape, cut into masks for the views the camera takes --- */
    var bands = {}, noiseTex = noise(), empty = canvas(1, 1), blank = texture(empty);
    function* bake(views) {
      for (var b of LR.scene.order) if (b.name || b.river) { mask(b, views); api.fresh = true; yield; }
    }
    function mask(b, views) {
      var x0 = 1e9, x1 = -1e9, s = 0;
      views.forEach(function (v) {
        var cx = 800 + (v.x - 800) * b.fx, half = vw / 2 / v.s + 24;
        x0 = Math.min(x0, cx - half); x1 = Math.max(x1, cx + half); s = Math.max(s, v.s);
      });
      var y0 = b.top - 6, y1 = b.solid + (b.open ? 2 : 4), k = Math.min(s * dpr, big / (x1 - x0), big / (y1 - y0));
      var c = canvas((x1 - x0) * k, (y1 - y0) * k), g = c.getContext("2d", { alpha: false });
      g.fillStyle = "#000"; g.fillRect(0, 0, c.width, c.height);
      g.setTransform(k, 0, 0, k, -x0 * k, -y0 * k);
      g.fillStyle = "#f00";
      if (b.river) { b.path(g, views[views.length - 1].x); g.fill(); }
      else b.items.forEach(function (it) {
        if (it.box[2] < x0 || it.box[0] > x1) return;
        if (!it.p) it.p = new Path2D(it.d);
        g.fill(it.p);
      });
      (b.houses || []).forEach(function (h) {
        g.save(); g.translate(h.x, h.y); g.scale(h.k, h.k);
        g.fillStyle = "#f00"; g.fill(new Path2D(h.d));
        g.fillStyle = "#ff0"; g.fill(new Path2D(h.lit));
        g.restore();
      });
      var old = bands[b.name || "river"];
      bands[b.name || "river"] = { t: texture(c, { into: old && old.t }), box: [x0, y0, 1 / (x1 - x0), 1 / (y1 - y0)], y1: y1 };
    }

    /* --- the village: the drawing, and beside it a mask of its water and its
       windows; the boats come out of it, to float --- */
    var town = null, cutFor = "";
    var NS = "http://www.w3.org/2000/svg", BOAT = 104;
    // What the water of the village holds: under each bank, what stands on it,
    // upside down and fainter the further out; and apart, the light of its windows.
    // Worked out once, at half the drawing's size, and blurred so that one column
    // of water never breaks off from the next. It is a long sum: `stretch` does it
    // in pieces, and between two of them the page can draw a frame.
    function* stretch(n, by, f) { for (var i = 0; i < n; i += by) { f(i, Math.min(n, i + by)); yield; } }
    function* upsideDown(art, mask, from, w) {
      var W = Math.round(w / 2), H = 950, n = W * H, k;
      function* read(img) {
        var by = 190, d = new Uint8ClampedArray(n * 4), g = canvas(W, by).getContext("2d", { willReadFrequently: true });
        yield* stretch(H, by, function (y0, y1) { g.drawImage(img, 0, -y0, W, H); d.set(g.getImageData(0, 0, W, y1 - y0).data, y0 * W * 4); });
        return d;
      }
      var A = yield* read(art), K = yield* read(mask), ch = [0, 1, 2, 3, 4, 5].map(function () { return new Float32Array(n); }), S = ch[3], L = ch[4], wet = ch[5], deep = new Float32Array(n);
      yield* stretch(W, 80, function (xa, xb) {
        for (var x = xa; x < xb; x++) {
          var ux = from + x * 2, d = 0, tail = 0;
          for (var y = 0; y < H; y++) {
            var i = y * W + x, water = K[i * 4] > 127, bridge = ux > 655 && ux < 882 && y * 2 > 543 && y * 2 < 574 + (ux - 657) * 0.068;
            if (!water || bridge) {
              d = tail = 0;
              if (water) { wet[i] = 1; S[i] = 0.62; ch[0][i] = 9 * 0.62; ch[1][i] = 24 * 0.62; ch[2][i] = 38 * 0.62; } // the shade under the bridge
              continue;
            }
            wet[i] = 1; d++; deep[i] = d;
            var r = (y - 2 * d + 1) * W + x;
            tail *= 0.968;
            if (r < 0) continue;
            var s = 0.8 * Math.exp(-d / 44) * (K[r * 4] > 127 ? 0.2 : 1);
            S[i] = s;
            for (var c = 0; c < 3; c++) ch[c][i] = A[r * 4 + c] * s;
            tail += (K[r * 4 + 1] / 255) * 0.09;
            L[i] = tail * Math.exp(-d / 130);
          }
        }
      });
      // a soft blur along each line that only counts water, and spills a little on to the banks
      var half = new Float32Array(n);
      function* blur(src, by, R) {
        var out = new Float32Array(n);
        function pass(a, b) {
          return stretch(H, 240, function (y0, y1) {
            for (var y = y0; y < y1; y++) for (var x = -R, i = y * W, sum = 0; x < W; x++) { if (x + R < W) sum += a[i + x + R]; if (x - R - 1 >= 0) sum -= a[i + x - R - 1]; if (x >= 0) b[i + x] = sum; }
          });
        }
        yield* pass(src, half);
        yield* pass(half, out);
        if (by) { for (var i = 0; i < n; i++) out[i] = by[i] > 0.5 ? out[i] / by[i] : 0; yield; }
        return out;
      }
      var near = yield* blur(wet, null, 3), wide = yield* blur(wet, null, 13), last = yield* blur(wet, null, 2);
      for (k = 0; k < 5; k++) {
        var a = yield* k === 4 ? blur(ch[k], last, 2) : blur(ch[k], near, 3), b = yield* blur(ch[k], wide, 13), to = ch[k];
        for (var i = 0; i < n; i++) { var m = Math.min(1, deep[i] / 46); to[i] = wet[i] ? a[i] + (b[i] - a[i]) * m : 0; }
        yield;
        ch[k] = yield* blur(to, last, 2);
      }
      var shore = new Uint8Array(n * 4), glint = new Uint8Array(n);
      yield* stretch(n, 150000, function (i, end) {
        for (; i < end; i++) {
          shore[i * 4] = ch[0][i]; shore[i * 4 + 1] = ch[1][i]; shore[i * 4 + 2] = ch[2][i]; shore[i * 4 + 3] = ch[3][i] * 255;
          glint[i] = Math.min(255, ch[4][i] * 255);
        }
      });
      return { shore: shore, glint: glint, w: W, h: H };
    }
    function* village(crop, k) {
      var key = [crop, k].join();
      if (key === cutFor || !LR.village) return;
      cutFor = key;
      var doc = new DOMParser().parseFromString(LR.village, "image/svg+xml"), root = doc.documentElement, all = root.querySelector("g");
      yield;
      var kids = [].slice.call(all.children), url = function (e, id) { return e.getAttribute("fill") === "url(#" + id + ")"; };
      var boats = [], boat = null, wash = 0;
      kids.forEach(function (e, i) {
        if (url(e, "v-shade") || e.tagName === "g") boat = null;
        if (url(e, "v-shade") && kids[i + 1] && kids[i + 1].getAttribute("fill") === "#050c14") { boat = { parts: [], x0: 1e9, x1: -1e9, y0: 1e9, y1: -1e9 }; boats.push(boat); boat.shade = e; return; }
        if (boat && e.tagName === "path" && e.getAttribute("fill") !== "#07131f") {
          boat.parts.push(e);
          (e.getAttribute("d").match(/-?[\d.]+ -?[\d.]+/g) || []).forEach(function (q) { q = q.split(" "); boat.x0 = Math.min(boat.x0, +q[0]); boat.x1 = Math.max(boat.x1, +q[0]); boat.y0 = Math.min(boat.y0, +q[1]); boat.y1 = Math.max(boat.y1, +q[1]); });
        } else if (url(e, "v-glow") || url(e, "v-puff") || url(e, "v-end") || (e.getAttribute("fill") === "none" && /^rgba/.test(e.getAttribute("stroke") || ""))) e.remove(); // these move now
        if (url(e, "v-glow")) e.remove();
        if (e.getAttribute("y") === "2800") e.remove();
      });
      boats.sort(function (a, b) { return a.y1 - b.y1; });
      var out = boats[boats.length - 1]; // the one that is already leaving
      out.shade.remove();
      var fleet = doc.createElementNS(NS, "svg");
      fleet.setAttribute("xmlns", NS);
      boats.forEach(function (b, i) {
        var g = doc.createElementNS(NS, "g");
        b.ox = (b.x0 + b.x1) / 2 - BOAT / 2; b.oy = b.y1 + 4 - BOAT;
        g.setAttribute("transform", "translate(" + (i * BOAT - b.ox) + " " + -b.oy + ")");
        b.parts.forEach(function (e) { g.appendChild(e); });
        fleet.appendChild(g);
      });
      function sheet(node, x, y, w, h, s) {
        node.setAttribute("viewBox", [x, y, w, h].join(" "));
        node.setAttribute("width", Math.round(w * s)); node.setAttribute("height", Math.round(h * s));
        node.setAttribute("preserveAspectRatio", "none");
        return picture("data:image/svg+xml;charset=utf-8," + encodeURIComponent(new XMLSerializer().serializeToString(node)));
      }
      function pixels(img, o) {
        var c = canvas(+img.width, +img.height);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        return texture(c, o);
      }
      var w = crop[1] - crop[0], ks = Math.min(k, big / 1900, big / w, Math.sqrt(9e6 / (w * 1900))), kb = Math.min(k, big / (BOAT * boats.length));
      all.querySelectorAll('[fill="#e9a650"],[fill="url(#v-lamp)"],[fill="url(#v-amber)"]').forEach(function (e) { e.setAttribute("data-lit", ""); e.setAttribute("fill", "#1b2c39"); });
      var art = yield sheet(root, crop[0], 0, w, 1900, ks);
      yield;
      // now the same drawing as a mask
      var r = LR.rng(23);
      all.querySelectorAll("*").forEach(function (e) {
        var f = e.getAttribute("fill");
        if (/v-(shade|mist|haze|rise|lift)/.test(f || "")) return e.setAttribute("fill", "none");
        e.removeAttribute("opacity");
        if (e.hasAttribute("data-lit")) return e.setAttribute("fill", "rgb(0,255," + Math.round(20 + r() * 225) + ")");
        if (f && f !== "none") e.setAttribute("fill", f === "url(#v-water)" ? "#f00" : "#000");
        if (e.hasAttribute("stroke")) e.setAttribute("stroke", "#000");
      });
      yield;
      var mask = yield sheet(root, crop[0], 0, w, 1900, ks), boatsUp = yield sheet(fleet, 0, 0, BOAT * boats.length, BOAT, kb);
      var up = yield* upsideDown(art, mask, crop[0], w), t = {}, old = town;
      // each picture on its own turn, and then all of them in at once
      t.art = pixels(art, { mips: true }); yield;
      t.mask = pixels(mask, { mips: true }); yield;
      t.fleet = pixels(boatsUp, { alpha: true, mips: true }); yield;
      t.shore = texture({ data: up.shore, w: up.w, h: up.h, inner: gl.RGBA8, format: gl.RGBA, type: gl.UNSIGNED_BYTE }, { mips: true }); yield;
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      t.glint = texture({ data: up.glint, w: up.w, h: up.h, inner: gl.R8, format: gl.RED, type: gl.UNSIGNED_BYTE }, { mips: true });
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
      town = { crop: [crop[0], 900, 1 / w, 1 / 1900], boats: boats, out: out, since: old ? old.since : 0, art: t.art, mask: t.mask, fleet: t.fleet, shore: t.shore, glint: t.glint };
      if (old) ["art", "mask", "fleet", "shore", "glint"].forEach(function (x) { gl.deleteTexture(old[x]); });
      api.fresh = true;
    }

    /* --- drawing --- */
    var st = null;
    function use(name) {
      var p = program(name), u = p.u;
      gl.useProgram(p.p);
      gl.uniform2f(u.uView, vw, vh);
      if (u.uT) gl.uniform1f(u.uT, st.t);
      if (u.uNoise) { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, noiseTex); gl.uniform1i(u.uNoise, 0); }
      if (u.uRip) { gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, rip.t[rip.i]); gl.uniform1i(u.uRip, 1); gl.uniform4f(u.uCell, 1 / rip.w, 1 / rip.h, 0, moved / rip.h); }
      return u;
    }
    function tex(u, unit, t) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(u, unit); }
    function quad(u, x0, y0, x1, y1) { gl.uniform4f(u.uRect, x0, y0, x1, y1); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
    function over() { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); }

    // how the mist moves in each band: how far it pushes the fade, its grain, its speed, a seed
    var FOG = {
      far: [150, 0.0006, 0.004, 0.1], mid: [230, 0.00055, 0.005, 0.3], near: [150, 0.0007, 0.006, 0.5], hill: [70, 0.0009, 0.006, 0.7], slope: [190, 0.0007, 0.0065, 0.2],
      ridgeA: [40, 0.0006, 0.003, 0.6], ridgeB: [50, 0.0007, 0.004, 0.8], hillC: [70, 0.0009, 0.004, 0.4], lane: [24, 0.001, 0.004, 0.9], ridge: [0, 0.001, 0, 0]
    };
    var DIM = { far: 0.7, mid: 0.66 }, MELT = { ridgeA: 10, ridgeB: 80, hillC: 74, lane: 34 };
    function land() {
      var cam = st.cam, order = LR.scene.order, floorFrom = 1e9, i, k;
      function at(b) { var cx = 800 + (cam.x - 800) * b.fx, cy = 450 + (cam.y - 450) * b.fy; return { x: cx, y: cy, sy: function (y) { return cam.ay + (y - cy) * cam.s; }, sx: function (x) { return cam.ax + (x - cx) * cam.s; } }; }
      // nothing shows under the first line that is solid from side to side
      var under = [], low = vh;
      for (i = order.length - 1; i >= 0; i--) {
        under[i] = low;
        if (order[i].name && !order[i].open) low = Math.min(low, at(order[i]).sy(order[i].solid + 4));
      }
      for (i = 0; i < order.length; i++) {
        var b = order[i], a = at(b), y0, y1, u;
        if (b.sky || b.floor) { y0 = b.sky ? 0 : a.sy(b.top); y1 = under[i]; }
        else if (b.mist) { y0 = a.sy(b.mist[1] - b.mist[3]); y1 = Math.min(under[i], a.sy(b.mist[1] + b.mist[3])); }
        else { y0 = a.sy(b.top - 6); y1 = b.open || b.river ? Math.min(under[i], a.sy(b.solid)) : under[i]; }
        y0 = Math.max(0, y0); y1 = Math.min(vh, y1 + 1);
        if (b.name === "ridge") y1 = Math.min(vh, a.sy(LR.scene.CREST + 330));
        if (y1 <= y0) continue;
        u = use(b.sky || b.floor ? "sky" : b.mist ? "mist" : b.river ? "river" : "band");
        gl.uniform4f(u.uCam, a.x, a.y, cam.ax, cam.ay);
        gl.uniform1f(u.uS, cam.s);
        if (b.mist) {
          gl.uniform4f(u.uOval, b.mist[0], b.mist[1], b.mist[2], b.mist[3]);
          gl.uniform4f(u.uInk, b.rgb[0] / 255, b.rgb[1] / 255, b.rgb[2] / 255, b.a);
          quad(u, Math.max(0, a.sx(b.mist[0] - b.mist[2])), y0, Math.min(vw, a.sx(b.mist[0] + b.mist[2])), y1);
          continue;
        }
        if (!b.ink) { b.ink = new Float32Array(40); b.stops.forEach(function (q, j) { b.ink.set(hex(q[1]).concat(q[0]), j * 4); }); }
        gl.uniform4fv(u.uStops, b.ink);
        gl.uniform1i(u.uNs, b.stops.length);
        if (u.uTop) gl.uniform1f(u.uTop, b.floor ? b.top : -1e6);
        if (u.uCloud) { gl.uniform4fv(u.uCloud, st.cloud.at); gl.uniform3f(u.uCloudK, st.cloud.rx, st.cloud.ry, st.cloud.k); }
        if (b.name || b.river) {
          var m = bands[b.name || "river"];
          tex(u.uMask, 2, m.t);
          gl.uniform4fv(u.uBox, m.box);
        }
        if (b.name) {
          gl.uniform4fv(u.uFog, FOG[b.name]);
          gl.uniform1f(u.uDim, DIM[b.name] || 0);
          // the ridge ends in the dark, and the hills of the valley in its mist
          var gone = b.name === "ridge" ? [LR.scene.CREST + 90, LR.scene.CREST + 320] : b.open ? [b.solid - MELT[b.name], b.solid - 2] : [1e6, 2e6];
          gl.uniform2f(u.uGone, gone[0], gone[1]);
          gl.uniform1f(u.uLampK, b.houses ? st.lamps : 0);
          if (b.houses) { var L = []; for (k = 0; k < 3; k++) { var h = b.houses[k]; L.push(h.x + 38 * h.k, h.y - 38 * h.k, h.k); } gl.uniform3fv(u.uLamp, L); }
        }
        quad(u, 0, y0, vw, y1);
        if (b.name === "near" && st.up > 0) rain(0);
      }
    }

    // far drizzle, fine rain, and a few drops close by: how many, shortest, longest, width, strength, speed, how much the scroll moves them
    var RAIN = [[1.15, 9, 34, 0.55, 0.3, 560, 0.35], [0.42, 22, 78, 0.75, 0.42, 940, 0.7], [0.085, 60, 170, 1.05, 0.5, 1500, 1.15]];
    function rain(k) {
      var q = RAIN[k], u = use("rain"), n = Math.round(Math.min(900, (vw * vh) / 1296 * q[0] * (vw < 700 ? 1.25 : 1)) * (st.thin || 1));
      over();
      gl.uniform4f(u.uKind, q[1], q[2], q[3] + (dpr < 1.5 ? 0.25 : 0), q[4]);
      gl.uniform4f(u.uMove, st.fall * q[5], st.wind, st.sy * q[6], 1 + st.gust * 0.5);
      gl.uniform1f(u.uSeed, k * 7.3);
      gl.uniform4fv(u.uDry, st.dry);
      gl.uniform1f(u.uUp, st.up);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);
    }

    function shore() {
      var v = st.village, u, k = 1 / v.k; // units to a pixel
      if (!town) return;
      if (!town.since) town.since = st.now;
      var on = st.still ? 1 : Math.min(1, (st.now - town.since) / 900), map = [v.x0 * -k + 0, 900 - v.top * k, k];
      function put(p) { return [(p[0] - map[0]) / k, (p[1] - map[1]) / k]; }
      // the last boat goes out to sea, little by little, for as long as someone watches
      var go = st.still ? 0 : 26 * Math.sin(st.t * 0.021), o = town.out, ship = [(o.x0 + o.x1) / 2 - go * 3.2, o.y1 + go * 0.45];
      gl.disable(gl.BLEND);
      u = use("village");
      tex(u.uArt, 2, town.art); tex(u.uMask, 3, town.mask); tex(u.uShore, 4, town.shore); tex(u.uGlint, 5, town.glint);
      gl.uniform4f(u.uMap, map[0], map[1], k, 0);
      gl.uniform4fv(u.uCrop, town.crop);
      gl.uniform1f(u.uK, v.k); gl.uniform1f(u.uDusk, v.dusk); gl.uniform1f(u.uOn, on);
      gl.uniform3f(u.uShip, ship[0] - 6, ship[1] - 8, 0);
      quad(u, 0, Math.max(0, v.top), vw, Math.min(vh, v.top + 1900 * v.k));
      over();
      town.boats.forEach(function (b, i) {
        var dx = b === o ? ship[0] - (o.x0 + o.x1) / 2 : 0, dy = b === o ? ship[1] - o.y1 : 0;
        var p0 = put([b.ox + dx, b.oy + dy]), p1 = put([b.ox + dx + BOAT, b.oy + dy + BOAT]);
        if (p1[1] < -60 || p0[1] > vh + 10 || p1[0] < 0 || p0[0] > vw) return;
        u = use("boat");
        tex(u.uCard, 2, town.fleet);
        gl.uniform4f(u.uRect, p0[0], p0[1], p1[0], p1[1]);
        gl.uniform4f(u.uCellAt, i / town.boats.length, 0, (i + 1) / town.boats.length, 1);
        gl.uniform2f(u.uRock, st.still ? 0 : 0.028 * Math.sin(st.t * 1.05 + i * 1.9), st.still ? 0 : 1.3 * v.k * Math.sin(st.t * 1.4 + i * 2.3));
        gl.uniform1f(u.uOn, on);
        gl.drawArrays(gl.TRIANGLES, 0, 12);
        if (b === o && !st.still && Math.random() < 0.25) { var w = put([ship[0] + 26, ship[1] - 6]); drop(w[0], w[1], 5, 0.05); }
      });
      u = use("smoke");
      gl.uniform4f(u.uMap, map[0], map[1], k, 0); gl.uniform1f(u.uPx, dpr); gl.uniform1f(u.uOn, on);
      gl.drawArrays(gl.POINTS, 0, 64);
    }

    /* --- getting ready. Even a program that is done takes a moment the first time
       it draws: here each one draws a single pixel, which the next frame covers. --- */
    var FIRST = ["sky", "band", "mist", "rain", "matte", "splash"], REST = ["river", "village", "boat", "smoke"], fence = null, steady = false;
    FIRST.concat("wave", "drop", REST).forEach(ask);
    function warm(name) {
      st = st || { t: 0 };
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, cv.width, cv.height);
      gl.enable(gl.SCISSOR_TEST); gl.scissor(0, 0, 1, 1);
      if (name === "village") gl.disable(gl.BLEND); else over();
      var u = use(name);
      if (name === "splash" || name === "smoke") gl.drawArrays(gl.POINTS, 0, 1);
      else if (name === "boat") gl.drawArrays(gl.TRIANGLES, 0, 6);
      else if (name === "rain") gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, 1);
      else if (u.uRect) quad(u, 0, 0, vw, vh);
      else gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.disable(gl.SCISSOR_TEST);
      api.fresh = true;
    }

    var api = {
      fresh: false,
      // true once the first view can be drawn without a stop; or right now, stop and all
      ready: function (now) {
        if (steady || gl.isContextLost()) return steady;
        if (now) { FIRST.forEach(program); return (steady = true); }
        if (!fence) {
          if (!FIRST.every(done)) return false;
          FIRST.forEach(warm);
          fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
          gl.flush();
          return false;
        }
        steady = gl.getSyncParameter(fence, gl.SYNC_STATUS) === gl.SIGNALED;
        return steady;
      },
      // and the programs of the rest of the page
      rest: function* () {
        for (var name of ["wave", "drop"].concat(REST)) {
          while (!done(name)) yield new Promise(function (ok) { setTimeout(ok, 30); });
          if (name === "wave") { drop(vw / 2, vh / 2, 1, 0); step(1 / 60, 0); } // these two draw on the ripples
          else if (name !== "drop") warm(name);
          yield;
        }
      },
      size: function (w, h, d) {
        var W = Math.round(w * d), H = Math.round(h * d);
        if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
        var again = w !== vw || h !== vh || !rip;
        vw = w; vh = h; dpr = d;
        if (again) ripples();
      },
      bake: bake,
      village: village,
      drop: drop,
      /* s: {t, now, dt, sy, scrolled, cam, cloud, land, village, rain…}, all worked out by site.js */
      draw: function (s) {
        if (gl.isContextLost()) return;
        st = s;
        // the water moves only where there is water to see
        if ((s.village || (s.land && s.cam.y > 1500)) && !s.still) step(s.dt, s.scrolled); else drops = [];
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.viewport(0, 0, cv.width, cv.height);
        gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
        over();
        if (s.arch) { // while the logo opens there is nothing to paint outside its arch
          var a = s.arch, x0 = Math.max(0, a[0] - a[2] - 2), x1 = Math.min(vw, a[0] + a[2] + 2), y0 = Math.max(0, a[1] - a[2] - 2), y1 = Math.min(vh, a[1] + Math.min(a[2], a[3]) + 2);
          gl.enable(gl.SCISSOR_TEST);
          gl.scissor(Math.floor(x0 * dpr), Math.floor((vh - y1) * dpr), Math.max(0, Math.ceil((x1 - x0) * dpr)), Math.max(0, Math.ceil((y1 - y0) * dpr)));
        }
        if (s.land) land();
        if (s.village) shore();
        over();
        if (s.arch) { var u = use("matte"); gl.uniform4fv(u.uArch, s.arch); quad(u, 0, 0, vw, vh); gl.disable(gl.SCISSOR_TEST); }
        if (s.up > 0) {
          if (!s.land) rain(0);
          rain(1);
          rain(2);
          if (s.edges.length && !s.still) {
            var q = use("splash"), e = new Float32Array(24);
            s.edges.slice(0, 8).forEach(function (x, i) { e.set(x, i * 3); });
            gl.uniform3fv(q.uEdge, e); gl.uniform1f(q.uPx, dpr); gl.uniform1f(q.uUp, s.up);
            gl.drawArrays(gl.POINTS, 0, 90 * Math.min(8, s.edges.length));
          }
        }
        api.fresh = false;
      }
    };
    return api;
  };
})();
