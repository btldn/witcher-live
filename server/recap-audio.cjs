'use strict';
// CRI ADX in the local st_1 movie. Each group holds one 32-sample block
// per channel. Only the six-channel bed and the Russian mono track are used.
const rate=48000;
const a=Math.SQRT2-Math.cos(2*Math.PI*500/rate),b=Math.SQRT2-1;
const c=(a-Math.sqrt(a*a-b*b))/b,c1=Math.round(8192*c),c2=Math.round(-4096*c*c);
function adx(bytes,channels){
 if(bytes.length<20||bytes.readUInt16BE(0)!==0x8000||
    bytes.readUInt32BE(4)!==0x03120400+channels||bytes.readUInt32BE(8)!==rate||
    bytes.readUInt16BE(16)!==500)throw Error('Unsupported recap audio');
 const offset=4+bytes.readUInt16BE(2),length=bytes.readUInt32BE(12);
 if(offset<20||!length||length>rate*30||offset+Math.ceil(length/32)*18*channels>bytes.length)
  throw Error('Incomplete recap audio');
 return function channel(index){
  const samples=new Int16Array(length);
  let prev=0,last=0,i=0;
  for(let pos=offset+18*index;i<length;pos+=18*channels){
   const scale=bytes.readUInt16BE(pos);
   if(scale>=32768)throw Error('Invalid ADX block');
   for(let k=0;k<32&&i<length;k++){
    const pair=bytes[pos+2+(k>>1)];
    const delta=(k%2?pair<<28:pair<<24)>>28;
    const value=delta*scale+((last*c1+prev*c2)>>12);
    prev=last;
    last=Math.min(32767,Math.max(-32768,value));
    samples[i++]=last;
   }
  }
  return samples;
 };
}

// One in-memory stereo stream for both Web Audio and the Windows player.
function soundtrack(bed,ru,endMs=Infinity){
 const channel=adx(bed,6),voice=adx(ru,1)(0);
 const length=Math.min(voice.length,Math.round(endMs*rate/1000));
 // Fade only in the pause, after the last word. Both output paths share this cut.
 const fade=length<voice.length?Math.min(length,Math.round(rate*.35)):0;
 const wave=Buffer.alloc(44+length*4);
 wave.write('RIFF');
 wave.writeUInt32LE(wave.length-8,4);
 wave.write('WAVEfmt ',8);
 wave.writeUInt32LE(16,16);
 wave.writeUInt16LE(1,20);
 wave.writeUInt16LE(2,22);
 wave.writeUInt32LE(rate,24);
 wave.writeUInt32LE(rate*4,28);
 wave.writeUInt16LE(4,32);
 wave.writeUInt16LE(16,34);
 wave.write('data',36);
 wave.writeUInt32LE(wave.length-44,40);
 // Sofdec order: L, R, Ls, Rs, original dialogue, LFE (silent here).
 // Replace the dialogue completely. The bed ends slightly before the voice.
 for(let side=0;side<2;side++){
  const front=channel(side),rear=channel(side+2);
  for(let i=0;i<length;i++){
   const sample=(front[i]??0)+Math.SQRT1_2*(voice[i]+(rear[i]??0));
   const gain=i<length-fade?1:(length-1-i)/fade;
   wave.writeInt16LE(Math.max(-32768,Math.min(32767,Math.round(sample*gain))),44+4*i+2*side);
  }
 }
 return wave;
}
module.exports={soundtrack};
