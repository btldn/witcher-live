'use strict';

// Only match a serialized questBlock GUID, never an arbitrary GUID in the save.
function hasBlock({raw,names},hex){
 const ids=['questBlock','GUID','CGUID'].map(name=>names.indexOf(name)+1);
 if(ids.includes(0))return false;
 const header=Buffer.from('BS00VL0000');
 header.writeUInt16LE(ids[0],2);
 header.writeUInt16LE(ids[1],6);
 header.writeUInt16LE(ids[2],8);
 return raw.includes(Buffer.concat([header,Buffer.from(hex,'hex')]));
}
module.exports={hasBlock};
