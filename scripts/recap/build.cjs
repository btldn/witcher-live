// Run from this directory with Node.js and Zig 0.14.1 (zig cc) on PATH.
const fs=require('node:fs'),crypto=require('node:crypto'),{execFileSync}=require('node:child_process');
async function build(){
 const res=await fetch('https://raw.githubusercontent.com/phoboslab/pl_mpeg/c871f2be022ece7ef4f64230b4fb8e1fb9eb6023/pl_mpeg.h');
 const src=Buffer.from(await res.arrayBuffer());
 if(crypto.createHash('sha256').update(src).digest('hex')!=='3a8cb30c83c2a1147719c30fe0c8b93da2987aa43140077c575b39aaa75fc2c9')throw Error('Unexpected PL_MPEG header');
 // This specific Sofdec stream uses the TMPGEXS extension, 11-bit intra DC.
 const extended=src.toString().replaceAll('{       0,    8}, {      -1,    0},  //   8: 1111',
  '{0,8},{9 << 1,0},\n\t{0,9},{10 << 1,0},\n\t{0,10},{0,11},  //   8: 1111')
  .replace(/(dc_predictor\[\d\] = )128;/g,(_,p)=>p+'1024;')
  // This is a fixed buffer. Moving unread bytes each frame also hides EOF
  // from PL_MPEG, so the final two pictures never reach the display.
  .replace('plm_buffer_discard_read_bytes(self->buffer);',
   'if (self->buffer->discard_read_bytes) plm_buffer_discard_read_bytes(self->buffer);')
  .replace('self->block_data[0] <<= (3 + 5);','self->block_data[0] *= 32;');
 fs.writeFileSync('pl_mpeg.h',extended,{flag:'wx'});
 try{
  execFileSync(process.env.ZIG||'zig',['cc','-target','wasm32-wasi','-O3','-mexec-model=reactor','-mbulk-memory',
   ...['reserve_video','start_video','step_video','draw_video'].map(x=>'-Wl,--export='+x),
   '-Wl,--max-memory=50331648','-Wl,--strip-all','recap.c','-o','../../public/scripts/recap.wasm'],{stdio:'inherit'});
 }finally{fs.unlinkSync('pl_mpeg.h');}
}
build();
