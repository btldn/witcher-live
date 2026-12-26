const fs=require('node:fs');
const read=file=>fs.readFileSync(__dirname+'/'+file,'utf8');
const html=read('index.html')
 .replace('<link rel="stylesheet" href="style.css">',()=>'<style>'+read('style.css')+'</style>')
 .replace(/assets\/([\w-]+)\.(woff|ttf|webp|png)/g,(path,name,ext)=>{
 const type=['woff','ttf'].includes(ext)?'font':'image';
 return 'data:'+type+'/'+ext+';base64,'+fs.readFileSync(__dirname+'/'+path).toString('base64');
 })
 .replace(/<script src="(\w+.js)"><\/script>/g,(_,file)=>'<script>'+read(file)+'</script>');
fs.writeFileSync(__dirname+'/../velen.html',html);
