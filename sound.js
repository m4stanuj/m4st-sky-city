const scores={gate:[64,69,72,69,62,67,71,67],plaza:[72,76,79,76,69,72,76,72],bench:[57,60,64,69,60,64,67,72],oracle:[50,57,62,65,52,59,64,67],kairocut:[65,69,72,76,64,67,71,74],m4stclaw:[60,65,69,72,57,62,67,69],router:[64,67,71,74,62,66,69,73]};
const cues={step:[37],door:[45,52],relay:[72,79],done:[72,76,79]};
export function buildSound(){
  let ctx,master,timer,muted=false,zone='gate',beat=0,next=0,foot=-1;
  function tone(note,when,length,gain,type){
    const osc=ctx.createOscillator(),env=ctx.createGain();
    osc.type=type;osc.frequency.value=440*2**((note-69)/12);
    env.gain.setValueAtTime(.0001,when);env.gain.exponentialRampToValueAtTime(gain,when+.023);
    env.gain.exponentialRampToValueAtTime(.0001,when+length);
    osc.connect(env).connect(master);osc.start(when);osc.stop(when+length+.02);
    osc.onended=()=>{osc.disconnect();env.disconnect()};
  }
  function play(){
    if(muted||document.hidden||ctx.state!=='running')return;
    next=Math.max(next,ctx.currentTime+.025);
    while(next<ctx.currentTime+.16){
      const n=scores[zone][beat%8];
      if(beat%4===0)tone(n-24,next,1.9,.065,'sine');
      tone(n,next,.72,beat%4===0?.06:.032,zone==='bench'?'sine':'triangle');
      beat++;next+=.53;
    }
  }
  return {
    async unlock(){try{const Audio=window.AudioContext||window.webkitAudioContext;if(!Audio)return;if(!ctx){ctx=new Audio();master=ctx.createGain();master.gain.value=muted?0:.42;master.connect(ctx.destination)}if(ctx.state!=='running')await ctx.resume();timer??=setInterval(play,95)}catch{}},
    setMuted(v){muted=v;if(ctx)master.gain.setTargetAtTime(v?0:.42,ctx.currentTime,.04)},
    zone(v){if(Object.hasOwn(scores,v)&&zone!==v){zone=v;beat=0}},
    cue(v){if(muted||ctx?.state!=='running'||document.hidden||!cues[v])return;const t=ctx.currentTime;if(v==='step'&&t-foot<.29)return;if(v==='step')foot=t;cues[v].forEach((n,i)=>tone(n,t+.008+i*.09,v==='step'?.1:.35,v==='step'?.048:.12,'sine'))}
  };
}
